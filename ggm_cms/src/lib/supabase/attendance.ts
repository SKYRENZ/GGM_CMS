import { cacheLife, cacheTag } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseAttendanceQrPayload } from "@/lib/attendance/qr";
import { getReportScope } from "@/lib/auth/permissions";
import { CACHE_TAGS } from "@/lib/cache/tags";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSatelliteChurchesWithZones } from "@/lib/supabase/churches";
import type { UserProfile } from "@/types/auth";
import {
  ATTENDANCE_GATHERING_LEVELS,
  personalLevelToAttendanceBucket,
  type AttendanceEvent,
  type AttendanceEventHistory,
  type AttendanceEventHistoryAction,
  type AttendanceEventType,
  type AttendanceLevelBucket,
  type AttendanceRecord,
  type AttendanceReportData,
  type CheckInMethod,
  type FinishedAttendanceEventItem,
  type GatheringAttendanceGroup,
  type LevelAttendeeItem,
  type SpecialEventReportItem,
  type SpecialEventScope,
  type SpecialEventStatus,
  type UnifiedAttendanceSubject,
} from "@/types/attendance";
import type { ReportFilters } from "@/types/reports";

const EVENT_COLUMNS =
  "id, event_type, title, level, gathering_type, event_scope, special_event_type, event_owner, event_date, description, status, closed_at, closed_by, is_archived, archived_at, archived_by, is_active, created_by, created_at, updated_at";

const RECORD_COLUMNS =
  "id, event_id, person_id, profile_id, person_name, level, cross_zone, engagement_stage, check_in_method, qr_token, checked_in_by, checked_in_at";

export interface AttendanceBatchPerfMetrics {
  queryCount: number;
  totalSupabaseMs: number;
  timingsMs: {
    eventStatus: number;
    fetchExistingPeople: number;
    fetchExistingProfiles: number;
    insertRecords: number;
  };
}

export async function getAttendanceEvents(
  supabase: SupabaseClient,
  options: { includeArchived?: boolean } = {}
): Promise<AttendanceEvent[]> {
  let query = supabase
    .from("attendance_events")
    .select(EVENT_COLUMNS)
    .eq("is_active", true);

  if (!options.includeArchived) {
    query = query.eq("is_archived", false);
  }

  const { data, error } = await query
    .order("event_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(100);

  if (error || !data) {
    return [];
  }
  return data as AttendanceEvent[];
}

export async function getSpecialEvents(
  supabase: SupabaseClient
): Promise<AttendanceEvent[]> {
  const { data, error } = await supabase
    .from("attendance_events")
    .select(EVENT_COLUMNS)
    .eq("is_active", true)
    .eq("event_type", "special_event")
    .order("event_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1000);

  if (error || !data) {
    return [];
  }
  return data as AttendanceEvent[];
}

export async function getArchivedAttendanceEvents(
  supabase: SupabaseClient
): Promise<AttendanceEvent[]> {
  const { data, error } = await supabase
    .from("attendance_events")
    .select(EVENT_COLUMNS)
    .eq("is_active", true)
    .eq("is_archived", true)
    .order("event_date", { ascending: false })
    .order("archived_at", { ascending: false })
    .limit(100);

  if (error || !data) {
    return [];
  }
  return data as AttendanceEvent[];
}

export async function recordAttendanceEventHistory(
  supabase: SupabaseClient,
  input: {
    eventId?: string | null;
    eventTitle: string;
    action: AttendanceEventHistoryAction;
    performedBy: string;
    performedByName: string;
    reason?: string | null;
    details?: Record<string, unknown> | null;
  }
): Promise<void> {
  await supabase.from("attendance_event_history").insert({
    event_id: input.eventId ?? null,
    event_title: input.eventTitle,
    action: input.action,
    performed_by: input.performedBy,
    performed_by_name: input.performedByName,
    reason: input.reason?.trim() || null,
    details: input.details ?? null,
  });
}

export async function getAttendanceEventHistory(
  supabase: SupabaseClient,
  eventId?: string
): Promise<AttendanceEventHistory[]> {
  let query = supabase
    .from("attendance_event_history")
    .select(
      "id, event_id, event_title, action, performed_by, performed_by_name, reason, details, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (eventId) {
    query = query.eq("event_id", eventId);
  }

  const { data, error } = await query;
  if (error || !data) {
    return [];
  }
  return data as AttendanceEventHistory[];
}

export async function findDuplicateAttendanceEvent(
  supabase: SupabaseClient,
  input: {
    eventType: AttendanceEventType;
    eventDate: string;
    level?: string | null;
    gatheringType?: string | null;
    title?: string | null;
    eventScope?: SpecialEventScope | null;
    eventOwner?: string | null;
  }
): Promise<AttendanceEvent | null> {
  let query = supabase
    .from("attendance_events")
    .select(EVENT_COLUMNS)
    .eq("event_type", input.eventType)
    .eq("event_date", input.eventDate)
    .eq("is_active", true)
    .eq("is_archived", false);

  if (input.eventType === "special_event") {
    if (input.title?.trim()) {
      query = query.ilike("title", input.title.trim());
    }
    if (input.eventScope) {
      query = query.eq("event_scope", input.eventScope);
    }
    if (input.eventOwner?.trim()) {
      query = query.eq("event_owner", input.eventOwner.trim());
    }
  } else {
    if (input.level) {
      query = query.eq("level", input.level);
    } else {
      query = query.is("level", null);
    }

    if (input.gatheringType) {
      query = query.eq("gathering_type", input.gatheringType);
    } else {
      query = query.is("gathering_type", null);
    }
  }

  const { data } = await query.limit(1).maybeSingle();
  return (data as AttendanceEvent | null) ?? null;
}

export async function ensureAttendanceEventSession(
  supabase: SupabaseClient,
  input: {
    eventType: AttendanceEventType;
    title: string;
    level?: string | null;
    gatheringType?: string | null;
    eventDate: string;
    createdBy: string;
    createdByName?: string;
    forceCreate?: boolean;
  }
): Promise<{ event: AttendanceEvent; isDuplicate: boolean }> {
  if (!input.forceCreate) {
    const existing = await findDuplicateAttendanceEvent(supabase, {
      eventType: input.eventType,
      eventDate: input.eventDate,
      level: input.level ?? null,
      gatheringType: input.gatheringType ?? null,
    });
    if (existing) {
      return { event: existing, isDuplicate: true };
    }
  }

  const { data: created, error } = await supabase
    .from("attendance_events")
    .insert({
      event_type: input.eventType,
      title: input.title.trim(),
      level: input.level ?? null,
      gathering_type: input.gatheringType ?? null,
      event_date: input.eventDate,
      status: "Open",
      is_archived: false,
      is_active: true,
      created_by: input.createdBy,
    })
    .select(EVENT_COLUMNS)
    .single();

  if (error || !created) {
    throw new Error(
      `Failed to open attendance session: ${error?.message ?? "Unknown error"}`
    );
  }

  const event = created as AttendanceEvent;
  await recordAttendanceEventHistory(supabase, {
    eventId: event.id,
    eventTitle: event.title,
    action: "Created",
    performedBy: input.createdBy,
    performedByName: input.createdByName ?? "User",
    details: {
      event_type: event.event_type,
      level: event.level,
      gathering_type: event.gathering_type,
      event_date: event.event_date,
    },
  });

  return { event, isDuplicate: false };
}

export async function updateAttendanceEvent(
  supabase: SupabaseClient,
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
  },
  actor: { id: string; name: string }
): Promise<AttendanceEvent> {
  const { data: existing, error: fetchErr } = await supabase
    .from("attendance_events")
    .select(EVENT_COLUMNS)
    .eq("id", eventId)
    .single();

  if (fetchErr || !existing) {
    throw new Error("Attendance event not found.");
  }

  const prev = existing as AttendanceEvent;
  if (prev.status === "Closed") {
    throw new Error(
      "Closed events cannot be edited. Reopen the event first."
    );
  }

  const { data: updated, error } = await supabase
    .from("attendance_events")
    .update({
      title: input.title.trim(),
      event_type: input.eventType,
      event_date: input.eventDate,
      level: input.level ?? null,
      gathering_type: input.gatheringType ?? null,
      event_scope:
        input.eventType === "special_event" ? (input.eventScope ?? null) : null,
      special_event_type:
        input.eventType === "special_event"
          ? (input.specialEventType?.trim() || null)
          : null,
      event_owner:
        input.eventType === "special_event"
          ? (input.eventOwner?.trim() || null)
          : null,
    })
    .eq("id", eventId)
    .select(EVENT_COLUMNS)
    .single();

  if (error || !updated) {
    throw new Error(
      `Failed to update attendance event: ${error?.message ?? "Unknown error"}`
    );
  }

  await recordAttendanceEventHistory(supabase, {
    eventId: updated.id,
    eventTitle: updated.title,
    action: "Edited",
    performedBy: actor.id,
    performedByName: actor.name,
    reason: input.reason ?? null,
    details: {
      from: {
        title: prev.title,
        event_type: prev.event_type,
        event_date: prev.event_date,
        level: prev.level,
        gathering_type: prev.gathering_type,
      },
      to: {
        title: updated.title,
        event_type: updated.event_type,
        event_date: updated.event_date,
        level: updated.level,
        gathering_type: updated.gathering_type,
      },
    },
  });

  return updated as AttendanceEvent;
}

export async function closeAttendanceEvent(
  supabase: SupabaseClient,
  eventId: string,
  closedBy: string,
  closedByName = "User",
  reason?: string | null
): Promise<AttendanceEvent> {
  const { data, error } = await supabase
    .from("attendance_events")
    .update({
      status: "Closed",
      closed_at: new Date().toISOString(),
      closed_by: closedBy,
    })
    .eq("id", eventId)
    .select(EVENT_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(
      `Failed to close attendance event: ${error?.message ?? "Unknown error"}`
    );
  }

  const ev = data as AttendanceEvent;
  await recordAttendanceEventHistory(supabase, {
    eventId: ev.id,
    eventTitle: ev.title,
    action: "Closed",
    performedBy: closedBy,
    performedByName: closedByName,
    reason: reason ?? null,
  });

  return ev;
}

export async function reopenAttendanceEvent(
  supabase: SupabaseClient,
  eventId: string,
  reopenedBy?: string,
  reopenedByName = "User",
  reason?: string | null
): Promise<AttendanceEvent> {
  const { data, error } = await supabase
    .from("attendance_events")
    .update({
      status: "Open",
      closed_at: null,
      closed_by: null,
    })
    .eq("id", eventId)
    .select(EVENT_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(
      `Failed to reopen attendance event: ${error?.message ?? "Unknown error"}`
    );
  }

  const ev = data as AttendanceEvent;
  if (reopenedBy) {
    await recordAttendanceEventHistory(supabase, {
      eventId: ev.id,
      eventTitle: ev.title,
      action: "Reopened",
      performedBy: reopenedBy,
      performedByName: reopenedByName,
      reason: reason ?? null,
    });
  }

  return ev;
}

export async function archiveAttendanceEvent(
  supabase: SupabaseClient,
  eventId: string,
  actor: { id: string; name: string },
  reason?: string | null
): Promise<AttendanceEvent> {
  const { data, error } = await supabase
    .from("attendance_events")
    .update({
      is_archived: true,
      archived_at: new Date().toISOString(),
      archived_by: actor.id,
    })
    .eq("id", eventId)
    .select(EVENT_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(
      `Failed to archive attendance event: ${error?.message ?? "Unknown error"}`
    );
  }

  const ev = data as AttendanceEvent;
  await recordAttendanceEventHistory(supabase, {
    eventId: ev.id,
    eventTitle: ev.title,
    action: "Archived",
    performedBy: actor.id,
    performedByName: actor.name,
    reason: reason ?? null,
  });

  return ev;
}

export async function restoreAttendanceEvent(
  supabase: SupabaseClient,
  eventId: string,
  actor: { id: string; name: string },
  reason?: string | null
): Promise<AttendanceEvent> {
  const { data, error } = await supabase
    .from("attendance_events")
    .update({
      is_archived: false,
      archived_at: null,
      archived_by: null,
    })
    .eq("id", eventId)
    .select(EVENT_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(
      `Failed to restore attendance event: ${error?.message ?? "Unknown error"}`
    );
  }

  const ev = data as AttendanceEvent;
  await recordAttendanceEventHistory(supabase, {
    eventId: ev.id,
    eventTitle: ev.title,
    action: "Restored",
    performedBy: actor.id,
    performedByName: actor.name,
    reason: reason ?? null,
  });

  return ev;
}

export async function deleteAttendanceEvent(
  supabase: SupabaseClient,
  eventId: string,
  actor: { id: string; name: string; canManageClosed: boolean },
  reason?: string | null
): Promise<void> {
  const { data: existing, error: fetchErr } = await supabase
    .from("attendance_events")
    .select(EVENT_COLUMNS)
    .eq("id", eventId)
    .single();

  if (fetchErr || !existing) {
    throw new Error("Attendance event not found.");
  }

  const ev = existing as AttendanceEvent;
  if (ev.status === "Closed" && !actor.canManageClosed) {
    throw new Error(
      "Only Admins and Pastors can delete closed attendance events."
    );
  }

  const { count } = await supabase
    .from("attendance_records")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId);

  const recordCount = count ?? 0;
  if (ev.status === "Closed" && recordCount > 0) {
    throw new Error(
      "Closed events with attendance records cannot be deleted. Archive the event instead."
    );
  }

  await recordAttendanceEventHistory(supabase, {
    eventId: null,
    eventTitle: ev.title,
    action: "Deleted",
    performedBy: actor.id,
    performedByName: actor.name,
    reason: reason ?? null,
    details: {
      deleted_event_id: ev.id,
      event_type: ev.event_type,
      event_date: ev.event_date,
      record_count: recordCount,
    },
  });

  const { error } = await supabase
    .from("attendance_events")
    .delete()
    .eq("id", eventId);

  if (error) {
    throw new Error(`Failed to delete attendance event: ${error.message}`);
  }
}

