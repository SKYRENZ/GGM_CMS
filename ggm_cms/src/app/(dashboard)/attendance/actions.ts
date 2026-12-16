"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { requireApprovedProfile } from "@/lib/auth/session";
import { getSatelliteChurchesWithZones } from "@/lib/supabase/churches";
import { recordAuditLog } from "@/lib/supabase/audit";
import { getGatherings } from "@/lib/supabase/gatherings";
import type { SatelliteChurchWithZones } from "@/types/people";
import {
  canCreateSpecialEvent,
  canManageClosedAttendanceEvent,
  canManageSpecialEventScopeAndOwner,
  canMarkAttendance,
  canReopenAttendanceEvent,
  canViewAttendance,
  canViewReports,
} from "@/lib/auth/permissions";
import {
  archiveAttendanceEvent,
  checkInByQrPayload,
  closeAttendanceEvent,
  createSpecialAttendanceEvent,
  deleteAttendanceEvent,
  ensureAttendanceEventSession,
  getAllUnifiedAttendanceSubjects,
  getArchivedAttendanceEvents,
  getAttendanceAttendeesByLevel,
  getAttendanceEventHistory,
  getAttendanceEvents,
  getAttendanceReportsData,
  getEventAttendanceRecords,
  getSpecialEvents,
  getSpecialEventsDirectory,
  markAttendanceBatchCheckIn,
  markAttendanceCheckIn,
  quickAddVisitorAndCheckIn,
  removeAttendanceCheckIn,
  reopenAttendanceEvent,
  restoreAttendanceEvent,
  searchUnifiedAttendanceSubjects,
  updateAttendanceEvent,
} from "@/lib/supabase/attendance";
import type {
  AttendanceEvent,
  AttendanceEventHistory,
  AttendanceEventType,
  AttendanceLevelBucket,
  AttendanceRecord,
  AttendanceReportData,
  CheckInMethod,
  LevelAttendeeItem,
  SpecialEventReportItem,
  SpecialEventScope,
  SpecialEventStatus,
  UnifiedAttendanceSubject,
} from "@/types/attendance";
import type { ReportFilters } from "@/types/reports";

export interface AttendanceActionResult<T = void> {
  success: boolean;
  data?: T;
  isDuplicate?: boolean;
  error?: string;
}

export async function fetchAttendanceEventsAction(): Promise<
  AttendanceActionResult<AttendanceEvent[]>
> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewAttendance(profile.role)) {
      return { success: false, error: "Access restricted." };
    }
    const supabase = await createServerSupabaseClient();
    const events = await getAttendanceEvents(supabase);
    return { success: true, data: events };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to load attendance events.",
    };
  }
}

export async function openAttendanceSessionAction(input: {
  eventType: AttendanceEventType;
  title: string;
  level?: string | null;
  gatheringType?: string | null;
  eventDate: string;
  forceCreate?: boolean;
}): Promise<AttendanceActionResult<AttendanceEvent>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canMarkAttendance(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to manage attendance.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const { event, isDuplicate } = await ensureAttendanceEventSession(supabase, {
      ...input,
      createdBy: profile.id,
      createdByName: profile.full_name || profile.username,
    });
    revalidatePath("/attendance");
    return { success: true, data: event, isDuplicate };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to open attendance session.",
    };
  }
}

export async function fetchSpecialEventsAction(): Promise<
  AttendanceActionResult<AttendanceEvent[]>
> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewAttendance(profile.role)) {
      return { success: false, error: "Access restricted." };
    }
    const supabase = await createServerSupabaseClient();
    const events = await getSpecialEvents(supabase);
    return { success: true, data: events };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to load special events.",
    };
  }
}

