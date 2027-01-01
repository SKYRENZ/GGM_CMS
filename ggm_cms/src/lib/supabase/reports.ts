import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { canViewReports, getReportScope } from "@/lib/auth/permissions";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSatelliteChurchesWithZones } from "@/lib/supabase/churches";
import { CACHE_TAGS } from "@/lib/cache/tags";
import type { UserProfile } from "@/types/auth";
import {
  ACTION_STEPS,
  compareLevels,
  CROSS_ZONES,
  LEVELS,
  type ActionStep,
  type CrossZone,
  type Level,
  type PersonStatus,
} from "@/types/people";
import type {
  ActivityTrendPoint,
  CoreActivityType,
  CrossZoneChartPoint,
  CrossZoneMatrixData,
  CrossZoneMatrixRow,
  FollowUpReportData,
  LevelChartPoint,
  MonthlyGrowthPoint,
  ReportFilters,
  ReportPersonRow,
  ReportsChartsStageData,
  ReportsDashboardData,
  ReportsSummaryStageData,
  SatelliteChurchChartPoint,
  ZoneFollowUpItem,
  ZoneHealthStatus,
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

interface RpcReportPayload {
  summary: ReportsDashboardData["summary"];
  by_church?: SatelliteChurchChartPoint[];
  by_cross_zone: CrossZoneChartPoint[];
  by_level: LevelChartPoint[];
  monthly_growth: MonthlyGrowthPoint[];
}

async function resolveEffectiveReportScope(
  supabase: SupabaseClient,
  profile: UserProfile
) {
  const scope = getReportScope(profile);
  if (
    (profile.role === "level_pastor" || profile.role === "level_head") &&
    !scope.lockedChurchId
  ) {
    const churches = await getSatelliteChurchesWithZones(supabase);
    const matched = churches.find((c) =>
      c.cross_zones.some((z) => z.name === profile.assigned_cross_zone)
    );
    if (matched) {
      return {
        ...scope,
        lockedChurchId: matched.id,
        lockedChurchName: matched.name,
        scopeLabel: `${matched.name} (All Levels & Cross Zones)`,
      };
    }
    return {
      ...scope,
      lockedChurchId: "__unassigned__",
      lockedChurchName: null,
    };
  }
  return scope;
}

async function querySummaryAndCharts(
  supabase: SupabaseClient,
  effectiveZone: CrossZone | "all",
  effectiveLevel: Level | "all",
  filters: ReportFilters,
  scopeLabel: string,
  lockedCrossZone: CrossZone | null,
  lockedLevel: Level | null,
  lockedChurchId: string | null = null,
  lockedChurchName: string | null = null
): Promise<ReportsDashboardData> {
  const { month, year, status, action_step, satellite_church_id } = filters;
  const effectiveChurchId =
    satellite_church_id && satellite_church_id !== "all"
      ? satellite_church_id
      : null;

  // 1. Try fast database-side aggregation RPC first
  const { data: rpcData, error: rpcError } = await supabase.rpc(
    "get_reports_summary_and_charts",
    {
      p_month: month === "all" ? null : month,
      p_year: year === "all" ? null : year,
      p_cross_zone: effectiveZone === "all" ? null : effectiveZone,
      p_level: effectiveLevel === "all" ? null : effectiveLevel,
      p_status: status === "all" ? null : status,
      p_action_step: action_step === "all" ? null : action_step,
      p_satellite_church_id: effectiveChurchId,
    }
  );

  if (
    !rpcError &&
    rpcData &&
    typeof rpcData === "object" &&
    "summary" in rpcData &&
    rpcData.summary
  ) {
    const payload = rpcData as RpcReportPayload;
    const s = payload.summary;
    const zoneMap = new Map(
      (payload.by_cross_zone ?? []).map((z) => [z.cross_zone, z.count])
    );
    const levelMap = new Map(
      (payload.by_level ?? []).map((l) => [l.level, l.count])
    );

    const allZoneNames = Array.from(
      new Set([...CROSS_ZONES, ...Array.from(zoneMap.keys())])
    );
    const byCrossZone: CrossZoneChartPoint[] = allZoneNames
      .map((z) => ({
        cross_zone: z,
        count: zoneMap.get(z) ?? 0,
      }))
      .filter(
        (item) =>
          (effectiveZone === "all" || item.cross_zone === effectiveZone) &&
          (zoneMap.has(item.cross_zone) ||
            (CROSS_ZONES as readonly string[]).includes(item.cross_zone))
      );

    const byLevel: LevelChartPoint[] = LEVELS.map((l) => ({
      level: l,
      count: levelMap.get(l) ?? 0,
    })).filter((item) => effectiveLevel === "all" || item.level === effectiveLevel);

    return {
      summary: {
        total_people: s.total_people ?? 0,
        communities: s.communities ?? 0,
        persons_of_peace: s.persons_of_peace ?? 0,
        members: s.members ?? 0,
        regular_attendees: s.regular_attendees ?? 0,
        salvation_shared: s.salvation_shared ?? 0,
        accepted_christ: s.accepted_christ ?? 0,
        action_steps: (s.action_steps ?? {}) as Record<ActionStep, number>,
      },
      charts: {
        byChurch: payload.by_church ?? [],
        byCrossZone,
        byLevel,
        monthlyGrowth: payload.monthly_growth ?? [],
      },
      appliedScope: {
        lockedChurchId,
        lockedChurchName,
        lockedCrossZone,
        lockedLevel,
        scopeLabel,
      },
    };
  }

  // 2. Fallback: minimal-column parallel queries if RPC migration is not yet applied
  const churches = await getSatelliteChurchesWithZones(supabase);
  const churchZoneFilter = effectiveChurchId
    ? churches
        .find((c) => c.id === effectiveChurchId)
        ?.cross_zones.map((z) => z.name) ?? []
    : null;

  let peopleQuery = supabase
    .from("people")
    .select(
      "id, cross_zone, level, status, current_action_step, regular_attendee_date, salvation_shared_date, accepted_christ_date, created_at"
    )
    .is("deleted_at", null);

  if (effectiveZone !== "all") {
    peopleQuery = peopleQuery.eq("cross_zone", effectiveZone);
  } else if (churchZoneFilter !== null) {
    peopleQuery =
      churchZoneFilter.length > 0
        ? peopleQuery.in("cross_zone", churchZoneFilter)
        : peopleQuery.eq("cross_zone", "__none__");
  }
  if (effectiveLevel !== "all") {
    peopleQuery = peopleQuery.eq("level", effectiveLevel);
  }
  if (status !== "all") {
    peopleQuery = peopleQuery.eq("status", status);
  }
  if (action_step !== "all") {
    peopleQuery = peopleQuery.eq("current_action_step", action_step);
  }

  const includeMembers =
    (status === "all" || status === "Member") && action_step === "all";

  let membersQuery = includeMembers
    ? supabase
        .from("profiles")
        .select(
          "id, assigned_cross_zone, assigned_level, date_joined_ministry, created_at"
        )
        .eq("approval_status", "approved")
        .eq("status", "Active")
    : null;

  if (membersQuery && effectiveZone !== "all") {
    membersQuery = membersQuery.eq("assigned_cross_zone", effectiveZone);
  } else if (membersQuery && churchZoneFilter !== null) {
    membersQuery =
      churchZoneFilter.length > 0
        ? membersQuery.in("assigned_cross_zone", churchZoneFilter)
        : membersQuery.eq("assigned_cross_zone", "__none__");
  }
  if (membersQuery && effectiveLevel !== "all") {
    membersQuery = membersQuery.eq("assigned_level", effectiveLevel);
  }

  const [peopleRes, membersRes] = await Promise.all([
    peopleQuery,
    membersQuery ?? Promise.resolve({ data: [], error: null }),
  ]);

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
  const isAllTime = year === "all" && month === "all";

  const baseCombined = [
    ...rawPeople.map((p) => ({
      cross_zone: p.cross_zone as CrossZone,
      level: p.level as string,
      status: p.status as PersonStatus | "Member",
      created_at: p.created_at as string,
    })),
    ...rawMembers.map((m) => ({
      cross_zone: m.assigned_cross_zone as CrossZone,
      level: (m.assigned_level as string | null) ?? "Unassigned",
      status: "Member" as const,
      created_at:
        (m.date_joined_ministry as string | null) ?? (m.created_at as string),
    })),
  ];

  const filteredCombined = baseCombined.filter((r) =>
    isAllTime ? true : matchesPeriod(r.created_at, year, month)
  );

  const actionStepCounts = Object.fromEntries(
    ACTION_STEPS.map((s) => [s, 0])
  ) as Record<ActionStep, number>;

  if (isAllTime) {
    for (const p of rawPeople) {
      const step = p.current_action_step as ActionStep | null;
      if (step && step in actionStepCounts) {
        actionStepCounts[step] += 1;
      }
    }
  } else if (rawPeople.length > 0) {
    const personIds = rawPeople.map((p) => p.id as string);
    let stepQuery = supabase
      .from("person_action_steps")
      .select("person_id, action_step, action_date")
      .is("deleted_at", null)
      .in("person_id", personIds);

    if (action_step !== "all") {
      stepQuery = stepQuery.eq("action_step", action_step);
    }

    const { data: stepRows } = await stepQuery;
    const seenPerStep = new Map<ActionStep, Set<string>>();
    for (const row of stepRows ?? []) {
      if (!matchesPeriod(row.action_date as string, year, month)) continue;
      const step = row.action_step as ActionStep;
      const set = seenPerStep.get(step) ?? new Set<string>();
      set.add(row.person_id as string);
      seenPerStep.set(step, set);
    }
    for (const [step, set] of seenPerStep.entries()) {
      if (step in actionStepCounts) actionStepCounts[step] = set.size;
    }
  }

  const zoneCounts = Object.fromEntries(
    CROSS_ZONES.map((z) => [z, 0])
  ) as Record<CrossZone, number>;
  const levelCounts: Record<string, number> = Object.fromEntries(
    LEVELS.map((l) => [l, 0])
  );

  for (const row of filteredCombined) {
    zoneCounts[row.cross_zone] = (zoneCounts[row.cross_zone] ?? 0) + 1;
    if (row.level !== "Unassigned") {
      levelCounts[row.level] = (levelCounts[row.level] ?? 0) + 1;
    }
  }

  const monthlyMap = new Map<
    string,
    { communities: number; persons_of_peace: number; members: number }
  >();
  for (const row of baseCombined) {
    if (year !== "all" && Number(row.created_at.slice(0, 4)) !== year) continue;
    const key = getYearMonthKey(row.created_at);
    if (!key) continue;
    const bucket = monthlyMap.get(key) ?? {
      communities: 0,
      persons_of_peace: 0,
      members: 0,
    };
    if (row.status === "Community") bucket.communities += 1;
    else if (row.status === "Person of Peace") bucket.persons_of_peace += 1;
    else bucket.members += 1;
    monthlyMap.set(key, bucket);
  }

  return {
    summary: {
      total_people: filteredCombined.length,
      communities: filteredCombined.filter((r) => r.status === "Community")
        .length,
      persons_of_peace: filteredCombined.filter(
        (r) => r.status === "Person of Peace"
      ).length,
      members: filteredCombined.filter((r) => r.status === "Member").length,
      regular_attendees: rawPeople.filter((p) =>
        matchesPeriod(p.regular_attendee_date as string | null, year, month)
      ).length,
      salvation_shared: rawPeople.filter((p) =>
        matchesPeriod(p.salvation_shared_date as string | null, year, month)
      ).length,
      accepted_christ: rawPeople.filter((p) =>
        matchesPeriod(p.accepted_christ_date as string | null, year, month)
      ).length,
      action_steps: actionStepCounts,
    },
    charts: {
      byChurch: churches
        .filter(
          (c) => !effectiveChurchId || c.id === effectiveChurchId
        )
        .map((c) => ({
          satellite_church_id: c.id,
          satellite_church_name: c.name,
          count: c.cross_zones.reduce(
            (sum, z) => sum + (zoneCounts[z.name] ?? 0),
            0
          ),
        })),
      byCrossZone: Array.from(
        new Set([
          ...churches.flatMap((c) => c.cross_zones.map((z) => z.name)),
          ...Object.keys(zoneCounts),
        ])
      )
        .map((z) => ({
          cross_zone: z,
          count: zoneCounts[z] ?? 0,
        }))
        .filter(
          (item) =>
            (effectiveZone === "all" || item.cross_zone === effectiveZone) &&
            (churchZoneFilter === null ||
              churchZoneFilter.includes(item.cross_zone))
        ),
      byLevel: LEVELS.map((l) => ({
        level: l,
        count: levelCounts[l] ?? 0,
      })).filter(
        (item) => effectiveLevel === "all" || item.level === effectiveLevel
      ),
      monthlyGrowth: Array.from(monthlyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-12)
        .map(([sortKey, counts]) => ({
          sortKey,
          month: formatMonthLabel(sortKey),
          ...counts,
        })),
    },
    appliedScope: {
      lockedChurchId,
      lockedChurchName,
      lockedCrossZone,
      lockedLevel,
      scopeLabel,
    },
  };
}

async function tryQuerySummaryFromViews(
  supabase: SupabaseClient,
  effectiveZone: CrossZone | "all",
  effectiveLevel: Level | "all",
  filters: ReportFilters
): Promise<ReportsSummaryStageData["summary"] | null> {
  const { month, year, status, action_step, satellite_church_id } = filters;
  const isUnfiltered =
    (!satellite_church_id || satellite_church_id === "all") &&
    effectiveZone === "all" &&
    effectiveLevel === "all" &&
    status === "all" &&
    action_step === "all";

  if (!isUnfiltered) return null;

  // All-time church-wide summary: read directly from views + mv_action_step_totals
  if (month === "all" && year === "all") {
    const [peopleRes, milestoneRes, stepRes] = await Promise.all([
      supabase
        .from("v_people_summary")
        .select("total_people, communities, persons_of_peace, members")
        .maybeSingle(),
      supabase
        .from("v_milestone_summary")
        .select("regular_attendees, salvation_shared, accepted_christ")
        .maybeSingle(),
      supabase.from("mv_action_step_totals").select("action_step, total_people"),
    ]);

    if (
      peopleRes.error ||
      milestoneRes.error ||
      stepRes.error ||
      !peopleRes.data ||
      !milestoneRes.data
    ) {
      return null;
    }

    const actionSteps = Object.fromEntries(
      ACTION_STEPS.map((s) => [s, 0])
    ) as Record<ActionStep, number>;
    for (const row of stepRes.data ?? []) {
      const step = row.action_step as ActionStep;
      if (step in actionSteps) {
        actionSteps[step] = (row.total_people as number) ?? 0;
      }
    }

    return {
      total_people: (peopleRes.data.total_people as number) ?? 0,
      communities: (peopleRes.data.communities as number) ?? 0,
      persons_of_peace: (peopleRes.data.persons_of_peace as number) ?? 0,
      members: (peopleRes.data.members as number) ?? 0,
      regular_attendees: (milestoneRes.data.regular_attendees as number) ?? 0,
      salvation_shared: (milestoneRes.data.salvation_shared as number) ?? 0,
      accepted_christ: (milestoneRes.data.accepted_christ as number) ?? 0,
      action_steps: actionSteps,
    };
  }

  return null;
}

async function tryQueryChartsFromMVs(
  supabase: SupabaseClient,
  effectiveZone: CrossZone | "all",
  effectiveLevel: Level | "all",
  filters: ReportFilters
): Promise<ReportsChartsStageData | null> {
  const { month, year, status, action_step, satellite_church_id } = filters;
  const canUseMVs =
    month === "all" &&
    year === "all" &&
    status === "all" &&
    action_step === "all" &&
    (!satellite_church_id || satellite_church_id === "all");

  if (!canUseMVs) return null;

  const [zoneRes, levelRes, growthRes] = await Promise.all([
    effectiveZone === "all"
      ? supabase
          .from("mv_cross_zone_totals")
          .select("cross_zone, total_people")
      : supabase
          .from("mv_cross_zone_totals")
          .select("cross_zone, total_people")
          .eq("cross_zone", effectiveZone),
    effectiveLevel === "all"
      ? supabase.from("mv_level_totals").select("level, total_people")
      : supabase
          .from("mv_level_totals")
          .select("level, total_people")
          .eq("level", effectiveLevel),
    effectiveZone === "all" && effectiveLevel === "all"
      ? supabase
          .from("mv_monthly_growth")
          .select(
            "sort_key, month_label, communities, persons_of_peace, members"
          )
          .order("sort_key", { ascending: false })
          .limit(12)
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (zoneRes.error || levelRes.error || growthRes.error) {
    return null;
  }

  // If scoped by zone or level, monthly growth still needs scoped RPC/query
  if (effectiveZone !== "all" || effectiveLevel !== "all") {
    return null;
  }

  const zoneMap = new Map(
    (zoneRes.data ?? []).map((z) => [
      z.cross_zone as CrossZone,
      (z.total_people as number) ?? 0,
    ])
  );
  const levelMap = new Map(
    (levelRes.data ?? []).map((l) => [
      l.level as string,
      (l.total_people as number) ?? 0,
    ])
  );

  const churches = await getSatelliteChurchesWithZones(supabase);

  return {
    byChurch: churches.map((c) => ({
      satellite_church_id: c.id,
      satellite_church_name: c.name,
      count: c.cross_zones.reduce(
        (sum, z) => sum + (zoneMap.get(z.name) ?? 0),
        0
      ),
    })),
    byCrossZone: Array.from(
      new Set([
        ...churches.flatMap((c) => c.cross_zones.map((z) => z.name)),
        ...Array.from(zoneMap.keys()),
      ])
    ).map((z) => ({
      cross_zone: z,
      count: zoneMap.get(z) ?? 0,
    })),
    byLevel: LEVELS.map((l) => ({
      level: l,
      count: levelMap.get(l) ?? 0,
    })),
    monthlyGrowth: (growthRes.data ?? [])
      .slice()
      .sort((a, b) =>
        String(a.sort_key).localeCompare(String(b.sort_key))
      )
      .map((g) => ({
        sortKey: g.sort_key as string,
        month: g.month_label as string,
        communities: (g.communities as number) ?? 0,
        persons_of_peace: (g.persons_of_peace as number) ?? 0,
        members: (g.members as number) ?? 0,
      })),
  };
}

async function getCachedSummaryStage(
  effectiveZone: CrossZone | "all",
  effectiveLevel: Level | "all",
  filters: ReportFilters,
  scopeLabel: string,
  lockedCrossZone: CrossZone | null,
  lockedLevel: Level | null,
  lockedChurchId: string | null,
  lockedChurchName: string | null
): Promise<ReportsSummaryStageData | null> {
  "use cache";
  cacheTag(CACHE_TAGS.reportsAll, CACHE_TAGS.reportsSummary);
  if (effectiveZone !== "all") {
    cacheTag(CACHE_TAGS.reportsZone(effectiveZone));
  }
  if (effectiveLevel !== "all") {
    cacheTag(CACHE_TAGS.reportsLevel(effectiveLevel));
  }
  // Stage 1 Summary refreshes every 60 seconds
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) return null;

  const viewSummary = await tryQuerySummaryFromViews(
    adminClient,
    effectiveZone,
    effectiveLevel,
    filters
  );
  if (viewSummary) {
    return {
      summary: viewSummary,
      appliedScope: {
        lockedChurchId,
        lockedChurchName,
        lockedCrossZone,
        lockedLevel,
        scopeLabel,
      },
    };
  }

  const full = await querySummaryAndCharts(
    adminClient,
    effectiveZone,
    effectiveLevel,
    filters,
    scopeLabel,
    lockedCrossZone,
    lockedLevel,
    lockedChurchId,
    lockedChurchName
  );
  return { summary: full.summary, appliedScope: full.appliedScope };
}

async function getCachedChartsStage(
  effectiveZone: CrossZone | "all",
  effectiveLevel: Level | "all",
  filters: ReportFilters,
  scopeLabel: string,
  lockedCrossZone: CrossZone | null,
  lockedLevel: Level | null,
  lockedChurchId: string | null,
  lockedChurchName: string | null
): Promise<ReportsChartsStageData | null> {
  "use cache";
  cacheTag(CACHE_TAGS.reportsAll, CACHE_TAGS.reportsCharts);
  if (effectiveZone !== "all") {
    cacheTag(CACHE_TAGS.reportsZone(effectiveZone));
  }
  if (effectiveLevel !== "all") {
    cacheTag(CACHE_TAGS.reportsLevel(effectiveLevel));
  }
  // Stage 2 Charts refresh every 5 minutes
  cacheLife({ stale: 60, revalidate: 300, expire: 900 });

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) return null;

  const mvCharts = await tryQueryChartsFromMVs(
    adminClient,
    effectiveZone,
    effectiveLevel,
    filters
  );
  if (mvCharts) return mvCharts;

  const full = await querySummaryAndCharts(
    adminClient,
    effectiveZone,
    effectiveLevel,
    filters,
    scopeLabel,
    lockedCrossZone,
    lockedLevel,
    lockedChurchId,
    lockedChurchName
  );
  return full.charts;
}

export const getReportsSummaryStage = cache(
  async (
    supabase: SupabaseClient,
    profile: UserProfile,
    rawFilters: ReportFilters
  ): Promise<ReportsSummaryStageData> => {
    if (!canViewReports(profile.role)) {
      throw new Error("You do not have permission to view Reports.");
    }

    const scope = await resolveEffectiveReportScope(supabase, profile);
    const effectiveChurchId =
      scope.lockedChurchId ?? rawFilters.satellite_church_id ?? "all";
    const effectiveZone = scope.lockedCrossZone ?? rawFilters.cross_zone;
    const effectiveLevel = scope.lockedLevel ?? rawFilters.level;
    const normalizedFilters: ReportFilters = {
      ...rawFilters,
      satellite_church_id: effectiveChurchId,
      cross_zone: effectiveZone,
      level: effectiveLevel,
    };

    const cached = await getCachedSummaryStage(
      effectiveZone,
      effectiveLevel,
      normalizedFilters,
      scope.scopeLabel,
      scope.lockedCrossZone,
      scope.lockedLevel,
      scope.lockedChurchId,
      scope.lockedChurchName
    );
    if (cached !== null) return cached;

    const viewSummary = await tryQuerySummaryFromViews(
      supabase,
      effectiveZone,
      effectiveLevel,
      normalizedFilters
    );
    if (viewSummary) {
      return {
        summary: viewSummary,
        appliedScope: {
          lockedChurchId: scope.lockedChurchId,
          lockedChurchName: scope.lockedChurchName,
          lockedCrossZone: scope.lockedCrossZone,
          lockedLevel: scope.lockedLevel,
          scopeLabel: scope.scopeLabel,
        },
      };
    }

    const full = await querySummaryAndCharts(
      supabase,
      effectiveZone,
      effectiveLevel,
      normalizedFilters,
      scope.scopeLabel,
      scope.lockedCrossZone,
      scope.lockedLevel,
      scope.lockedChurchId,
      scope.lockedChurchName
    );
    return { summary: full.summary, appliedScope: full.appliedScope };
  }
);

async function queryActivityTrends(
  supabase: SupabaseClient,
  effectiveZone: CrossZone | "all",
  effectiveLevel: Level | "all",
  filters: ReportFilters
): Promise<ActivityTrendPoint[]> {
  const { year, satellite_church_id } = filters;
  const effectiveChurchId =
    satellite_church_id && satellite_church_id !== "all"
      ? satellite_church_id
      : null;

  let allowedZones: string[] | null = null;
  if (effectiveZone !== "all") {
    allowedZones = [effectiveZone];
  } else if (effectiveChurchId) {
    const churches = await getSatelliteChurchesWithZones(supabase);
    allowedZones =
      churches
        .find((c) => c.id === effectiveChurchId)
        ?.cross_zones.map((z) => z.name) ?? [];
    if (allowedZones.length === 0) return [];
  }

  const needsPeopleScope = Boolean(allowedZones) || effectiveLevel !== "all";

  let stepQuery = needsPeopleScope
    ? supabase
        .from("person_action_steps")
        .select("action_step, action_date, people!inner(cross_zone, level, deleted_at)")
        .is("deleted_at", null)
        .is("people.deleted_at", null)
        .in("action_step", [
          "Kidstory",
          "Nuggets of Truth",
          "Share the Gospel",
          "Seed Group",
        ])
    : supabase
        .from("person_action_steps")
        .select("action_step, action_date")
        .is("deleted_at", null)
        .in("action_step", [
          "Kidstory",
          "Nuggets of Truth",
          "Share the Gospel",
          "Seed Group",
        ]);

  if (allowedZones) {
    stepQuery = stepQuery.in("people.cross_zone", allowedZones);
  }
  if (effectiveLevel !== "all") {
    stepQuery = stepQuery.eq("people.level", effectiveLevel);
  }

  if (year !== "all") {
    stepQuery = stepQuery
      .gte("action_date", `${year}-01-01`)
      .lte("action_date", `${year}-12-31`);
  }

  const { data: stepRows, error: sErr } = await stepQuery;
  if (sErr || !stepRows) return [];

  const bucketMap = new Map<
    string,
    {
      kidstory: number;
      nuggets_of_truth: number;
      share_the_gospel: number;
      seed_group: number;
    }
  >();

  for (const row of stepRows) {
    const key = getYearMonthKey(row.action_date as string | null);
    if (!key) continue;
    const bucket = bucketMap.get(key) ?? {
      kidstory: 0,
      nuggets_of_truth: 0,
      share_the_gospel: 0,
      seed_group: 0,
    };
    const step = row.action_step as string;
    if (step === "Kidstory") bucket.kidstory += 1;
    else if (step === "Nuggets of Truth") bucket.nuggets_of_truth += 1;
    else if (step === "Share the Gospel") bucket.share_the_gospel += 1;
    else if (step === "Seed Group") bucket.seed_group += 1;
    bucketMap.set(key, bucket);
  }

  return Array.from(bucketMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([sortKey, counts]) => ({
      sortKey,
      month: formatMonthLabel(sortKey),
      ...counts,
    }));
}

async function getCachedActivityTrends(
  effectiveZone: CrossZone | "all",
  effectiveLevel: Level | "all",
  filters: ReportFilters
): Promise<ActivityTrendPoint[] | null> {
  "use cache";
  cacheTag(CACHE_TAGS.reportsAll, CACHE_TAGS.reportsCharts);
  if (effectiveZone !== "all") cacheTag(CACHE_TAGS.reportsZone(effectiveZone));
  if (effectiveLevel !== "all") cacheTag(CACHE_TAGS.reportsLevel(effectiveLevel));
  cacheLife("minutes");

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) return null;

  return queryActivityTrends(adminClient, effectiveZone, effectiveLevel, filters);
}

