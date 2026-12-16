import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { CACHE_TAGS } from "@/lib/cache/tags";
import {
  GGM_ROLE_PREVIEW_COOKIE,
  parseRolePreviewCookie,
  type RolePreviewState,
} from "@/lib/auth/preview";
import type { UserProfile } from "@/types/auth";

export const PROFILE_SELECT_COLUMNS =
  "id, username, full_name, mobile_number, social_media, role, roles, assigned_cross_zone, personal_level, assigned_ministry, assigned_level, status, approval_status, must_change_password, position_title, notes, date_joined_ministry, created_at, updated_at";

const LEGACY_PROFILE_SELECT_COLUMNS =
  "id, username, full_name, mobile_number, social_media, role, roles, assigned_cross_zone, assigned_level, status, approval_status, must_change_password, position_title, notes, date_joined_ministry, created_at, updated_at";

export function usernameToInternalEmail(username: string): string {
  return `${username.trim().toLowerCase()}@ggm-cms.local`;
}

/**
 * Deduplicates `supabase.auth.getUser()` per server request.
 */
export const getAuthenticatedUser = cache(async () => {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ?? null;
});

async function getCachedProfileById(
  userId: string
): Promise<UserProfile | null | undefined> {
  "use cache";
  cacheTag(CACHE_TAGS.userProfile(userId));
  cacheLife("minutes");

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) return undefined;

  const { data: profile, error } = await adminClient
    .from("profiles")
    .select(PROFILE_SELECT_COLUMNS)
    .eq("id", userId)
    .single();

  if (error) {
    // Fallback if migration 031 (personal_level, assigned_ministry) is not yet applied
    const { data: legacyProfile, error: legacyError } = await adminClient
      .from("profiles")
      .select(LEGACY_PROFILE_SELECT_COLUMNS)
      .eq("id", userId)
      .single();

    if (legacyError || !legacyProfile) {
      return null;
    }

    return {
      ...(legacyProfile as Omit<
        UserProfile,
        "personal_level" | "assigned_ministry"
      >),
      personal_level: null,
      assigned_ministry: null,
    };
  }

  if (!profile) {
    return null;
  }

  return profile as UserProfile;
}

export const getCurrentUserProfile = cache(
  async (): Promise<UserProfile | null> => {
    const user = await getAuthenticatedUser();
    if (!user) return null;

    const cached = await getCachedProfileById(user.id);
    if (cached !== undefined) {
      return cached;
    }

    const supabase = await createServerSupabaseClient();
    const { data: profile, error } = await supabase
      .from("profiles")
      .select(PROFILE_SELECT_COLUMNS)
      .eq("id", user.id)
      .single();

    if (error) {
      const { data: legacyProfile, error: legacyError } = await supabase
        .from("profiles")
        .select(LEGACY_PROFILE_SELECT_COLUMNS)
        .eq("id", user.id)
        .single();

      if (legacyError || !legacyProfile) {
        return null;
      }

      return {
        ...(legacyProfile as Omit<
          UserProfile,
          "personal_level" | "assigned_ministry"
        >),
        personal_level: null,
        assigned_ministry: null,
      };
    }

    if (!profile) {
      return null;
    }

    return profile as UserProfile;
  }
);

export const getRealApprovedProfile = cache(
  async (): Promise<UserProfile> => {
    const user = await getAuthenticatedUser();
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
);

export const getActiveRolePreview = cache(
  async (): Promise<RolePreviewState | null> => {
    const realProfile = await getRealApprovedProfile();
    if (realProfile.role !== "admin") {
      return null;
    }
    try {
      const cookieStore = await cookies();
      const raw = cookieStore.get(GGM_ROLE_PREVIEW_COOKIE)?.value;
      return parseRolePreviewCookie(raw);
    } catch {
      return null;
    }
  }
);

export const requireApprovedProfile = cache(async (): Promise<UserProfile> => {
  const realProfile = await getRealApprovedProfile();
  const preview = await getActiveRolePreview();
  if (!preview) {
    return realProfile;
  }

  return {
    ...realProfile,
    role: preview.role,
    roles: [preview.role],
    assigned_cross_zone: preview.assignedCrossZone,
    assigned_ministry: preview.assignedMinistry,
    assigned_level: preview.assignedLevel,
  };
});

export const requireAdminProfile = cache(async (): Promise<UserProfile> => {
  const profile = await requireApprovedProfile();
  if (profile.role !== "admin") {
    redirect("/cross-zones");
  }
  return profile;
});

async function getCachedPendingUsersCount(): Promise<number | null> {
  "use cache";
  cacheTag(CACHE_TAGS.pendingUsersCount);
  cacheLife("minutes");

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) return null;

  const { count } = await adminClient
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("approval_status", "pending");

  return count ?? 0;
}

export const getPendingUsersCount = cache(async (): Promise<number> => {
  const cached = await getCachedPendingUsersCount();
  if (cached !== null) return cached;

  const supabase = await createServerSupabaseClient();
  const { count } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("approval_status", "pending");

  return count ?? 0;
});
