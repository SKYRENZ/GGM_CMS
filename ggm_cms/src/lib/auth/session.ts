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
  "id, username, full_name, mobile_number, social_media, role, roles, assigned_cross_zone, assigned_church_id, personal_level, assigned_ministry, assigned_level, status, approval_status, must_change_password, position_title, notes, date_joined_ministry, created_at, updated_at";

const NO_CHURCH_PROFILE_SELECT_COLUMNS =
  "id, username, full_name, mobile_number, social_media, role, roles, assigned_cross_zone, personal_level, assigned_ministry, assigned_level, status, approval_status, must_change_password, position_title, notes, date_joined_ministry, created_at, updated_at";

const LEGACY_PROFILE_SELECT_COLUMNS =
  "id, username, full_name, mobile_number, social_media, role, roles, assigned_cross_zone, assigned_level, status, approval_status, must_change_password, position_title, notes, date_joined_ministry, created_at, updated_at";

async function resolveProfileChurchInfo(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  client: any,
  assignedCrossZone: string,
  explicitChurchId?: string | null
): Promise<{
  assigned_church_id: string | null;
  assigned_church_name: string | null;
}> {
  try {
    if (explicitChurchId) {
      const { data: church } = await client
        .from("satellite_churches")
        .select("id, name")
        .eq("id", explicitChurchId)
        .maybeSingle();
      if (church) {
        return {
          assigned_church_id: church.id as string,
          assigned_church_name: church.name as string,
        };
      }
    }

    if (assignedCrossZone) {
      const { data: zone } = await client
        .from("cross_zones")
        .select("satellite_church_id, satellite_churches(id, name)")
        .eq("name", assignedCrossZone)
        .maybeSingle();

      if (zone) {
        const churchRel = Array.isArray(zone.satellite_churches)
          ? zone.satellite_churches[0]
          : zone.satellite_churches;
        const churchId =
          (zone.satellite_church_id as string | null) ??
          ((churchRel as { id?: string } | null)?.id ?? null);
        const churchName = (churchRel as { name?: string } | null)?.name ?? null;
        return {
          assigned_church_id: churchId,
          assigned_church_name: churchName,
        };
      }
    }
  } catch {
    // Graceful fallback if satellite_churches is not available yet
  }

  return {
    assigned_church_id: explicitChurchId ?? null,
    assigned_church_name: null,
  };
}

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
    // Fallback if migration 040 (assigned_church_id) or 031 is not yet applied
    const { data: noChurchProfile, error: noChurchError } = await adminClient
      .from("profiles")
      .select(NO_CHURCH_PROFILE_SELECT_COLUMNS)
      .eq("id", userId)
      .single();

    if (!noChurchError && noChurchProfile) {
      const base = noChurchProfile as UserProfile;
      const churchInfo = await resolveProfileChurchInfo(
        adminClient,
        base.assigned_cross_zone
      );
      return { ...base, ...churchInfo };
    }

    const { data: legacyProfile, error: legacyError } = await adminClient
      .from("profiles")
      .select(LEGACY_PROFILE_SELECT_COLUMNS)
      .eq("id", userId)
      .single();

    if (legacyError || !legacyProfile) {
      return null;
    }

    const base = legacyProfile as Omit<
      UserProfile,
      "personal_level" | "assigned_ministry"
    >;
    const churchInfo = await resolveProfileChurchInfo(
      adminClient,
      base.assigned_cross_zone
    );
    return {
      ...base,
      personal_level: null,
      assigned_ministry: null,
      ...churchInfo,
    };
  }

  if (!profile) {
    return null;
  }

  const typedProfile = profile as UserProfile;
  const churchInfo = await resolveProfileChurchInfo(
    adminClient,
    typedProfile.assigned_cross_zone,
    typedProfile.assigned_church_id
  );
  return {
    ...typedProfile,
    ...churchInfo,
  };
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
      const { data: noChurchProfile, error: noChurchError } = await supabase
        .from("profiles")
        .select(NO_CHURCH_PROFILE_SELECT_COLUMNS)
        .eq("id", user.id)
        .single();

      if (!noChurchError && noChurchProfile) {
        const base = noChurchProfile as UserProfile;
        const churchInfo = await resolveProfileChurchInfo(
          supabase,
          base.assigned_cross_zone
        );
        return { ...base, ...churchInfo };
      }

      const { data: legacyProfile, error: legacyError } = await supabase
        .from("profiles")
        .select(LEGACY_PROFILE_SELECT_COLUMNS)
        .eq("id", user.id)
        .single();

      if (legacyError || !legacyProfile) {
        return null;
      }

      const base = legacyProfile as Omit<
        UserProfile,
        "personal_level" | "assigned_ministry"
      >;
      const churchInfo = await resolveProfileChurchInfo(
        supabase,
        base.assigned_cross_zone
      );
      return {
        ...base,
        personal_level: null,
        assigned_ministry: null,
        ...churchInfo,
      };
    }

    if (!profile) {
      return null;
    }

    const typedProfile = profile as UserProfile;
    const churchInfo = await resolveProfileChurchInfo(
      supabase,
      typedProfile.assigned_cross_zone,
      typedProfile.assigned_church_id
    );
    return {
      ...typedProfile,
      ...churchInfo,
    };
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

  let previewChurchId = preview.assignedChurchId ?? null;
  let previewChurchName = preview.assignedChurchName ?? null;
  if (!previewChurchId && preview.assignedCrossZone) {
    const client =
      createAdminSupabaseClient() ?? (await createServerSupabaseClient());
    const resolved = await resolveProfileChurchInfo(
      client,
      preview.assignedCrossZone
    );
    previewChurchId = resolved.assigned_church_id;
    previewChurchName = resolved.assigned_church_name;
  }

  return {
    ...realProfile,
    role: preview.role,
    roles: [preview.role],
    assigned_cross_zone: preview.assignedCrossZone,
    assigned_church_id: previewChurchId,
    assigned_church_name: previewChurchName,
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
