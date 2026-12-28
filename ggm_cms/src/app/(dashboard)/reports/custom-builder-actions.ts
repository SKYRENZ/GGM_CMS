"use server";

import { revalidatePath, updateTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache/tags";
import { canViewReports } from "@/lib/auth/permissions";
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
  executeBuilderWidgetDrilldown,
  executeBuilderWidgetQuery,
  executeCustomWidgetsQueries,
  type BuilderDrilldownRow,
} from "@/lib/supabase/custom-report-builder";
import { getPersonById } from "@/lib/supabase/people";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Person } from "@/types/people";
import type { SpecialEventScope } from "@/types/attendance";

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

    updateTag(CACHE_TAGS.reportsAll);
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

    updateTag(CACHE_TAGS.reportsAll);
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

export async function fetchBuilderWidgetDrilldownAction(
  widget: Pick<
    BuilderWidgetConfig,
    "id" | "dataSource" | "filters" | "groupBy"
  >,
  segmentLabel: string | null
): Promise<{
  success: boolean;
  data?: BuilderDrilldownRow[];
  error?: string;
}> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewReports(profile.role)) {
      return { success: false, error: "You do not have permission to view Reports." };
    }
    const supabase = await createServerSupabaseClient();
    const rows = await executeBuilderWidgetDrilldown(
      supabase,
      profile,
      widget,
      segmentLabel
    );
    return { success: true, data: rows };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to load drill-down records.",
    };
  }
}

export interface LegacyEventScopeAuditItem {
  id: string;
  title: string;
  event_date: string;
  special_event_type: string | null;
  event_scope: SpecialEventScope | null;
  event_owner: string | null;
  status: string;
}

export async function fetchSpecialEventsForScopeAuditAction(): Promise<{
  success: boolean;
  data?: LegacyEventScopeAuditItem[];
  error?: string;
}> {
  try {
    const profile = await requireApprovedProfile();
    if (profile.role !== "admin") {
      return { success: false, error: "Admin access required." };
    }
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("attendance_events")
      .select(
        "id, title, event_date, special_event_type, event_scope, event_owner, status"
      )
      .eq("event_type", "special_event")
      .eq("is_active", true)
      .eq("is_archived", false)
      .order("event_date", { ascending: false })
      .limit(200);

    if (error) {
      return { success: false, error: error.message };
    }
    return {
      success: true,
      data: (data ?? []) as LegacyEventScopeAuditItem[],
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to load special events for scope audit.",
    };
  }
}

export async function updateLegacyEventScopeAction(input: {
  eventId: string;
  eventScope: SpecialEventScope;
  eventOwner: string | null;
}): Promise<{
  success: boolean;
  data?: LegacyEventScopeAuditItem;
  error?: string;
}> {
  try {
    const profile = await requireApprovedProfile();
    if (profile.role !== "admin") {
      return { success: false, error: "Admin access required." };
    }

    const trimmedOwner =
      input.eventScope === "Church-wide"
        ? "All Churches"
        : input.eventOwner?.trim() || null;

    if (input.eventScope !== "Church-wide" && !trimmedOwner) {
      return {
        success: false,
        error: "Please assign an owner for this Event Scope.",
      };
    }

    const ownerType =
      input.eventScope === "Church"
        ? "church"
        : input.eventScope === "Cross Zone"
          ? "cross_zone"
          : input.eventScope === "Church Level"
            ? "church_level"
            : "church_wide";

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("attendance_events")
      .update({
        event_scope: input.eventScope,
        event_owner: trimmedOwner,
        owner_type: ownerType,
        owner_id: trimmedOwner,
      })
      .eq("id", input.eventId)
      .select(
        "id, title, event_date, special_event_type, event_scope, event_owner, status"
      )
      .single();

    if (error || !data) {
      return {
        success: false,
        error: error?.message ?? "Failed to update event scope.",
      };
    }

    updateTag(CACHE_TAGS.reportsAll);
    revalidatePath("/attendance");
    revalidatePath("/reports/builder");
    for (const entry of Object.values(REPORT_REGISTRY)) {
      revalidatePath(entry.href);
    }

    return {
      success: true,
      data: data as LegacyEventScopeAuditItem,
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to update event scope.",
    };
  }
}

export async function fetchPersonProfileForDrilldownAction(
  personId: string
): Promise<{
  success: boolean;
  data?: Person | null;
  error?: string;
}> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewReports(profile.role)) {
      return { success: false, error: "Access restricted." };
    }
    const supabase = await createServerSupabaseClient();
    const person = await getPersonById(supabase, personId);
    return { success: true, data: person };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to load person profile.",
    };
  }
}
