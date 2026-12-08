import type { SupabaseClient } from "@supabase/supabase-js";
import { canViewGatherings, getReportScope } from "@/lib/auth/permissions";
import type { UserProfile } from "@/types/auth";
import type {
  CrossZone,
  EngagementStage,
  Gathering,
  GatheringConversionMetric,
  GatheringFollowUpPerson,
  GatheringMinistryNote,
  GatheringMinistryNoteType,
  GatheringPersonRow,
  GatheringReportsData,
  GatheringSummaryMetric,
  GatheringTrendPoint,
  Level,
  Person,
  PersonGatheringAttendanceItem,
  PersonGatheringMembershipItem,
} from "@/types/people";
import type { ReportFilters } from "@/types/reports";

const GATHERING_COLUMNS =
  "id, name, levels, sort_order, is_active, created_at, updated_at";

const FALLBACK_GATHERINGS: Gathering[] = [
  {
    id: "fallback-adult-ya",
    name: "Adult & Young Adult",
    levels: ["Adult", "Young Adult"],
    sort_order: 1,
    is_active: true,
    created_at: "",
    updated_at: "",
  },
  {
    id: "fallback-singles",
    name: "Singles",
    levels: ["Singles"],
    sort_order: 2,
    is_active: true,
    created_at: "",
    updated_at: "",
  },
  {
    id: "fallback-youth",
    name: "Youth",
    levels: ["Youth"],
    sort_order: 3,
    is_active: true,
    created_at: "",
    updated_at: "",
  },
  {
    id: "fallback-bridging",
    name: "Bridging",
    levels: ["Bridging"],
    sort_order: 4,
    is_active: true,
    created_at: "",
    updated_at: "",
  },
];

export async function getGatherings(
  supabase: SupabaseClient
): Promise<Gathering[]> {
  const { data, error } = await supabase
    .from("gatherings")
    .select(GATHERING_COLUMNS)
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  if (error || !data || data.length === 0) {
    return FALLBACK_GATHERINGS;
  }

  return data as Gathering[];
}

export async function getGatheringPeople(
  supabase: SupabaseClient,
  gatheringId: string,
  levels: readonly Level[],
  search?: string,
  scopedCrossZone?: CrossZone | null
): Promise<GatheringPersonRow[]> {
  let memberRows: Array<{ person_id: string; follow_up_flagged?: boolean }> =
    [];
  const primaryRes = await supabase
    .from("gathering_members")
    .select("person_id, follow_up_flagged")
    .eq("gathering_id", gatheringId);

  if (primaryRes.error && primaryRes.error.message.includes("follow_up_flagged")) {
    const legacyRes = await supabase
      .from("gathering_members")
      .select("person_id")
      .eq("gathering_id", gatheringId);
    memberRows =
      (legacyRes.data as Array<{ person_id: string }> | null) ?? [];
  } else if (primaryRes.error || !primaryRes.data) {
    return [];
  } else {
    memberRows = primaryRes.data as Array<{
      person_id: string;
      follow_up_flagged?: boolean;
    }>;
  }

  if (memberRows.length === 0) {
    return [];
  }

  const flaggedMap = new Map<string, boolean>();
  const memberIds = memberRows.map((m) => {
    flaggedMap.set(m.person_id, Boolean(m.follow_up_flagged));
    return m.person_id;
  });

  let query = supabase
    .from("people")
    .select(
      "id, full_name, age, gender, mobile_number, social_media, cross_zone, level, status, engagement_stage, is_pending_profile, regular_attendee_date, salvation_shared_date, accepted_christ_date, current_action_step, deleted_at, created_at, updated_at"
    )
    .is("deleted_at", null)
    .in("id", memberIds)
    .order("full_name", { ascending: true });

  if (levels.length > 0) {
    query = query.in("level", [...levels]);
  }

  if (scopedCrossZone) {
    query = query.eq("cross_zone", scopedCrossZone);
  }

  if (search && search.trim().length > 0) {
    const term = search.trim();
    query = query.or(
      `full_name.ilike.%${term}%,cross_zone.ilike.%${term}%,mobile_number.ilike.%${term}%`
    );
  }

  const { data: people, error } = await query;
  if (error) {
    throw new Error(`Failed to load gathering people: ${error.message}`);
  }

  const personList = (people ?? []) as Person[];
  if (personList.length === 0) return [];

  const { data: attendanceRows } = await supabase
    .from("gathering_attendance")
    .select("person_id")
    .eq("gathering_id", gatheringId)
    .in(
      "person_id",
      personList.map((p) => p.id)
    );

  const countMap = new Map<string, number>();
  for (const row of attendanceRows ?? []) {
    const pid = row.person_id as string;
    countMap.set(pid, (countMap.get(pid) ?? 0) + 1);
  }

  return personList.map((p) => ({
    ...p,
    attendance_count: countMap.get(p.id) ?? 0,
    follow_up_flagged: flaggedMap.get(p.id) ?? false,
  }));
}

