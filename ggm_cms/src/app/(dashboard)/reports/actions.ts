"use server";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { requireApprovedProfile } from "@/lib/auth/session";
import { canViewReports } from "@/lib/auth/permissions";
import {
  getCrossZoneActivityMatrix,
  getFollowUpReportData,
  getReportDrilldownRows,
  getReportsChartsStage,
  getReportsDashboardData,
  getReportsSummaryStage,
} from "@/lib/supabase/reports";
import { getGatheringReportsData } from "@/lib/supabase/gatherings";
import type { GatheringReportsData } from "@/types/people";
import type {
  CrossZoneMatrixData,
  FollowUpReportData,
  ReportFilters,
  ReportPersonRow,
  ReportsChartsStageData,
  ReportsDashboardData,
  ReportsSummaryStageData,
} from "@/types/reports";

export interface ReportActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function fetchReportsSummaryAction(
  filters: ReportFilters
): Promise<ReportActionResult<ReportsSummaryStageData>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewReports(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to access Reports.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const data = await getReportsSummaryStage(supabase, profile, filters);
    return { success: true, data };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load report summary.";
    return { success: false, error: message };
  }
}

export async function fetchReportsChartsAction(
  filters: ReportFilters
): Promise<ReportActionResult<ReportsChartsStageData>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewReports(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to access Reports.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const data = await getReportsChartsStage(supabase, profile, filters);
    return { success: true, data };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load report charts.";
    return { success: false, error: message };
  }
}

export async function fetchFollowUpReportAction(
  filters: ReportFilters
): Promise<ReportActionResult<FollowUpReportData>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewReports(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to access Reports.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const data = await getFollowUpReportData(supabase, profile, filters);
    return { success: true, data };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load follow-up report.";
    return { success: false, error: message };
  }
}

export async function fetchGatheringReportsAction(
  filters: ReportFilters
): Promise<ReportActionResult<GatheringReportsData>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewReports(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to access Reports.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const data = await getGatheringReportsData(supabase, profile, filters);
    return { success: true, data };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load gathering reports.";
    return { success: false, error: message };
  }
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

export async function fetchReportDrilldownAction(
  filters: ReportFilters,
  metricKey: string
): Promise<ReportActionResult<ReportPersonRow[]>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewReports(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to access Reports.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const rows = await getReportDrilldownRows(
      supabase,
      profile,
      filters,
      metricKey
    );
    return { success: true, data: rows };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load matching records.";
    return { success: false, error: message };
  }
}

export async function fetchCrossZoneMatrixAction(
  filters: ReportFilters
): Promise<ReportActionResult<CrossZoneMatrixData>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewReports(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to access Reports.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const matrix = await getCrossZoneActivityMatrix(supabase, profile, filters);
    return { success: true, data: matrix };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load Cross Zone matrix.";
    return { success: false, error: message };
  }
}
