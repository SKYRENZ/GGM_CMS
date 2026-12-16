"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import {
  GGM_ROLE_PREVIEW_COOKIE,
  getDemoScopeForRole,
  isPreviewableRole,
  type PreviewableRole,
  type PreviewableUserOption,
  type RolePreviewState,
} from "@/lib/auth/preview";
import { getRealApprovedProfile } from "@/lib/auth/session";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { AssignedMinistry } from "@/types/auth";
import type { Level } from "@/types/people";

interface PreviewActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function fetchPreviewableUsersAction(): Promise<
  PreviewActionResult<PreviewableUserOption[]>
> {
  try {
    const realProfile = await getRealApprovedProfile();
    if (realProfile.role !== "admin") {
      return {
        success: false,
        error: "Only Admin accounts can use View as User.",
      };
    }

    const client = createAdminSupabaseClient() ?? (await createServerSupabaseClient());
    const { data, error } = await client
      .from("profiles")
      .select(
        "id, username, full_name, role, assigned_cross_zone, assigned_ministry, assigned_level"
      )
      .eq("approval_status", "approved")
      .eq("status", "Active")
      .in("role", [
        "pastor",
        "level_pastor",
        "level_head",
        "cross_zone_leader",
        "leader",
        "usher",
      ])
      .order("username", { ascending: true });

    if (error || !data) {
      return {
        success: false,
        error: error?.message ?? "Failed to load user accounts for preview.",
      };
    }

    return {
      success: true,
      data: data as PreviewableUserOption[],
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to load user accounts for preview.",
    };
  }
}

export async function startRolePreviewAction(input: {
  mode: "role" | "user";
  role: PreviewableRole;
  userId?: string;
}): Promise<PreviewActionResult<RolePreviewState>> {
  try {
    const realProfile = await getRealApprovedProfile();
    if (realProfile.role !== "admin") {
      return {
        success: false,
        error: "Only Admin accounts can start Role Preview Mode.",
      };
    }

    if (!isPreviewableRole(input.role)) {
      return {
        success: false,
        error: "Selected role cannot be previewed.",
      };
    }

    let previewState: RolePreviewState;

    if (input.mode === "user" && input.userId) {
      const client =
        createAdminSupabaseClient() ?? (await createServerSupabaseClient());
      const { data: targetUser, error } = await client
        .from("profiles")
        .select(
          "id, username, full_name, role, assigned_cross_zone, assigned_ministry, assigned_level"
        )
        .eq("id", input.userId)
        .eq("approval_status", "approved")
        .eq("status", "Active")
        .single();

      if (error || !targetUser || !isPreviewableRole(targetUser.role)) {
        return {
          success: false,
          error: "Selected user account was not found or cannot be previewed.",
        };
      }

      previewState = {
        mode: "user",
        role: targetUser.role,
        userId: targetUser.id,
        username: targetUser.username,
        fullName: targetUser.full_name ?? null,
        assignedCrossZone: targetUser.assigned_cross_zone || "Bethel",
        assignedMinistry:
          (targetUser.assigned_ministry as AssignedMinistry | null) ?? null,
        assignedLevel: (targetUser.assigned_level as Level | null) ?? null,
      };
    } else {
      const demo = getDemoScopeForRole(input.role);
      previewState = {
        mode: "role",
        role: input.role,
        assignedCrossZone: demo.assignedCrossZone,
        assignedMinistry: demo.assignedMinistry,
        assignedLevel: demo.assignedLevel,
      };
    }

    const cookieStore = await cookies();
    cookieStore.set(GGM_ROLE_PREVIEW_COOKIE, JSON.stringify(previewState), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 4, // 4 hours max preview session
    });

    revalidatePath("/", "layout");
    return { success: true, data: previewState };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to start Role Preview Mode.",
    };
  }
}

export async function exitRolePreviewAction(): Promise<PreviewActionResult> {
  try {
    const realProfile = await getRealApprovedProfile();
    if (realProfile.role !== "admin") {
      return { success: false, error: "Unauthorized." };
    }

    const cookieStore = await cookies();
    cookieStore.delete(GGM_ROLE_PREVIEW_COOKIE);
    revalidatePath("/", "layout");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to exit Role Preview Mode.",
    };
  }
}
