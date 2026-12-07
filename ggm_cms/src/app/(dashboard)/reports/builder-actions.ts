"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { requireApprovedProfile } from "@/lib/auth/session";
import {
  getDefaultReportBuilderConfig,
  normalizeReportBuilderConfig,
  type ReportBuilderConfig,
} from "@/lib/reports/builder-config";

const REPORT_BUILDER_KEY = "report_builder_config";

export async function getReportBuilderConfig(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>
): Promise<ReportBuilderConfig> {
  const { data, error } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", REPORT_BUILDER_KEY)
    .maybeSingle();

  if (error || !data?.value) {
    return getDefaultReportBuilderConfig();
  }

  return normalizeReportBuilderConfig(data.value);
}

export async function fetchReportBuilderConfigAction(): Promise<{
  success: boolean;
  data?: ReportBuilderConfig;
  error?: string;
}> {
  try {
    await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();
    const config = await getReportBuilderConfig(supabase);
    return { success: true, data: config };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to load Report Builder configuration.",
    };
  }
}

export async function saveReportBuilderConfigAction(
  rawConfig: ReportBuilderConfig
): Promise<{
  success: boolean;
  data?: ReportBuilderConfig;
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

    const normalized = normalizeReportBuilderConfig(rawConfig);
    const supabase = await createServerSupabaseClient();

    const { error } = await supabase.from("app_settings").upsert(
      {
        key: REPORT_BUILDER_KEY,
        value: normalized,
        updated_by: profile.id,
      },
      { onConflict: "key" }
    );

    if (error) {
      return {
        success: false,
        error: `Failed to save Report Builder settings: ${error.message}`,
      };
    }

    revalidatePath("/reports/cross-zones");
    revalidatePath("/reports/gatherings");
    revalidatePath("/settings");
    return { success: true, data: normalized };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to save Report Builder settings.",
    };
  }
}
