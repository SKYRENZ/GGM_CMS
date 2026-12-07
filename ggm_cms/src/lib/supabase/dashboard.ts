import { cacheLife, cacheTag } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { CACHE_TAGS } from "@/lib/cache/tags";

export interface RecentActivityItem {
  id: string;
  subject: string;
  description: string;
  timestamp: string;
}

async function queryRecentMinistryActivity(
  supabase: SupabaseClient,
  limit: number
): Promise<RecentActivityItem[]> {
  const [stepsRes, peopleRes] = await Promise.all([
    supabase
      .from("person_action_steps")
      .select("id, action_step, created_at, people(full_name)")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(limit),
    supabase
      .from("people")
      .select("id, full_name, created_at, updated_at")
      .is("deleted_at", null)
      .order("updated_at", { ascending: false })
      .limit(limit),
  ]);

  const items: RecentActivityItem[] = [];

  for (const row of stepsRes.data ?? []) {
    const related = row.people as
      | { full_name?: string }
      | { full_name?: string }[]
      | null;
    const personName = Array.isArray(related)
      ? related[0]?.full_name
      : related?.full_name;

    if (!personName) continue;
    items.push({
      id: `step-${row.id}`,
      subject: personName,
      description: `Action Step updated to ${row.action_step}`,
      timestamp: row.created_at,
    });
  }

  for (const row of peopleRes.data ?? []) {
    const isNew =
      Math.abs(
        new Date(row.updated_at).getTime() - new Date(row.created_at).getTime()
      ) < 3000;
    items.push({
      id: `person-${row.id}`,
      subject: row.full_name,
      description: isNew ? "Added to Cross Zones" : "Profile updated",
      timestamp: row.updated_at,
    });
  }

  return items
    .sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    )
    .slice(0, limit);
}

async function getCachedRecentActivity(
  limit: number
): Promise<RecentActivityItem[] | null> {
  "use cache";
  cacheTag(CACHE_TAGS.dashboardActivity);
  cacheLife("minutes");

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) return null;
  return queryRecentMinistryActivity(adminClient, limit);
}

export async function getRecentMinistryActivity(
  supabase: SupabaseClient,
  limit = 4
): Promise<RecentActivityItem[]> {
  const cached = await getCachedRecentActivity(limit);
  if (cached !== null) return cached;
  return queryRecentMinistryActivity(supabase, limit);
}