function resolveSpecialEventOwnership(
  eventScope: SpecialEventScope,
  eventOwner: string | null
): {
  ownerType: "church_wide" | "church" | "cross_zone" | "church_level";
  ownerId: string | null;
} {
  switch (eventScope) {
    case "Church-wide":
      return {
        ownerType: "church_wide",
        ownerId: eventOwner || "All Churches",
      };
    case "Church":
      return { ownerType: "church", ownerId: eventOwner };
    case "Cross Zone":
      return { ownerType: "cross_zone", ownerId: eventOwner };
    case "Church Level":
      return { ownerType: "church_level", ownerId: eventOwner };
  }
}

export async function createSpecialAttendanceEvent(
  supabase: SupabaseClient,
  input: {
    title: string;
    specialEventType: string;
    eventScope: SpecialEventScope;
    eventOwner?: string | null;
    eventDate: string;
    status?: SpecialEventStatus;
    description?: string | null;
    createdBy: string;
    createdByName?: string;
    forceCreate?: boolean;
  }
): Promise<{ event: AttendanceEvent; isDuplicate: boolean }> {
  const trimmedTitle = input.title.trim();
  const trimmedType = input.specialEventType.trim();
  const trimmedOwner = input.eventOwner?.trim() || null;
  const targetStatus: SpecialEventStatus = input.status ?? "Open";
  const { ownerType, ownerId } = resolveSpecialEventOwnership(
    input.eventScope,
    trimmedOwner
  );

  if (!input.forceCreate) {
    const existing = await findDuplicateAttendanceEvent(supabase, {
      eventType: "special_event",
      eventDate: input.eventDate,
      title: trimmedTitle,
      eventScope: input.eventScope,
      eventOwner: trimmedOwner,
    });
    if (existing) {
      return { event: existing, isDuplicate: true };
    }
  }

  const nowIso = new Date().toISOString();
  const isArchived = targetStatus === "Archived";
  const dbStatus = targetStatus === "Open" ? "Open" : "Closed";

  const basePayload = {
    event_type: "special_event" as const,
    title: trimmedTitle,
    level: null,
    event_scope: input.eventScope,
    special_event_type: trimmedType || null,
    event_owner: trimmedOwner,
    event_date: input.eventDate,
    description: input.description?.trim() || null,
    status: dbStatus,
    closed_at: dbStatus === "Closed" ? nowIso : null,
    closed_by: dbStatus === "Closed" ? input.createdBy : null,
    is_archived: isArchived,
    archived_at: isArchived ? nowIso : null,
    archived_by: isArchived ? input.createdBy : null,
    is_active: true,
    created_by: input.createdBy,
  };

  let { data, error } = await supabase
    .from("attendance_events")
    .insert({
      ...basePayload,
      owner_type: ownerType,
      owner_id: ownerId,
    })
    .select(EVENT_COLUMNS)
    .single();

  if (
    error &&
    (error.message.includes("owner_type") || error.message.includes("owner_id"))
  ) {
    const retry = await supabase
      .from("attendance_events")
      .insert(basePayload)
      .select(EVENT_COLUMNS)
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) {
    throw new Error(
      `Failed to create special event: ${error?.message ?? "Unknown error"}`
    );
  }

  const event = data as AttendanceEvent;
  await recordAttendanceEventHistory(supabase, {
    eventId: event.id,
    eventTitle: event.title,
    action: "Created",
    performedBy: input.createdBy,
    performedByName: input.createdByName ?? "User",
    details: {
      event_type: event.event_type,
      special_event_type: event.special_event_type,
      event_scope: event.event_scope,
      event_owner: event.event_owner,
      owner_type: ownerType,
      owner_id: ownerId,
      event_date: event.event_date,
      status: targetStatus,
    },
  });

  return { event, isDuplicate: false };
}