export const getReportsChartsStage = cache(
  async (
    supabase: SupabaseClient,
    profile: UserProfile,
    rawFilters: ReportFilters
  ): Promise<ReportsChartsStageData> => {
    if (!canViewReports(profile.role)) {
      throw new Error("You do not have permission to view Reports.");
    }

    const scope = await resolveEffectiveReportScope(supabase, profile);
    const effectiveChurchId =
      scope.lockedChurchId ?? rawFilters.satellite_church_id ?? "all";
    const effectiveZone = scope.lockedCrossZone ?? rawFilters.cross_zone;
    const effectiveLevel = scope.lockedLevel ?? rawFilters.level;
    const normalizedFilters: ReportFilters = {
      ...rawFilters,
      satellite_church_id: effectiveChurchId,
      cross_zone: effectiveZone,
      level: effectiveLevel,
    };

    const [cached, cachedTrends] = await Promise.all([
      getCachedChartsStage(
        effectiveZone,
        effectiveLevel,
        normalizedFilters,
        scope.scopeLabel,
        scope.lockedCrossZone,
        scope.lockedLevel,
        scope.lockedChurchId,
        scope.lockedChurchName
      ),
      getCachedActivityTrends(effectiveZone, effectiveLevel, normalizedFilters),
    ]);

    const resolveActivityTrends = async () =>
      cachedTrends ??
      queryActivityTrends(
        supabase,
        effectiveZone,
        effectiveLevel,
        normalizedFilters
      );

    if (cached !== null) {
      return { ...cached, activityTrends: await resolveActivityTrends() };
    }

    const mvCharts = await tryQueryChartsFromMVs(
      supabase,
      effectiveZone,
      effectiveLevel,
      normalizedFilters
    );
    if (mvCharts) {
      return { ...mvCharts, activityTrends: await resolveActivityTrends() };
    }

    const full = await querySummaryAndCharts(
      supabase,
      effectiveZone,
      effectiveLevel,
      normalizedFilters,
      scope.scopeLabel,
      scope.lockedCrossZone,
      scope.lockedLevel,
      scope.lockedChurchId,
      scope.lockedChurchName
    );
    return { ...full.charts, activityTrends: await resolveActivityTrends() };
  }
);

