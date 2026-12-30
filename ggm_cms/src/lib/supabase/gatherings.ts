import { cacheLife, cacheTag } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { canViewGatherings, getReportScope } from "@/lib/auth/permissions";
import { CACHE_TAGS } from "@/lib/cache/tags";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSatelliteChurchesWithZones } from "@/lib/supabase/churches";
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

export interface GatheringQueryStepPerf {
  name: string;
  durationMs: number;
  rowsReturned: number;
  rowsProcessed: number;
  cacheStatus: "hit" | "miss";
}

export interface GatheringWorkspacePerf {
  authMs: number;
  gatheringsMs: number;
  supabaseTimeMs: number;
  transformationsMs: number;
  totalServerMs: number;
  supabaseCalls: number;
  steps: GatheringQueryStepPerf[];
}

async function getCachedGatherings(): Promise<Gathering[] | null> {
  "use cache";
  cacheTag(CACHE_TAGS.reportsAll);
  cacheLife("minutes");

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) return null;

  const { data, error } = await adminClient
    .from("gatherings")
    .select(GATHERING_COLUMNS)
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  // Never cache FALLBACK_GATHERINGS; return null so the request falls back to user-scoped supabase client.
  if (error || !data || data.length === 0) {
    return null;
  }

  return data as Gathering[];
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function resolveRealGatheringId(
  supabase: SupabaseClient,
  gatheringId: string
): Promise<string | null> {
  if (UUID_REGEX.test(gatheringId)) {
    return gatheringId;
  }
  const fallback = FALLBACK_GATHERINGS.find((g) => g.id === gatheringId);
  if (!fallback) return null;
  const { data } = await supabase
    .from("gatherings")
    .select("id")
    .eq("name", fallback.name)
    .maybeSingle();
  return (data?.id as string | undefined) ?? null;
}

