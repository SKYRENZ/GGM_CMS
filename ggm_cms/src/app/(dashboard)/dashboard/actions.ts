"use server";

import { requireApprovedProfile } from "@/lib/auth/session";
import {
  getRecentMinistryActivity,
  type RecentActivityItem,
} from "@/lib/supabase/dashboard";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function fetchRecentMinistryActivityAction(
  limit = 4
): Promise<{ success: boolean; data?: RecentActivityItem[]; error?: string }> {
  try {
    await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();
    const items = await getRecentMinistryActivity(supabase, limit);
    return { success: true, data: items };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to load recent activity.",
    };
  }
}