export async function createSpecialEventAction(input: {
  title: string;
  specialEventType: string;
  eventScope: SpecialEventScope;
  eventOwner?: string | null;
  eventDate: string;
  status?: SpecialEventStatus;
  description?: string | null;
  forceCreate?: boolean;
}): Promise<AttendanceActionResult<AttendanceEvent>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canCreateSpecialEvent(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to create Special Events.",
      };
    }
    if (!input.title.trim()) {
      return { success: false, error: "Event name is required." };
    }
    if (!input.specialEventType.trim()) {
      return { success: false, error: "Event type is required." };
    }
    if (!input.eventScope) {
      return { success: false, error: "Event scope is required." };
    }
    if (input.eventScope !== "Church-wide" && !input.eventOwner?.trim()) {
      return { success: false, error: "Event owner is required for this scope." };
    }
    if (
      !canManageSpecialEventScopeAndOwner(
        profile,
        input.eventScope,
        input.eventOwner
      )
    ) {
      return {
        success: false,
        error:
          "You can only create Special Events within your assigned ministry or Cross Zone scope.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const { event, isDuplicate } = await createSpecialAttendanceEvent(supabase, {
      title: input.title,
      specialEventType: input.specialEventType,
      eventScope: input.eventScope,
      eventOwner: input.eventOwner,
      eventDate: input.eventDate,
      status: input.status,
      description: input.description,
      createdBy: profile.id,
      createdByName: profile.full_name || profile.username,
      forceCreate: input.forceCreate,
    });
    revalidatePath("/attendance");
    revalidatePath("/reports/attendance");
    return { success: true, data: event, isDuplicate };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to create special event.",
    };
  }
}

export async function fetchEventAttendanceRecordsAction(
  eventId: string,
  options?: { scopedForReports?: boolean }
): Promise<AttendanceActionResult<AttendanceRecord[]>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewAttendance(profile.role)) {
      return { success: false, error: "Access restricted." };
    }
    const supabase = await createServerSupabaseClient();
    const records = await getEventAttendanceRecords(
      supabase,
      eventId,
      options?.scopedForReports ? profile : null
    );
    return { success: true, data: records };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to load event attendance.",
    };
  }
}

export async function fetchAttendanceSubjectDirectoryAction(): Promise<
  AttendanceActionResult<UnifiedAttendanceSubject[]>
> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewAttendance(profile.role)) {
      return { success: false, error: "Access restricted." };
    }
    const supabase = await createServerSupabaseClient();
    const subjects = await getAllUnifiedAttendanceSubjects(supabase);
    return { success: true, data: subjects };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to preload attendance directory.",
    };
  }
}

export async function searchAttendanceSubjectsAction(
  query: string,
  options: {
    includePeople?: boolean;
    includeMinisters?: boolean;
    includeMembers?: boolean;
    crossZone?: string;
    levelBucket?: string;
  } = {}
): Promise<AttendanceActionResult<UnifiedAttendanceSubject[]>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewAttendance(profile.role)) {
      return { success: false, error: "Access restricted." };
    }
    const supabase = await createServerSupabaseClient();
    const results = await searchUnifiedAttendanceSubjects(
      supabase,
      query,
      options
    );
    return { success: true, data: results };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to search people.",
    };
  }
}

export async function markAttendanceCheckInAction(input: {
  eventId: string;
  subject: UnifiedAttendanceSubject;
  method?: CheckInMethod;
  qrToken?: string | null;
}): Promise<AttendanceActionResult<AttendanceRecord>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canMarkAttendance(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to mark attendance.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const record = await markAttendanceCheckIn(supabase, {
      ...input,
      checkedInBy: profile.id,
    });
    return { success: true, data: record };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to mark attendance.",
    };
  }
}