export async function getGatherings(
  supabase: SupabaseClient
): Promise<Gathering[]> {
  const cached = await getCachedGatherings();
  if (cached) return cached;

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

export async function getGatheringPeopleWithPerf(
  supabase: SupabaseClient,
  gatheringId: string,
  levels: readonly Level[],
  search?: string,
  scopedCrossZone?: CrossZone | null
): Promise<{
  people: GatheringPersonRow[];
  steps: GatheringQueryStepPerf[];
  transformationsMs: number;
  supabaseCalls: number;
}> {
  const steps: GatheringQueryStepPerf[] = [];
  let supabaseCalls = 0;

  // Step 1: Load explicit Church Level memberships (gathering_members) and attendance in parallel (1 RTT).
  const parallelStart = performance.now();
  const [primaryRes, attendanceRes] = await Promise.all([
    supabase
      .from("gathering_members")
      .select("person_id, follow_up_flagged")
      .eq("gathering_id", gatheringId),
    supabase
      .from("gathering_attendance")
      .select("person_id")
      .eq("gathering_id", gatheringId),
  ]);
  const parallelMs = Number((performance.now() - parallelStart).toFixed(2));
  supabaseCalls += 2;

  let memberRows: Array<{ person_id: string; follow_up_flagged?: boolean }> = [];
  if (primaryRes.error && primaryRes.error.message.includes("follow_up_flagged")) {
    const legacyStart = performance.now();
    const legacyRes = await supabase
      .from("gathering_members")
      .select("person_id")
      .eq("gathering_id", gatheringId);
    supabaseCalls += 1;
    memberRows = (legacyRes.data as Array<{ person_id: string }> | null) ?? [];
    steps.push({
      name: "Gathering Membership Query",
      durationMs: Number((performance.now() - legacyStart).toFixed(2)),
      rowsReturned: memberRows.length,
      rowsProcessed: memberRows.length,
      cacheStatus: "miss",
    });
  } else {
    memberRows =
      (primaryRes.data as Array<{
        person_id: string;
        follow_up_flagged?: boolean;
      }> | null) ?? [];
    steps.push({
      name: "Gathering Membership Query",
      durationMs: parallelMs,
      rowsReturned: memberRows.length,
      rowsProcessed: memberRows.length,
      cacheStatus: "miss",
    });
  }

  const attendanceRows = (attendanceRes.data ?? []) as Array<{ person_id: string }>;
  steps.push({
    name: "Attendance Query",
    durationMs: parallelMs,
    rowsReturned: attendanceRows.length,
    rowsProcessed: attendanceRows.length,
    cacheStatus: "miss",
  });

  const flaggedMap = new Map<string, boolean>();
  const memberIds = memberRows.map((m) => {
    flaggedMap.set(m.person_id, Boolean(m.follow_up_flagged));
    return m.person_id;
  });

  const PEOPLE_SELECT =
    "id, full_name, age, gender, mobile_number, social_media, cross_zone, level, status, engagement_stage, is_pending_profile, regular_attendee_date, salvation_shared_date, accepted_christ_date, current_action_step, deleted_at, created_at, updated_at";

  const applySearch = <T extends { or: (f: string) => T }>(q: T): T => {
    if (search && search.trim().length > 0) {
      const term = search.trim();
      return q.or(
        `full_name.ilike.%${term}%,cross_zone.ilike.%${term}%,mobile_number.ilike.%${term}%`
      );
    }
    return q;
  };

  // Step 2: Load in parallel:
  // (A) Explicitly added Church Level members (regardless of personal level / cross zone)
  // (B) People without a Cross Zone (cross_zone IS NULL) whose primary level matches this Church Level
  let membersQuery =
    memberIds.length > 0
      ? supabase
          .from("people")
          .select(PEOPLE_SELECT)
          .is("deleted_at", null)
          .in("id", memberIds)
      : null;

  if (membersQuery && scopedCrossZone) {
    membersQuery = membersQuery.eq("cross_zone", scopedCrossZone);
  }
  if (membersQuery) {
    membersQuery = applySearch(membersQuery);
  }

  let unassignedQuery =
    !scopedCrossZone && levels.length > 0
      ? supabase
          .from("people")
          .select(PEOPLE_SELECT)
          .is("deleted_at", null)
          .is("cross_zone", null)
          .in("level", [...levels])
      : null;

  if (unassignedQuery) {
    unassignedQuery = applySearch(unassignedQuery);
  }

  const peopleStart = performance.now();
  const [membersRes, unassignedRes] = await Promise.all([
    membersQuery ?? Promise.resolve({ data: [] as Person[], error: null }),
    unassignedQuery ?? Promise.resolve({ data: [] as Person[], error: null }),
  ]);
  const peopleMs = Number((performance.now() - peopleStart).toFixed(2));
  if (membersQuery) supabaseCalls += 1;
  if (unassignedQuery) supabaseCalls += 1;

  if (membersRes.error) {
    throw new Error(`Failed to load church level people: ${membersRes.error.message}`);
  }
  if (unassignedRes.error) {
    throw new Error(
      `Failed to load unassigned church level people: ${unassignedRes.error.message}`
    );
  }

  const dedupedById = new Map<string, Person>();
  for (const p of (membersRes.data ?? []) as Person[]) {
    dedupedById.set(p.id, p);
  }
  for (const p of (unassignedRes.data ?? []) as Person[]) {
    if (!dedupedById.has(p.id)) {
      dedupedById.set(p.id, p);
    }
  }
  const personList = Array.from(dedupedById.values()).sort((a, b) =>
    a.full_name.localeCompare(b.full_name)
  );

  steps.push({
    name: "People Query",
    durationMs: peopleMs,
    rowsReturned: personList.length,
    rowsProcessed: personList.length,
    cacheStatus: "miss",
  });

  if (personList.length === 0) {
    return { people: [], steps, transformationsMs: 0, supabaseCalls };
  }

  const transformStart = performance.now();
  const countMap = new Map<string, number>();
  for (const row of attendanceRows) {
    countMap.set(row.person_id, (countMap.get(row.person_id) ?? 0) + 1);
  }

  const mapped = personList.map((p) => ({
    ...p,
    attendance_count: countMap.get(p.id) ?? 0,
    follow_up_flagged: flaggedMap.get(p.id) ?? false,
  }));
  const transformationsMs = Number((performance.now() - transformStart).toFixed(2));

  return { people: mapped, steps, transformationsMs, supabaseCalls };
}

async function computeGatheringWorkspaceWithPerf(
  supabase: SupabaseClient,
  gatheringId: string,
  date: string,
  search?: string,
  scopedCrossZone?: CrossZone | null
): Promise<{
  people: GatheringPersonRow[];
  presentIds: string[];
  notes: GatheringMinistryNote[];
  perf: GatheringWorkspacePerf;
} | null> {
  const totalStart = performance.now();
  const steps: GatheringQueryStepPerf[] = [];
  let supabaseCalls = 0;

  // RTT 1: Run metadata, date attendance, membership, attendance counts, and notes in parallel
  const gStart = performance.now();
  const mStart = performance.now();
  const nStart = performance.now();

  const [gatherings, presentIds, memberRes, attendanceRes, notesRes] =
    await Promise.all([
      getGatherings(supabase).then((res) => ({
        res,
        ms: Number((performance.now() - gStart).toFixed(2)),
      })),
      getGatheringAttendanceForDate(supabase, gatheringId, date),
      supabase
        .from("gathering_members")
        .select("person_id, follow_up_flagged")
        .eq("gathering_id", gatheringId)
        .then((res) => ({
          res,
          ms: Number((performance.now() - mStart).toFixed(2)),
        })),
      supabase
        .from("gathering_attendance")
        .select("person_id")
        .eq("gathering_id", gatheringId),
      supabase
        .from("gathering_ministry_notes")
        .select(
          "id, gathering_id, person_id, note_type, content, created_by, created_by_name, created_at"
        )
        .eq("gathering_id", gatheringId)
        .order("created_at", { ascending: false })
        .limit(100)
        .then((res) => ({
          res,
          ms: Number((performance.now() - nStart).toFixed(2)),
        })),
    ]);

  supabaseCalls += 4;
  const gathering = gatherings.res.find((g) => g.id === gatheringId);
  if (!gathering) {
    return null;
  }

  let memberRows: Array<{ person_id: string; follow_up_flagged?: boolean }> =
    [];
  let membershipMs = memberRes.ms;
  if (
    memberRes.res.error &&
    memberRes.res.error.message.includes("follow_up_flagged")
  ) {
    const legacyStart = performance.now();
    const legacyRes = await supabase
      .from("gathering_members")
      .select("person_id")
      .eq("gathering_id", gatheringId);
    membershipMs = Number((performance.now() - legacyStart).toFixed(2));
    supabaseCalls += 1;
    memberRows = (legacyRes.data as Array<{ person_id: string }> | null) ?? [];
  } else {
    memberRows =
      (memberRes.res.data as Array<{
        person_id: string;
        follow_up_flagged?: boolean;
      }> | null) ?? [];
  }

  steps.push({
    name: "Membership Query",
    durationMs: membershipMs,
    rowsReturned: memberRows.length,
    rowsProcessed: memberRows.length,
    cacheStatus: "miss",
  });

  const rawNotes = (notesRes.res.data ?? []) as GatheringMinistryNote[];
  steps.push({
    name: "Notes Query",
    durationMs: notesRes.ms,
    rowsReturned: rawNotes.length,
    rowsProcessed: rawNotes.length,
    cacheStatus: "miss",
  });

  const flaggedMap = new Map<string, boolean>();
  const memberIds = memberRows.map((m) => {
    flaggedMap.set(m.person_id, Boolean(m.follow_up_flagged));
    return m.person_id;
  });

  const PEOPLE_SELECT =
    "id, full_name, age, gender, mobile_number, social_media, cross_zone, level, status, engagement_stage, is_pending_profile, regular_attendee_date, salvation_shared_date, accepted_christ_date, current_action_step, deleted_at, created_at, updated_at";

  const applySearch = <T extends { or: (f: string) => T }>(q: T): T => {
    if (search && search.trim().length > 0) {
      const term = search.trim();
      return q.or(
        `full_name.ilike.%${term}%,cross_zone.ilike.%${term}%,mobile_number.ilike.%${term}%`
      );
    }
    return q;
  };

  let membersQuery =
    memberIds.length > 0
      ? supabase
          .from("people")
          .select(PEOPLE_SELECT)
          .is("deleted_at", null)
          .in("id", memberIds)
      : null;

  if (membersQuery && scopedCrossZone) {
    membersQuery = membersQuery.eq("cross_zone", scopedCrossZone);
  }
  if (membersQuery) {
    membersQuery = applySearch(membersQuery);
  }

  let unassignedQuery =
    !scopedCrossZone && gathering.levels.length > 0
      ? supabase
          .from("people")
          .select(PEOPLE_SELECT)
          .is("deleted_at", null)
          .is("cross_zone", null)
          .in("level", [...gathering.levels])
      : null;

  if (unassignedQuery) {
    unassignedQuery = applySearch(unassignedQuery);
  }

  // RTT 2: Load people rows in parallel
  const peopleStart = performance.now();
  const [membersRes, unassignedRes] = await Promise.all([
    membersQuery ?? Promise.resolve({ data: [] as Person[], error: null }),
    unassignedQuery ?? Promise.resolve({ data: [] as Person[], error: null }),
  ]);
  const peopleMs = Number((performance.now() - peopleStart).toFixed(2));
  if (membersQuery) supabaseCalls += 1;
  if (unassignedQuery) supabaseCalls += 1;

  if (membersRes.error) {
    throw new Error(
      `Failed to load church level people: ${membersRes.error.message}`
    );
  }
  if (unassignedRes.error) {
    throw new Error(
      `Failed to load unassigned church level people: ${unassignedRes.error.message}`
    );
  }

  // Transformations
  const transformStart = performance.now();
  const dedupedById = new Map<string, Person>();
  for (const p of (membersRes.data ?? []) as Person[]) {
    dedupedById.set(p.id, p);
  }
  for (const p of (unassignedRes.data ?? []) as Person[]) {
    if (!dedupedById.has(p.id)) {
      dedupedById.set(p.id, p);
    }
  }
  const personList = Array.from(dedupedById.values()).sort((a, b) =>
    a.full_name.localeCompare(b.full_name)
  );

  steps.push({
    name: "People Query",
    durationMs: peopleMs,
    rowsReturned: personList.length,
    rowsProcessed: personList.length,
    cacheStatus: "miss",
  });

  const attendanceRows = (attendanceRes.data ?? []) as Array<{
    person_id: string;
  }>;
  const countMap = new Map<string, number>();
  for (const row of attendanceRows) {
    countMap.set(row.person_id, (countMap.get(row.person_id) ?? 0) + 1);
  }

  const mappedPeople: GatheringPersonRow[] = personList.map((p) => ({
    ...p,
    attendance_count: countMap.get(p.id) ?? 0,
    follow_up_flagged: flaggedMap.get(p.id) ?? false,
  }));

  const nameById = new Map(personList.map((p) => [p.id, p.full_name]));
  const enrichedNotes: GatheringMinistryNote[] = rawNotes.map((n) => ({
    ...n,
    person_name: n.person_id ? (nameById.get(n.person_id) ?? null) : null,
  }));

  const transformationsMs = Number(
    (performance.now() - transformStart).toFixed(2)
  );
  const supabaseTimeMs = Number(
    steps.reduce((sum, s) => sum + s.durationMs, 0).toFixed(2)
  );
  const totalServerMs = Number((performance.now() - totalStart).toFixed(2));

  return {
    people: mappedPeople,
    presentIds,
    notes: enrichedNotes,
    perf: {
      authMs: 0,
      gatheringsMs: gatherings.ms,
      supabaseTimeMs,
      transformationsMs,
      totalServerMs,
      supabaseCalls,
      steps,
    },
  };
}

async function getCachedGatheringWorkspace(
  gatheringId: string,
  date: string,
  search: string | undefined,
  scopedCrossZone: CrossZone | null | undefined
) {
  "use cache";
  cacheTag(CACHE_TAGS.reportsAll);
  if (scopedCrossZone) cacheTag(CACHE_TAGS.reportsZone(scopedCrossZone));
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) return null;

  return computeGatheringWorkspaceWithPerf(
    adminClient,
    gatheringId,
    date,
    search,
    scopedCrossZone
  );
}

