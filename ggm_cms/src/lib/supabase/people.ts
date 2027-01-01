import { cacheLife, cacheTag } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { CACHE_TAGS } from "@/lib/cache/tags";
import {
  ACTION_STEPS,
  compareLevels,
  CROSS_ZONES,
  type ActionStep,
  type CrossZone,
  type CrossZoneMonthlySummary,
  type CreatePersonInput,
  type MonthlyJourneyReport,
  type PaginatedPeopleResult,
  type PeopleFilterParams,
  type Person,
  type PersonActionStep,
  type SaveMonthlySummaryInput,
  type UpdatePersonInput,
} from "@/types/people";

const PEOPLE_COLUMNS =
  "id, full_name, age, gender, mobile_number, social_media, cross_zone, level, status, engagement_stage, is_pending_profile, regular_attendee_date, salvation_shared_date, accepted_christ_date, current_action_step, deleted_at, created_at, updated_at";

const ACTION_STEP_COLUMNS =
  "id, person_id, action_step, action_date, remarks, created_by, deleted_at, deleted_by, deletion_reason, unlocked_at, unlocked_by, unlock_reason, created_at, updated_at";

function applyPeopleFilters<T>(query: T, filters: PeopleFilterParams): T {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q = query as any;
  if (filters.cross_zone) {
    q = q.eq("cross_zone", filters.cross_zone);
  }
  if (filters.level && filters.level !== "all") {
    q = q.eq("level", filters.level);
  }
  if (filters.status && filters.status !== "all") {
    q = q.eq("status", filters.status);
  }
  if (filters.action_step && filters.action_step !== "all") {
    q = q.eq("current_action_step", filters.action_step);
  }
  if (filters.search && filters.search.trim().length > 0) {
    const term = filters.search.trim();
    q = q.or(
      `full_name.ilike.%${term}%,mobile_number.ilike.%${term}%,social_media.ilike.%${term}%`
    );
  }
  return q as T;
}

async function queryPeoplePaginated(
  supabase: SupabaseClient,
  filters: PeopleFilterParams = {}
): Promise<PaginatedPeopleResult> {
  const limit = Math.min(Math.max(filters.limit ?? 10, 1), 100);
  const offset = Math.max(filters.offset ?? 0, 0);

  let query = applyPeopleFilters(
    supabase
      .from("people")
      .select(PEOPLE_COLUMNS, { count: "exact" })
      .is("deleted_at", null),
    filters
  );

  query = query
    .order("level_sort_order", { ascending: true })
    .order("full_name", { ascending: true })
    .range(offset, offset + limit - 1);

  const { data, count, error } = await query;

  if (error) {
    // Graceful fallback if migration 019 has not been applied yet
    if (error.message.includes("level_sort_order")) {
      const fallback = await getPeople(supabase, filters);
      const sorted = [...fallback].sort(
        (a, b) =>
          compareLevels(a.level, b.level) ||
          a.full_name.localeCompare(b.full_name)
      );
      return {
        people: sorted.slice(offset, offset + limit),
        totalCount: sorted.length,
        limit,
        offset,
      };
    }
    throw new Error(`Failed to load people: ${error.message}`);
  }

  return {
    people: (data ?? []) as Person[],
    totalCount: count ?? 0,
    limit,
    offset,
  };
}

async function getCachedPeoplePaginated(
  filters: PeopleFilterParams
): Promise<PaginatedPeopleResult | null> {
  "use cache";
  cacheTag(CACHE_TAGS.reportsAll);
  if (filters.cross_zone && filters.cross_zone !== "all") {
    cacheTag(CACHE_TAGS.reportsZone(filters.cross_zone));
  }
  if (filters.level && filters.level !== "all") {
    cacheTag(CACHE_TAGS.reportsLevel(filters.level));
  }
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) return null;

  return queryPeoplePaginated(adminClient, filters);
}

/**
 * Fetch active (non-soft-deleted) people with server-side pagination and
 * custom ministry level hierarchy sorting (Adult -> Young Adult -> Singles -> Youth -> Bridging -> Kids).
 */
