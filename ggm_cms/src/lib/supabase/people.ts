import type { SupabaseClient } from "@supabase/supabase-js";
import {
  CROSS_ZONES,
  type CrossZone,
  type CreatePersonInput,
  type PeopleFilterParams,
  type Person,
  type UpdatePersonInput,
} from "@/types/people";

const PEOPLE_COLUMNS =
  "id, full_name, age, gender, mobile_number, social_media, cross_zone, level, status, deleted_at, created_at, updated_at";

/**
 * Fetch active (non-soft-deleted) people with optional Cross Zone, search, level, and status filters.
 */
export async function getPeople(
  supabase: SupabaseClient,
  filters: PeopleFilterParams = {}
): Promise<Person[]> {
  let query = supabase
    .from("people")
    .select(PEOPLE_COLUMNS)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (filters.cross_zone) {
    query = query.eq("cross_zone", filters.cross_zone);
  }

  if (filters.level && filters.level !== "all") {
    query = query.eq("level", filters.level);
  }

  if (filters.status && filters.status !== "all") {
    query = query.eq("status", filters.status);
  }

  if (filters.search && filters.search.trim().length > 0) {
    const term = filters.search.trim();
    query = query.or(
      `full_name.ilike.%${term}%,mobile_number.ilike.%${term}%,social_media.ilike.%${term}%`
    );
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Failed to load people: ${error.message}`);
  }

  return (data ?? []) as Person[];
}

/**
 * Fetch a single active person by ID.
 */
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

/**
 * Get active people count per Cross Zone for navigation badges.
 */
export async function getCrossZoneCounts(
  supabase: SupabaseClient
): Promise<Record<CrossZone, number>> {
  const counts = Object.fromEntries(
    CROSS_ZONES.map((zone) => [zone, 0])
  ) as Record<CrossZone, number>;

  const { data, error } = await supabase
    .from("people")
    .select("cross_zone")
    .is("deleted_at", null);

  if (error) {
    throw new Error(`Failed to load zone counts: ${error.message}`);
  }

  for (const row of data ?? []) {
    const zone = row.cross_zone as CrossZone;
    if (zone in counts) {
      counts[zone] += 1;
    }
  }

  return counts;
}

/**
 * Create a new person record.
 */
export async function createPerson(
  supabase: SupabaseClient,
  input: CreatePersonInput
): Promise<Person> {
  const payload = {
    full_name: input.full_name.trim(),
    age: input.age,
    gender: input.gender,
    mobile_number: input.mobile_number?.trim() || null,
    social_media: input.social_media?.trim() || null,
    cross_zone: input.cross_zone,
    level: input.level,
    status: input.status,
  };

  const { data, error } = await supabase
    .from("people")
    .insert(payload)
    .select(PEOPLE_COLUMNS)
    .single();

  if (error) {
    throw new Error(`Failed to create person: ${error.message}`);
  }

  return data as Person;
}

/**
 * Update an existing person record.
 */
export async function updatePerson(
  supabase: SupabaseClient,
  id: string,
  input: UpdatePersonInput
): Promise<Person> {
  const payload: Record<string, unknown> = {};

  if (input.full_name !== undefined) payload.full_name = input.full_name.trim();
  if (input.age !== undefined) payload.age = input.age;
  if (input.gender !== undefined) payload.gender = input.gender;
  if (input.mobile_number !== undefined) {
    payload.mobile_number = input.mobile_number?.trim() || null;
  }
  if (input.social_media !== undefined) {
    payload.social_media = input.social_media?.trim() || null;
  }
  if (input.cross_zone !== undefined) payload.cross_zone = input.cross_zone;
  if (input.level !== undefined) payload.level = input.level;
  if (input.status !== undefined) payload.status = input.status;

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

/**
 * Soft-delete a person by setting deleted_at timestamp.
 */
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