export async function markAttendanceBatchAction(input: {
  eventId: string;
  subjects: UnifiedAttendanceSubject[];
  method?: CheckInMethod;
}): Promise<AttendanceActionResult<AttendanceRecord[]>> {
  try {
    const actionStart = performance.now();
    const profile = await requireApprovedProfile();
    if (!canMarkAttendance(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to mark attendance.",
      };
    }
    if (input.subjects.length === 0) {
      return { success: true, data: [] };
    }
    const supabase = await createServerSupabaseClient();

    const markStart = performance.now();
    const { records, perf } = await markAttendanceBatchCheckIn(supabase, {
      eventId: input.eventId,
      subjects: input.subjects,
      method: input.method ?? "manual",
      checkedInBy: profile.id,
    });
    const markDurationMs = performance.now() - markStart;

    const totalMs = performance.now() - actionStart;
    console.info(
      "[perf][attendance] markAttendanceBatchAction",
      JSON.stringify({
        eventId: input.eventId,
        requestedSubjects: input.subjects.length,
        returnedRecords: records.length,
        queryCount: perf.queryCount,
        insertDurationMs: Number(markDurationMs.toFixed(2)),
        revalidateDurationMs: 0,
        totalSupabaseMs: Number(perf.totalSupabaseMs.toFixed(2)),
        supabaseResponseTimesMs: {
          eventStatus: Number(perf.timingsMs.eventStatus.toFixed(2)),
          fetchExistingPeople: Number(
            perf.timingsMs.fetchExistingPeople.toFixed(2)
          ),
          fetchExistingProfiles: Number(
            perf.timingsMs.fetchExistingProfiles.toFixed(2)
          ),
          insertRecords: Number(perf.timingsMs.insertRecords.toFixed(2)),
        },
        totalActionMs: Number(totalMs.toFixed(2)),
      })
    );

    return { success: true, data: records };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to record batch attendance.",
    };
  }
}

export async function checkInByQrAction(input: {
  eventId: string;
  qrPayload: string;
}): Promise<
  AttendanceActionResult<{
    status: "checked_in" | "already_checked_in";
    record: AttendanceRecord;
  }>
> {
  try {
    const profile = await requireApprovedProfile();
    if (!canMarkAttendance(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to mark attendance.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const result = await checkInByQrPayload(supabase, {
      eventId: input.eventId,
      qrPayload: input.qrPayload,
      checkedInBy: profile.id,
    });
    return { success: true, data: result };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to process QR check-in.",
    };
  }
}

export interface QrBulkPersonItem {
  id: string;
  full_name: string;
  cross_zone: string | null;
  level: string;
  status: string;
  church_level_ids: string[];
}

export interface QrBulkDirectoryData {
  people: QrBulkPersonItem[];
  churches: SatelliteChurchWithZones[];
  churchLevels: Array<{ id: string; name: string; levels: string[] }>;
}

export async function fetchQrBulkDirectoryAction(): Promise<
  AttendanceActionResult<QrBulkDirectoryData>
> {
  try {
    const profile = await requireApprovedProfile();
    if (profile.role !== "admin") {
      return {
        success: false,
        error: "Only Admins can access QR Bulk Print Management.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const [peopleRes, churches, gatherings, membersRes] = await Promise.all([
      supabase
        .from("people")
        .select("id, full_name, cross_zone, level, status")
        .is("deleted_at", null)
        .order("full_name", { ascending: true }),
      getSatelliteChurchesWithZones(supabase),
      getGatherings(supabase),
      supabase.from("gathering_members").select("gathering_id, person_id"),
    ]);

    if (peopleRes.error) {
      return { success: false, error: peopleRes.error.message };
    }

    const levelsByPerson = new Map<string, string[]>();
    for (const m of membersRes.data ?? []) {
      const pid = m.person_id as string;
      const gid = m.gathering_id as string;
      const list = levelsByPerson.get(pid);
      if (list) list.push(gid);
      else levelsByPerson.set(pid, [gid]);
    }

    const people: QrBulkPersonItem[] = (peopleRes.data ?? []).map((p) => ({
      id: p.id as string,
      full_name: p.full_name as string,
      cross_zone: (p.cross_zone as string | null) ?? null,
      level: p.level as string,
      status: p.status as string,
      church_level_ids: levelsByPerson.get(p.id as string) ?? [],
    }));

    return {
      success: true,
      data: {
        people,
        churches,
        churchLevels: gatherings.map((g) => ({
          id: g.id,
          name: g.name,
          levels: g.levels,
        })),
      },
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to load QR directory.",
    };
  }
}

export async function recordQrPrintHistoryAction(input: {
  layout: string;
  count: number;
  filterSummary: string;
}): Promise<AttendanceActionResult> {
  try {
    const profile = await requireApprovedProfile();
    if (profile.role !== "admin") {
      return { success: false, error: "Admin access required." };
    }
    const supabase = await createServerSupabaseClient();
    await recordAuditLog(supabase, {
      action: "QR Bulk Print",
      performedBy: profile.id,
      performedByUsername: profile.username,
      details: {
        layout: input.layout,
        count: input.count,
        filter_summary: input.filterSummary,
      },
    });
    return { success: true };
  } catch {
    return { success: false };
  }
}

export async function quickAddVisitorAction(input: {
  eventId: string;
  fullName: string;
  level: string;
  crossZone: string | null;
}): Promise<AttendanceActionResult<{ record: AttendanceRecord; personId: string }>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canMarkAttendance(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to add visitors.",
      };
    }
    if (!input.fullName.trim()) {
      return { success: false, error: "Full Name is required." };
    }
    const supabase = await createServerSupabaseClient();
    const result = await quickAddVisitorAndCheckIn(supabase, {
      ...input,
      createdBy: profile.id,
    });
    revalidatePath("/attendance");
    revalidatePath("/cross-zones");
    revalidatePath("/gatherings");
    revalidatePath("/reports/attendance");
    return { success: true, data: result };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to quick add visitor.",
    };
  }
}