export async function getEventAttendanceRecords(
  supabase: SupabaseClient,
  eventId: string,
  profile?: UserProfile | null
): Promise<AttendanceRecord[]> {
  const [recordsRes, zoneScope] = await Promise.all([
    supabase
      .from("attendance_records")
      .select(RECORD_COLUMNS)
      .eq("event_id", eventId)
      .order("checked_in_at", { ascending: false }),
    profile
      ? resolveAttendanceReportZones(supabase, profile)
      : Promise.resolve({ allowedZones: null as Set<string> | null }),
  ]);

  if (recordsRes.error || !recordsRes.data) {
    return [];
  }

  let records = recordsRes.data as AttendanceRecord[];
  if (zoneScope.allowedZones) {
    const allowedZones = zoneScope.allowedZones;
    records = records.filter(
      (r) => Boolean(r.cross_zone) && allowedZones.has(r.cross_zone as string)
    );
  }
  const profileIds = Array.from(
    new Set(
      records.map((r) => r.profile_id).filter((id): id is string => Boolean(id))
    )
  );
  if (profileIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, personal_level")
      .in("id", profileIds);
    if (profiles) {
      const personalLevelById = new Map<string, string | null>();
      for (const p of profiles as Array<{
        id: string;
        personal_level: string | null;
      }>) {
        personalLevelById.set(p.id, p.personal_level);
      }
      for (const r of records) {
        if (r.profile_id && personalLevelById.has(r.profile_id)) {
          r.level = personalLevelById.get(r.profile_id) ?? null;
        }
      }
    }
  }

  return records;
}

export async function searchUnifiedAttendanceSubjects(
  supabase: SupabaseClient,
  rawQuery: string,
  options: {
    includePeople?: boolean;
    includeMinisters?: boolean;
    includeMembers?: boolean;
    crossZone?: string;
    levelBucket?: string;
  } = {}
): Promise<UnifiedAttendanceSubject[]> {
  const q = rawQuery.trim();
  const includePeople = options.includePeople ?? true;
  const includeMinisters = options.includeMinisters ?? true;
  const includeMembers = options.includeMembers ?? true;
  const crossZone =
    options.crossZone && options.crossZone !== "all"
      ? options.crossZone
      : undefined;
  const levelBucket =
    options.levelBucket && options.levelBucket !== "all"
      ? options.levelBucket
      : undefined;
  const levelValues =
    levelBucket === "Adult & Young Adult"
      ? ["Adult", "Young Adult", "Adult & Young Adult"]
      : levelBucket
        ? [levelBucket]
        : undefined;

  if (!includePeople && !includeMinisters && !includeMembers) {
    return [];
  }

  const fetchPeople = async () => {
    if (!includePeople && !includeMembers) return [];
    let peopleQuery = supabase
      .from("people")
      .select("id, full_name, level, cross_zone, engagement_stage, status")
      .is("deleted_at", null)
      .order("full_name", { ascending: true })
      .limit(25);
    if (!includePeople && includeMembers) {
      peopleQuery = peopleQuery.eq("status", "Member");
    }
    if (crossZone) {
      peopleQuery = peopleQuery.eq("cross_zone", crossZone);
    }
    if (levelValues) {
      peopleQuery = peopleQuery.in("level", levelValues);
    }
    if (q) {
      peopleQuery = peopleQuery.ilike("full_name", `%${q}%`);
    }
    const res = await peopleQuery;
    return (res.data as Array<Record<string, unknown>> | null) ?? [];
  };

  const fetchProfiles = async () => {
    if (!includeMinisters && !includeMembers) return [];
    let profilesQuery = supabase
      .from("profiles")
      .select(
        "id, full_name, username, personal_level, assigned_cross_zone, role"
      )
      .eq("approval_status", "approved")
      .eq("status", "Active")
      .order("full_name", { ascending: true, nullsFirst: false })
      .limit(20);
    if (includeMinisters && !includeMembers) {
      profilesQuery = profilesQuery.neq("role", "member");
    } else if (!includeMinisters && includeMembers) {
      profilesQuery = profilesQuery.eq("role", "member");
    }
    if (crossZone) {
      profilesQuery = profilesQuery.eq("assigned_cross_zone", crossZone);
    }
    if (levelValues) {
      profilesQuery = profilesQuery.in("personal_level", levelValues);
    }
    if (q) {
      profilesQuery = profilesQuery.or(
        `full_name.ilike.%${q}%,username.ilike.%${q}%`
      );
    }
    const res = await profilesQuery;
    return (res.data as Array<Record<string, unknown>> | null) ?? [];
  };

  const [peopleRows, profileRows] = await Promise.all([
    fetchPeople(),
    fetchProfiles(),
  ]);

  const results: UnifiedAttendanceSubject[] = [];

  for (const p of peopleRows) {
    results.push({
      subject_key: `person:${p.id as string}`,
      person_id: p.id as string,
      profile_id: null,
      name: p.full_name as string,
      level: (p.level as string | null) ?? null,
      cross_zone: (p.cross_zone as string | null) ?? null,
      engagement_stage: (p.engagement_stage as string | null) ?? null,
      source: "person",
    });
  }

  for (const pr of profileRows) {
    const displayName =
      (pr.full_name as string | null)?.trim() ||
      (pr.username as string) ||
      "Minister";
    results.push({
      subject_key: `minister:${pr.id as string}`,
      person_id: null,
      profile_id: pr.id as string,
      name: displayName,
      level: (pr.personal_level as string | null) ?? null,
      cross_zone: (pr.assigned_cross_zone as string | null) ?? null,
      engagement_stage: "Minister",
      source: "minister",
    });
  }

  return results.sort((a, b) => a.name.localeCompare(b.name));
}