export async function getPeoplePaginated(
  supabase: SupabaseClient,
  filters: PeopleFilterParams = {}
): Promise<PaginatedPeopleResult> {
  const cached = await getCachedPeoplePaginated(filters);
  if (cached !== null) return cached;

  return queryPeoplePaginated(supabase, filters);
}

/**
 * Fetch active (non-soft-deleted) people with optional Cross Zone, search, level, status, and action step filters.
 */
export async function getPeople(
  supabase: SupabaseClient,
  filters: PeopleFilterParams = {}
): Promise<Person[]> {
  const query = applyPeopleFilters(
    supabase
      .from("people")
      .select(PEOPLE_COLUMNS)
      .is("deleted_at", null)
      .order("full_name", { ascending: true }),
    filters
  );

  const { data, error } = await query;

  if (error) {
    throw new Error(`Failed to load people: ${error.message}`);
  }

  return ((data ?? []) as Person[]).sort(
    (a, b) =>
      compareLevels(a.level, b.level) ||
      a.full_name.localeCompare(b.full_name)
  );
}

export async function getPersonById(
  supabase: SupabaseClient,
  id: string
): Promise<Person | null> {
  const { data, error } = await supabase
    .from("people")
    .select(PEOPLE_COLUMNS)
    .eq("id", id)
    .is("deleted_at", null)
    .single();

  if (error) {
    if (error.code === "PGRST116") return null;
    throw new Error(`Failed to fetch person: ${error.message}`);
  }

  return data as Person;
}

async function queryCrossZoneCounts(
  supabase: SupabaseClient
): Promise<Record<CrossZone, number>> {
  const counts = Object.fromEntries(
    CROSS_ZONES.map((zone) => [zone, 0])
  ) as Record<CrossZone, number>;

  const { data: rpcData, error: rpcError } = await supabase.rpc(
    "get_cross_zone_counts"
  );

  if (!rpcError && Array.isArray(rpcData)) {
    for (const row of rpcData as Array<{
      cross_zone: string | null;
      total: number | string;
    }>) {
      if (!row.cross_zone) continue;
      const zone = row.cross_zone as CrossZone;
      counts[zone] = (counts[zone] ?? 0) + Number(row.total ?? 0);
    }
    return counts;
  }

  // Fallback if migration 055 has not been applied yet
  const { data, error } = await supabase
    .from("people")
    .select("cross_zone")
    .is("deleted_at", null);

  if (error) {
    throw new Error(`Failed to load zone counts: ${error.message}`);
  }

  for (const row of data ?? []) {
    const zone = row.cross_zone as CrossZone;
    counts[zone] = (counts[zone] ?? 0) + 1;
  }

  return counts;
}

async function getCachedCrossZoneCounts(): Promise<Record<
  CrossZone,
  number
> | null> {
  "use cache";
  cacheTag(CACHE_TAGS.crossZoneCounts);
  cacheLife("minutes");

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) return null;
  return queryCrossZoneCounts(adminClient);
}

export async function getCrossZoneCounts(
  supabase: SupabaseClient
): Promise<Record<CrossZone, number>> {
  const cached = await getCachedCrossZoneCounts();
  if (cached !== null) return cached;
  return queryCrossZoneCounts(supabase);
}