export async function getReportsDashboardData(
  supabase: SupabaseClient,
  profile: UserProfile,
  rawFilters: ReportFilters
): Promise<ReportsDashboardData> {
  const [summaryStage, charts] = await Promise.all([
    getReportsSummaryStage(supabase, profile, rawFilters),
    getReportsChartsStage(supabase, profile, rawFilters),
  ]);
  return {
    summary: summaryStage.summary,
    charts,
    appliedScope: summaryStage.appliedScope,
  };
}

/**
 * Progressive on-demand loader for Drill-Down & Exports.
 * Never preloaded on initial page render.
 */
export async function getReportDrilldownRows(
  supabase: SupabaseClient,
  profile: UserProfile,
  rawFilters: ReportFilters,
  metricKey: string
): Promise<ReportPersonRow[]> {
  if (!canViewReports(profile.role)) {
    throw new Error("You do not have permission to view Reports.");
  }

  const scope = await resolveEffectiveReportScope(supabase, profile);
  const effectiveZone = scope.lockedCrossZone ?? rawFilters.cross_zone;
  const effectiveLevel = scope.lockedLevel ?? rawFilters.level;
  const effectiveChurchId =
    scope.lockedChurchId ?? rawFilters.satellite_church_id ?? "all";
  const { month, year, status, action_step } = rawFilters;
  const isAllTime = year === "all" && month === "all";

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

  const isActionStepMetric = metricKey.startsWith("action_step:");
  const targetActionStep = isActionStepMetric
    ? (metricKey.slice("action_step:".length) as ActionStep)
    : null;
  const isLevelMetric = metricKey.startsWith("level:");
  const targetLevel = isLevelMetric
    ? (metricKey.slice("level:".length) as Level)
    : null;

  const needsPeople = metricKey !== "members";
  const needsMembers =
    (metricKey === "total_people" || metricKey === "members") &&
    (status === "all" || status === "Member") &&
    action_step === "all" &&
    (!rawFilters.engagement_stage || rawFilters.engagement_stage === "all") &&
    !isLevelMetric;

  let peopleQuery = needsPeople
    ? supabase
        .from("people")
        .select(
          "id, full_name, cross_zone, level, status, engagement_stage, current_action_step, regular_attendee_date, salvation_shared_date, accepted_christ_date, created_at"
        )
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
    : null;

  if (peopleQuery) {
    if (effectiveZone !== "all") {
      peopleQuery = peopleQuery.eq("cross_zone", effectiveZone);
    } else if (churchZoneFilter !== null) {
      peopleQuery =
        churchZoneFilter.length > 0
          ? peopleQuery.in("cross_zone", churchZoneFilter)
          : peopleQuery.eq("cross_zone", "__none__");
    }
    if (targetLevel) {
      peopleQuery = peopleQuery.eq("level", targetLevel);
    } else if (effectiveLevel !== "all") {
      peopleQuery = peopleQuery.eq("level", effectiveLevel);
    }
    if (rawFilters.engagement_stage && rawFilters.engagement_stage !== "all") {
      peopleQuery = peopleQuery.eq("engagement_stage", rawFilters.engagement_stage);
    }
    if (metricKey === "communities") {
      peopleQuery = peopleQuery.eq("status", "Community");
    } else if (metricKey === "persons_of_peace") {
      peopleQuery = peopleQuery.eq("status", "Person of Peace");
    } else if (status !== "all" && status !== "Member") {
      peopleQuery = peopleQuery.eq("status", status);
    }
    if (action_step !== "all") {
      peopleQuery = peopleQuery.eq("current_action_step", action_step);
    }
    if (targetActionStep && isAllTime) {
      peopleQuery = peopleQuery.eq("current_action_step", targetActionStep);
    }
    if (metricKey === "regular_attendees") {
      peopleQuery = peopleQuery.not("regular_attendee_date", "is", null);
    } else if (metricKey === "salvation_shared") {
      peopleQuery = peopleQuery.not("salvation_shared_date", "is", null);
    } else if (metricKey === "accepted_christ") {
      peopleQuery = peopleQuery.not("accepted_christ_date", "is", null);
    }
  }

  let membersQuery = needsMembers
    ? supabase
        .from("profiles")
        .select(
          "id, full_name, username, assigned_cross_zone, assigned_level, date_joined_ministry, created_at"
        )
        .eq("approval_status", "approved")
        .eq("status", "Active")
        .order("created_at", { ascending: false })
    : null;

  if (membersQuery) {
    if (effectiveZone !== "all") {
      membersQuery = membersQuery.eq("assigned_cross_zone", effectiveZone);
    } else if (churchZoneFilter !== null) {
      membersQuery =
        churchZoneFilter.length > 0
          ? membersQuery.in("assigned_cross_zone", churchZoneFilter)
          : membersQuery.eq("assigned_cross_zone", "__none__");
    }
    if (effectiveLevel !== "all") {
      membersQuery = membersQuery.eq("assigned_level", effectiveLevel);
    }
  }

  const [peopleRes, membersRes] = await Promise.all([
    peopleQuery ?? Promise.resolve({ data: [], error: null }),
    membersQuery ?? Promise.resolve({ data: [], error: null }),
  ]);

  if (peopleRes.error) {
    throw new Error(`Failed to load records: ${peopleRes.error.message}`);
  }
  if (membersRes.error) {
    throw new Error(`Failed to load members: ${membersRes.error.message}`);
  }

  const rawPeople = peopleRes.data ?? [];
  const rawMembers = membersRes.data ?? [];

  // Fetch action dates only when needed for an action step drill-down
  const actionDateByPerson = new Map<string, string>();
  if (targetActionStep && rawPeople.length > 0) {
    const personIds = rawPeople.map((p) => p.id as string);
    const { data: stepRows } = await supabase
      .from("person_action_steps")
      .select("person_id, action_date")
      .is("deleted_at", null)
      .in("person_id", personIds)
      .eq("action_step", targetActionStep)
      .order("action_date", { ascending: false });

    for (const s of stepRows ?? []) {
      const pid = s.person_id as string;
      const d = s.action_date as string;
      if (!isAllTime && !matchesPeriod(d, year, month)) continue;
      if (!actionDateByPerson.has(pid)) {
        actionDateByPerson.set(pid, d);
      }
    }
  }

  const peopleRows: ReportPersonRow[] = [];
  for (const p of rawPeople) {
    const id = p.id as string;
    if (metricKey === "regular_attendees") {
      if (!matchesPeriod(p.regular_attendee_date as string | null, year, month)) {
        continue;
      }
    } else if (metricKey === "salvation_shared") {
      if (!matchesPeriod(p.salvation_shared_date as string | null, year, month)) {
        continue;
      }
    } else if (metricKey === "accepted_christ") {
      if (!matchesPeriod(p.accepted_christ_date as string | null, year, month)) {
        continue;
      }
    } else if (targetActionStep) {
      if (action_step !== "all" && action_step !== targetActionStep) continue;
      if (!isAllTime && !actionDateByPerson.has(id)) continue;
    } else if (!isAllTime) {
      if (!matchesPeriod(p.created_at as string, year, month)) continue;
    }

    peopleRows.push({
      id,
      full_name: p.full_name as string,
      cross_zone: (p.cross_zone as CrossZone | null) ?? "Unassigned",
      level: p.level as Level,
      status: p.status as PersonStatus,
      engagement_stage:
        (p as { engagement_stage?: ReportPersonRow["engagement_stage"] })
          .engagement_stage ?? null,
      current_action_step: (p.current_action_step as ActionStep | null) ?? null,
      regular_attendee_date: (p.regular_attendee_date as string | null) ?? null,
      salvation_shared_date: (p.salvation_shared_date as string | null) ?? null,
      accepted_christ_date: (p.accepted_christ_date as string | null) ?? null,
      action_date: actionDateByPerson.get(id) ?? null,
      created_at: p.created_at as string,
    });
  }

  const memberRows: ReportPersonRow[] = [];
  for (const m of rawMembers) {
    const createdAt =
      (m.date_joined_ministry as string | null) ?? (m.created_at as string);
    if (!isAllTime && !matchesPeriod(createdAt, year, month)) continue;

    memberRows.push({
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
      created_at: createdAt,
    });
  }

  return [...peopleRows, ...memberRows].sort(
    (a, b) =>
      compareLevels(a.level, b.level) ||
      a.full_name.localeCompare(b.full_name)
  );
}

