"use server";

import { revalidatePath } from "next/cache";
import { requireApprovedProfile } from "@/lib/auth/session";
import type {
  BuilderWidgetConfig,
  BuilderWidgetResult,
} from "@/lib/reports/custom-builder-types";
import {
  getDefaultPageConfig,
  normalizeReportEngineConfig,
  REPORT_REGISTRY,
  type ReportEngineConfig,
  type ReportPageConfig,
  type UnifiedReportWidgetConfig,
} from "@/lib/reports/report-registry";
import { getSatelliteChurchesWithZones } from "@/lib/supabase/churches";
import {
  executeBuilderWidgetQuery,
  executeCustomWidgetsQueries,
} from "@/lib/supabase/custom-report-builder";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const REPORT_ENGINE_KEY = "report_engine_config";

export async function getReportEngineConfig(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>
): Promise<ReportEngineConfig> {
  const { data, error } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", REPORT_ENGINE_KEY)
    .maybeSingle();

  if (error || !data?.value) {
    return normalizeReportEngineConfig(null);
  }

  return normalizeReportEngineConfig(data.value);
}

export async function getReportPageLayoutData(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>,
  reportId: string
): Promise<{
  pageConfig: ReportPageConfig;
  customResults: Record<string, BuilderWidgetResult>;
}> {
  const engine = await getReportEngineConfig(supabase);
  const pageConfig = engine.pages[reportId] ?? getDefaultPageConfig(reportId);

  const customWidgetsToRun = pageConfig.widgets.filter(
    (w) => !w.isSystem && w.visible
  );
  const customResults = await executeCustomWidgetsQueries(
    supabase,
    customWidgetsToRun
  );

  return {
    pageConfig,
    customResults,
  };
}

export async function saveReportEngineConfigAction(
  rawConfig: ReportEngineConfig
): Promise<{
  success: boolean;
  data?: ReportEngineConfig;
  error?: string;
}> {
  try {
    const profile = await requireApprovedProfile();
    if (profile.role !== "admin") {
      return {
        success: false,
        error: "Only Admins can modify Report Builder configuration.",
      };
    }

    const normalized = normalizeReportEngineConfig({
      ...rawConfig,
      updatedAt: new Date().toISOString(),
    });
    const supabase = await createServerSupabaseClient();

    const { error } = await supabase.from("app_settings").upsert(
      {
        key: REPORT_ENGINE_KEY,
        value: normalized,
        updated_by: profile.id,
      },
      { onConflict: "key" }
    );

    if (error) {
      return {
        success: false,
        error: `Failed to save Report Builder config: ${error.message}`,
      };
    }

    revalidatePath("/reports/builder");
    for (const entry of Object.values(REPORT_REGISTRY)) {
      revalidatePath(entry.href);
    }
    return { success: true, data: normalized };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to save Report Builder config.",
    };
  }
}

export async function resetReportPageToDefaultAction(
  reportId: string
): Promise<{
  success: boolean;
  data?: ReportEngineConfig;
  error?: string;
}> {
  try {
    const profile = await requireApprovedProfile();
    if (profile.role !== "admin") {
      return {
        success: false,
        error: "Only Admins can reset Report Builder configuration.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const current = await getReportEngineConfig(supabase);
    const updated: ReportEngineConfig = {
      ...current,
      pages: {
        ...current.pages,
        [reportId]: getDefaultPageConfig(reportId),
      },
      updatedAt: new Date().toISOString(),
    };

    const { error } = await supabase.from("app_settings").upsert(
      {
        key: REPORT_ENGINE_KEY,
        value: updated,
        updated_by: profile.id,
      },
      { onConflict: "key" }
    );

    if (error) {
      return {
        success: false,
        error: `Failed to reset report: ${error.message}`,
      };
    }

    revalidatePath("/reports/builder");
    for (const entry of Object.values(REPORT_REGISTRY)) {
      revalidatePath(entry.href);
    }
    return { success: true, data: updated };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to reset report.",
    };
  }
}

export async function runWidgetsForTargetAction(
  widgets: UnifiedReportWidgetConfig[]
): Promise<{
  success: boolean;
  data?: Record<string, BuilderWidgetResult>;
  error?: string;
}> {
  try {
    const profile = await requireApprovedProfile();
    if (profile.role !== "admin") {
      return { success: false, error: "Admin access required." };
    }
    const supabase = await createServerSupabaseClient();
    const results = await executeCustomWidgetsQueries(supabase, widgets);
    return { success: true, data: results };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to run report widgets.",
    };
  }
}

export async function runSingleBuilderWidgetAction(
  widget: UnifiedReportWidgetConfig
): Promise<{
  success: boolean;
  data?: BuilderWidgetResult;
  error?: string;
}> {
  try {
    const profile = await requireApprovedProfile();
    if (profile.role !== "admin") {
      return { success: false, error: "Admin access required." };
    }
    const supabase = await createServerSupabaseClient();
    const churches = await getSatelliteChurchesWithZones(supabase);
    const zoneToChurch = new Map<string, string>();
    for (const c of churches) {
      for (const z of c.cross_zones) {
        zoneToChurch.set(z.name.toLowerCase(), c.name);
      }
    }
    const result = await executeBuilderWidgetQuery(
      supabase,
      widget as unknown as BuilderWidgetConfig,
      zoneToChurch
    );
    return { success: true, data: result };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to execute widget.",
    };
  }
}