export async function removeAttendanceCheckInAction(
  recordId: string
): Promise<AttendanceActionResult> {
  try {
    const profile = await requireApprovedProfile();
    if (!canMarkAttendance(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to update attendance.",
      };
    }
    const supabase = await createServerSupabaseClient();
    await removeAttendanceCheckIn(supabase, recordId);
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to remove check-in.",
    };
  }
}

export async function finishAttendanceEventAction(
  eventId: string
): Promise<AttendanceActionResult<AttendanceEvent>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canMarkAttendance(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to finish attendance.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const updated = await closeAttendanceEvent(
      supabase,
      eventId,
      profile.id,
      profile.full_name || profile.username
    );
    revalidatePath("/attendance");
    revalidatePath("/reports/attendance");
    return { success: true, data: updated };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to finish attendance.",
    };
  }
}

export async function reopenAttendanceEventAction(
  eventId: string,
  reason?: string | null
): Promise<AttendanceActionResult<AttendanceEvent>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canReopenAttendanceEvent(profile.role)) {
      return {
        success: false,
        error: "Only Admins and Pastors can reopen closed attendance events.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const updated = await reopenAttendanceEvent(
      supabase,
      eventId,
      profile.id,
      profile.full_name || profile.username,
      reason
    );
    revalidatePath("/attendance");
    revalidatePath("/reports/attendance");
    return { success: true, data: updated };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to reopen event.",
    };
  }
}

export async function updateAttendanceEventAction(
  eventId: string,
  input: {
    title: string;
    eventType: AttendanceEventType;
    eventDate: string;
    level?: string | null;
    gatheringType?: string | null;
    eventScope?: SpecialEventScope | null;
    specialEventType?: string | null;
    eventOwner?: string | null;
    reason?: string | null;
  }
): Promise<AttendanceActionResult<AttendanceEvent>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canMarkAttendance(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to edit attendance events.",
      };
    }
    if (!input.title.trim()) {
      return { success: false, error: "Event name is required." };
    }
    const supabase = await createServerSupabaseClient();
    const updated = await updateAttendanceEvent(supabase, eventId, input, {
      id: profile.id,
      name: profile.full_name || profile.username,
    });
    revalidatePath("/attendance");
    revalidatePath("/reports/attendance");
    return { success: true, data: updated };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to update event.",
    };
  }
}

