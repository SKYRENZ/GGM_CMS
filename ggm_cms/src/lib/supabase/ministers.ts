import { cacheLife, cacheTag } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PROFILE_SELECT_COLUMNS } from "@/lib/auth/session";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { CACHE_TAGS } from "@/lib/cache/tags";
import type {
  AccountStatus,
  AssignedMinistry,
  UserProfile,
  UserRole,
} from "@/types/auth";
import type { CrossZone, Level } from "@/types/people";

export interface MinisterFilterParams {
  search?: string;
  cross_zone?: CrossZone | "all";
  ministry?: AssignedMinistry | "all";
  personal_level?: Level | "all";
  level?: Level | "all";
  role?: UserRole | "all";
  status?: AccountStatus | "all";
}

export interface MinisterSummaryStats {
  total: number;
  active: number;
  inactive: number;
}

async function queryMinisterAccounts(
  supabase: SupabaseClient,
  filters: MinisterFilterParams = {}
): Promise<UserProfile[]> {
  let query = supabase
    .from("profiles")
    .select(PROFILE_SELECT_COLUMNS)
    .eq("approval_status", "approved")
    .neq("role", "member")
    .order("created_at", { ascending: false });

  if (filters.cross_zone && filters.cross_zone !== "all") {
    query = query.eq("assigned_cross_zone", filters.cross_zone);
  }

  if (filters.ministry && filters.ministry !== "all") {
    query = query.eq("assigned_ministry", filters.ministry);
  }

  if (filters.personal_level && filters.personal_level !== "all") {
    query = query.eq("personal_level", filters.personal_level);
  }

  if (filters.level && filters.level !== "all") {
    query = query.eq("assigned_level", filters.level);
  }

  if (filters.role && filters.role !== "all") {
    query = query.contains("roles", [filters.role]);
  }

  if (filters.status && filters.status !== "all") {
    query = query.eq("status", filters.status);
  }

  if (filters.search && filters.search.trim().length > 0) {
    const term = filters.search.trim();
    query = query.or(
      `full_name.ilike.%${term}%,username.ilike.%${term}%,mobile_number.ilike.%${term}%,position_title.ilike.%${term}%`
    );
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Failed to load ministers: ${error.message}`);
  }

  return (data ?? []) as UserProfile[];
}

async function getCachedMinisterAccounts(
  filters: MinisterFilterParams
): Promise<UserProfile[] | null> {
  "use cache";
  cacheTag(CACHE_TAGS.ministersList);
  cacheLife("minutes");

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) return null;
  return queryMinisterAccounts(adminClient, filters);
}

export async function getMinisterAccounts(
  supabase: SupabaseClient,
  filters: MinisterFilterParams = {}
): Promise<UserProfile[]> {
  const cached = await getCachedMinisterAccounts(filters);
  if (cached !== null) return cached;
  return queryMinisterAccounts(supabase, filters);
}

export async function getMinisterAccountById(
  supabase: SupabaseClient,
  id: string
): Promise<UserProfile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select(PROFILE_SELECT_COLUMNS)
    .eq("id", id)
    .single();

  if (error) {
    if (error.code === "PGRST116") return null;
    throw new Error(`Failed to fetch account: ${error.message}`);
  }

  return data as UserProfile;
}

async function queryMinisterSummaryStats(
  supabase: SupabaseClient
): Promise<MinisterSummaryStats> {
  const { data, error } = await supabase
    .from("profiles")
    .select("status")
    .eq("approval_status", "approved")
    .neq("role", "member");

  if (error) {
    throw new Error(`Failed to load minister summary: ${error.message}`);
  }

  const rows = data ?? [];
  const active = rows.filter((r) => r.status === "Active").length;
  const inactive = rows.filter((r) => r.status === "Inactive").length;

  return {
    total: rows.length,
    active,
    inactive,
  };
}

async function getCachedMinisterSummaryStats(): Promise<MinisterSummaryStats | null> {
  "use cache";
  cacheTag(CACHE_TAGS.ministersList);
  cacheLife("minutes");

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) return null;
  return queryMinisterSummaryStats(adminClient);
}

export async function getMinisterSummaryStats(
  supabase: SupabaseClient
): Promise<MinisterSummaryStats> {
  const cached = await getCachedMinisterSummaryStats();
  if (cached !== null) return cached;
  return queryMinisterSummaryStats(supabase);
}
