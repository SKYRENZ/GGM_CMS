"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  PROFILE_SELECT_COLUMNS,
  requireAdminProfile,
} from "@/lib/auth/session";
import { recordAuditLog } from "@/lib/supabase/audit";
import {
  invalidateProfileCaches,
  queueMaterializedViewRefresh,
} from "@/lib/cache/tags";
import {
  assignedMinistryToLevel,
  type ApprovalStatus,
  type AssignedMinistry,
  type AuditLog,
  type UserProfile,
  type UserRole,
} from "@/types/auth";
import type { CrossZone, Level } from "@/types/people";

export interface UsersActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function fetchUsersAction(): Promise<
  UsersActionResult<UserProfile[]>
> {
  try {
    await requireAdminProfile();
    const supabase = await createServerSupabaseClient();

    const { data, error } = await supabase
      .from("profiles")
      .select(PROFILE_SELECT_COLUMNS)
      .order("created_at", { ascending: false });

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data: (data ?? []) as UserProfile[] };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to load users.",
    };
  }
}

export async function fetchAuditLogsAction(): Promise<
  UsersActionResult<AuditLog[]>
> {
  try {
    await requireAdminProfile();
    const supabase = await createServerSupabaseClient();

    const { data, error } = await supabase
      .from("audit_logs")
      .select(
        "id, action, performed_by, performed_by_username, target_user_id, target_username, details, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data: (data ?? []) as AuditLog[] };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to load audit logs.",
    };
  }
}

export async function updateUserAccessAction(input: {
  userId: string;
  approval_status?: ApprovalStatus;
  role?: UserRole;
  assigned_cross_zone?: CrossZone;
  personal_level?: Level | null;
  assigned_ministry?: AssignedMinistry | null;
  assigned_level?: Level | null;
}): Promise<UsersActionResult<UserProfile>> {
  try {
    const adminProfile = await requireAdminProfile();

    if (
      input.userId === adminProfile.id &&
      ((input.role && input.role !== "admin") ||
        (input.approval_status && input.approval_status !== "approved"))
    ) {
      return {
        success: false,
        error: "You cannot demote or disable your own admin account.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const { data: existing } = await supabase
      .from("profiles")
      .select(PROFILE_SELECT_COLUMNS)
      .eq("id", input.userId)
      .single();

    const payload: Record<string, unknown> = {};
    if (input.approval_status) payload.approval_status = input.approval_status;
    if (input.role) payload.role = input.role;
    if (input.assigned_cross_zone) {
      payload.assigned_cross_zone = input.assigned_cross_zone;
    }
    if (input.personal_level !== undefined) {
      payload.personal_level = input.personal_level;
    }
    if (input.assigned_ministry !== undefined) {
      payload.assigned_ministry = input.assigned_ministry;
      payload.assigned_level = assignedMinistryToLevel(input.assigned_ministry);
    }
    if (input.assigned_level !== undefined) {
      payload.assigned_level = input.assigned_level;
    }

    const { data, error } = await supabase
      .from("profiles")
      .update(payload)
      .eq("id", input.userId)
      .select(PROFILE_SELECT_COLUMNS)
      .single();

    if (error || !data) {
      return {
        success: false,
        error: error?.message ?? "Failed to update user.",
      };
    }

    const target = data as UserProfile;
    if (input.role && existing && input.role !== existing.role) {
      await recordAuditLog(supabase, {
        action: "Role Changed",
        performedBy: adminProfile.id,
        performedByUsername: adminProfile.username,
        targetUserId: target.id,
        targetUsername: target.username,
        details: { from: existing.role, to: input.role },
      });
    } else if (
      input.assigned_cross_zone &&
      existing &&
      input.assigned_cross_zone !== existing.assigned_cross_zone
    ) {
      await recordAuditLog(supabase, {
        action: "Cross Zone Reassigned",
        performedBy: adminProfile.id,
        performedByUsername: adminProfile.username,
        targetUserId: target.id,
        targetUsername: target.username,
        details: {
          from: existing.assigned_cross_zone,
          to: input.assigned_cross_zone,
        },
      });
    } else if (
      input.assigned_ministry !== undefined &&
      existing &&
      input.assigned_ministry !== existing.assigned_ministry
    ) {
      await recordAuditLog(supabase, {
        action: "Level Reassigned",
        performedBy: adminProfile.id,
        performedByUsername: adminProfile.username,
        targetUserId: target.id,
        targetUsername: target.username,
        details: {
          field: "assigned_ministry",
          from: existing.assigned_ministry ?? null,
          to: input.assigned_ministry ?? null,
        },
      });
    } else if (
      input.assigned_level !== undefined &&
      existing &&
      input.assigned_level !== existing.assigned_level
    ) {
      await recordAuditLog(supabase, {
        action: "Level Reassigned",
        performedBy: adminProfile.id,
        performedByUsername: adminProfile.username,
        targetUserId: target.id,
        targetUsername: target.username,
        details: {
          from: existing.assigned_level ?? null,
          to: input.assigned_level ?? null,
        },
      });
    } else if (input.approval_status) {
      await recordAuditLog(supabase, {
        action:
          input.approval_status === "approved"
            ? "Account Activated"
            : "Account Deactivated",
        performedBy: adminProfile.id,
        performedByUsername: adminProfile.username,
        targetUserId: target.id,
        targetUsername: target.username,
        details: { approval_status: input.approval_status },
      });
    }

    queueMaterializedViewRefresh(supabase, "profiles");
    invalidateProfileCaches({
      userId: target.id,
      crossZone: target.assigned_cross_zone,
      level: target.assigned_level,
    });
    revalidatePath("/users");
    revalidatePath("/cross-zones");
    revalidatePath("/ministers");
    return { success: true, data: target };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to update user.",
    };
  }
}