export async function toggleGatheringMemberFlag(
  supabase: SupabaseClient,
  gatheringId: string,
  personId: string,
  flagged: boolean
): Promise<void> {
  const { error } = await supabase
    .from("gathering_members")
    .update({ follow_up_flagged: flagged })
    .eq("gathering_id", gatheringId)
    .eq("person_id", personId);

  if (error) {
    throw new Error(`Failed to update follow-up flag: ${error.message}`);
  }
}

export async function getGatheringMinistryNotes(
  supabase: SupabaseClient,
  gatheringId: string
): Promise<GatheringMinistryNote[]> {
  const { data, error } = await supabase
    .from("gathering_ministry_notes")
    .select(
      "id, gathering_id, person_id, note_type, content, created_by, created_by_name, created_at"
    )
    .eq("gathering_id", gatheringId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error || !data) {
    return [];
  }

  const notes = data as GatheringMinistryNote[];
  const personIds = Array.from(
    new Set(
      notes.map((n) => n.person_id).filter((id): id is string => Boolean(id))
    )
  );
  const nameMap = new Map<string, string>();
  if (personIds.length > 0) {
    const { data: people } = await supabase
      .from("people")
      .select("id, full_name")
      .in("id", personIds);
    for (const p of people ?? []) {
      nameMap.set(p.id as string, p.full_name as string);
    }
  }

  return notes.map((n) => ({
    ...n,
    person_name: n.person_id ? nameMap.get(n.person_id) ?? null : null,
  }));
}

export async function createGatheringMinistryNote(
  supabase: SupabaseClient,
  input: {
    gatheringId: string;
    personId?: string | null;
    noteType: GatheringMinistryNoteType;
    content: string;
    createdBy: string;
    createdByName: string;
  }
): Promise<GatheringMinistryNote> {
  const { data, error } = await supabase
    .from("gathering_ministry_notes")
    .insert({
      gathering_id: input.gatheringId,
      person_id: input.personId ?? null,
      note_type: input.noteType,
      content: input.content.trim(),
      created_by: input.createdBy,
      created_by_name: input.createdByName,
    })
    .select(
      "id, gathering_id, person_id, note_type, content, created_by, created_by_name, created_at"
    )
    .single();

  if (error || !data) {
    throw new Error(
      `Failed to save ministry note: ${error?.message ?? "Unknown error"}`
    );
  }

  return data as GatheringMinistryNote;
}

export async function deleteGatheringMinistryNote(
  supabase: SupabaseClient,
  noteId: string
): Promise<void> {
  const { error } = await supabase
    .from("gathering_ministry_notes")
    .delete()
    .eq("id", noteId);

  if (error) {
    throw new Error(`Failed to delete ministry note: ${error.message}`);
  }
}

export async function addPersonToGatheringDatabase(
  supabase: SupabaseClient,
  gatheringId: string,
  personId: string,
  addedBy: string | null
): Promise<void> {
  const { error } = await supabase
    .from("gathering_members")
    .upsert(
      {
        gathering_id: gatheringId,
        person_id: personId,
        added_by: addedBy,
      },
      { onConflict: "gathering_id,person_id" }
    );

  if (error) {
    throw new Error(`Failed to add person to gathering: ${error.message}`);
  }
}

export async function removePersonFromGathering(
  supabase: SupabaseClient,
  gatheringId: string,
  personId: string
): Promise<void> {
  const { error } = await supabase
    .from("gathering_members")
    .delete()
    .eq("gathering_id", gatheringId)
    .eq("person_id", personId);

  if (error) {
    throw new Error(
      `Failed to remove person from gathering: ${error.message}`
    );
  }
}