export async function getAllUnifiedAttendanceSubjects(
  supabase: SupabaseClient
): Promise<UnifiedAttendanceSubject[]> {
  const [peopleRes, profilesRes] = await Promise.all([
    supabase
      .from("people")
      .select("id, full_name, level, cross_zone, engagement_stage, status")
      .is("deleted_at", null)
      .order("full_name", { ascending: true }),
    supabase
      .from("profiles")
      .select("id, full_name, username, personal_level, assigned_cross_zone, role")
      .eq("approval_status", "approved")
      .eq("status", "Active")
      .order("full_name", { ascending: true, nullsFirst: false }),
  ]);

  const results: UnifiedAttendanceSubject[] = [];

  for (const p of (peopleRes.data as Array<Record<string, unknown>> | null) ?? []) {
    results.push({
      subject_key: `person:${p.id as string}`,
      person_id: p.id as string,
      profile_id: null,
      name: p.full_name as string,
      level: (p.level as string | null) ?? null,
      cross_zone: (p.cross_zone as string | null) ?? null,
      engagement_stage: (p.engagement_stage as string | null) ?? null,
      person_status: (p.status as string | null) ?? null,
      role: null,
      source: "person",
    });
  }

  for (const pr of (profilesRes.data as Array<Record<string, unknown>> | null) ?? []) {
    const displayName =
      (pr.full_name as string | null)?.trim() ||
      (pr.username as string) ||
      "Minister";
    results.push({
      subject_key: `minister:${pr.id as string}`,
      person_id: null,
      profile_id: pr.id as string,
      name: displayName,
      level: (pr.personal_level as string | null) ?? null,
      cross_zone: (pr.assigned_cross_zone as string | null) ?? null,
      engagement_stage: "Minister",
      person_status: null,
      role: (pr.role as string | null) ?? null,
      source: "minister",
    });
  }

  return results;
}

export async function markAttendanceCheckIn(
  supabase: SupabaseClient,
  input: {
    eventId: string;
    subject: UnifiedAttendanceSubject;
    method?: CheckInMethod;
    qrToken?: string | null;
    checkedInBy: string;
  }
): Promise<AttendanceRecord> {
  const { data: eventRow } = await supabase
    .from("attendance_events")
    .select("status")
    .eq("id", input.eventId)
    .single();

  if (eventRow?.status === "Closed") {
    throw new Error(
      "This attendance event is closed. Only an Admin or Pastor can reopen it."
    );
  }

  // Check if already checked in to avoid duplicate error
  let existingQuery = supabase
    .from("attendance_records")
    .select(RECORD_COLUMNS)
    .eq("event_id", input.eventId);

  if (input.subject.person_id) {
    existingQuery = existingQuery.eq("person_id", input.subject.person_id);
  } else if (input.subject.profile_id) {
    existingQuery = existingQuery.eq("profile_id", input.subject.profile_id);
  }

  const { data: existing } = await existingQuery.maybeSingle();
  if (existing) {
    return existing as AttendanceRecord;
  }

  const { data, error } = await supabase
    .from("attendance_records")
    .insert({
      event_id: input.eventId,
      person_id: input.subject.person_id,
      profile_id: input.subject.profile_id,
      person_name: input.subject.name,
      level: input.subject.level,
      cross_zone: input.subject.cross_zone,
      engagement_stage: input.subject.engagement_stage,
      check_in_method: input.method ?? "manual",
      qr_token: input.qrToken ?? null,
      checked_in_by: input.checkedInBy,
    })
    .select(RECORD_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(
      `Failed to mark attendance: ${error?.message ?? "Unknown error"}`
    );
  }

  return data as AttendanceRecord;
}

export async function markAttendanceBatchCheckIn(
  supabase: SupabaseClient,
  input: {
    eventId: string;
    subjects: UnifiedAttendanceSubject[];
    method?: CheckInMethod;
    checkedInBy: string;
  }
): Promise<{ records: AttendanceRecord[]; perf: AttendanceBatchPerfMetrics }> {
  const perf: AttendanceBatchPerfMetrics = {
    queryCount: 0,
    totalSupabaseMs: 0,
    timingsMs: {
      eventStatus: 0,
      fetchExistingPeople: 0,
      fetchExistingProfiles: 0,
      insertRecords: 0,
    },
  };

  async function timed<T>(
    key: keyof AttendanceBatchPerfMetrics["timingsMs"],
    fn: () => PromiseLike<T>
  ): Promise<T> {
    const start = performance.now();
    try {
      return await fn();
    } finally {
      const duration = performance.now() - start;
      perf.queryCount += 1;
      perf.totalSupabaseMs += duration;
      perf.timingsMs[key] += duration;
    }
  }

  const uniqueSubjects = new Map<string, UnifiedAttendanceSubject>();
  for (const subject of input.subjects) {
    uniqueSubjects.set(subject.subject_key, subject);
  }
  const subjects = Array.from(uniqueSubjects.values());

  const personSubjects = subjects.filter(
    (s): s is UnifiedAttendanceSubject & { person_id: string } =>
      Boolean(s.person_id)
  );
  const profileSubjects = subjects.filter(
    (s): s is UnifiedAttendanceSubject & { profile_id: string } =>
      Boolean(s.profile_id)
  );

  const personIds = Array.from(new Set(personSubjects.map((s) => s.person_id)));
  const profileIds = Array.from(
    new Set(profileSubjects.map((s) => s.profile_id))
  );

  // Round-trip 1: validate event status and fetch any already-checked-in records in parallel.
  // We pre-check instead of using ON CONFLICT upsert because attendance_records uses partial
  // unique indexes (WHERE person_id IS NOT NULL / WHERE profile_id IS NOT NULL).
  const [eventRes, existingPeopleRes, existingProfilesRes] = await Promise.all([
    timed("eventStatus", () =>
      supabase
        .from("attendance_events")
        .select("status")
        .eq("id", input.eventId)
        .single()
    ),
    personIds.length > 0
      ? timed("fetchExistingPeople", () =>
          supabase
            .from("attendance_records")
            .select(RECORD_COLUMNS)
            .eq("event_id", input.eventId)
            .in("person_id", personIds)
        )
      : Promise.resolve({ data: [] as AttendanceRecord[], error: null }),
    profileIds.length > 0
      ? timed("fetchExistingProfiles", () =>
          supabase
            .from("attendance_records")
            .select(RECORD_COLUMNS)
            .eq("event_id", input.eventId)
            .in("profile_id", profileIds)
        )
      : Promise.resolve({ data: [] as AttendanceRecord[], error: null }),
  ]);

  if ((eventRes.data as { status?: string } | null)?.status === "Closed") {
    throw new Error(
      "This attendance event is closed. Only an Admin or Pastor can reopen it."
    );
  }
  if (existingPeopleRes.error) {
    throw new Error(
      `Failed to check existing attendance records (people): ${existingPeopleRes.error.message}`
    );
  }
  if (existingProfilesRes.error) {
    throw new Error(
      `Failed to check existing attendance records (profiles): ${existingProfilesRes.error.message}`
    );
  }

  const existingPeople = (existingPeopleRes.data ?? []) as AttendanceRecord[];
  const existingProfiles = (existingProfilesRes.data ?? []) as AttendanceRecord[];
  const existingPersonIds = new Set(
    existingPeople.map((r) => r.person_id).filter(Boolean) as string[]
  );
  const existingProfileIds = new Set(
    existingProfiles.map((r) => r.profile_id).filter(Boolean) as string[]
  );

  const method = input.method ?? "manual";
  const rowsToInsert = [
    ...personSubjects
      .filter((s) => !existingPersonIds.has(s.person_id))
      .map((subject) => ({
        event_id: input.eventId,
        person_id: subject.person_id,
        profile_id: null,
        person_name: subject.name,
        level: subject.level,
        cross_zone: subject.cross_zone,
        engagement_stage: subject.engagement_stage,
        check_in_method: method,
        qr_token: null,
        checked_in_by: input.checkedInBy,
      })),
    ...profileSubjects
      .filter((s) => !existingProfileIds.has(s.profile_id))
      .map((subject) => ({
        event_id: input.eventId,
        person_id: null,
        profile_id: subject.profile_id,
        person_name: subject.name,
        level: subject.level,
        cross_zone: subject.cross_zone,
        engagement_stage: subject.engagement_stage,
        check_in_method: method,
        qr_token: null,
        checked_in_by: input.checkedInBy,
      })),
  ];

  // Round-trip 2: single combined batch insert returning inserted rows directly.
  let insertedRecords: AttendanceRecord[] = [];
  if (rowsToInsert.length > 0) {
    const { data, error } = await timed("insertRecords", () =>
      supabase
        .from("attendance_records")
        .insert(rowsToInsert)
        .select(RECORD_COLUMNS)
    );

    if (error) {
      // Handle rare concurrent check-in race by re-reading and inserting only remaining rows.
      if (error.code === "23505") {
        const [retryPeopleRes, retryProfilesRes] = await Promise.all([
          personIds.length > 0
            ? timed("fetchExistingPeople", () =>
                supabase
                  .from("attendance_records")
                  .select(RECORD_COLUMNS)
                  .eq("event_id", input.eventId)
                  .in("person_id", personIds)
              )
            : Promise.resolve({ data: [] as AttendanceRecord[], error: null }),
          profileIds.length > 0
            ? timed("fetchExistingProfiles", () =>
                supabase
                  .from("attendance_records")
                  .select(RECORD_COLUMNS)
                  .eq("event_id", input.eventId)
                  .in("profile_id", profileIds)
              )
            : Promise.resolve({ data: [] as AttendanceRecord[], error: null }),
        ]);

        const latestPeople = (retryPeopleRes.data ?? []) as AttendanceRecord[];
        const latestProfiles = (retryProfilesRes.data ?? []) as AttendanceRecord[];
        existingPeople.splice(0, existingPeople.length, ...latestPeople);
        existingProfiles.splice(0, existingProfiles.length, ...latestProfiles);

        const latestPersonIds = new Set(
          latestPeople.map((r) => r.person_id).filter(Boolean) as string[]
        );
        const latestProfileIds = new Set(
          latestProfiles.map((r) => r.profile_id).filter(Boolean) as string[]
        );

        const remainingRows = rowsToInsert.filter((row) =>
          row.person_id
            ? !latestPersonIds.has(row.person_id)
            : row.profile_id
              ? !latestProfileIds.has(row.profile_id)
              : false
        );

        if (remainingRows.length > 0) {
          const { data: retryInserted, error: retryError } = await timed(
            "insertRecords",
            () =>
              supabase
                .from("attendance_records")
                .insert(remainingRows)
                .select(RECORD_COLUMNS)
          );
          if (retryError) {
            throw new Error(
              `Failed to mark batch attendance: ${retryError.message}`
            );
          }
          insertedRecords = (retryInserted ?? []) as AttendanceRecord[];
        }
      } else {
        throw new Error(`Failed to mark batch attendance: ${error.message}`);
      }
    } else {
      insertedRecords = (data ?? []) as AttendanceRecord[];
    }
  }

  const bySubjectKey = new Map<string, AttendanceRecord>();
  for (const rec of [...existingPeople, ...existingProfiles, ...insertedRecords]) {
    if (rec.person_id) bySubjectKey.set(`person:${rec.person_id}`, rec);
    if (rec.profile_id) bySubjectKey.set(`minister:${rec.profile_id}`, rec);
  }

  const records = subjects
    .map((subject) => bySubjectKey.get(subject.subject_key))
    .filter((rec): rec is AttendanceRecord => Boolean(rec));

  return { records, perf };
}

