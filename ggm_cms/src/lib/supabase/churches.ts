import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  CrossZoneImpactSummary,
  CrossZoneRecord,
  SatelliteChurch,
  SatelliteChurchWithZones,
} from "@/types/people";

const CHURCH_COLUMNS_LEGACY =
  "id, name, location, is_active, created_at, updated_at";
const CHURCH_COLUMNS_NO_MAIN =
  "id, name, location, map_x, map_y, theme_color, is_active, created_at, updated_at";
const CHURCH_COLUMNS =
  "id, name, location, map_x, map_y, theme_color, is_main, is_active, created_at, updated_at";
const ZONE_COLUMNS_LEGACY =
  "id, name, satellite_church_id, sort_order, is_active, created_at, updated_at";
const ZONE_COLUMNS_NO_MAP =
  "id, name, satellite_church_id, leader_id, sort_order, is_active, created_at, updated_at";
const ZONE_COLUMNS =
  "id, name, satellite_church_id, leader_id, map_x, map_y, map_lat, map_lng, sort_order, is_active, created_at, updated_at";

const FALLBACK_CHURCH_STRUCTURE: SatelliteChurchWithZones[] = [
  {
    id: "fallback-bagong-silang",
    name: "GGM Bagong Silang",
    location: "Bagong Silang, Caloocan",
    is_main: true,
    is_active: true,
    created_at: "",
    updated_at: "",
    cross_zones: [
      "Bethel",
      "Mt. Moriah",
      "Ephraim",
      "Zion",
      "Bethany",
      "Shiloh",
    ].map((name, idx) => ({
      id: `fallback-zone-${name}`,
      name,
      satellite_church_id: "fallback-bagong-silang",
      sort_order: idx + 1,
      is_active: true,
      created_at: "",
      updated_at: "",
    })),
  },
  {
    id: "fallback-towerville",
    name: "GGM Towerville",
    location: "Towerville, San Jose del Monte",
    is_active: true,
    created_at: "",
    updated_at: "",
    cross_zones: [
      {
        id: "fallback-zone-Jerusalem",
        name: "Jerusalem",
        satellite_church_id: "fallback-towerville",
        sort_order: 1,
        is_active: true,
        created_at: "",
        updated_at: "",
      },
    ],
  },
  {
    id: "fallback-camarin",
    name: "GGM Camarin",
    location: "Camarin, Caloocan",
    is_active: true,
    created_at: "",
    updated_at: "",
    cross_zones: [
      {
        id: "fallback-zone-Emmaus",
        name: "Emmaus",
        satellite_church_id: "fallback-camarin",
        sort_order: 1,
        is_active: true,
        created_at: "",
        updated_at: "",
      },
    ],
  },
  {
    id: "fallback-borland",
    name: "GGM Borland",
    location: "Borland",
    is_active: true,
    created_at: "",
    updated_at: "",
    cross_zones: [
      {
        id: "fallback-zone-Jordan",
        name: "Jordan",
        satellite_church_id: "fallback-borland",
        sort_order: 1,
        is_active: true,
        created_at: "",
        updated_at: "",
      },
    ],
  },
  {
    id: "fallback-bicol",
    name: "GGM Bicol",
    location: "Bicol",
    is_active: true,
    created_at: "",
    updated_at: "",
    cross_zones: [],
  },
];