const CORE_FOLLOWUP_ACTIVITIES: readonly CoreActivityType[] = [
  "Kidstory",
  "Nuggets of Truth",
  "Share the Gospel",
  "Seed Group",
];

function formatYearMonthLong(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

async function computeFollowUpReportData(
  supabase: SupabaseClient,
  effectiveZone: CrossZone | "all",
  effectiveLevel: Level | "all",
  rawFilters: ReportFilters
): Promise<FollowUpReportData> {
  const effectiveChurchId =
    rawFilters.satellite_church_id && rawFilters.satellite_church_id !== "all"
      ? rawFilters.satellite_church_id
      : null;

  const now = new Date();
  const targetYear =
    rawFilters.year === "all" ? now.getFullYear() : rawFilters.year;
  const targetMonth =
    rawFilters.month === "all" ? now.getMonth() + 1 : rawFilters.month;
  const expectedPeriodLabel = formatYearMonthLong(targetYear, targetMonth);

  const paddedMonth = String(targetMonth).padStart(2, "0");
  const startDate = `${targetYear}-${paddedMonth}-01`;
  const lastDay = new Date(targetYear, targetMonth, 0).getDate();
  const endDate = `${targetYear}-${paddedMonth}-${String(lastDay).padStart(2, "0")}`;

  const churches = await getSatelliteChurchesWithZones(supabase);
  const scopedZones: Array<{
    zoneName: string;
    churchId: string;
    churchName: string;
    leaderNames: string[];
  }> = [];

  for (const church of churches) {
    if (effectiveChurchId && church.id !== effectiveChurchId) continue;
    for (const z of church.cross_zones) {
      if (effectiveZone !== "all" && z.name !== effectiveZone) continue;
      scopedZones.push({
        zoneName: z.name,
        churchId: church.id,
        churchName: church.name,
        leaderNames:
          z.leader_names && z.leader_names.length > 0
            ? z.leader_names
            : z.leader_name
              ? [z.leader_name]
              : [],
      });
    }
  }

  const zoneNames = scopedZones.map((z) => z.zoneName);
  if (zoneNames.length === 0) {
    return {
      expected_period_label: expectedPeriodLabel,
      zones: [],
      missing_monthly_summary: [],
      missing_by_activity: {
        Kidstory: [],
        "Nuggets of Truth": [],
        "Share the Gospel": [],
        "Seed Group": [],
      },
    };
  }

  let peopleQuery = supabase
    .from("people")
    .select("id, cross_zone")
    .is("deleted_at", null)
    .in("cross_zone", zoneNames);

  if (effectiveLevel !== "all") {
    peopleQuery = peopleQuery.eq("level", effectiveLevel);
  }

  const [summariesRes, peopleRes, leadersRes] = await Promise.all([
    supabase
      .from("cross_zone_monthly_summaries")
      .select("cross_zone, year, month, updated_at")
      .in("cross_zone", zoneNames)
      .order("year", { ascending: false })
      .order("month", { ascending: false }),
    peopleQuery,
    supabase
      .from("profiles")
      .select("full_name, username, assigned_cross_zone, role, roles")
      .eq("approval_status", "approved")
      .eq("status", "Active")
      .in("assigned_cross_zone", zoneNames)
      .or("role.eq.cross_zone_leader,roles.cs.{cross_zone_leader}"),
  ]);

  const peopleByZone = new Map<string, string[]>();
  const zoneByPersonId = new Map<string, string>();
  const allPersonIds: string[] = [];

  for (const p of peopleRes.data ?? []) {
    const id = p.id as string;
    const zone = p.cross_zone as string;
    allPersonIds.push(id);
    zoneByPersonId.set(id, zone);
    const list = peopleByZone.get(zone) ?? [];
    list.push(id);
    peopleByZone.set(zone, list);
  }

  const { data: stepRows } =
    allPersonIds.length > 0
      ? await supabase
          .from("person_action_steps")
          .select("person_id, action_step, action_date")
          .is("deleted_at", null)
          .in("person_id", allPersonIds)
          .order("action_date", { ascending: false })
      : { data: [] };

  const lastActionDateByZone = new Map<string, string>();
  const periodActivityByZone = new Map<string, Set<CoreActivityType>>();

  for (const row of stepRows ?? []) {
    const pid = row.person_id as string;
    const zone = zoneByPersonId.get(pid);
    if (!zone) continue;

    const actionDate = row.action_date as string;
    const prevLatest = lastActionDateByZone.get(zone);
    if (!prevLatest || actionDate > prevLatest) {
      lastActionDateByZone.set(zone, actionDate);
    }

    if (actionDate >= startDate && actionDate <= endDate) {
      const step = row.action_step as CoreActivityType;
      if (CORE_FOLLOWUP_ACTIVITIES.includes(step)) {
        const set = periodActivityByZone.get(zone) ?? new Set<CoreActivityType>();
        set.add(step);
        periodActivityByZone.set(zone, set);
      }
    }
  }

  const summaryByZone = new Map<
    string,
    {
      hasTarget: boolean;
      latestLabel: string | null;
      latestUpdatedAt: string | null;
    }
  >();

  for (const s of summariesRes.data ?? []) {
    const zone = s.cross_zone as string;
    const y = s.year as number;
    const m = s.month as number;
    const updatedAt = s.updated_at as string;

    const current = summaryByZone.get(zone) ?? {
      hasTarget: false,
      latestLabel: null,
      latestUpdatedAt: null,
    };

    if (!current.latestLabel) {
      current.latestLabel = formatYearMonthLong(y, m);
      current.latestUpdatedAt = updatedAt;
    }
    if (y === targetYear && m === targetMonth) {
      current.hasTarget = true;
    }
    summaryByZone.set(zone, current);
  }

  const czLeadersByZone = new Map<string, string[]>();
  for (const pr of leadersRes.data ?? []) {
    const zone = pr.assigned_cross_zone as string;
    const label = ((pr.full_name as string | null) || (pr.username as string)) ?? "";
    if (!label) continue;
    const list = czLeadersByZone.get(zone) ?? [];
    if (!list.includes(label)) list.push(label);
    czLeadersByZone.set(zone, list);
  }

  const items: ZoneFollowUpItem[] = scopedZones.map((z) => {
    const sumInfo = summaryByZone.get(z.zoneName);
    const hasMonthlySummary = sumInfo?.hasTarget ?? false;
    const recordedSet = periodActivityByZone.get(z.zoneName) ?? new Set();
    const missingActivities = CORE_FOLLOWUP_ACTIVITIES.filter(
      (a) => !recordedSet.has(a)
    );

    let health: ZoneHealthStatus = "complete";
    if (!hasMonthlySummary && missingActivities.length >= 3) {
      health = "critical";
    } else if (!hasMonthlySummary || missingActivities.length > 0) {
      health = "attention";
    }

    const combinedLeaders: string[] = [...z.leaderNames];
    for (const name of czLeadersByZone.get(z.zoneName) ?? []) {
      if (!combinedLeaders.includes(name)) combinedLeaders.push(name);
    }
    const crossZoneLeader =
      combinedLeaders.length > 0 ? combinedLeaders.join(", ") : null;

    return {
      cross_zone: z.zoneName,
      church_id: z.churchId,
      church_name: z.churchName,
      cross_zone_leader: crossZoneLeader,
      assigned_leaders: combinedLeaders,
      expected_period_label: expectedPeriodLabel,
      has_monthly_summary: hasMonthlySummary,
      last_monthly_summary_label: sumInfo?.latestLabel ?? null,
      last_monthly_summary_updated_at: sumInfo?.latestUpdatedAt ?? null,
      last_action_step_date: lastActionDateByZone.get(z.zoneName) ?? null,
      missing_activities: missingActivities,
      health,
    };
  });

  const missingByActivity: Record<CoreActivityType, ZoneFollowUpItem[]> = {
    Kidstory: items.filter((i) => i.missing_activities.includes("Kidstory")),
    "Nuggets of Truth": items.filter((i) =>
      i.missing_activities.includes("Nuggets of Truth")
    ),
    "Share the Gospel": items.filter((i) =>
      i.missing_activities.includes("Share the Gospel")
    ),
    "Seed Group": items.filter((i) =>
      i.missing_activities.includes("Seed Group")
    ),
  };

  return {
    expected_period_label: expectedPeriodLabel,
    zones: items,
    missing_monthly_summary: items.filter((i) => !i.has_monthly_summary),
    missing_by_activity: missingByActivity,
  };
}

async function getCachedFollowUpReportData(
  effectiveZone: CrossZone | "all",
  effectiveLevel: Level | "all",
  filters: ReportFilters
): Promise<FollowUpReportData | null> {
  "use cache";
  cacheTag(CACHE_TAGS.reportsAll, CACHE_TAGS.reportsSummary);
  if (effectiveZone !== "all") cacheTag(CACHE_TAGS.reportsZone(effectiveZone));
  if (effectiveLevel !== "all") cacheTag(CACHE_TAGS.reportsLevel(effectiveLevel));
  cacheLife("minutes");

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) return null;

  return computeFollowUpReportData(
    adminClient,
    effectiveZone,
    effectiveLevel,
    filters
  );
}