export async function transferPersonBetweenGatherings(
  supabase: SupabaseClient,
  input: {
    personId: string;
    fromGatheringId: string;
    toGatheringId: string;
    targetLevels: readonly Level[];
    transferredBy: string | null;
  }
): Promise<void> {
  // 1. Preserve follow_up_flagged status if present
  const { data: existingMembership } = await supabase
    .from("gathering_members")
    .select("follow_up_flagged")
    .eq("gathering_id", input.fromGatheringId)
    .eq("person_id", input.personId)
    .maybeSingle();

  // 2. Remove from source gathering
  const { error: delError } = await supabase
    .from("gathering_members")
    .delete()
    .eq("gathering_id", input.fromGatheringId)
    .eq("person_id", input.personId);

  if (delError) {
    throw new Error(
      `Failed to remove from current gathering: ${delError.message}`
    );
  }

  // 3. Add to target gathering
  const { error: addError } = await supabase
    .from("gathering_members")
    .upsert(
      {
        gathering_id: input.toGatheringId,
        person_id: input.personId,
        added_by: input.transferredBy,
        follow_up_flagged: Boolean(existingMembership?.follow_up_flagged),
      },
      { onConflict: "gathering_id,person_id" }
    );

  if (addError) {
    throw new Error(
      `Failed to add to target gathering: ${addError.message}`
    );
  }

  // 4. Align person's level with target gathering's levels if needed
  if (input.targetLevels.length > 0) {
    const { data: personRow } = await supabase
      .from("people")
      .select("level")
      .eq("id", input.personId)
      .single();

    const currentLevel = personRow?.level as Level | undefined;
    if (!currentLevel || !input.targetLevels.includes(currentLevel)) {
      const { error: levelError } = await supabase
        .from("people")
        .update({ level: input.targetLevels[0] })
        .eq("id", input.personId);

      if (levelError) {
        throw new Error(
          `Failed to update person's level: ${levelError.message}`
        );
      }
    }
  }
}

export async function getGatheringAttendanceForDate(
  supabase: SupabaseClient,
  gatheringId: string,
  date: string
): Promise<string[]> {
  const { data, error } = await supabase
    .from("gathering_attendance")
    .select("person_id")
    .eq("gathering_id", gatheringId)
    .eq("gathering_date", date);

  if (error) {
    return [];
  }

  return (data ?? []).map((r) => r.person_id as string);
}

export async function saveGatheringAttendance(
  supabase: SupabaseClient,
  gatheringId: string,
  date: string,
  presentPersonIds: string[],
  recordedBy: string
): Promise<{ presentCount: number; firstTimeCount: number }> {
  const uniqueIds = Array.from(new Set(presentPersonIds));

  // Delete attendance rows for this gathering + date that were unchecked
  if (uniqueIds.length === 0) {
    await supabase
      .from("gathering_attendance")
      .delete()
      .eq("gathering_id", gatheringId)
      .eq("gathering_date", date);
    return { presentCount: 0, firstTimeCount: 0 };
  }

  const { data: existingForDate } = await supabase
    .from("gathering_attendance")
    .select("person_id")
    .eq("gathering_id", gatheringId)
    .eq("gathering_date", date);

  const toRemove = (existingForDate ?? [])
    .map((r) => r.person_id as string)
    .filter((id) => !uniqueIds.includes(id));

  if (toRemove.length > 0) {
    await supabase
      .from("gathering_attendance")
      .delete()
      .eq("gathering_id", gatheringId)
      .eq("gathering_date", date)
      .in("person_id", toRemove);
  }

  // Determine which attendees have never attended this gathering before `date`
  const { data: priorRows } = await supabase
    .from("gathering_attendance")
    .select("person_id")
    .eq("gathering_id", gatheringId)
    .lt("gathering_date", date)
    .in("person_id", uniqueIds);

  const returningSet = new Set((priorRows ?? []).map((r) => r.person_id as string));

  const upsertPayload = uniqueIds.map((personId) => ({
    gathering_id: gatheringId,
    person_id: personId,
    gathering_date: date,
    is_first_time: !returningSet.has(personId),
    recorded_by: recordedBy,
  }));

  const { error: upsertErr } = await supabase
    .from("gathering_attendance")
    .upsert(upsertPayload, {
      onConflict: "gathering_id,person_id,gathering_date",
    });

  if (upsertErr) {
    throw new Error(`Failed to save attendance: ${upsertErr.message}`);
  }

  const firstTimeCount = upsertPayload.filter((r) => r.is_first_time).length;
  return { presentCount: uniqueIds.length, firstTimeCount };
}