export async function checkInByQrPayload(
  supabase: SupabaseClient,
  input: {
    eventId: string;
    qrPayload: string;
    checkedInBy: string;
  }
): Promise<{
  status: "checked_in" | "already_checked_in";
  record: AttendanceRecord;
}> {
  const parsed = parseAttendanceQrPayload(input.qrPayload);
  if (!parsed) {
    throw new Error("Invalid QR code. Please scan a valid GGM CMS QR card.");
  }

  // Retrieve person or profile directly from database (QR only holds ID).
  let subject: UnifiedAttendanceSubject | null = null;

  if (parsed.kind === "person" || parsed.kind === "uuid") {
    const { data: p } = await supabase
      .from("people")
      .select("id, full_name, level, cross_zone, engagement_stage")
      .eq("id", parsed.id)
      .is("deleted_at", null)
      .maybeSingle();

    if (p) {
      subject = {
        subject_key: `person:${p.id as string}`,
        person_id: p.id as string,
        profile_id: null,
        name: p.full_name as string,
        level: (p.level as string | null) ?? null,
        cross_zone: (p.cross_zone as string | null) ?? null,
        engagement_stage: (p.engagement_stage as string | null) ?? null,
        source: "person",
      };
    }
  }

  if (!subject && (parsed.kind === "profile" || parsed.kind === "uuid")) {
    const { data: pr } = await supabase
      .from("profiles")
      .select("id, full_name, username, personal_level, assigned_cross_zone")
      .eq("id", parsed.id)
      .eq("approval_status", "approved")
      .eq("status", "Active")
      .maybeSingle();

    if (pr) {
      const displayName =
        (pr.full_name as string | null)?.trim() ||
        (pr.username as string) ||
        "Minister";
      subject = {
        subject_key: `minister:${pr.id as string}`,
        person_id: null,
        profile_id: pr.id as string,
        name: displayName,
        level: (pr.personal_level as string | null) ?? null,
        cross_zone: (pr.assigned_cross_zone as string | null) ?? null,
        engagement_stage: "Minister",
        source: "minister",
      };
    }
  }

  if (!subject) {
    throw new Error("No matching person or active account found for this QR code.");
  }

  let existingQuery = supabase
    .from("attendance_records")
    .select(RECORD_COLUMNS)
    .eq("event_id", input.eventId);

  if (subject.person_id) {
    existingQuery = existingQuery.eq("person_id", subject.person_id);
  } else if (subject.profile_id) {
    existingQuery = existingQuery.eq("profile_id", subject.profile_id);
  }

  const [eventRes, existingRes] = await Promise.all([
    supabase
      .from("attendance_events")
      .select("status")
      .eq("id", input.eventId)
      .single(),
    existingQuery.maybeSingle(),
  ]);

  if ((eventRes.data as { status?: string } | null)?.status === "Closed") {
    throw new Error(
      "This attendance event is closed. Only an Admin or Pastor can reopen it."
    );
  }

  if (existingRes.data) {
    return {
      status: "already_checked_in",
      record: existingRes.data as AttendanceRecord,
    };
  }

  const { data: inserted, error } = await supabase
    .from("attendance_records")
    .insert({
      event_id: input.eventId,
      person_id: subject.person_id,
      profile_id: subject.profile_id,
      person_name: subject.name,
      level: subject.level,
      cross_zone: subject.cross_zone,
      engagement_stage: subject.engagement_stage,
      check_in_method: "qr",
      qr_token: input.qrPayload.trim(),
      checked_in_by: input.checkedInBy,
    })
    .select(RECORD_COLUMNS)
    .single();

  if (error) {
    // Handle concurrent scan race gracefully
    if (error.code === "23505") {
      const { data: raced } = await existingQuery.maybeSingle();
      if (raced) {
        return {
          status: "already_checked_in",
          record: raced as AttendanceRecord,
        };
      }
    }
    throw new Error(`Failed to record QR check-in: ${error.message}`);
  }

  return {
    status: "checked_in",
    record: inserted as AttendanceRecord,
  };
}

