"use client";

import {
  fetchAttendanceEventsAction,
  fetchEventAttendanceRecordsAction,
} from "@/app/(dashboard)/attendance/actions";
import { useIdbCachedQuery } from "@/hooks/queries/use-cached-query";
import { IDB_CACHE_KEYS } from "@/lib/offline/idb";
import { queryKeys } from "@/lib/queries/keys";
import type { AttendanceEvent, AttendanceRecord } from "@/types/attendance";

export function useAttendanceEventsQuery(
  options: { initialData?: AttendanceEvent[]; enabled?: boolean } = {}
) {
  return useIdbCachedQuery<AttendanceEvent[]>({
    queryKey: queryKeys.attendance.events(),
    idbKey: IDB_CACHE_KEYS.attendanceEvents,
    initialData: options.initialData,
    enabled: options.enabled ?? true,
    perfName: "useAttendanceEvents",
    supabaseCalls: 1,
    queryFn: async () => {
      const res = await fetchAttendanceEventsAction();
      if (!res.success || !res.data) {
        throw new Error(res.error ?? "Failed to load attendance events.");
      }
      return res.data;
    },
  });
}

export function useAttendanceRecordsQuery(
  eventId: string | null,
  options: { initialData?: AttendanceRecord[]; enabled?: boolean } = {}
) {
  return useIdbCachedQuery<AttendanceRecord[]>({
    queryKey: queryKeys.attendance.records(eventId ?? "none"),
    idbKey: IDB_CACHE_KEYS.attendanceRecords(eventId ?? "none"),
    initialData: options.initialData,
    enabled: (options.enabled ?? true) && Boolean(eventId),
    perfName: "useAttendanceRecords",
    supabaseCalls: 1,
    queryFn: async () => {
      if (!eventId) return [];
      const res = await fetchEventAttendanceRecordsAction(eventId);
      if (!res.success || !res.data) {
        throw new Error(res.error ?? "Failed to load attendance records.");
      }
      return res.data;
    },
  });
}