export async function getSatelliteChurchesWithZones(
  supabase: SupabaseClient,
  options: { includeArchived?: boolean } = {}
): Promise<SatelliteChurchWithZones[]> {
  let churchesQuery = supabase
    .from("satellite_churches")
    .select(CHURCH_COLUMNS)
    .order("name", { ascending: true });

  if (!options.includeArchived) {
    churchesQuery = churchesQuery.eq("is_active", true);
  }

  let zonesQuery = supabase
    .from("cross_zones")
    .select(ZONE_COLUMNS)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (!options.includeArchived) {
    zonesQuery = zonesQuery.eq("is_active", true);
  }

  const [primaryChurchesRes, primaryZonesRes] = await Promise.all([
    churchesQuery,
    zonesQuery,
  ]);

  let churches = primaryChurchesRes.data as SatelliteChurch[] | null;
  let cErr = primaryChurchesRes.error;
  if (
    cErr &&
    (cErr.message.includes("is_main") ||
      cErr.message.includes("map_x") ||
      cErr.message.includes("theme_color"))
  ) {
    const fallbackCols = cErr.message.includes("is_main") &&
      !cErr.message.includes("map_x") &&
      !cErr.message.includes("theme_color")
      ? CHURCH_COLUMNS_NO_MAIN
      : CHURCH_COLUMNS_LEGACY;
    let legacyChurchesQuery = supabase
      .from("satellite_churches")
      .select(fallbackCols)
      .order("name", { ascending: true });
    if (!options.includeArchived) {
      legacyChurchesQuery = legacyChurchesQuery.eq("is_active", true);
    }
    const legacyChRes = await legacyChurchesQuery;
    churches = (legacyChRes.data as SatelliteChurch[] | null)?.map((c) => ({
      ...c,
      is_main:
        c.is_main ?? c.name.trim().toLowerCase() === "ggm bagong silang",
    })) ?? null;
    cErr = legacyChRes.error;
  }

  let zones = primaryZonesRes.data as CrossZoneRecord[] | null;
  let zErr = primaryZonesRes.error;

  // Graceful fallback if migration 038 (map_x/map_y) or 026 (leader_id) has not yet been applied
  if (
    zErr &&
    (zErr.message.includes("map_lat") ||
      zErr.message.includes("map_x") ||
      zErr.message.includes("leader_id"))
  ) {
    let fallbackZonesQuery = supabase
      .from("cross_zones")
      .select(
        zErr.message.includes("leader_id")
          ? ZONE_COLUMNS_LEGACY
          : ZONE_COLUMNS_NO_MAP
      )
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });
    if (!options.includeArchived) {
      fallbackZonesQuery = fallbackZonesQuery.eq("is_active", true);
    }
    const legacyRes = await fallbackZonesQuery;
    zones = legacyRes.data as CrossZoneRecord[] | null;
    zErr = legacyRes.error;
  }

  if (cErr || zErr) {
    // Graceful fallback if migration 021 has not yet been applied
    return FALLBACK_CHURCH_STRUCTURE;
  }

  const leaderIds = Array.from(
    new Set(
      (zones ?? [])
        .map((z) => z.leader_id)
        .filter((id): id is string => Boolean(id))
    )
  );

  const leaderNameMap = new Map<string, string>();
  if (leaderIds.length > 0) {
    const { data: leaderProfiles } = await supabase
      .from("profiles")
      .select("id, full_name, username")
      .in("id", leaderIds);
    for (const lp of leaderProfiles ?? []) {
      const display =
        (lp.full_name as string | null)?.trim() ||
        (lp.username as string) ||
        "";
      if (display) {
        leaderNameMap.set(lp.id as string, display);
      }
    }
  }

  // Collect all active users who hold the cross_zone_leader role (single or multi-role)
  // per Cross Zone so multiple Cross Zone Leaders per zone are supported.
  const allZoneNames = (zones ?? []).map((z) => z.name);
  const roleLeadersByZone = new Map<string, Array<{ id: string; name: string }>>();
  if (allZoneNames.length > 0) {
    const { data: roleProfiles } = await supabase
      .from("profiles")
      .select("id, full_name, username, assigned_cross_zone")
      .eq("approval_status", "approved")
      .eq("status", "Active")
      .in("assigned_cross_zone", allZoneNames)
      .or("role.eq.cross_zone_leader,roles.cs.{cross_zone_leader}");

    for (const fp of roleProfiles ?? []) {
      const zoneName = fp.assigned_cross_zone as string | null;
      if (!zoneName) continue;
      const display =
        (fp.full_name as string | null)?.trim() ||
        (fp.username as string) ||
        "";
      if (!display) continue;
      const list = roleLeadersByZone.get(zoneName) ?? [];
      if (!list.some((item) => item.id === (fp.id as string))) {
        list.push({ id: fp.id as string, name: display });
      }
      roleLeadersByZone.set(zoneName, list);
    }
  }

  const zonesByChurch = new Map<string, CrossZoneRecord[]>();
  for (const zone of zones ?? []) {
    const explicitName = zone.leader_id
      ? leaderNameMap.get(zone.leader_id) ?? null
      : null;
    const roleLeaders = roleLeadersByZone.get(zone.name) ?? [];
    const combinedNames: string[] = [];
    if (explicitName) combinedNames.push(explicitName);
    for (const rl of roleLeaders) {
      if (!combinedNames.includes(rl.name)) {
        combinedNames.push(rl.name);
      }
    }
    const enriched: CrossZoneRecord = {
      ...zone,
      leader_id: zone.leader_id ?? roleLeaders[0]?.id ?? null,
      leader_name: combinedNames.length > 0 ? combinedNames.join(", ") : null,
      leader_names: combinedNames,
    };
    const list = zonesByChurch.get(zone.satellite_church_id) ?? [];
    list.push(enriched);
    zonesByChurch.set(zone.satellite_church_id, list);
  }

  return ((churches ?? []) as SatelliteChurch[]).map((church) => ({
    ...church,
    cross_zones: zonesByChurch.get(church.id) ?? [],
  }));
}