export async function quickAddVisitorAndCheckIn(
  supabase: SupabaseClient,
  input: {
    eventId: string;
    fullName: string;
    level: string;
    crossZone: string | null;
    method?: CheckInMethod;
    createdBy: string;
  }
): Promise<{ record: AttendanceRecord; personId: string }> {
  const cleanName = input.fullName.trim();
  const cleanZone = input.crossZone?.trim() || null;

  const { data: person, error: personErr } = await supabase
    .from("people")
    .insert({
      full_name: cleanName,
      age: null,
      gender: null,
      level: input.level,
      cross_zone: cleanZone,
      status: "Community",
      engagement_stage: cleanZone ? "Cross Zone Contact" : "Gathering Attendee",
      is_pending_profile: true,
    })
    .select("id, full_name, level, cross_zone, engagement_stage")
    .single();

  if (personErr || !person) {
    throw new Error(
      `Failed to create visitor record: ${personErr?.message ?? "Unknown error"}`
    );
  }

  const personId = person.id as string;

  // Routing rule: if Cross Zone is empty, route to Gatherings -> Selected Level -> Pending Profiles
  if (!cleanZone) {
    const { data: gatherings } = await supabase
      .from("gatherings")
      .select("id, levels")
      .eq("is_active", true);

    const matchingGathering = (gatherings ?? []).find((g) =>
      Array.isArray(g.levels) && g.levels.includes(input.level)
    );

    if (matchingGathering) {
      await supabase.from("gathering_members").upsert(
        {
          gathering_id: matchingGathering.id as string,
          person_id: personId,
          added_by: input.createdBy,
        },
        { onConflict: "gathering_id,person_id", ignoreDuplicates: true }
      );
    }
  }

  const record = await markAttendanceCheckIn(supabase, {
    eventId: input.eventId,
    subject: {
      subject_key: `person:${personId}`,
      person_id: personId,
      profile_id: null,
      name: cleanName,
      level: input.level,
      cross_zone: cleanZone,
      engagement_stage: cleanZone ? "Cross Zone Contact" : "Gathering Attendee",
      source: "person",
    },
    method: input.method ?? "manual",
    checkedInBy: input.createdBy,
  });

  return { record, personId };
}

export async function removeAttendanceCheckIn(
  supabase: SupabaseClient,
  recordId: string
): Promise<void> {
  const { error } = await supabase
    .from("attendance_records")
    .delete()
    .eq("id", recordId);

  if (error) {
    throw new Error(`Failed to remove check-in: ${error.message}`);
  }
}