export async function getGatheringWorkspaceWithPerf(
  supabase: SupabaseClient,
  gatheringId: string,
  date: string,
  search?: string,
  scopedCrossZone?: CrossZone | null
): Promise<{
  people: GatheringPersonRow[];
  presentIds: string[];
  notes: GatheringMinistryNote[];
  perf: GatheringWorkspacePerf;
} | null> {
  const cached = await getCachedGatheringWorkspace(
    gatheringId,
    date,
    search,
    scopedCrossZone
  );
  if (cached !== null) return cached;

  return computeGatheringWorkspaceWithPerf(
    supabase,
    gatheringId,
    date,
    search,
    scopedCrossZone
  );
}

export async function getGatheringPeople(
  supabase: SupabaseClient,
  gatheringId: string,
  levels: readonly Level[],
  search?: string,
  scopedCrossZone?: CrossZone | null
): Promise<GatheringPersonRow[]> {
  const res = await getGatheringPeopleWithPerf(
    supabase,
    gatheringId,
    levels,
    search,
    scopedCrossZone
  );
  return res.people;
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
  const resolvedId = await resolveRealGatheringId(supabase, gatheringId);
  if (!resolvedId) {
    throw new Error(
      "Church Level record was not found in the database. Please refresh the page."
    );
  }
  const { error } = await supabase
    .from("gathering_members")
    .upsert(
      {
        gathering_id: resolvedId,
        person_id: personId,
        added_by: addedBy,
      },
      { onConflict: "gathering_id,person_id" }
    );

  if (error) {
    throw new Error(`Failed to add person to church level: ${error.message}`);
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

  // Fetch existing date records and prior attendance in parallel
  const [{ data: existingForDate }, { data: priorRows }] = await Promise.all([
    supabase
      .from("gathering_attendance")
      .select("person_id")
      .eq("gathering_id", gatheringId)
      .eq("gathering_date", date),
    supabase
      .from("gathering_attendance")
      .select("person_id")
      .eq("gathering_id", gatheringId)
      .lt("gathering_date", date)
      .in("person_id", uniqueIds),
  ]);

  const toRemove = (existingForDate ?? [])
    .map((r) => r.person_id as string)
    .filter((id) => !uniqueIds.includes(id));

  const returningSet = new Set((priorRows ?? []).map((r) => r.person_id as string));

  const upsertPayload = uniqueIds.map((personId) => ({
    gathering_id: gatheringId,
    person_id: personId,
    gathering_date: date,
    is_first_time: !returningSet.has(personId),
    recorded_by: recordedBy,
  }));

  const [, { error: upsertErr }] = await Promise.all([
    toRemove.length > 0
      ? supabase
          .from("gathering_attendance")
          .delete()
          .eq("gathering_id", gatheringId)
          .eq("gathering_date", date)
          .in("person_id", toRemove)
      : Promise.resolve({ error: null }),
    supabase.from("gathering_attendance").upsert(upsertPayload, {
      onConflict: "gathering_id,person_id,gathering_date",
    }),
  ]);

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

async function computeGatheringReportsData(
  supabase: SupabaseClient,
  effectiveLevel: Level | "all",
  effectiveZone: CrossZone | "all",
  effectiveChurchId: string | "all",
  filters: ReportFilters
): Promise<GatheringReportsData> {
  let churchZoneFilter: string[] | null = null;
  if (
    effectiveZone === "all" &&
    effectiveChurchId &&
    effectiveChurchId !== "all"
  ) {
    const churches = await getSatelliteChurchesWithZones(supabase);
    churchZoneFilter =
      churches
        .find((c) => c.id === effectiveChurchId)
        ?.cross_zones.map((z) => z.name) ?? [];
  }

  let peopleQuery = supabase
    .from("people")
    .select("id, full_name, level, cross_zone, status, engagement_stage, mobile_number")
    .is("deleted_at", null);

  if (effectiveLevel !== "all") {
    peopleQuery = peopleQuery.eq("level", effectiveLevel);
  }
  if (effectiveZone !== "all") {
    peopleQuery = peopleQuery.eq("cross_zone", effectiveZone);
  } else if (churchZoneFilter !== null) {
    peopleQuery =
      churchZoneFilter.length > 0
        ? peopleQuery.in("cross_zone", churchZoneFilter)
        : peopleQuery.eq("cross_zone", "__none__");
  }

  let attendanceQuery = supabase
    .from("gathering_attendance")
    .select("gathering_id, person_id, gathering_date, is_first_time");

  if (filters.year !== "all") {
    attendanceQuery = attendanceQuery
      .gte("gathering_date", `${filters.year}-01-01`)
      .lte("gathering_date", `${filters.year}-12-31`);
  }

  const [gatherings, peopleRes, attendanceRes] = await Promise.all([
    getGatherings(supabase),
    peopleQuery,
    attendanceQuery,
  ]);

  const peopleList = peopleRes.data ?? [];
  const peopleById = new Map(peopleList.map((p) => [p.id as string, p]));

  const allAttendance = (attendanceRes.data ?? []).filter((a) =>
    peopleById.has(a.person_id as string)
  );

  const periodStatsByGathering = new Map<
    string,
    { total: number; newCount: number }
  >();
  for (const a of allAttendance) {
    const d = a.gathering_date as string;
    if (filters.year !== "all" && Number(d.slice(0, 4)) !== filters.year) {
      continue;
    }
    if (filters.month !== "all" && Number(d.slice(5, 7)) !== filters.month) {
      continue;
    }
    const gid = a.gathering_id as string;
    const prev = periodStatsByGathering.get(gid) ?? { total: 0, newCount: 0 };
    prev.total += 1;
    if (a.is_first_time) prev.newCount += 1;
    periodStatsByGathering.set(gid, prev);
  }

  const scopedGatherings =
    effectiveLevel !== "all"
      ? gatherings.filter((g) => g.levels.includes(effectiveLevel))
      : gatherings;

  const summaries: GatheringSummaryMetric[] = scopedGatherings.map((g) => {
    const stats = periodStatsByGathering.get(g.id) ?? { total: 0, newCount: 0 };
    return {
      gathering_id: g.id,
      gathering_name: g.name,
      total_attendance: stats.total,
      new_attendees: stats.newCount,
      returning_attendees: stats.total - stats.newCount,
    };
  });

  const peopleByLevel = new Map<Level, typeof peopleList>();
  for (const p of peopleList) {
    const lvl = p.level as Level;
    const arr = peopleByLevel.get(lvl);
    if (arr) arr.push(p);
    else peopleByLevel.set(lvl, [p]);
  }

  const conversions: GatheringConversionMetric[] = scopedGatherings.map((g) => {
    let total = 0;
    let assigned = 0;
    let pop = 0;
    let members = 0;
    for (const lvl of g.levels) {
      for (const p of peopleByLevel.get(lvl) ?? []) {
        total += 1;
        if (p.cross_zone) assigned += 1;
        if (
          p.status === "Person of Peace" ||
          p.engagement_stage === "Person of Peace"
        ) {
          pop += 1;
        }
        if (p.status === "Member" || p.engagement_stage === "Member") {
          members += 1;
        }
      }
    }
    return {
      gathering_id: g.id,
      gathering_name: g.name,
      total_attendees: total,
      assigned_to_cross_zones: assigned,
      persons_of_peace: pop,
      members,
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

async function getCachedGatheringReportsData(
  effectiveLevel: Level | "all",
  effectiveZone: CrossZone | "all",
  effectiveChurchId: string | "all",
  filters: ReportFilters
): Promise<GatheringReportsData | null> {
  "use cache";
  cacheTag(CACHE_TAGS.reportsAll);
  if (effectiveZone !== "all") cacheTag(CACHE_TAGS.reportsZone(effectiveZone));
  if (effectiveLevel !== "all") cacheTag(CACHE_TAGS.reportsLevel(effectiveLevel));
  cacheLife("minutes");

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) return null;

  return computeGatheringReportsData(
    adminClient,
    effectiveLevel,
    effectiveZone,
    effectiveChurchId,
    filters
  );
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
  let lockedChurchId = scope.lockedChurchId;
  if (
    (profile.role === "level_pastor" || profile.role === "level_head") &&
    !lockedChurchId
  ) {
    const churches = await getSatelliteChurchesWithZones(supabase);
    lockedChurchId =
      churches.find((c) =>
        c.cross_zones.some((z) => z.name === profile.assigned_cross_zone)
      )?.id ?? "__unassigned__";
  }

  const effectiveLevel = scope.lockedLevel ?? filters.level;
  const effectiveZone = scope.lockedCrossZone ?? filters.cross_zone;
  const effectiveChurchId =
    lockedChurchId ?? filters.satellite_church_id ?? "all";
  const normalizedFilters: ReportFilters = {
    ...filters,
    satellite_church_id: effectiveChurchId,
    cross_zone: effectiveZone,
    level: effectiveLevel,
  };

  const cached = await getCachedGatheringReportsData(
    effectiveLevel,
    effectiveZone,
    effectiveChurchId,
    normalizedFilters
  );
  if (cached !== null) return cached;

  return computeGatheringReportsData(
    supabase,
    effectiveLevel,
    effectiveZone,
    effectiveChurchId,
    normalizedFilters
  );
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
  const selectCols =
    "id, full_name, age, gender, mobile_number, social_media, cross_zone, level, status, engagement_stage, regular_attendee_date, salvation_shared_date, accepted_christ_date, current_action_step, deleted_at, created_at, updated_at";

  let query = supabase
    .from("people")
    .select(selectCols)
    .is("deleted_at", null)
    .order("full_name", { ascending: true })
    .limit(30);

  // Filter eligible candidates by Personal Level when inside a specific Church Level
  if (priorityLevels.length > 0) {
    query = query.in("level", [...priorityLevels]);
  }

  if (term.length > 0) {
    const orFilter = `full_name.ilike.%${term}%,cross_zone.ilike.%${term}%,mobile_number.ilike.%${term}%`;
    query = query.or(orFilter);
  }

  const { data, error } = await query;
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