export async function assignPersonToCrossZone(
  supabase: SupabaseClient,
  personId: string,
  crossZone: CrossZone
): Promise<Person> {
  const { data: existing } = await supabase
    .from("people")
    .select("engagement_stage")
    .eq("id", personId)
    .maybeSingle();

  const currentStage = existing?.engagement_stage as EngagementStage | undefined;
  const nextStage: EngagementStage =
    !currentStage || currentStage === "Gathering Attendee"
      ? "Cross Zone Contact"
      : currentStage;

  const { data, error } = await supabase
    .from("people")
    .update({
      cross_zone: crossZone,
      engagement_stage: nextStage,
    })
    .eq("id", personId)
    .select(
      "id, full_name, age, gender, mobile_number, social_media, cross_zone, level, status, engagement_stage, regular_attendee_date, salvation_shared_date, accepted_christ_date, current_action_step, deleted_at, created_at, updated_at"
    )
    .single();

  if (error) {
    throw new Error(`Failed to assign Cross Zone: ${error.message}`);
  }

  return data as Person;
}

export async function getGatheringReportsData(
  supabase: SupabaseClient,
  profile: UserProfile,
  filters: ReportFilters
): Promise<GatheringReportsData> {
  if (!canViewGatherings(profile.role)) {
    return {
      summaries: [],
      conversions: [],
      no_cross_zone_follow_ups: [],
      trends: [],
    };
  }

  const scope = getReportScope(profile);
  const effectiveLevel = scope.lockedLevel ?? filters.level;
  const effectiveZone = scope.lockedCrossZone ?? filters.cross_zone;

  const [gatherings, peopleRes, attendanceRes] = await Promise.all([
    getGatherings(supabase),
    supabase
      .from("people")
      .select("id, full_name, level, cross_zone, status, engagement_stage, mobile_number")
      .is("deleted_at", null),
    supabase
      .from("gathering_attendance")
      .select("gathering_id, person_id, gathering_date, is_first_time"),
  ]);

  const peopleList = (peopleRes.data ?? []).filter((p) => {
    if (effectiveLevel !== "all" && p.level !== effectiveLevel) return false;
    if (effectiveZone !== "all" && p.cross_zone !== effectiveZone) return false;
    return true;
  });

  const peopleById = new Map(peopleList.map((p) => [p.id as string, p]));

  const allAttendance = (attendanceRes.data ?? []).filter((a) =>
    peopleById.has(a.person_id as string)
  );

  const periodAttendance = allAttendance.filter((a) => {
    const d = a.gathering_date as string;
    if (filters.year !== "all" && Number(d.slice(0, 4)) !== filters.year) {
      return false;
    }
    if (filters.month !== "all" && Number(d.slice(5, 7)) !== filters.month) {
      return false;
    }
    return true;
  });

  const scopedGatherings =
    effectiveLevel !== "all"
      ? gatherings.filter((g) => g.levels.includes(effectiveLevel))
      : gatherings;

  const summaries: GatheringSummaryMetric[] = scopedGatherings.map((g) => {
    const rows = periodAttendance.filter((a) => a.gathering_id === g.id);
    const newCount = rows.filter((a) => Boolean(a.is_first_time)).length;
    return {
      gathering_id: g.id,
      gathering_name: g.name,
      total_attendance: rows.length,
      new_attendees: newCount,
      returning_attendees: rows.length - newCount,
    };
  });

  const conversions: GatheringConversionMetric[] = scopedGatherings.map((g) => {
    const matchingPeople = peopleList.filter((p) =>
      g.levels.includes(p.level as Level)
    );
    return {
      gathering_id: g.id,
      gathering_name: g.name,
      total_attendees: matchingPeople.length,
      assigned_to_cross_zones: matchingPeople.filter((p) => Boolean(p.cross_zone))
        .length,
      persons_of_peace: matchingPeople.filter(
        (p) =>
          p.status === "Person of Peace" ||
          p.engagement_stage === "Person of Peace"
      ).length,
      members: matchingPeople.filter(
        (p) => p.status === "Member" || p.engagement_stage === "Member"
      ).length,
    };
  });

  // Attending Gatherings but No Cross Zone
  const totalAttendanceByPerson = new Map<string, number>();
  for (const a of allAttendance) {
    const pid = a.person_id as string;
    totalAttendanceByPerson.set(pid, (totalAttendanceByPerson.get(pid) ?? 0) + 1);
  }

  const no_cross_zone_follow_ups: GatheringFollowUpPerson[] = peopleList
    .filter((p) => !p.cross_zone)
    .map((p) => ({
      id: p.id as string,
      full_name: p.full_name as string,
      level: p.level as Level,
      engagement_stage:
        (p.engagement_stage as EngagementStage | null) ?? "Gathering Attendee",
      attendance_count: totalAttendanceByPerson.get(p.id as string) ?? 0,
      mobile_number: (p.mobile_number as string | null) ?? null,
    }))
    .filter((p) => p.attendance_count > 0 || p.engagement_stage === "Gathering Attendee")
    .sort((a, b) => b.attendance_count - a.attendance_count);

  // Attendance trends grouped by date
  const trendMap = new Map<string, { attendance: number; new_attendees: number }>();
  for (const a of allAttendance) {
    const d = a.gathering_date as string;
    if (filters.year !== "all" && Number(d.slice(0, 4)) !== filters.year) {
      continue;
    }
    const bucket = trendMap.get(d) ?? { attendance: 0, new_attendees: 0 };
    bucket.attendance += 1;
    if (a.is_first_time) bucket.new_attendees += 1;
    trendMap.set(d, bucket);
  }

  const trends: GatheringTrendPoint[] = Array.from(trendMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([date, counts]) => ({
      date,
      label: new Date(`${date}T00:00:00`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      }),
      ...counts,
    }));

  return {
    summaries,
    conversions,
    no_cross_zone_follow_ups,
    trends,
  };
}

