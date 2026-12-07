import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  CrossZoneImpactSummary,
  CrossZoneRecord,
  SatelliteChurch,
  SatelliteChurchWithZones,
} from "@/types/people";

const CHURCH_COLUMNS = "id, name, location, is_active, created_at, updated_at";
const ZONE_COLUMNS =
  "id, name, satellite_church_id, sort_order, is_active, created_at, updated_at";

const FALLBACK_CHURCH_STRUCTURE: SatelliteChurchWithZones[] = [
  {
    id: "fallback-bagong-silang",
    name: "GGM Bagong Silang",
    location: "Bagong Silang, Caloocan",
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

  const [{ data: churches, error: cErr }, { data: zones, error: zErr }] =
    await Promise.all([churchesQuery, zonesQuery]);

  if (cErr || zErr) {
    // Graceful fallback if migration 021 has not yet been applied
    return FALLBACK_CHURCH_STRUCTURE;
  }

  const zonesByChurch = new Map<string, CrossZoneRecord[]>();
  for (const zone of (zones ?? []) as CrossZoneRecord[]) {
    const list = zonesByChurch.get(zone.satellite_church_id) ?? [];
    list.push(zone);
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
