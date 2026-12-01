import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { UserProfile } from "@/types/auth";

export const PROFILE_SELECT_COLUMNS =
  "id, username, full_name, mobile_number, social_media, role, assigned_cross_zone, assigned_level, status, approval_status, must_change_password, position_title, notes, date_joined_ministry, created_at, updated_at";

export function usernameToInternalEmail(username: string): string {
  return `${username.trim().toLowerCase()}@ggm-cms.local`;
}

export async function getCurrentUserProfile(): Promise<UserProfile | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile, error } = await supabase
    .from("profiles")
    .select(PROFILE_SELECT_COLUMNS)
    .eq("id", user.id)
    .single();

  if (error || !profile) {
    return null;
  }

  return profile as UserProfile;
}

export async function requireApprovedProfile(): Promise<UserProfile> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const profile = await getCurrentUserProfile();
  if (
    !profile ||
    profile.approval_status !== "approved" ||
    profile.status === "Inactive"
  ) {
    redirect("/pending");
  }

  if (profile.must_change_password) {
    redirect("/change-password");
  }

  return profile;
}

export async function requireAdminProfile(): Promise<UserProfile> {
  const profile = await requireApprovedProfile();
  if (profile.role !== "admin") {
    redirect("/cross-zones");
  }
  return profile;
}