const MATRIX_ACTION_STEPS: Array<{ step: ActionStep; label: string }> = [
  { step: "Kidstory", label: "Kidstory" },
  { step: "Nuggets of Truth", label: "Nuggets of Truth" },
  { step: "Share the Gospel", label: "Share the Gospel" },
  { step: "Seed Group", label: "Seed Group" },
  { step: "Visitation (CARE)", label: "Visitation (CARE)" },
  { step: "Discipleship Group", label: "Discipleship Group" },
  { step: "Special Events", label: "Special Events" },
];

const PREFERRED_ZONE_ORDER = [
  "Bethel",
  "Zion",
  "Emmaus",
  "Mt. Moriah",
  "Jordan",
  "Jerusalem",
  "Ephraim",
  "Bethany",
  "Shiloh",
];

async function computeCrossZoneActivityMatrix(
  supabase: SupabaseClient,
  effectiveZone: CrossZone | "all",
  effectiveLevel: Level | "all",
  filters: ReportFilters
): Promise<CrossZoneMatrixData> {
  // Run churches, people, and (when not church-filtered) action steps in parallel (1 RTT).
  const isChurchScoped =
    effectiveZone === "all" &&
    Boolean(filters.satellite_church_id && filters.satellite_church_id !== "all");

  let peopleQuery = supabase
    .from("people")
    .select("id, cross_zone")
    .is("deleted_at", null);

  if (effectiveZone !== "all") {
    peopleQuery = peopleQuery.eq("cross_zone", effectiveZone);
  }
  if (effectiveLevel !== "all") {
    peopleQuery = peopleQuery.eq("level", effectiveLevel);
  }
  if (filters.status !== "all" && filters.status !== "Member") {
    peopleQuery = peopleQuery.eq("status", filters.status);
  }

  let stepQuery = supabase
    .from("person_action_steps")
    .select("person_id, action_step, action_date")
    .is("deleted_at", null)
    .in(
      "action_step",
      MATRIX_ACTION_STEPS.map((m) => m.step)
    );

  if (filters.year !== "all" && filters.month !== "all") {
    const padded = String(filters.month).padStart(2, "0");
    const lastDay = new Date(filters.year, filters.month, 0).getDate();
    stepQuery = stepQuery
      .gte("action_date", `${filters.year}-${padded}-01`)
      .lte("action_date", `${filters.year}-${padded}-${String(lastDay).padStart(2, "0")}`);
  } else if (filters.year !== "all") {
    stepQuery = stepQuery
      .gte("action_date", `${filters.year}-01-01`)
      .lte("action_date", `${filters.year}-12-31`);
  }

  const [churches, peopleRes, stepsRes] = await Promise.all([
    getSatelliteChurchesWithZones(supabase),
    peopleQuery,
    stepQuery,
  ]);

  const allKnownZones = new Set<string>(PREFERRED_ZONE_ORDER);
  let churchZones: string[] | null = null;

  for (const ch of churches) {
    for (const z of ch.cross_zones) {
      allKnownZones.add(z.name);
    }
    if (isChurchScoped && ch.id === filters.satellite_church_id) {
      churchZones = ch.cross_zones.map((z) => z.name);
    }
  }

  const churchZoneSet = churchZones ? new Set(churchZones) : null;
  const zoneByPersonId = new Map<string, string>();
  for (const p of peopleRes.data ?? []) {
    const zone = p.cross_zone as string | null;
    if (!zone) continue;
    if (churchZoneSet && !churchZoneSet.has(zone)) continue;
    zoneByPersonId.set(p.id as string, zone);
    allKnownZones.add(zone);
  }

  const orderedZones = Array.from(allKnownZones).filter((z) => {
    if (effectiveZone !== "all") return z === effectiveZone;
    if (churchZones !== null) return churchZones.includes(z);
    return true;
  });

  orderedZones.sort((a, b) => {
    const ia = PREFERRED_ZONE_ORDER.indexOf(a);
    const ib = PREFERRED_ZONE_ORDER.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });

  const countsMap = new Map<ActionStep, Map<string, number>>();
  for (const item of MATRIX_ACTION_STEPS) {
    countsMap.set(item.step, new Map());
  }

  const seenPerStepZone = new Map<string, Set<string>>();
  for (const row of stepsRes.data ?? []) {
    const pid = row.person_id as string;
    const zone = zoneByPersonId.get(pid);
    if (!zone) continue;
    const step = row.action_step as ActionStep;
    const key = `${step}::${zone}`;
    let seen = seenPerStepZone.get(key);
    if (!seen) {
      seen = new Set();
      seenPerStepZone.set(key, seen);
    }
    if (seen.has(pid)) continue;
    seen.add(pid);

    const zoneMap = countsMap.get(step);
    if (zoneMap) {
      zoneMap.set(zone, (zoneMap.get(zone) ?? 0) + 1);
    }
  }

  const rows: CrossZoneMatrixRow[] = MATRIX_ACTION_STEPS.map(({ step, label }) => {
    const zoneMap = countsMap.get(step) ?? new Map<string, number>();
    const byZone: Record<string, number> = {};
    let total = 0;
    for (const z of orderedZones) {
      const c = zoneMap.get(z) ?? 0;
      byZone[z] = c;
      total += c;
    }
    return { action_step: step, label, total, byZone };
  });

  return { zones: orderedZones, rows };
}

