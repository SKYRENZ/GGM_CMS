import type { SupabaseClient } from "@supabase/supabase-js";
import { getSatelliteChurchesWithZones } from "@/lib/supabase/churches";
import {
  ATTENDANCE_GATHERING_LEVELS,
  type AttendanceEvent,
  type AttendanceEventType,
  type AttendanceRecord,
  type AttendanceReportData,
  type CheckInMethod,
  type UnifiedAttendanceSubject,
} from "@/types/attendance";
import type { ReportFilters } from "@/types/reports";

const EVENT_COLUMNS =
  "id, event_type, title, level, event_date, description, is_active, created_by, created_at, updated_at";

const RECORD_COLUMNS =
  "id, event_id, person_id, profile_id, person_name, level, cross_zone, engagement_stage, check_in_method, qr_token, checked_in_by, checked_in_at";

export async function getAttendanceEvents(
  supabase: SupabaseClient
): Promise<AttendanceEvent[]> {
  const { data, error } = await supabase
    .from("attendance_events")
    .select(EVENT_COLUMNS)
    .eq("is_active", true)
    .order("event_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(100);

  if (error || !data) {
    return [];
  }
  return data as AttendanceEvent[];
}

export async function ensureAttendanceEventSession(
  supabase: SupabaseClient,
  input: {
    eventType: AttendanceEventType;
    title: string;
    level?: string | null;
    eventDate: string;
    createdBy: string;
  }
): Promise<AttendanceEvent> {
  let query = supabase
    .from("attendance_events")
    .select(EVENT_COLUMNS)
    .eq("event_type", input.eventType)
    .eq("event_date", input.eventDate)
    .eq("title", input.title)
    .eq("is_active", true);

  if (input.level) {
    query = query.eq("level", input.level);
  } else {
    query = query.is("level", null);
  }

  const { data: existing } = await query.maybeSingle();
  if (existing) {
    return existing as AttendanceEvent;
  }

  const { data: created, error } = await supabase
    .from("attendance_events")
    .insert({
      event_type: input.eventType,
      title: input.title.trim(),
      level: input.level ?? null,
      event_date: input.eventDate,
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

  return created as AttendanceEvent;
}

export async function createSpecialAttendanceEvent(
  supabase: SupabaseClient,
  input: {
    title: string;
    eventDate: string;
    description?: string | null;
    createdBy: string;
  }
): Promise<AttendanceEvent> {
  const { data, error } = await supabase
    .from("attendance_events")
    .insert({
      event_type: "special_event",
      title: input.title.trim(),
      level: null,
      event_date: input.eventDate,
      description: input.description?.trim() || null,
      is_active: true,
      created_by: input.createdBy,
    })
    .select(EVENT_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(
      `Failed to create special event: ${error?.message ?? "Unknown error"}`
    );
  }

  return data as AttendanceEvent;
}

export async function getEventAttendanceRecords(
  supabase: SupabaseClient,
  eventId: string
): Promise<AttendanceRecord[]> {
  const { data, error } = await supabase
    .from("attendance_records")
    .select(RECORD_COLUMNS)
    .eq("event_id", eventId)
    .order("checked_in_at", { ascending: false });

  if (error || !data) {
    return [];
  }
  return data as AttendanceRecord[];
}

export async function searchUnifiedAttendanceSubjects(
  supabase: SupabaseClient,
  rawQuery: string,
  options: {
    includePeople?: boolean;
    includeMinisters?: boolean;
    includeMembers?: boolean;
  } = {}
): Promise<UnifiedAttendanceSubject[]> {
  const q = rawQuery.trim();
  const includePeople = options.includePeople ?? true;
  const includeMinisters = options.includeMinisters ?? true;
  const includeMembers = options.includeMembers ?? true;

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
        "id, full_name, username, assigned_level, assigned_cross_zone, role"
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
      level: (pr.assigned_level as string | null) ?? null,
      cross_zone: (pr.assigned_cross_zone as string | null) ?? null,
      engagement_stage: "Minister",
      source: "minister",
    });
  }

  return results.sort((a, b) => a.name.localeCompare(b.name));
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

export async function getAttendanceReportsData(
  supabase: SupabaseClient,
  filters: Pick<ReportFilters, "month" | "year">
): Promise<AttendanceReportData> {
  let eventsQuery = supabase
    .from("attendance_events")
    .select(EVENT_COLUMNS)
    .eq("is_active", true)
    .order("event_date", { ascending: true });

  if (filters.year !== "all" && filters.month !== "all") {
    const padded = String(filters.month).padStart(2, "0");
    const lastDay = new Date(filters.year, filters.month, 0).getDate();
    eventsQuery = eventsQuery
      .gte("event_date", `${filters.year}-${padded}-01`)
      .lte("event_date", `${filters.year}-${padded}-${String(lastDay).padStart(2, "0")}`);
  } else if (filters.year !== "all") {
    eventsQuery = eventsQuery
      .gte("event_date", `${filters.year}-01-01`)
      .lte("event_date", `${filters.year}-12-31`);
  }

  const [eventsRes, churches] = await Promise.all([
    eventsQuery,
    getSatelliteChurchesWithZones(supabase),
  ]);

  const events = (eventsRes.data ?? []) as AttendanceEvent[];
  if (events.length === 0) {
    return {
      sundayTrends: [],
      gatheringTotals: [],
      specialEventTotals: [],
      byLevel: ATTENDANCE_GATHERING_LEVELS.map((l) => ({ level: l, count: 0 })),
      byChurch: [],
      totalCheckIns: 0,
    };
  }

  const eventIds = events.map((e) => e.id);
  const { data: recordRows } = await supabase
    .from("attendance_records")
    .select(RECORD_COLUMNS)
    .in("event_id", eventIds);

  const records = (recordRows ?? []) as AttendanceRecord[];
  const countByEvent = new Map<string, number>();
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

  for (const r of records) {
    countByEvent.set(r.event_id, (countByEvent.get(r.event_id) ?? 0) + 1);
    if (r.level) {
      levelMap.set(r.level, (levelMap.get(r.level) ?? 0) + 1);
    }
    if (r.cross_zone) {
      const churchName = churchByZone.get(r.cross_zone) ?? "Unassigned Church";
      churchMap.set(churchName, (churchMap.get(churchName) ?? 0) + 1);
    }
  }

  const sundayMap = new Map<string, number>();
  const gatheringMap = new Map<string, number>();
  const specialEventTotals: Array<{
    title: string;
    event_date: string;
    count: number;
  }> = [];

  for (const ev of events) {
    const cnt = countByEvent.get(ev.id) ?? 0;
    if (ev.event_type === "sunday_service") {
      sundayMap.set(ev.event_date, (sundayMap.get(ev.event_date) ?? 0) + cnt);
    } else if (ev.event_type === "gathering") {
      const label = ev.level || ev.title;
      gatheringMap.set(label, (gatheringMap.get(label) ?? 0) + cnt);
    } else if (ev.event_type === "special_event") {
      specialEventTotals.push({
        title: ev.title,
        event_date: ev.event_date,
        count: cnt,
      });
    }
  }

  const sundayTrends = Array.from(sundayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => {
      const d = new Date(`${date}T00:00:00`);
      const label = Number.isNaN(d.getTime())
        ? date
        : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      return { date, label, count };
    });

  const gatheringTotals = Array.from(gatheringMap.entries()).map(
    ([title, count]) => ({ title, count })
  );

  const byLevel = Array.from(levelMap.entries()).map(([level, count]) => ({
    level,
    count,
  }));

  const byChurch = Array.from(churchMap.entries())
    .map(([church, count]) => ({ church, count }))
    .sort((a, b) => b.count - a.count);

  return {
    sundayTrends,
    gatheringTotals,
    specialEventTotals,
    byLevel,
    byChurch,
    totalCheckIns: records.length,
  };
}
