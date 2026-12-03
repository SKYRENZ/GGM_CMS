"use server";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { requireApprovedProfile } from "@/lib/auth/session";
import { canViewReports } from "@/lib/auth/permissions";
import { getReportsDashboardData } from "@/lib/supabase/reports";
import type { ReportFilters, ReportsDashboardData } from "@/types/reports";

export interface ReportActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function fetchReportsDashboardAction(
  filters: ReportFilters
): Promise<ReportActionResult<ReportsDashboardData>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewReports(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to access Reports.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const data = await getReportsDashboardData(supabase, profile, filters);
    return { success: true, data };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load ministry reports.";
    return { success: false, error: message };
  }
}