export async function createPerson(
  supabase: SupabaseClient,
  input: CreatePersonInput
): Promise<Person> {
  const normalizedZone = input.cross_zone?.trim() || null;
  const derivedStage =
    input.engagement_stage ??
    (normalizedZone
      ? input.status === "Member"
        ? "Member"
        : input.status === "Person of Peace"
          ? "Person of Peace"
          : "Community"
      : "Gathering Attendee");

  const payload = {
    full_name: input.full_name.trim(),
    age: input.age,
    gender: input.gender,
    mobile_number: input.mobile_number?.trim() || null,
    social_media: input.social_media?.trim() || null,
    cross_zone: normalizedZone,
    level: input.level,
    status: input.status,
    engagement_stage: derivedStage,
    regular_attendee_date: input.regular_attendee_date?.trim() || null,
    salvation_shared_date: input.salvation_shared_date?.trim() || null,
    accepted_christ_date: input.accepted_christ_date?.trim() || null,
    current_action_step: input.current_action_step ?? null,
  };

  const { data, error } = await supabase
    .from("people")
    .insert(payload)
    .select(PEOPLE_COLUMNS)
    .single();

  if (error) {
    throw new Error(`Failed to create person: ${error.message}`);
  }

  const created = data as Person;

  // Special case: if created without a Cross Zone (cross_zone = null),
  // automatically enroll in the matching Church Level as their primary ministry grouping.
  if (!normalizedZone) {
    const { data: gatherings } = await supabase
      .from("gatherings")
      .select("id, levels")
      .eq("is_active", true);

    const matchingGathering = (gatherings ?? []).find(
      (g) => Array.isArray(g.levels) && g.levels.includes(input.level)
    );

    if (matchingGathering) {
      await supabase.from("gathering_members").upsert(
        {
          gathering_id: matchingGathering.id as string,
          person_id: created.id,
        },
        { onConflict: "gathering_id,person_id", ignoreDuplicates: true }
      );
    }
  }

  return created;
}

export async function updatePerson(
  supabase: SupabaseClient,
  id: string,
  input: UpdatePersonInput
): Promise<Person> {
  const payload: Record<string, unknown> = {};

  if (input.full_name !== undefined) payload.full_name = input.full_name.trim();
  if (input.age !== undefined) payload.age = input.age;
  if (input.gender !== undefined) payload.gender = input.gender;
  if (input.age !== undefined && input.gender !== undefined) {
    payload.is_pending_profile = false;
  }
  if (input.mobile_number !== undefined) {
    payload.mobile_number = input.mobile_number?.trim() || null;
  }
  if (input.social_media !== undefined) {
    payload.social_media = input.social_media?.trim() || null;
  }
  if (input.cross_zone !== undefined) {
    payload.cross_zone = input.cross_zone?.trim() || null;
  }
  if (input.level !== undefined) payload.level = input.level;
  if (input.status !== undefined) payload.status = input.status;
  if (input.engagement_stage !== undefined) {
    payload.engagement_stage = input.engagement_stage;
  }
  if (input.regular_attendee_date !== undefined) {
    payload.regular_attendee_date = input.regular_attendee_date?.trim() || null;
  }
  if (input.salvation_shared_date !== undefined) {
    payload.salvation_shared_date = input.salvation_shared_date?.trim() || null;
  }
  if (input.accepted_christ_date !== undefined) {
    payload.accepted_christ_date = input.accepted_christ_date?.trim() || null;
  }
  if (input.current_action_step !== undefined) {
    payload.current_action_step = input.current_action_step ?? null;
  }

  const { data, error } = await supabase
    .from("people")
    .update(payload)
    .eq("id", id)
    .is("deleted_at", null)
    .select(PEOPLE_COLUMNS)
    .single();

  if (error) {
    throw new Error(`Failed to update person: ${error.message}`);
  }

  return data as Person;
}

export async function softDeletePerson(
  supabase: SupabaseClient,
  id: string
): Promise<void> {
  const { error } = await supabase
    .from("people")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .is("deleted_at", null);

  if (error) {
    throw new Error(`Failed to delete person: ${error.message}`);
  }
}

export async function hardDeletePersonWithRelatedRecords(
  supabase: SupabaseClient,
  id: string
): Promise<void> {
  const relatedTables = [
    "person_action_steps",
    "gathering_attendance",
    "gathering_members",
    "attendance_records",
    "ministry_notes",
  ] as const;

  for (const table of relatedTables) {
    const { error } = await supabase.from(table).delete().eq("person_id", id);
    if (error && error.code !== "42P01") {
      throw new Error(
        `Failed to remove related ${table} records: ${error.message}`
      );
    }
  }

  const { error } = await supabase.from("people").delete().eq("id", id);
  if (error) {
    throw new Error(`Failed to permanently delete person: ${error.message}`);
  }
}

