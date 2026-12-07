"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { requireApprovedProfile } from "@/lib/auth/session";
import {
  canCreateSpecialEvent,
  canMarkAttendance,
  canViewAttendance,
  canViewReports,
} from "@/lib/auth/permissions";
import {
  createSpecialAttendanceEvent,
  ensureAttendanceEventSession,
  getAttendanceEvents,
  getAttendanceReportsData,
  getEventAttendanceRecords,
  markAttendanceCheckIn,
  quickAddVisitorAndCheckIn,
  removeAttendanceCheckIn,
  searchUnifiedAttendanceSubjects,
} from "@/lib/supabase/attendance";
import type {
  AttendanceEvent,
  AttendanceEventType,
  AttendanceRecord,
  AttendanceReportData,
  CheckInMethod,
  UnifiedAttendanceSubject,
} from "@/types/attendance";
import type { ReportFilters } from "@/types/reports";

export interface AttendanceActionResult<T = void> {
  success: boolean;
  data?: T;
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
  eventDate: string;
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
    const event = await ensureAttendanceEventSession(supabase, {
      ...input,
      createdBy: profile.id,
    });
    revalidatePath("/attendance");
    return { success: true, data: event };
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

export async function createSpecialEventAction(input: {
  title: string;
  eventDate: string;
  description?: string | null;
}): Promise<AttendanceActionResult<AttendanceEvent>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canCreateSpecialEvent(profile.role)) {
      return {
        success: false,
        error: "Only Admins and Pastors can create Special Events.",
      };
    }
    if (!input.title.trim()) {
      return { success: false, error: "Event title is required." };
    }
    const supabase = await createServerSupabaseClient();
    const created = await createSpecialAttendanceEvent(supabase, {
      title: input.title,
      eventDate: input.eventDate,
      description: input.description,
      createdBy: profile.id,
    });
    revalidatePath("/attendance");
    revalidatePath("/reports/attendance");
    return { success: true, data: created };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to create special event.",
    };
  }
}

export async function fetchEventAttendanceRecordsAction(
  eventId: string
): Promise<AttendanceActionResult<AttendanceRecord[]>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewAttendance(profile.role)) {
      return { success: false, error: "Access restricted." };
    }
    const supabase = await createServerSupabaseClient();
    const records = await getEventAttendanceRecords(supabase, eventId);
    return { success: true, data: records };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to load event attendance.",
    };
  }
}

export async function searchAttendanceSubjectsAction(
  query: string,
  options: {
    includePeople?: boolean;
    includeMinisters?: boolean;
    includeMembers?: boolean;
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
    revalidatePath("/attendance");
    revalidatePath("/reports/attendance");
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
    const records = await Promise.all(
      input.subjects.map((subject) =>
        markAttendanceCheckIn(supabase, {
          eventId: input.eventId,
          subject,
          method: input.method ?? "manual",
          checkedInBy: profile.id,
        })
      )
    );
    revalidatePath("/attendance");
    revalidatePath("/reports/attendance");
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
    revalidatePath("/attendance");
    revalidatePath("/reports/attendance");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to remove check-in.",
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
    const data = await getAttendanceReportsData(supabase, filters);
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