async function getCachedCrossZoneActivityMatrix(
  effectiveZone: CrossZone | "all",
  effectiveLevel: Level | "all",
  filters: ReportFilters
): Promise<CrossZoneMatrixData | null> {
  "use cache";
  cacheTag(CACHE_TAGS.reportsAll, CACHE_TAGS.reportsCharts);
  if (effectiveZone !== "all") cacheTag(CACHE_TAGS.reportsZone(effectiveZone));
  if (effectiveLevel !== "all") cacheTag(CACHE_TAGS.reportsLevel(effectiveLevel));
  cacheLife("minutes");

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) return null;

  return computeCrossZoneActivityMatrix(
    adminClient,
    effectiveZone,
    effectiveLevel,
    filters
  );
}

export const getCrossZoneActivityMatrix = cache(
  async (
    supabase: SupabaseClient,
    profile: UserProfile,
    rawFilters: ReportFilters
  ): Promise<CrossZoneMatrixData> => {
    if (!canViewReports(profile.role)) {
      throw new Error("You do not have permission to view Reports.");
    }

    const scope = await resolveEffectiveReportScope(supabase, profile);
    const effectiveZone = scope.lockedCrossZone ?? rawFilters.cross_zone;
    const effectiveLevel = scope.lockedLevel ?? rawFilters.level;
    const normalizedFilters: ReportFilters = {
      ...rawFilters,
      satellite_church_id:
        scope.lockedChurchId ?? rawFilters.satellite_church_id ?? "all",
      cross_zone: effectiveZone,
      level: effectiveLevel,
    };

    const cached = await getCachedCrossZoneActivityMatrix(
      effectiveZone,
      effectiveLevel,
      normalizedFilters
    );
    if (cached !== null) return cached;

    return computeCrossZoneActivityMatrix(
      supabase,
      effectiveZone,
      effectiveLevel,
      normalizedFilters
    );
  }
);

export const getFollowUpReportData = cache(
  async (
    supabase: SupabaseClient,
    profile: UserProfile,
    rawFilters: ReportFilters
  ): Promise<FollowUpReportData> => {
    if (!canViewReports(profile.role)) {
      throw new Error("You do not have permission to view Reports.");
    }

    const scope = await resolveEffectiveReportScope(supabase, profile);
    const effectiveZone = scope.lockedCrossZone ?? rawFilters.cross_zone;
    const effectiveLevel = scope.lockedLevel ?? rawFilters.level;
    const normalizedFilters: ReportFilters = {
      ...rawFilters,
      satellite_church_id:
        scope.lockedChurchId ?? rawFilters.satellite_church_id ?? "all",
      cross_zone: effectiveZone,
      level: effectiveLevel,
    };

    const cached = await getCachedFollowUpReportData(
      effectiveZone,
      effectiveLevel,
      normalizedFilters
    );
    if (cached !== null) return cached;

    return computeFollowUpReportData(
      supabase,
      effectiveZone,
      effectiveLevel,
      normalizedFilters
    );
  }
);
