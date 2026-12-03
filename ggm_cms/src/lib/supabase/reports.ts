import type { SupabaseClient } from "@supabase/supabase-js";
import { canViewReports, getReportScope } from "@/lib/auth/permissions";
import type { UserProfile } from "@/types/auth";
import {
  ACTION_STEPS,
  CROSS_ZONES,
  LEVELS,
  type ActionStep,
  type CrossZone,
  type Level,
  type PersonStatus,
} from "@/types/people";
import type {
  CrossZoneChartPoint,
  LevelChartPoint,
  MonthlyGrowthPoint,
  ReportFilters,
  ReportPersonRow,
  ReportsDashboardData,
} from "@/types/reports";

function matchesPeriod(
  dateStr: string | null | undefined,
  year: number | "all",
  month: number | "all"
): boolean {
  if (!dateStr) return false;
  if (year === "all" && month === "all") return true;
  const parsedYear = Number(dateStr.slice(0, 4));
  const parsedMonth = Number(dateStr.slice(5, 7));
  if (Number.isNaN(parsedYear) || Number.isNaN(parsedMonth)) return false;
  if (year !== "all" && parsedYear !== year) return false;
  if (month !== "all" && parsedMonth !== month) return false;
  return true;
}

function getYearMonthKey(dateStr: string | null | undefined): string | null {
  if (!dateStr || dateStr.length < 7) return null;
  const y = dateStr.slice(0, 4);
  const m = dateStr.slice(5, 7);
  if (!/^\d{4}$/.test(y) || !/^\d{2}$/.test(m)) return null;
  return `${y}-${m}`;
}

