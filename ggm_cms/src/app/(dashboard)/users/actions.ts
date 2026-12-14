"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  PROFILE_SELECT_COLUMNS,
  requireAdminProfile,
  requireApprovedProfile,
  usernameToInternalEmail,
} from "@/lib/auth/session";
import {
  canCreateAccountWithRole,
  canPromotePersonToAccount,
  DEFAULT_TEMP_PASSWORD,
} from "@/lib/auth/permissions";
import { recordAuditLog } from "@/lib/supabase/audit";
import {
  invalidatePeopleCaches,
  invalidateProfileCaches,
  queueMaterializedViewRefresh,
} from "@/lib/cache/tags";
import {
  ACCOUNT_ROLES,
  assignedMinistryToLevel,
  type AccountRole,
  type AccountStatus,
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
  status?: AccountStatus;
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
        (input.approval_status && input.approval_status !== "approved") ||
        (input.status && input.status !== "Active"))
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
    if (input.status) payload.status = input.status;
    if (input.role) {
      payload.role = input.role;
      payload.roles = [input.role];
    }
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
    } else if (input.status) {
      await recordAuditLog(supabase, {
        action:
          input.status === "Active"
            ? "Account Activated"
            : "Account Deactivated",
        performedBy: adminProfile.id,
        performedByUsername: adminProfile.username,
        targetUserId: target.id,
        targetUsername: target.username,
        details: { status: input.status },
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

export async function deleteUserAccountAction(
  userId: string
): Promise<UsersActionResult> {
  try {
    const adminProfile = await requireAdminProfile();
    if (userId === adminProfile.id) {
      return {
        success: false,
        error: "You cannot delete your own admin account.",
      };
    }

    const admin = createAdminSupabaseClient();
    if (!admin) {
      return {
        success: false,
        error:
          "Server admin key (SUPABASE_SECRET_KEY) is required to delete accounts.",
      };
    }

    const { data: existing } = await admin
      .from("profiles")
      .select("id, username, full_name, role, assigned_cross_zone, assigned_level")
      .eq("id", userId)
      .maybeSingle();

    const { error: authErr } = await admin.auth.admin.deleteUser(userId);
    if (authErr) {
      return {
        success: false,
        error: authErr.message || "Failed to delete Auth account.",
      };
    }

    await admin.from("profiles").delete().eq("id", userId);

    const supabase = await createServerSupabaseClient();
    await recordAuditLog(supabase, {
      action: "Account Deleted",
      performedBy: adminProfile.id,
      performedByUsername: adminProfile.username,
      targetUsername: existing?.username ?? userId,
      details: {
        deleted_user_id: userId,
        full_name: existing?.full_name ?? null,
        role: existing?.role ?? null,
      },
    });

    queueMaterializedViewRefresh(supabase, "profiles");
    invalidateProfileCaches({
      userId,
      crossZone: existing?.assigned_cross_zone ?? null,
      level: existing?.assigned_level ?? null,
    });
    revalidatePath("/users");
    revalidatePath("/ministers");
    revalidatePath("/administration");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to delete account.",
    };
  }
}

export async function bulkDeactivateMemberAccountsAction(): Promise<
  UsersActionResult<{ count: number }>
> {
  try {
    const adminProfile = await requireAdminProfile();
    const supabase = await createServerSupabaseClient();
    const admin = createAdminSupabaseClient();
    const db = admin ?? supabase;

    const { data: targets, error: fetchErr } = await db
      .from("profiles")
      .select("id, username")
      .eq("role", "member")
      .eq("status", "Active");

    if (fetchErr) {
      return { success: false, error: fetchErr.message };
    }

    const list = (targets ?? []) as Array<{ id: string; username: string }>;
    if (list.length === 0) {
      return { success: true, data: { count: 0 } };
    }

    const { error: updateErr } = await db
      .from("profiles")
      .update({ status: "Inactive" })
      .in(
        "id",
        list.map((u) => u.id)
      );

    if (updateErr) {
      return { success: false, error: updateErr.message };
    }

    await recordAuditLog(supabase, {
      action: "Account Deactivated",
      performedBy: adminProfile.id,
      performedByUsername: adminProfile.username,
      details: {
        bulk_member_cleanup: true,
        deactivated_count: list.length,
      },
    });

    queueMaterializedViewRefresh(supabase, "profiles");
    invalidateProfileCaches({});
    revalidatePath("/users");
    revalidatePath("/ministers");
    revalidatePath("/administration");
    return { success: true, data: { count: list.length } };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to deactivate member accounts.",
    };
  }
}

export async function promotePersonToAccountAction(input: {
  personId: string;
  username: string;
  role: AccountRole;
  assigned_cross_zone: CrossZone;
  assigned_ministry?: AssignedMinistry | null;
  position_title?: string | null;
}): Promise<UsersActionResult<UserProfile>> {
  try {
    const actor = await requireApprovedProfile();
    if (!canPromotePersonToAccount(actor.role)) {
      return {
        success: false,
        error: "Only Admin or Pastor can promote a person to a system account.",
      };
    }

    if (!(ACCOUNT_ROLES as readonly string[]).includes(input.role)) {
      return {
        success: false,
        error: "Members cannot receive system accounts without a ministry role.",
      };
    }

    if (!canCreateAccountWithRole(actor.role, input.role)) {
      return {
        success: false,
        error: `Your role does not have permission to assign the ${input.role} role.`,
      };
    }

    const cleanUsername = input.username.trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,32}$/.test(cleanUsername)) {
      return {
        success: false,
        error:
          "Username must be 3-32 characters (letters, numbers, dots, underscores, or hyphens).",
      };
    }

    const admin = createAdminSupabaseClient();
    if (!admin) {
      return {
        success: false,
        error:
          "Server admin key (SUPABASE_SECRET_KEY) is required to create accounts.",
      };
    }

    const { data: person, error: personErr } = await admin
      .from("people")
      .select("id, full_name, mobile_number, social_media, cross_zone, level, status")
      .eq("id", input.personId)
      .is("deleted_at", null)
      .single();

    if (personErr || !person) {
      return { success: false, error: "Person record not found." };
    }

    const { data: existingUsername } = await admin
      .from("profiles")
      .select("id")
      .eq("username", cleanUsername)
      .maybeSingle();

    if (existingUsername) {
      return {
        success: false,
        error: "That username is already taken.",
      };
    }

    const email = usernameToInternalEmail(cleanUsername);
    const { data: createdAuth, error: authError } =
      await admin.auth.admin.createUser({
        email,
        password: DEFAULT_TEMP_PASSWORD,
        email_confirm: true,
        user_metadata: {
          username: cleanUsername,
          full_name: person.full_name,
          assigned_cross_zone: input.assigned_cross_zone,
          role: input.role,
        },
      });

    if (authError || !createdAuth.user) {
      return {
        success: false,
        error: authError?.message ?? "Failed to create Auth account.",
      };
    }

    const syncedLevel =
      assignedMinistryToLevel(input.assigned_ministry) ?? null;

    const { data: profileRow, error: profileErr } = await admin
      .from("profiles")
      .upsert({
        id: createdAuth.user.id,
        username: cleanUsername,
        full_name: person.full_name,
        mobile_number: person.mobile_number ?? null,
        social_media: person.social_media ?? null,
        role: input.role,
        roles: [input.role],
        assigned_cross_zone: input.assigned_cross_zone,
        personal_level: person.level ?? null,
        assigned_ministry: input.assigned_ministry ?? null,
        assigned_level: syncedLevel,
        position_title: input.position_title?.trim() || null,
        status: "Active",
        approval_status: "approved",
        must_change_password: true,
      })
      .select(PROFILE_SELECT_COLUMNS)
      .single();

    if (profileErr || !profileRow) {
      await admin.auth.admin.deleteUser(createdAuth.user.id);
      return {
        success: false,
        error: profileErr?.message ?? "Failed to create profile record.",
      };
    }

    if (person.status !== "Member") {
      await admin
        .from("people")
        .update({ status: "Member", engagement_stage: "Member" })
        .eq("id", person.id);
    }

    const supabase = await createServerSupabaseClient();
    await recordAuditLog(supabase, {
      action: "Person Promoted",
      performedBy: actor.id,
      performedByUsername: actor.username,
      targetUserId: createdAuth.user.id,
      targetUsername: cleanUsername,
      details: {
        person_id: person.id,
        full_name: person.full_name,
        assigned_role: input.role,
        assigned_cross_zone: input.assigned_cross_zone,
        assigned_ministry: input.assigned_ministry ?? null,
      },
    });

    queueMaterializedViewRefresh(supabase, "profiles");
    invalidatePeopleCaches({ crossZone: person.cross_zone });
    invalidateProfileCaches({
      userId: createdAuth.user.id,
      crossZone: input.assigned_cross_zone,
      level: syncedLevel,
    });
    revalidatePath("/cross-zones");
    revalidatePath("/users");
    revalidatePath("/ministers");
    revalidatePath("/administration");

    return { success: true, data: profileRow as UserProfile };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to promote person to account.",
    };
  }
}