export async function createSatelliteChurch(
  supabase: SupabaseClient,
  input: { name: string; location: string }
): Promise<SatelliteChurch> {
  const { data, error } = await supabase
    .from("satellite_churches")
    .insert({
      name: input.name.trim(),
      location: input.location.trim(),
      is_active: true,
    })
    .select(CHURCH_COLUMNS)
    .single();

  if (error) {
    throw new Error(`Failed to create satellite church: ${error.message}`);
  }
  return data as SatelliteChurch;
}

export async function updateSatelliteChurch(
  supabase: SupabaseClient,
  id: string,
  input: { name?: string; location?: string; is_active?: boolean }
): Promise<SatelliteChurch> {
  const payload: Record<string, unknown> = {};
  if (input.name !== undefined) payload.name = input.name.trim();
  if (input.location !== undefined) payload.location = input.location.trim();
  if (input.is_active !== undefined) payload.is_active = input.is_active;

  const { data, error } = await supabase
    .from("satellite_churches")
    .update(payload)
    .eq("id", id)
    .select(CHURCH_COLUMNS)
    .single();

  if (error) {
    throw new Error(`Failed to update satellite church: ${error.message}`);
  }
  return data as SatelliteChurch;
}

export async function setMainSatelliteChurch(
  supabase: SupabaseClient,
  id: string
): Promise<SatelliteChurch> {
  // Clear existing main church designation first so unique index is satisfied
  const { error: clearError } = await supabase
    .from("satellite_churches")
    .update({ is_main: false })
    .eq("is_main", true)
    .neq("id", id);

  if (clearError) {
    throw new Error(
      `Failed to update previous main church designation: ${clearError.message}`
    );
  }

  const { data, error } = await supabase
    .from("satellite_churches")
    .update({ is_main: true })
    .eq("id", id)
    .select(CHURCH_COLUMNS)
    .single();

  if (error) {
    throw new Error(`Failed to set main church: ${error.message}`);
  }
  return data as SatelliteChurch;
}

export async function createCrossZone(
  supabase: SupabaseClient,
  input: { name: string; satellite_church_id: string }
): Promise<CrossZoneRecord> {
  const { data: maxRow } = await supabase
    .from("cross_zones")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextOrder = ((maxRow?.sort_order as number | undefined) ?? 0) + 1;

  const { data, error } = await supabase
    .from("cross_zones")
    .insert({
      name: input.name.trim(),
      satellite_church_id: input.satellite_church_id,
      sort_order: nextOrder,
      is_active: true,
    })
    .select(ZONE_COLUMNS)
    .single();

  if (error) {
    throw new Error(`Failed to create Cross Zone: ${error.message}`);
  }
  return data as CrossZoneRecord;
}

export async function updateCrossZone(
  supabase: SupabaseClient,
  id: string,
  input: { name?: string; is_active?: boolean }
): Promise<CrossZoneRecord> {
  const payload: Record<string, unknown> = {};
  if (input.name !== undefined) payload.name = input.name.trim();
  if (input.is_active !== undefined) payload.is_active = input.is_active;

  const { data, error } = await supabase
    .from("cross_zones")
    .update(payload)
    .eq("id", id)
    .select(ZONE_COLUMNS)
    .single();

  if (error) {
    throw new Error(`Failed to update Cross Zone: ${error.message}`);
  }
  return data as CrossZoneRecord;
}

export async function transferCrossZone(
  supabase: SupabaseClient,
  crossZoneId: string,
  targetChurchId: string
): Promise<CrossZoneRecord> {
  const { data, error } = await supabase
    .from("cross_zones")
    .update({ satellite_church_id: targetChurchId })
    .eq("id", crossZoneId)
    .select(ZONE_COLUMNS)
    .single();

  if (error) {
    throw new Error(`Failed to transfer Cross Zone: ${error.message}`);
  }
  return data as CrossZoneRecord;
}

export async function getCrossZoneById(
  supabase: SupabaseClient,
  crossZoneId: string
): Promise<(CrossZoneRecord & { church_name?: string }) | null> {
  const { data, error } = await supabase
    .from("cross_zones")
    .select(ZONE_COLUMNS)
    .eq("id", crossZoneId)
    .maybeSingle();

  if (error || !data) return null;

  const { data: church } = await supabase
    .from("satellite_churches")
    .select("name")
    .eq("id", data.satellite_church_id)
    .maybeSingle();

  return {
    ...(data as CrossZoneRecord),
    church_name: (church?.name as string | undefined) ?? undefined,
  };
}