function formatMonthLabel(sortKey: string): string {
  const [y, m] = sortKey.split("-");
  const date = new Date(Number(y), Number(m) - 1, 1);
  return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

export async function getReportsDashboardData(
  supabase: SupabaseClient,
  profile: UserProfile,
  rawFilters: ReportFilters
): Promise<ReportsDashboardData> {
  if (!canViewReports(profile.role)) {
    throw new Error("You do not have permission to view Reports.");
  }

  const scope = getReportScope(profile);
  const effectiveZone = scope.lockedCrossZone ?? rawFilters.cross_zone;
  const effectiveLevel = scope.lockedLevel ?? rawFilters.level;
  const { month, year, status, action_step } = rawFilters;

  // 1. Fetch active people scoped by Cross Zone & Level
  let peopleQuery = supabase
    .from("people")
    .select(
      "id, full_name, cross_zone, level, status, current_action_step, regular_attendee_date, salvation_shared_date, accepted_christ_date, created_at"
    )
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (effectiveZone !== "all") {
    peopleQuery = peopleQuery.eq("cross_zone", effectiveZone);
  }
  if (effectiveLevel !== "all") {
    peopleQuery = peopleQuery.eq("level", effectiveLevel);
  }

  // 2. Fetch approved active members/ministers scoped by Cross Zone & Level
  let membersQuery = supabase
    .from("profiles")
    .select(
      "id, full_name, username, assigned_cross_zone, assigned_level, date_joined_ministry, created_at"
    )
    .eq("approval_status", "approved")
    .eq("status", "Active")
    .order("created_at", { ascending: false });

  if (effectiveZone !== "all") {
    membersQuery = membersQuery.eq("assigned_cross_zone", effectiveZone);
  }
  if (effectiveLevel !== "all") {
    membersQuery = membersQuery.eq("assigned_level", effectiveLevel);
  }

  const [peopleRes, membersRes] = await Promise.all([peopleQuery, membersQuery]);

  if (peopleRes.error) {
    throw new Error(`Failed to load people data: ${peopleRes.error.message}`);
  }
  if (membersRes.error) {
    throw new Error(
      `Failed to load members data: ${membersRes.error.message}`
    );
  }

  const rawPeople = peopleRes.data ?? [];
  const rawMembers = membersRes.data ?? [];

  // 3. Fetch action steps for these people so period filtering on action steps is accurate
  const personIds = rawPeople.map((p) => p.id as string);
  const actionStepsByPerson = new Map<
    string,
    Array<{ action_step: ActionStep; action_date: string }>
  >();

  if (personIds.length > 0) {
    const { data: stepRows, error: stepError } = await supabase
      .from("person_action_steps")
      .select("person_id, action_step, action_date")
      .in("person_id", personIds)
      .order("action_date", { ascending: false });

    if (stepError) {
      throw new Error(
        `Failed to load action step records: ${stepError.message}`
      );
    }

    for (const row of stepRows ?? []) {
      const pid = row.person_id as string;
      const list = actionStepsByPerson.get(pid) ?? [];
      list.push({
        action_step: row.action_step as ActionStep,
        action_date: row.action_date as string,
      });
      actionStepsByPerson.set(pid, list);
    }
  }

  // Map raw records to unified ReportPersonRow
  const allPersonRows: ReportPersonRow[] = rawPeople.map((p) => ({
    id: p.id as string,
    full_name: p.full_name as string,
    cross_zone: p.cross_zone as CrossZone,
    level: p.level as Level,
    status: p.status as PersonStatus,
    current_action_step: (p.current_action_step as ActionStep | null) ?? null,
    regular_attendee_date: (p.regular_attendee_date as string | null) ?? null,
    salvation_shared_date: (p.salvation_shared_date as string | null) ?? null,
    accepted_christ_date: (p.accepted_christ_date as string | null) ?? null,
    action_date:
      actionStepsByPerson.get(p.id as string)?.[0]?.action_date ?? null,
    created_at: p.created_at as string,
  }));

  const allMemberRows: ReportPersonRow[] = rawMembers.map((m) => ({
    id: `member-${m.id as string}`,
    full_name: ((m.full_name as string | null) || (m.username as string)) ?? "",
    cross_zone: m.assigned_cross_zone as CrossZone,
    level: (m.assigned_level as Level | null) ?? "Unassigned",
    status: "Member",
    current_action_step: null,
    regular_attendee_date: null,
    salvation_shared_date: null,
    accepted_christ_date: null,
    action_date: null,
    created_at:
      (m.date_joined_ministry as string | null) ?? (m.created_at as string),
  }));

  // Apply Status & Action Step filters (period-independent base for Monthly Growth chart)
  const matchesStatusAndStep = (row: ReportPersonRow): boolean => {
    if (status !== "all" && row.status !== status) return false;
    if (action_step !== "all" && row.current_action_step !== action_step) {
      return false;
    }
    return true;
  };

  const baseCombined = [...allPersonRows, ...allMemberRows].filter(
    matchesStatusAndStep
  );

  // Apply Month/Year filter for primary population
  const isAllTime = year === "all" && month === "all";

  const filteredCombined = baseCombined.filter((row) =>
    isAllTime ? true : matchesPeriod(row.created_at, year, month)
  );

  const communitiesRows = filteredCombined.filter(
    (r) => r.status === "Community"
  );
  const popRows = filteredCombined.filter(
    (r) => r.status === "Person of Peace"
  );
  const memberRows = filteredCombined.filter((r) => r.status === "Member");

  // Ministry Journey Reports (filtered by Month, Year, Cross Zone, Level, Status, Action Step)
  const basePeopleMatchingFilters = allPersonRows.filter(matchesStatusAndStep);

  const regularAttendeeRows = basePeopleMatchingFilters.filter((r) =>
    matchesPeriod(r.regular_attendee_date, year, month)
  );
  const salvationSharedRows = basePeopleMatchingFilters.filter((r) =>
    matchesPeriod(r.salvation_shared_date, year, month)
  );
  const acceptedChristRows = basePeopleMatchingFilters.filter((r) =>
    matchesPeriod(r.accepted_christ_date, year, month)
  );

  // Action Step Reports
  const actionStepCounts = Object.fromEntries(
    ACTION_STEPS.map((step) => [step, 0])
  ) as Record<ActionStep, number>;
  const metricRecords: Record<string, ReportPersonRow[]> = {
    total_people: filteredCombined,
    communities: communitiesRows,
    persons_of_peace: popRows,
    members: memberRows,
    regular_attendees: regularAttendeeRows,
    salvation_shared: salvationSharedRows,
    accepted_christ: acceptedChristRows,
  };

  for (const step of ACTION_STEPS) {
    if (action_step !== "all" && action_step !== step) {
      metricRecords[`action_step:${step}`] = [];
      actionStepCounts[step] = 0;
      continue;
    }

    const matchingRows: ReportPersonRow[] = [];
    for (const person of basePeopleMatchingFilters) {
      if (isAllTime) {
        if (person.current_action_step === step) {
          matchingRows.push(person);
        }
      } else {
        const steps = actionStepsByPerson.get(person.id) ?? [];
        const matchedStep = steps.find(
          (s) =>
            s.action_step === step &&
            matchesPeriod(s.action_date, year, month)
        );
        if (matchedStep) {
          matchingRows.push({
            ...person,
            action_date: matchedStep.action_date,
          });
        }
      }
    }

    metricRecords[`action_step:${step}`] = matchingRows;
    actionStepCounts[step] = matchingRows.length;
  }

  // Charts
  // 1. People by Cross Zone
  const zoneCounts = Object.fromEntries(
    CROSS_ZONES.map((z) => [z, 0])
  ) as Record<CrossZone, number>;
  for (const row of filteredCombined) {
    if (row.cross_zone in zoneCounts) {
      zoneCounts[row.cross_zone] += 1;
    }
  }
  const byCrossZone: CrossZoneChartPoint[] = CROSS_ZONES.map((z) => ({
    cross_zone: z,
    count: zoneCounts[z],
  })).filter((item) => effectiveZone === "all" || item.cross_zone === effectiveZone);

  // 2. People by Level
  const levelCounts: Record<string, number> = Object.fromEntries(
    LEVELS.map((l) => [l, 0])
  );
  for (const row of filteredCombined) {
    if (row.level !== "Unassigned") {
      levelCounts[row.level] = (levelCounts[row.level] ?? 0) + 1;
    }
  }
  const byLevel: LevelChartPoint[] = LEVELS.map((l) => ({
    level: l,
    count: levelCounts[l] ?? 0,
  })).filter((item) => effectiveLevel === "all" || item.level === effectiveLevel);

  // 3. Ministry Growth Trend (uses baseCombined so the trend line shows multi-month growth)
  const monthlyMap = new Map<
    string,
    { communities: number; persons_of_peace: number; members: number }
  >();
  for (const row of baseCombined) {
    if (year !== "all") {
      const y = Number(row.created_at.slice(0, 4));
      if (y !== year) continue;
    }
    const key = getYearMonthKey(row.created_at);
    if (!key) continue;
    const bucket = monthlyMap.get(key) ?? {
      communities: 0,
      persons_of_peace: 0,
      members: 0,
    };
    if (row.status === "Community") bucket.communities += 1;
    else if (row.status === "Person of Peace") bucket.persons_of_peace += 1;
    else if (row.status === "Member") bucket.members += 1;
    monthlyMap.set(key, bucket);
  }

  const monthlyGrowth: MonthlyGrowthPoint[] = Array.from(monthlyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([sortKey, counts]) => ({
      sortKey,
      month: formatMonthLabel(sortKey),
      ...counts,
    }));

  return {
    summary: {
      total_people: filteredCombined.length,
      communities: communitiesRows.length,
      persons_of_peace: popRows.length,
      members: memberRows.length,
      regular_attendees: regularAttendeeRows.length,
      salvation_shared: salvationSharedRows.length,
      accepted_christ: acceptedChristRows.length,
      action_steps: actionStepCounts,
    },
    charts: {
      byCrossZone,
      byLevel,
      monthlyGrowth,
    },
    records: filteredCombined,
    metricRecords,
    appliedScope: scope,
  };
}