export async function getPersonActionSteps(
  supabase: SupabaseClient,
  personId: string
): Promise<PersonActionStep[]> {
  const { data, error } = await supabase
    .from("person_action_steps")
    .select(ACTION_STEP_COLUMNS)
    .eq("person_id", personId)
    .is("deleted_at", null)
    .order("action_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Failed to load journey history: ${error.message}`);
  }

  return (data ?? []) as PersonActionStep[];
}

export async function getPersonActionStepById(
  supabase: SupabaseClient,
  stepId: string,
  personId: string
): Promise<PersonActionStep | null> {
  const { data, error } = await supabase
    .from("person_action_steps")
    .select(ACTION_STEP_COLUMNS)
    .eq("id", stepId)
    .eq("person_id", personId)
    .maybeSingle();

  if (error || !data) return null;
  return data as PersonActionStep;
}

async function syncCurrentActionStep(
  supabase: SupabaseClient,
  personId: string
): Promise<ActionStep | null> {
  const { data } = await supabase
    .from("person_action_steps")
    .select("action_step")
    .eq("person_id", personId)
    .is("deleted_at", null)
    .order("action_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const latestStep = (data?.action_step as ActionStep | undefined) ?? null;

  await supabase
    .from("people")
    .update({ current_action_step: latestStep })
    .eq("id", personId);

  return latestStep;
}

export async function createPersonActionStep(
  supabase: SupabaseClient,
  personId: string,
  input: { action_step: ActionStep; action_date: string; remarks?: string },
  createdBy: string
): Promise<{ step: PersonActionStep; current_action_step: ActionStep | null }> {
  const { data, error } = await supabase
    .from("person_action_steps")
    .insert({
      person_id: personId,
      action_step: input.action_step,
      action_date: input.action_date,
      remarks: input.remarks?.trim() || null,
      created_by: createdBy,
    })
    .select(ACTION_STEP_COLUMNS)
    .single();

  if (error) {
    throw new Error(`Failed to add action step: ${error.message}`);
  }

  const current_action_step = await syncCurrentActionStep(supabase, personId);
  return { step: data as PersonActionStep, current_action_step };
}

export async function updatePersonActionStep(
  supabase: SupabaseClient,
  stepId: string,
  personId: string,
  input: { action_step: ActionStep; action_date: string; remarks?: string }
): Promise<{ step: PersonActionStep; current_action_step: ActionStep | null }> {
  const { data, error } = await supabase
    .from("person_action_steps")
    .update({
      action_step: input.action_step,
      action_date: input.action_date,
      remarks: input.remarks?.trim() || null,
    })
    .eq("id", stepId)
    .eq("person_id", personId)
    .select(ACTION_STEP_COLUMNS)
    .single();

  if (error) {
    throw new Error(`Failed to update action step: ${error.message}`);
  }

  const current_action_step = await syncCurrentActionStep(supabase, personId);
  return { step: data as PersonActionStep, current_action_step };
}

export async function softDeletePersonActionStep(
  supabase: SupabaseClient,
  stepId: string,
  personId: string,
  deletedBy: string,
  reason: string
): Promise<{ current_action_step: ActionStep | null }> {
  const { error } = await supabase
    .from("person_action_steps")
    .update({
      deleted_at: new Date().toISOString(),
      deleted_by: deletedBy,
      deletion_reason: reason.trim(),
    })
    .eq("id", stepId)
    .eq("person_id", personId);

  if (error) {
    throw new Error(`Failed to delete action step: ${error.message}`);
  }

  const current_action_step = await syncCurrentActionStep(supabase, personId);
  return { current_action_step };
}

export async function restorePersonActionStep(
  supabase: SupabaseClient,
  stepId: string,
  personId: string
): Promise<{ step: PersonActionStep; current_action_step: ActionStep | null }> {
  const { data, error } = await supabase
    .from("person_action_steps")
    .update({
      deleted_at: null,
      deleted_by: null,
      deletion_reason: null,
    })
    .eq("id", stepId)
    .eq("person_id", personId)
    .select(ACTION_STEP_COLUMNS)
    .single();

  if (error) {
    throw new Error(`Failed to restore action step: ${error.message}`);
  }

  const current_action_step = await syncCurrentActionStep(supabase, personId);
  return { step: data as PersonActionStep, current_action_step };
}

export async function unlockPersonActionStep(
  supabase: SupabaseClient,
  stepId: string,
  personId: string,
  unlockedBy: string,
  reason: string
): Promise<PersonActionStep> {
  const { data, error } = await supabase
    .from("person_action_steps")
    .update({
      unlocked_at: new Date().toISOString(),
      unlocked_by: unlockedBy,
      unlock_reason: reason.trim(),
    })
    .eq("id", stepId)
    .eq("person_id", personId)
    .select(ACTION_STEP_COLUMNS)
    .single();

  if (error) {
    throw new Error(`Failed to unlock action step: ${error.message}`);
  }

  return data as PersonActionStep;
}

/**
 * Dynamically compute monthly journey & action step report for a given year/month.
 */
export async function getMonthlyJourneyReport(
  supabase: SupabaseClient,
  year: number,
  month: number,
  crossZone: CrossZone | "all" = "all"
): Promise<MonthlyJourneyReport> {
  const paddedMonth = String(month).padStart(2, "0");
  const startDate = `${year}-${paddedMonth}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const endDate = `${year}-${paddedMonth}-${String(lastDay).padStart(2, "0")}`;

  let peopleQuery = supabase
    .from("people")
    .select(
      "id, regular_attendee_date, salvation_shared_date, accepted_christ_date"
    )
    .is("deleted_at", null);

  if (crossZone !== "all") {
    peopleQuery = peopleQuery.eq("cross_zone", crossZone);
  }

  const { data: peopleRows, error: peopleError } = await peopleQuery;
  if (peopleError) {
    throw new Error(`Failed to load milestone counts: ${peopleError.message}`);
  }

  const rows = peopleRows ?? [];
  const inMonth = (d: string | null) =>
    Boolean(d && d >= startDate && d <= endDate);

  const salvation_shared_count = rows.filter((r) =>
    inMonth(r.salvation_shared_date)
  ).length;
  const accepted_christ_count = rows.filter((r) =>
    inMonth(r.accepted_christ_date)
  ).length;
  const regular_attendee_count = rows.filter((r) =>
    inMonth(r.regular_attendee_date)
  ).length;

  const action_step_counts = Object.fromEntries(
    ACTION_STEPS.map((s) => [s, 0])
  ) as Record<ActionStep, number>;

  const personIds = rows.map((r) => r.id);
  if (personIds.length > 0) {
    let stepsQuery = supabase
      .from("person_action_steps")
      .select("action_step, person_id")
      .is("deleted_at", null)
      .gte("action_date", startDate)
      .lte("action_date", endDate);

    if (crossZone !== "all") {
      stepsQuery = stepsQuery.in("person_id", personIds);
    }

    const { data: stepRows, error: stepError } = await stepsQuery;
    if (stepError) {
      throw new Error(`Failed to load action step counts: ${stepError.message}`);
    }

    const activeIds = new Set(personIds);
    for (const s of stepRows ?? []) {
      if (!activeIds.has(s.person_id)) continue;
      const step = s.action_step as ActionStep;
      if (step in action_step_counts) {
        action_step_counts[step] += 1;
      }
    }
  }

  return {
    year,
    month,
    cross_zone: crossZone,
    salvation_shared_count,
    accepted_christ_count,
    regular_attendee_count,
    action_step_counts,
  };
}

/**
 * Bulk-creates person_action_steps history records for multiple people
 * and syncs each person's current_action_step.
 */
export async function bulkCreatePersonActionSteps(
  supabase: SupabaseClient,
  personIds: string[],
  input: {
    action_step: ActionStep;
    action_date: string;
    remarks?: string | null;
  },
  createdBy: string | null
): Promise<{ updatedCount: number }> {
  if (personIds.length === 0) return { updatedCount: 0 };

  const uniqueIds = Array.from(new Set(personIds));
  const payload = uniqueIds.map((personId) => ({
    person_id: personId,
    action_step: input.action_step,
    action_date: input.action_date,
    remarks: input.remarks?.trim() || null,
    created_by: createdBy,
  }));

  const { error: insertError } = await supabase
    .from("person_action_steps")
    .insert(payload);

  if (insertError) {
    throw new Error(`Failed to save action steps: ${insertError.message}`);
  }

  // Sync current_action_step in batch: 1 SELECT + grouped UPDATEs by latest step
  const { data: allSteps } = await supabase
    .from("person_action_steps")
    .select("person_id, action_step")
    .in("person_id", uniqueIds)
    .is("deleted_at", null)
    .order("action_date", { ascending: false })
    .order("created_at", { ascending: false });

  const latestByPerson = new Map<string, ActionStep | null>();
  for (const row of allSteps ?? []) {
    const pid = row.person_id as string;
    if (!latestByPerson.has(pid)) {
      latestByPerson.set(pid, row.action_step as ActionStep);
    }
  }

  const idsByStep = new Map<ActionStep | null, string[]>();
  for (const id of uniqueIds) {
    const step = latestByPerson.get(id) ?? input.action_step;
    const list = idsByStep.get(step);
    if (list) {
      list.push(id);
    } else {
      idsByStep.set(step, [id]);
    }
  }

  await Promise.all(
    Array.from(idsByStep.entries()).map(([step, ids]) =>
      supabase
        .from("people")
        .update({ current_action_step: step })
        .in("id", ids)
    )
  );

  return { updatedCount: uniqueIds.length };
}

const MONTHLY_SUMMARY_COLUMNS =
  "id, cross_zone, year, month, previous_update, challenges, next_plan, action_steps, prayer_requests, created_by, updated_by, created_at, updated_at";

/**
 * Fetch monthly summaries for a Cross Zone, newest first.
 */
export async function getCrossZoneMonthlySummaries(
  supabase: SupabaseClient,
  crossZone: CrossZone
): Promise<CrossZoneMonthlySummary[]> {
  const { data, error } = await supabase
    .from("cross_zone_monthly_summaries")
    .select(MONTHLY_SUMMARY_COLUMNS)
    .eq("cross_zone", crossZone)
    .order("year", { ascending: false })
    .order("month", { ascending: false });

  if (error) {
    throw new Error(`Failed to load monthly summaries: ${error.message}`);
  }

  return (data ?? []) as CrossZoneMonthlySummary[];
}

/**
 * Create or update a monthly summary for a Cross Zone + year + month.
 */
export async function saveCrossZoneMonthlySummary(
  supabase: SupabaseClient,
  input: SaveMonthlySummaryInput,
  actorId: string
): Promise<CrossZoneMonthlySummary> {
  const { data: existing } = await supabase
    .from("cross_zone_monthly_summaries")
    .select("id")
    .eq("cross_zone", input.cross_zone)
    .eq("year", input.year)
    .eq("month", input.month)
    .maybeSingle();

  if (existing?.id) {
    const { data, error } = await supabase
      .from("cross_zone_monthly_summaries")
      .update({
        previous_update: input.previous_update.trim(),
        challenges: input.challenges.trim(),
        next_plan: input.next_plan.trim(),
        action_steps: input.action_steps.trim(),
        prayer_requests: input.prayer_requests.trim(),
        updated_by: actorId,
      })
      .eq("id", existing.id)
      .select(MONTHLY_SUMMARY_COLUMNS)
      .single();

    if (error) {
      throw new Error(`Failed to update monthly summary: ${error.message}`);
    }
    return data as CrossZoneMonthlySummary;
  }

  const { data, error } = await supabase
    .from("cross_zone_monthly_summaries")
    .insert({
      cross_zone: input.cross_zone,
      year: input.year,
      month: input.month,
      previous_update: input.previous_update.trim(),
      challenges: input.challenges.trim(),
      next_plan: input.next_plan.trim(),
      action_steps: input.action_steps.trim(),
      prayer_requests: input.prayer_requests.trim(),
      created_by: actorId,
      updated_by: actorId,
    })
    .select(MONTHLY_SUMMARY_COLUMNS)
    .single();

  if (error) {
    throw new Error(`Failed to save monthly summary: ${error.message}`);
  }
  return data as CrossZoneMonthlySummary;
}