export async function getCrossZoneImpactSummary(
  supabase: SupabaseClient,
  crossZoneId: string
): Promise<CrossZoneImpactSummary> {
  const zone = await getCrossZoneById(supabase, crossZoneId);
  if (!zone) {
    throw new Error("Cross Zone not found.");
  }

  const [peopleRes, summariesRes, profilesRes] = await Promise.all([
    supabase
      .from("people")
      .select("id", { count: "exact" })
      .eq("cross_zone", zone.name),
    supabase
      .from("cross_zone_monthly_summaries")
      .select("id", { count: "exact", head: true })
      .eq("cross_zone", zone.name),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("assigned_cross_zone", zone.name),
  ]);

  const peopleIds = (peopleRes.data ?? []).map((p) => p.id as string);
  const peopleCount = peopleRes.count ?? peopleIds.length;
  const monthlySummariesCount = summariesRes.count ?? 0;
  const profilesCount = profilesRes.count ?? 0;

  let actionStepsCount = 0;
  if (peopleIds.length > 0) {
    const { count } = await supabase
      .from("person_action_steps")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null)
      .in("person_id", peopleIds);
    actionStepsCount = count ?? 0;
  }

  return {
    cross_zone_id: zone.id,
    cross_zone_name: zone.name,
    people_count: peopleCount,
    action_steps_count: actionStepsCount,
    monthly_summaries_count: monthlySummariesCount,
    profiles_count: profilesCount,
    can_hard_delete:
      peopleCount === 0 &&
      actionStepsCount === 0 &&
      monthlySummariesCount === 0 &&
      profilesCount === 0,
  };
}

export async function deleteCrossZone(
  supabase: SupabaseClient,
  crossZoneId: string
): Promise<{ name: string }> {
  const impact = await getCrossZoneImpactSummary(supabase, crossZoneId);
  if (!impact.can_hard_delete) {
    throw new Error(
      "Cannot hard delete this Cross Zone because it still contains People, Action Steps, Monthly Summaries, or assigned members. Archive it instead."
    );
  }

  const { error } = await supabase
    .from("cross_zones")
    .delete()
    .eq("id", crossZoneId);

  if (error) {
    throw new Error(`Failed to delete Cross Zone: ${error.message}`);
  }

  return { name: impact.cross_zone_name };
}

export interface CrossZoneLeaderCandidate {
  id: string;
  full_name: string | null;
  username: string;
  role: string;
  roles?: string[] | null;
  assigned_cross_zone: string | null;
}

export async function getCrossZoneLeaderCandidates(
  supabase: SupabaseClient
): Promise<CrossZoneLeaderCandidate[]> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, username, role, roles, assigned_cross_zone")
    .eq("approval_status", "approved")
    .eq("status", "Active")
    .neq("role", "member")
    .order("full_name", { ascending: true, nullsFirst: false });

  if (error || !data) return [];

  const rows = data as CrossZoneLeaderCandidate[];
  return rows.sort((a, b) => {
    const aIsCZL =
      a.role === "cross_zone_leader" || a.roles?.includes("cross_zone_leader")
        ? 0
        : 1;
    const bIsCZL =
      b.role === "cross_zone_leader" || b.roles?.includes("cross_zone_leader")
        ? 0
        : 1;
    if (aIsCZL !== bIsCZL) return aIsCZL - bIsCZL;
    const aName = (a.full_name || a.username).toLowerCase();
    const bName = (b.full_name || b.username).toLowerCase();
    return aName.localeCompare(bName);
  });
}

export async function assignCrossZoneLeader(
  supabase: SupabaseClient,
  crossZoneId: string,
  leaderId: string | null
): Promise<CrossZoneRecord> {
  const { data, error } = await supabase
    .from("cross_zones")
    .update({ leader_id: leaderId })
    .eq("id", crossZoneId)
    .select(ZONE_COLUMNS)
    .single();

  if (error) {
    throw new Error(`Failed to update Cross Zone Leader: ${error.message}`);
  }

  let leaderName: string | null = null;
  if (leaderId) {
    const { data: lp } = await supabase
      .from("profiles")
      .select("full_name, username")
      .eq("id", leaderId)
      .maybeSingle();
    if (lp) {
      leaderName =
        (lp.full_name as string | null)?.trim() ||
        (lp.username as string) ||
        null;
    }
  }

  return {
    ...(data as CrossZoneRecord),
    leader_name: leaderName,
  };
}