function formatShortDateLabel(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function applyReportPeriodFilter<T extends { gte: (col: string, val: string) => T; lte: (col: string, val: string) => T }>(
  query: T,
  filters: Pick<ReportFilters, "month" | "year">
): T {
  if (filters.year !== "all" && filters.month !== "all") {
    const padded = String(filters.month).padStart(2, "0");
    const lastDay = new Date(filters.year, filters.month, 0).getDate();
    return query
      .gte("event_date", `${filters.year}-${padded}-01`)
      .lte("event_date", `${filters.year}-${padded}-${String(lastDay).padStart(2, "0")}`);
  }
  if (filters.year !== "all") {
    return query
      .gte("event_date", `${filters.year}-01-01`)
      .lte("event_date", `${filters.year}-12-31`);
  }
  return query;
}

async function resolveAttendanceReportZones(
  supabase: SupabaseClient,
  profile?: UserProfile | null,
  churchesOverride?: Awaited<ReturnType<typeof getSatelliteChurchesWithZones>>
): Promise<{
  allowedZones: Set<string> | null;
  allowedChurchName: string | null;
  lockedChurchId: string | null;
  lockedCrossZone: string | null;
}> {
  if (!profile) {
    return {
      allowedZones: null,
      allowedChurchName: null,
      lockedChurchId: null,
      lockedCrossZone: null,
    };
  }

  const scope = getReportScope(profile);
  if (scope.lockedCrossZone) {
    const churches =
      churchesOverride ?? (await getSatelliteChurchesWithZones(supabase));
    const churchName =
      churches.find((c) =>
        c.cross_zones.some((z) => z.name === scope.lockedCrossZone)
      )?.name ?? null;
    return {
      allowedZones: new Set([scope.lockedCrossZone]),
      allowedChurchName: churchName,
      lockedChurchId: null,
      lockedCrossZone: scope.lockedCrossZone,
    };
  }

  if (profile.role === "level_pastor" || profile.role === "level_head") {
    const churches =
      churchesOverride ?? (await getSatelliteChurchesWithZones(supabase));
    const matched =
      (scope.lockedChurchId
        ? churches.find((c) => c.id === scope.lockedChurchId)
        : undefined) ??
      churches.find((c) =>
        c.cross_zones.some((z) => z.name === profile.assigned_cross_zone)
      );
    return {
      allowedZones: new Set(matched?.cross_zones.map((z) => z.name) ?? []),
      allowedChurchName: matched?.name ?? null,
      lockedChurchId: matched?.id ?? "__unassigned__",
      lockedCrossZone: null,
    };
  }

  return {
    allowedZones: null,
    allowedChurchName: null,
    lockedChurchId: null,
    lockedCrossZone: null,
  };
}

async function computeAttendanceReportsData(
  supabase: SupabaseClient,
  filters: Pick<ReportFilters, "month" | "year">,
  lockedChurchId: string | null = null,
  lockedCrossZone: string | null = null
): Promise<AttendanceReportData> {
  const baseEventsQuery = supabase
    .from("attendance_events")
    .select(
      "id, event_type, title, level, gathering_type, event_scope, special_event_type, event_owner, event_date, status"
    )
    .eq("is_active", true)
    .eq("is_archived", false)
    .order("event_date", { ascending: true });

  const eventsQuery = applyReportPeriodFilter(baseEventsQuery, filters);

  const [eventsRes, churches] = await Promise.all([
    eventsQuery,
    getSatelliteChurchesWithZones(supabase),
  ]);

  const events = (eventsRes.data ?? []) as AttendanceEvent[];
  if (events.length === 0) {
    return {
      sundayTrends: [],
      finishedEvents: [],
      gatheringTotals: [],
      gatheringGroups: [],
      specialEventTotals: [],
      byLevel: ATTENDANCE_GATHERING_LEVELS.map((l) => ({ level: l, count: 0 })),
      byChurch: [],
      totalCheckIns: 0,
    };
  }

  const eventIds = events.map((e) => e.id);

  let allowedZones: Set<string> | null = null;
  let allowedChurchName: string | null = null;
  if (lockedCrossZone) {
    allowedZones = new Set([lockedCrossZone]);
    allowedChurchName =
      churches.find((c) =>
        c.cross_zones.some((z) => z.name === lockedCrossZone)
      )?.name ?? null;
  } else if (lockedChurchId) {
    const matched = churches.find((c) => c.id === lockedChurchId);
    allowedZones = new Set(matched?.cross_zones.map((z) => z.name) ?? []);
    allowedChurchName = matched?.name ?? null;
  }

  const countByEvent = new Map<string, number>();
  const churchesByEvent = new Map<string, Set<string>>();
  const crossZonesByEvent = new Map<string, Set<string>>();
  const levelMap = new Map<string, number>();
  for (const lvl of ATTENDANCE_GATHERING_LEVELS) {
    levelMap.set(lvl, 0);
  }

  const churchByZone = new Map<string, string>();
  for (const ch of churches) {
    for (const z of ch.cross_zones) {
      churchByZone.set(z.name, ch.name);
    }
  }
  const churchMap = new Map<string, number>();

  const { data: rpcAggRows, error: rpcAggError } = await supabase.rpc(
    "get_attendance_report_aggregates",
    {
      p_event_ids: eventIds,
      p_allowed_zones: allowedZones ? Array.from(allowedZones) : null,
    }
  );

  if (!rpcAggError && Array.isArray(rpcAggRows)) {
    for (const row of rpcAggRows as Array<{
      event_id: string;
      cross_zone: string | null;
      effective_level: string | null;
      total: number | string;
    }>) {
      const cnt = Number(row.total ?? 0);
      if (cnt <= 0) continue;

      countByEvent.set(
        row.event_id,
        (countByEvent.get(row.event_id) ?? 0) + cnt
      );
      const bucket = personalLevelToAttendanceBucket(row.effective_level);
      if (bucket) {
        levelMap.set(bucket, (levelMap.get(bucket) ?? 0) + cnt);
      }
      if (row.cross_zone) {
        const czSet = crossZonesByEvent.get(row.event_id) ?? new Set<string>();
        czSet.add(row.cross_zone);
        crossZonesByEvent.set(row.event_id, czSet);

        const churchName =
          churchByZone.get(row.cross_zone) ?? "Unassigned Church";
        churchMap.set(churchName, (churchMap.get(churchName) ?? 0) + cnt);

        const chSet = churchesByEvent.get(row.event_id) ?? new Set<string>();
        chSet.add(churchName);
        churchesByEvent.set(row.event_id, chSet);
      }
    }
  } else {
    // Fallback if migration 055 has not been applied yet
    const { data: recordRows } = await supabase
      .from("attendance_records")
      .select("event_id, profile_id, level, cross_zone")
      .in("event_id", eventIds);

    const allRecords = (recordRows ?? []) as Array<
      Pick<AttendanceRecord, "event_id" | "profile_id" | "level" | "cross_zone">
    >;
    const records = allowedZones
      ? allRecords.filter(
          (r) =>
            Boolean(r.cross_zone) && allowedZones.has(r.cross_zone as string)
        )
      : allRecords;
    const profileIds = Array.from(
      new Set(
        records
          .map((r) => r.profile_id)
          .filter((id): id is string => Boolean(id))
      )
    );
    const personalLevelByProfileId = new Map<string, string | null>();
    if (profileIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, personal_level")
        .in("id", profileIds);
      if (profiles) {
        for (const p of profiles as Array<{
          id: string;
          personal_level: string | null;
        }>) {
          personalLevelByProfileId.set(p.id, p.personal_level);
        }
      }
    }

    for (const r of records) {
      countByEvent.set(r.event_id, (countByEvent.get(r.event_id) ?? 0) + 1);
      const effectiveLevel =
        r.profile_id && personalLevelByProfileId.has(r.profile_id)
          ? personalLevelByProfileId.get(r.profile_id)
          : r.level;
      const bucket = personalLevelToAttendanceBucket(effectiveLevel);
      if (bucket) {
        levelMap.set(bucket, (levelMap.get(bucket) ?? 0) + 1);
      }
      if (r.cross_zone) {
        const czSet = crossZonesByEvent.get(r.event_id) ?? new Set<string>();
        czSet.add(r.cross_zone);
        crossZonesByEvent.set(r.event_id, czSet);

        const churchName =
          churchByZone.get(r.cross_zone) ?? "Unassigned Church";
        churchMap.set(churchName, (churchMap.get(churchName) ?? 0) + 1);

        const chSet = churchesByEvent.get(r.event_id) ?? new Set<string>();
        chSet.add(churchName);
        churchesByEvent.set(r.event_id, chSet);
      }
    }
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const sundayMap = new Map<string, number>();
  const gatheringMap = new Map<
    string,
    { title: string; level: string | null; gathering_type: string | null; count: number }
  >();
  const gatheringGroupMap = new Map<string, GatheringAttendanceGroup>();
  const specialEventTotals: SpecialEventReportItem[] = [];
  const finishedEvents: FinishedAttendanceEventItem[] = [];

  for (const ev of events) {
    const cnt = countByEvent.get(ev.id) ?? 0;

    const isEventOwnedInScope =
      !allowedZones ||
      cnt > 0 ||
      (ev.event_type === "special_event" &&
        ((ev.event_scope === "Church" &&
          Boolean(allowedChurchName) &&
          ev.event_owner === allowedChurchName) ||
          (ev.event_scope === "Cross Zone" &&
            Boolean(ev.event_owner) &&
            allowedZones.has(ev.event_owner as string)) ||
          ev.event_scope === "Church Level" ||
          ev.event_scope === "Church-wide"));

    if (
      (ev.status === "Closed" || ev.event_date < todayStr) &&
      isEventOwnedInScope
    ) {
      finishedEvents.push({
        id: ev.id,
        title: ev.title,
        event_type: ev.event_type,
        level: ev.level ?? null,
        gathering_type: ev.gathering_type ?? null,
        event_scope: ev.event_scope ?? null,
        special_event_type: ev.special_event_type ?? null,
        event_owner: ev.event_owner ?? null,
        event_date: ev.event_date,
        status: ev.status ?? "Open",
        count: cnt,
      });
    }

    if (ev.event_type === "sunday_service") {
      if (!allowedZones || cnt > 0) {
        sundayMap.set(ev.event_date, (sundayMap.get(ev.event_date) ?? 0) + cnt);
      }
    } else if (ev.event_type === "gathering") {
      if (allowedZones && cnt === 0) {
        continue;
      }
      const levelLabel = ev.level || ev.title;
      const key = `${levelLabel}::${ev.gathering_type ?? ""}`;
      const existing = gatheringMap.get(key);
      if (existing) {
        existing.count += cnt;
      } else {
        gatheringMap.set(key, {
          title: ev.gathering_type
            ? `${levelLabel} — ${ev.gathering_type}`
            : levelLabel,
          level: ev.level ?? null,
          gathering_type: ev.gathering_type ?? null,
          count: cnt,
        });
      }

      const existingGroup = gatheringGroupMap.get(key);
      const dateItem = {
        eventId: ev.id,
        title: ev.title,
        event_date: ev.event_date,
        label: formatShortDateLabel(ev.event_date),
        count: cnt,
      };
      if (existingGroup) {
        existingGroup.totalCount += cnt;
        existingGroup.dates.push(dateItem);
      } else {
        gatheringGroupMap.set(key, {
          level: levelLabel,
          gathering_type: ev.gathering_type ?? null,
          totalCount: cnt,
          dates: [dateItem],
        });
      }
    } else if (ev.event_type === "special_event") {
      if (!isEventOwnedInScope) {
        continue;
      }
      const chSet = churchesByEvent.get(ev.id) ?? new Set<string>();
      const czSet = crossZonesByEvent.get(ev.id) ?? new Set<string>();
      if (ev.event_scope === "Church" && ev.event_owner) {
        chSet.add(ev.event_owner);
      }
      if (ev.event_scope === "Cross Zone" && ev.event_owner) {
        czSet.add(ev.event_owner);
        const ownerChurch = churchByZone.get(ev.event_owner);
        if (ownerChurch) chSet.add(ownerChurch);
      }
      specialEventTotals.push({
        id: ev.id,
        title: ev.title,
        event_date: ev.event_date,
        special_event_type: ev.special_event_type ?? null,
        event_scope: ev.event_scope ?? null,
        event_owner: ev.event_owner ?? null,
        status: ev.status ?? "Open",
        count: cnt,
        churches: Array.from(chSet),
        crossZones: Array.from(czSet),
      });
    }
  }

  finishedEvents.sort((a, b) => b.event_date.localeCompare(a.event_date));
  specialEventTotals.sort((a, b) => b.event_date.localeCompare(a.event_date));

  const gatheringGroups = Array.from(gatheringGroupMap.values()).map((g) => ({
    ...g,
    dates: [...g.dates].sort((a, b) => a.event_date.localeCompare(b.event_date)),
  }));

  const sundayTrends = Array.from(sundayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({
      date,
      label: formatShortDateLabel(date),
      count,
    }));

  const gatheringTotals = Array.from(gatheringMap.values());

  const byLevel = Array.from(levelMap.entries()).map(([level, count]) => ({
    level,
    count,
  }));

  const byChurch = Array.from(churchMap.entries())
    .map(([church, count]) => ({ church, count }))
    .sort((a, b) => b.count - a.count);

  const totalCheckIns = Array.from(countByEvent.values()).reduce(
    (sum, n) => sum + n,
    0
  );

  return {
    sundayTrends,
    finishedEvents,
    gatheringTotals,
    gatheringGroups,
    specialEventTotals,
    byLevel,
    byChurch,
    totalCheckIns,
  };
}

export async function getAttendanceAttendeesByLevel(
  supabase: SupabaseClient,
  filters: Pick<ReportFilters, "month" | "year">,
  targetLevel: AttendanceLevelBucket,
  profile?: UserProfile | null
): Promise<LevelAttendeeItem[]> {
  const { allowedZones } = await resolveAttendanceReportZones(supabase, profile);
  const baseQuery = supabase
    .from("attendance_events")
    .select("id, title, event_date, event_type")
    .eq("is_active", true)
    .eq("is_archived", false)
    .order("event_date", { ascending: false });

  const { data: eventRows } = await applyReportPeriodFilter(baseQuery, filters);
  const events = (eventRows ?? []) as Array<
    Pick<AttendanceEvent, "id" | "title" | "event_date" | "event_type">
  >;
  if (events.length === 0) return [];

  const eventById = new Map(events.map((e) => [e.id, e]));
  const { data: recordRows } = await supabase
    .from("attendance_records")
    .select(
      "id, event_id, profile_id, person_name, level, cross_zone, check_in_method, checked_in_at"
    )
    .in(
      "event_id",
      events.map((e) => e.id)
    )
    .order("checked_in_at", { ascending: false });

  const allRecords = (recordRows ?? []) as Array<
    Pick<
      AttendanceRecord,
      | "id"
      | "event_id"
      | "profile_id"
      | "person_name"
      | "level"
      | "cross_zone"
      | "check_in_method"
      | "checked_in_at"
    >
  >;
  const records = allowedZones
    ? allRecords.filter(
        (r) => Boolean(r.cross_zone) && allowedZones.has(r.cross_zone as string)
      )
    : allRecords;
  if (records.length === 0) return [];

  const profileIds = Array.from(
    new Set(
      records.map((r) => r.profile_id).filter((id): id is string => Boolean(id))
    )
  );
  const personalLevelByProfileId = new Map<string, string | null>();
  if (profileIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, personal_level")
      .in("id", profileIds);
    if (profiles) {
      for (const p of profiles as Array<{
        id: string;
        personal_level: string | null;
      }>) {
        personalLevelByProfileId.set(p.id, p.personal_level);
      }
    }
  }

  const items: LevelAttendeeItem[] = [];
  for (const r of records) {
    const effectiveLevel =
      r.profile_id && personalLevelByProfileId.has(r.profile_id)
        ? (personalLevelByProfileId.get(r.profile_id) ?? null)
        : r.level;
    const bucket = personalLevelToAttendanceBucket(effectiveLevel);
    if (bucket !== targetLevel) continue;

    const ev = eventById.get(r.event_id);
    if (!ev) continue;

    items.push({
      recordId: r.id,
      eventId: ev.id,
      eventTitle: ev.title,
      eventDate: ev.event_date,
      eventType: ev.event_type,
      personName: r.person_name,
      level: effectiveLevel,
      crossZone: r.cross_zone,
      checkInMethod: r.check_in_method,
      checkedInAt: r.checked_in_at,
    });
  }

  items.sort((a, b) => {
    const dateCmp = b.eventDate.localeCompare(a.eventDate);
    if (dateCmp !== 0) return dateCmp;
    return a.personName.localeCompare(b.personName);
  });

  return items;
}

export async function getSpecialEventsDirectory(
  supabase: SupabaseClient,
  profile?: UserProfile | null
): Promise<{
  events: SpecialEventReportItem[];
  churches: string[];
  crossZones: string[];
}> {
  const [eventsRes, churchList] = await Promise.all([
    supabase
      .from("attendance_events")
      .select(
        "id, title, event_date, special_event_type, event_scope, event_owner, status"
      )
      .eq("is_active", true)
      .eq("is_archived", false)
      .eq("event_type", "special_event")
      .order("event_date", { ascending: false })
      .limit(1000),
    getSatelliteChurchesWithZones(supabase),
  ]);

  const { allowedZones, allowedChurchName } = await resolveAttendanceReportZones(
    supabase,
    profile,
    churchList
  );

  const churchByZone = new Map<string, string>();
  const allChurches: string[] = [];
  const allCrossZones: string[] = [];
  for (const ch of churchList) {
    if (!allowedChurchName || ch.name === allowedChurchName) {
      allChurches.push(ch.name);
    }
    for (const z of ch.cross_zones) {
      churchByZone.set(z.name, ch.name);
      if (!allowedZones || allowedZones.has(z.name)) {
        allCrossZones.push(z.name);
      }
    }
  }

  const events = (eventsRes.data ?? []) as Array<
    Pick<
      AttendanceEvent,
      | "id"
      | "title"
      | "event_date"
      | "special_event_type"
      | "event_scope"
      | "event_owner"
      | "status"
    >
  >;

  if (events.length === 0) {
    return {
      events: [],
      churches: allChurches,
      crossZones: allCrossZones,
    };
  }

  const { data: recordRows } = await supabase
    .from("attendance_records")
    .select("event_id, cross_zone")
    .in(
      "event_id",
      events.map((e) => e.id)
    );

  const countByEvent = new Map<string, number>();
  const churchesByEvent = new Map<string, Set<string>>();
  const crossZonesByEvent = new Map<string, Set<string>>();

  for (const r of (recordRows ?? []) as Array<{
    event_id: string;
    cross_zone: string | null;
  }>) {
    if (allowedZones && (!r.cross_zone || !allowedZones.has(r.cross_zone))) {
      continue;
    }
    countByEvent.set(r.event_id, (countByEvent.get(r.event_id) ?? 0) + 1);
    if (r.cross_zone) {
      const czSet = crossZonesByEvent.get(r.event_id) ?? new Set<string>();
      czSet.add(r.cross_zone);
      crossZonesByEvent.set(r.event_id, czSet);

      const chName = churchByZone.get(r.cross_zone);
      if (chName) {
        const chSet = churchesByEvent.get(r.event_id) ?? new Set<string>();
        chSet.add(chName);
        churchesByEvent.set(r.event_id, chSet);
      }
    }
  }

  const items: SpecialEventReportItem[] = events
    .filter((ev) => {
      if (!allowedZones) return true;
      const cnt = countByEvent.get(ev.id) ?? 0;
      if (cnt > 0) return true;
      if (ev.event_scope === "Church" && allowedChurchName) {
        return ev.event_owner === allowedChurchName;
      }
      if (ev.event_scope === "Cross Zone" && ev.event_owner) {
        return allowedZones.has(ev.event_owner);
      }
      return ev.event_scope === "Church Level" || ev.event_scope === "Church-wide";
    })
    .map((ev) => {
    const chSet = churchesByEvent.get(ev.id) ?? new Set<string>();
    const czSet = crossZonesByEvent.get(ev.id) ?? new Set<string>();
    if (ev.event_scope === "Church" && ev.event_owner) {
      chSet.add(ev.event_owner);
    }
    if (ev.event_scope === "Cross Zone" && ev.event_owner) {
      czSet.add(ev.event_owner);
      const ownerCh = churchByZone.get(ev.event_owner);
      if (ownerCh) chSet.add(ownerCh);
    }
    return {
      id: ev.id,
      title: ev.title,
      event_date: ev.event_date,
      special_event_type: ev.special_event_type ?? null,
      event_scope: ev.event_scope ?? null,
      event_owner: ev.event_owner ?? null,
      status: ev.status ?? "Open",
      count: countByEvent.get(ev.id) ?? 0,
      churches: Array.from(chSet),
      crossZones: Array.from(czSet),
    };
  });

  return {
    events: items,
    churches: allChurches,
    crossZones: allCrossZones,
  };
}

async function getCachedAttendanceReportsData(
  filters: Pick<ReportFilters, "month" | "year">,
  lockedChurchId: string | null,
  lockedCrossZone: string | null
): Promise<AttendanceReportData | null> {
  "use cache";
  cacheTag(CACHE_TAGS.reportsAll);
  if (lockedCrossZone) cacheTag(CACHE_TAGS.reportsZone(lockedCrossZone));
  cacheLife("minutes");

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) return null;

  return computeAttendanceReportsData(
    adminClient,
    filters,
    lockedChurchId,
    lockedCrossZone
  );
}

export async function getAttendanceReportsData(
  supabase: SupabaseClient,
  filters: Pick<ReportFilters, "month" | "year">,
  profile?: UserProfile | null
): Promise<AttendanceReportData> {
  const { lockedChurchId, lockedCrossZone } = await resolveAttendanceReportZones(
    supabase,
    profile
  );

  const cached = await getCachedAttendanceReportsData(
    filters,
    lockedChurchId,
    lockedCrossZone
  );
  if (cached !== null) return cached;

  return computeAttendanceReportsData(
    supabase,
    filters,
    lockedChurchId,
    lockedCrossZone
  );
}
