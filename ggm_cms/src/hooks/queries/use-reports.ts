"use client";

import { fetchAttendanceReportsAction } from "@/app/(dashboard)/attendance/actions";
import {
  fetchGatheringReportsAction,
  fetchReportsDashboardAction,
} from "@/app/(dashboard)/reports/actions";
import { useIdbCachedQuery } from "@/hooks/queries/use-cached-query";
import { IDB_CACHE_KEYS } from "@/lib/offline/idb";
import { queryKeys } from "@/lib/queries/keys";
import type { AttendanceReportData } from "@/types/attendance";
import type { GatheringReportsData } from "@/types/people";
import type { ReportFilters, ReportsDashboardData } from "@/types/reports";

export function serializeReportFilters(filters: ReportFilters): string {
  return JSON.stringify(filters);
}

export function useReports(
  filters: ReportFilters,
  options: { initialData?: ReportsDashboardData; enabled?: boolean } = {}
) {
  const filterKey = serializeReportFilters(filters);
  return useIdbCachedQuery<ReportsDashboardData>({
    queryKey: queryKeys.reports.dashboard(filterKey),
    idbKey: IDB_CACHE_KEYS.reportsOverview(filterKey),
    initialData: options.initialData,
    enabled: options.enabled ?? true,
    perfName: "useReports",
    supabaseCalls: 3,
    queryFn: async () => {
      const res = await fetchReportsDashboardAction(filters);
      if (!res.success || !res.data) {
        throw new Error(res.error ?? "Failed to load reports.");
      }
      return res.data;
    },
  });
}

export function useAttendanceReports(
  year: number,
  month: number,
  options: { initialData?: AttendanceReportData; enabled?: boolean } = {}
) {
  return useIdbCachedQuery<AttendanceReportData>({
    queryKey: queryKeys.reports.attendance(year, month),
    idbKey: IDB_CACHE_KEYS.reportsAttendance(year, month),
    initialData: options.initialData,
    enabled: options.enabled ?? true,
    perfName: "useAttendanceReports",
    supabaseCalls: 2,
    queryFn: async () => {
      const res = await fetchAttendanceReportsAction({ year, month });
      if (!res.success || !res.data) {
        throw new Error(res.error ?? "Failed to load attendance reports.");
      }
      return res.data;
    },
  });
}

export function useGatheringReports(
  filters: ReportFilters,
  options: { initialData?: GatheringReportsData; enabled?: boolean } = {}
) {
  const filterKey = serializeReportFilters(filters);
  return useIdbCachedQuery<GatheringReportsData>({
    queryKey: queryKeys.reports.gatherings(filterKey),
    idbKey: IDB_CACHE_KEYS.reportsGatherings(filterKey),
    initialData: options.initialData,
    enabled: options.enabled ?? true,
    perfName: "useGatheringReports",
    supabaseCalls: 2,
    queryFn: async () => {
      const res = await fetchGatheringReportsAction(filters);
      if (!res.success || !res.data) {
        throw new Error(res.error ?? "Failed to load gathering reports.");
      }
      return res.data;
    },
  });
}