export async function getPersonGatheringAttendance(
  supabase: SupabaseClient,
  personId: string
): Promise<PersonGatheringAttendanceItem[]> {
  const { data, error } = await supabase
    .from("gathering_attendance")
    .select("id, gathering_id, gathering_date, is_first_time, gatherings(name)")
    .eq("person_id", personId)
    .order("gathering_date", { ascending: false });

  if (error || !data) return [];

  return data.map((row) => {
    const gObj = Array.isArray(row.gatherings)
      ? row.gatherings[0]
      : row.gatherings;
    const gatheringName =
      (gObj as { name?: string } | null)?.name ?? "Gathering";
    return {
      id: row.id as string,
      gathering_id: row.gathering_id as string,
      gathering_name: gatheringName,
      gathering_date: row.gathering_date as string,
      is_first_time: Boolean(row.is_first_time),
    };
  });
}

export async function searchExistingPeopleForGathering(
  supabase: SupabaseClient,
  search: string,
  priorityLevels: readonly Level[] = []
): Promise<Person[]> {
  const term = search.trim();
  if (term.length === 0) {
    return [];
  }

  const orFilter = `full_name.ilike.%${term}%,cross_zone.ilike.%${term}%,mobile_number.ilike.%${term}%`;
  const selectCols =
    "id, full_name, age, gender, mobile_number, social_media, cross_zone, level, status, engagement_stage, regular_attendee_date, salvation_shared_date, accepted_christ_date, current_action_step, deleted_at, created_at, updated_at";

  if (priorityLevels.length > 0) {
    const { data: priorityData, error: priorityError } = await supabase
      .from("people")
      .select(selectCols)
      .is("deleted_at", null)
      .in("level", [...priorityLevels])
      .or(orFilter)
      .order("full_name", { ascending: true })
      .limit(20);

    if (priorityError) {
      throw new Error(`Failed to search people: ${priorityError.message}`);
    }

    const priorityRows = (priorityData ?? []) as Person[];
    if (priorityRows.length >= 20) {
      return priorityRows.slice(0, 20);
    }

    const remaining = 20 - priorityRows.length;
    const { data: otherData, error: otherError } = await supabase
      .from("people")
      .select(selectCols)
      .is("deleted_at", null)
      .not("level", "in", `(${priorityLevels.map((l) => `"${l}"`).join(",")})`)
      .or(orFilter)
      .order("full_name", { ascending: true })
      .limit(remaining);

    if (otherError) {
      throw new Error(`Failed to search people: ${otherError.message}`);
    }

    return [...priorityRows, ...((otherData ?? []) as Person[])];
  }

  const { data, error } = await supabase
    .from("people")
    .select(selectCols)
    .is("deleted_at", null)
    .or(orFilter)
    .order("full_name", { ascending: true })
    .limit(20);

  if (error) {
    throw new Error(`Failed to search people: ${error.message}`);
  }
  return (data ?? []) as Person[];
}

export async function getPersonGatheringMemberships(
  supabase: SupabaseClient,
  personId: string
): Promise<PersonGatheringMembershipItem[]> {
  const { data, error } = await supabase
    .from("gathering_members")
    .select("id, gathering_id, created_at, gatherings(name)")
    .eq("person_id", personId)
    .order("created_at", { ascending: false });

  if (error || !data) return [];

  return data.map((row) => {
    const gObj = Array.isArray(row.gatherings)
      ? row.gatherings[0]
      : row.gatherings;
    const gatheringName =
      (gObj as { name?: string } | null)?.name ?? "Gathering";
    return {
      id: row.id as string,
      gathering_id: row.gathering_id as string,
      gathering_name: gatheringName,
      added_at: row.created_at as string,
    };
  });
}