export async function archiveAttendanceEventAction(
  eventId: string,
  reason?: string | null
): Promise<AttendanceActionResult<AttendanceEvent>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canMarkAttendance(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to archive attendance events.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const { data: ev } = await supabase
      .from("attendance_events")
      .select("status")
      .eq("id", eventId)
      .single();
    if (ev?.status === "Closed" && !canManageClosedAttendanceEvent(profile.role)) {
      return {
        success: false,
        error: "Only Admins and Pastors can archive closed events.",
      };
    }
    const archived = await archiveAttendanceEvent(
      supabase,
      eventId,
      { id: profile.id, name: profile.full_name || profile.username },
      reason
    );
    revalidatePath("/attendance");
    revalidatePath("/reports/attendance");
    return { success: true, data: archived };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to archive event.",
    };
  }
}

export async function restoreAttendanceEventAction(
  eventId: string,
  reason?: string | null
): Promise<AttendanceActionResult<AttendanceEvent>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canManageClosedAttendanceEvent(profile.role)) {
      return {
        success: false,
        error: "Only Admins and Pastors can restore archived events.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const restored = await restoreAttendanceEvent(
      supabase,
      eventId,
      { id: profile.id, name: profile.full_name || profile.username },
      reason
    );
    revalidatePath("/attendance");
    revalidatePath("/reports/attendance");
    return { success: true, data: restored };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to restore event.",
    };
  }
}

export async function deleteAttendanceEventAction(
  eventId: string,
  reason?: string | null
): Promise<AttendanceActionResult> {
  try {
    const profile = await requireApprovedProfile();
    if (!canMarkAttendance(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to delete attendance events.",
      };
    }
    const supabase = await createServerSupabaseClient();
    await deleteAttendanceEvent(
      supabase,
      eventId,
      {
        id: profile.id,
        name: profile.full_name || profile.username,
        canManageClosed: canManageClosedAttendanceEvent(profile.role),
      },
      reason
    );
    revalidatePath("/attendance");
    revalidatePath("/reports/attendance");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to delete event.",
    };
  }
}

export async function fetchArchivedAttendanceEventsAction(): Promise<
  AttendanceActionResult<AttendanceEvent[]>
> {
  try {
    const profile = await requireApprovedProfile();
    if (!canManageClosedAttendanceEvent(profile.role)) {
      return {
        success: false,
        error: "Only Admins and Pastors can view archived events.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const data = await getArchivedAttendanceEvents(supabase);
    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to load archived events.",
    };
  }
}

export async function fetchAttendanceEventHistoryAction(
  eventId?: string
): Promise<AttendanceActionResult<AttendanceEventHistory[]>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewAttendance(profile.role)) {
      return { success: false, error: "Access restricted." };
    }
    const supabase = await createServerSupabaseClient();
    const data = await getAttendanceEventHistory(supabase, eventId);
    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to load event history.",
    };
  }
}

export async function fetchAttendanceReportsAction(
  filters: Pick<ReportFilters, "month" | "year">
): Promise<AttendanceActionResult<AttendanceReportData>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewReports(profile.role)) {
      return { success: false, error: "Access restricted." };
    }
    const supabase = await createServerSupabaseClient();
    const data = await getAttendanceReportsData(supabase, filters, profile);
    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to load attendance reports.",
    };
  }
}

export async function fetchAttendanceAttendeesByLevelAction(
  filters: Pick<ReportFilters, "month" | "year">,
  level: AttendanceLevelBucket
): Promise<AttendanceActionResult<LevelAttendeeItem[]>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewReports(profile.role)) {
      return { success: false, error: "Access restricted." };
    }
    const supabase = await createServerSupabaseClient();
    const data = await getAttendanceAttendeesByLevel(
      supabase,
      filters,
      level,
      profile
    );
    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to load attendees for level.",
    };
  }
}

export async function fetchSpecialEventsDirectoryAction(): Promise<
  AttendanceActionResult<{
    events: SpecialEventReportItem[];
    churches: string[];
    crossZones: string[];
  }>
> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewReports(profile.role)) {
      return { success: false, error: "Access restricted." };
    }
    const supabase = await createServerSupabaseClient();
    const data = await getSpecialEventsDirectory(supabase, profile);
    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to load special events directory.",
    };
  }
}
