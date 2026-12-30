"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { withServerPerf } from "@/lib/perf/server";
import {
  PROFILE_SELECT_COLUMNS,
  requireApprovedProfile,
  usernameToInternalEmail,
} from "@/lib/auth/session";
import {
  canCreateAccountWithRole,
  canManageAccount,
  DEFAULT_TEMP_PASSWORD,
} from "@/lib/auth/permissions";
import { recordAuditLog } from "@/lib/supabase/audit";
import {
  invalidateProfileCaches,
  queueMaterializedViewRefresh,
} from "@/lib/cache/tags";
import {
  getMinisterAccountById,
  getMinisterAccounts,
  getMinisterSummaryStats,
  type MinisterFilterParams,
  type MinisterSummaryStats,
} from "@/lib/supabase/ministers";
import {
  createMinisterAccountSchema,
  updateMinisterAccountSchema,
  type CreateMinisterAccountValues,
  type UpdateMinisterAccountValues,
} from "@/lib/validations/minister";
import {
  assignedMinistryToLevel,
  getPrimaryRole,
  getUserRoles,
  type AccountStatus,
  type UserProfile,
} from "@/types/auth";

export interface MinisterActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function fetchMinistersAction(
  filters: MinisterFilterParams
): Promise<
  MinisterActionResult<{
    ministers: UserProfile[];
    stats: MinisterSummaryStats;
  }>
> {
  try {
    await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();
    const [ministers, stats] = await Promise.all([
      getMinisterAccounts(supabase, filters),
      getMinisterSummaryStats(supabase),
    ]);
    return { success: true, data: { ministers, stats } };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unable to load ministers.",
    };
  }
}

export async function createMinisterAccountAction(
  values: CreateMinisterAccountValues
): Promise<MinisterActionResult<UserProfile>> {
  const parsed = createMinisterAccountSchema.safeParse(values);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid account details.",
    };
  }

  try {
    const actor = await requireApprovedProfile();
    const data = parsed.data;
    const primaryRole = getPrimaryRole(data.roles);

    const unauthorizedRole = data.roles.find(
      (r) => !canCreateAccountWithRole(actor.role, r)
    );
    if (unauthorizedRole) {
      return {
        success: false,
        error: `Your role does not have permission to create ${unauthorizedRole} accounts.`,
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

    const { data: existing } = await admin
      .from("profiles")
      .select("id")
      .eq("username", data.username)
      .maybeSingle();

    if (existing) {
      return {
        success: false,
        error: "That username is already taken.",
      };
    }

    const email = usernameToInternalEmail(data.username);
    const { data: createdAuth, error: authError } =
      await admin.auth.admin.createUser({
        email,
        password: DEFAULT_TEMP_PASSWORD,
        email_confirm: true,
        user_metadata: {
          username: data.username,
          full_name: data.full_name,
          assigned_cross_zone: data.assigned_cross_zone,
          role: primaryRole,
        },
      });

    if (authError || !createdAuth.user) {
      return {
        success: false,
        error: authError?.message ?? "Failed to create Auth account.",
      };
    }

    const syncedLevel =
      assignedMinistryToLevel(data.assigned_ministry) ??
      data.assigned_level ??
      null;

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .upsert({
        id: createdAuth.user.id,
        username: data.username,
        full_name: data.full_name,
        mobile_number: data.mobile_number,
        social_media: data.social_media,
        role: primaryRole,
        roles: data.roles,
        assigned_cross_zone: data.assigned_cross_zone,
        personal_level: data.personal_level ?? null,
        assigned_ministry: data.assigned_ministry ?? null,
        assigned_level: syncedLevel,
        status: data.status,
        approval_status: "approved",
        must_change_password: true,
        position_title: data.position_title?.trim() || null,
        notes: data.notes?.trim() || null,
        date_joined_ministry: data.date_joined_ministry?.trim() || null,
      })
      .select(PROFILE_SELECT_COLUMNS)
      .single();

    if (profileError || !profile) {
      const msg = profileError?.message ?? "";
      if (msg.includes("fk_profiles_role") || msg.includes("profiles_roles_check")) {
        return {
          success: false,
          error:
            "One or more selected roles are not yet registered in the database. Please apply the latest role migration (049) and retry.",
        };
      }
      return {
        success: false,
        error: msg || "Failed to create profile record.",
      };
    }

    await recordAuditLog(admin, {
      action: "Account Created",
      performedBy: actor.id,
      performedByUsername: actor.username,
      targetUserId: createdAuth.user.id,
      targetUsername: data.username,
      details: {
        role: primaryRole,
        roles: data.roles,
        assigned_cross_zone: data.assigned_cross_zone,
        personal_level: data.personal_level ?? null,
        assigned_ministry: data.assigned_ministry ?? null,
        assigned_level: syncedLevel,
      },
    });

    queueMaterializedViewRefresh(admin, "profiles");
    await withServerPerf(
      "createMinisterAccountAction:cache",
      async (meta) => {
        meta.measureRevalidate(() => {
          invalidateProfileCaches({
            userId: createdAuth.user.id,
            crossZone: data.assigned_cross_zone,
            level: syncedLevel,
          });
        });
      },
      { defaultSupabaseCalls: 3 }
    );
    return { success: true, data: profile as UserProfile };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to create account.",
    };
  }
}

export async function updateMinisterAccountAction(
  id: string,
  values: UpdateMinisterAccountValues
): Promise<MinisterActionResult<UserProfile>> {
  if (!id) {
    return { success: false, error: "Account ID is required." };
  }

  const parsed = updateMinisterAccountSchema.safeParse(values);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid account details.",
    };
  }

  try {
    const actor = await requireApprovedProfile();
    const admin = createAdminSupabaseClient();
    const db = admin ?? (await createServerSupabaseClient());

    const existing = await getMinisterAccountById(db, id);
    if (!existing) {
      return { success: false, error: "Account not found." };
    }

    if (!canManageAccount(actor, existing)) {
      return {
        success: false,
        error: "You do not have permission to edit this account.",
      };
    }

    const data = parsed.data;
    const primaryRole = getPrimaryRole(data.roles);
    const existingRoles = getUserRoles(existing);

    const unauthorizedNewRole = data.roles.find(
      (r) => !existingRoles.includes(r) && !canCreateAccountWithRole(actor.role, r)
    );
    if (unauthorizedNewRole) {
      return {
        success: false,
        error: `Your role cannot assign the ${unauthorizedNewRole} role.`,
      };
    }

    const syncedLevel =
      assignedMinistryToLevel(data.assigned_ministry) ??
      data.assigned_level ??
      null;

    const { data: updated, error } = await db
      .from("profiles")
      .update({
        full_name: data.full_name,
        mobile_number: data.mobile_number,
        social_media: data.social_media,
        role: primaryRole,
        roles: data.roles,
        assigned_cross_zone: data.assigned_cross_zone,
        personal_level: data.personal_level ?? null,
        assigned_ministry: data.assigned_ministry ?? null,
        assigned_level: syncedLevel,
        status: data.status,
        position_title: data.position_title?.trim() || null,
        notes: data.notes?.trim() || null,
        date_joined_ministry: data.date_joined_ministry?.trim() || null,
      })
      .eq("id", id)
      .select(PROFILE_SELECT_COLUMNS)
      .single();

    if (error || !updated) {
      const msg = error?.message ?? "";
      if (msg.includes("fk_profiles_role") || msg.includes("profiles_roles_check")) {
        return {
          success: false,
          error:
            "One or more selected roles are not yet registered in the database. Please apply the latest role migration (049) and retry.",
        };
      }
      return {
        success: false,
        error: msg || "Failed to update account.",
      };
    }

    // Record granular audit logs
    const rolesChanged =
      data.roles.length !== existingRoles.length ||
      data.roles.some((r) => !existingRoles.includes(r));
    if (rolesChanged) {
      await recordAuditLog(db, {
        action: "Role Changed",
        performedBy: actor.id,
        performedByUsername: actor.username,
        targetUserId: id,
        targetUsername: existing.username,
        details: { from: existingRoles, to: data.roles },
      });
    }
    if (data.assigned_cross_zone !== existing.assigned_cross_zone) {
      await recordAuditLog(db, {
        action: "Cross Zone Reassigned",
        performedBy: actor.id,
        performedByUsername: actor.username,
        targetUserId: id,
        targetUsername: existing.username,
        details: {
          from: existing.assigned_cross_zone,
          to: data.assigned_cross_zone,
        },
      });
    }
    if (
      (data.assigned_ministry ?? null) !==
      (existing.assigned_ministry ?? null)
    ) {
      await recordAuditLog(db, {
        action: "Level Reassigned",
        performedBy: actor.id,
        performedByUsername: actor.username,
        targetUserId: id,
        targetUsername: existing.username,
        details: {
          field: "assigned_ministry",
          from: existing.assigned_ministry ?? null,
          to: data.assigned_ministry ?? null,
        },
      });
    } else if (syncedLevel !== (existing.assigned_level ?? null)) {
      await recordAuditLog(db, {
        action: "Level Reassigned",
        performedBy: actor.id,
        performedByUsername: actor.username,
        targetUserId: id,
        targetUsername: existing.username,
        details: {
          from: existing.assigned_level ?? null,
          to: syncedLevel,
        },
      });
    }
    await recordAuditLog(db, {
      action: "Account Updated",
      performedBy: actor.id,
      performedByUsername: actor.username,
      targetUserId: id,
      targetUsername: existing.username,
    });

    queueMaterializedViewRefresh(db, "profiles");
    invalidateProfileCaches({
      userId: id,
      crossZone: updated.assigned_cross_zone,
      level: updated.assigned_level,
    });
    revalidatePath("/ministers");
    revalidatePath("/users");
    return { success: true, data: updated as UserProfile };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to update account.",
    };
  }
}

export async function toggleMinisterStatusAction(
  id: string,
  nextStatus: AccountStatus
): Promise<MinisterActionResult<UserProfile>> {
  if (!id) {
    return { success: false, error: "Account ID is required." };
  }

  try {
    const actor = await requireApprovedProfile();
    if (id === actor.id && nextStatus === "Inactive") {
      return {
        success: false,
        error: "You cannot deactivate your own account.",
      };
    }

    const admin = createAdminSupabaseClient();
    const db = admin ?? (await createServerSupabaseClient());

    const existing = await getMinisterAccountById(db, id);
    if (!existing) {
      return { success: false, error: "Account not found." };
    }

    if (!canManageAccount(actor, existing)) {
      return {
        success: false,
        error: "You do not have permission to modify this account.",
      };
    }

    const { data: updated, error } = await db
      .from("profiles")
      .update({ status: nextStatus })
      .eq("id", id)
      .select(PROFILE_SELECT_COLUMNS)
      .single();

    if (error || !updated) {
      return {
        success: false,
        error: error?.message ?? "Failed to update status.",
      };
    }

    await recordAuditLog(db, {
      action:
        nextStatus === "Active" ? "Account Activated" : "Account Deactivated",
      performedBy: actor.id,
      performedByUsername: actor.username,
      targetUserId: id,
      targetUsername: existing.username,
    });

    queueMaterializedViewRefresh(db, "profiles");
    invalidateProfileCaches({
      userId: id,
      crossZone: updated.assigned_cross_zone,
      level: updated.assigned_level,
    });
    revalidatePath("/ministers");
    revalidatePath("/users");
    return { success: true, data: updated as UserProfile };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to update status.",
    };
  }
}

export async function resetMinisterPasswordAction(
  id: string
): Promise<MinisterActionResult> {
  try {
    const actor = await requireApprovedProfile();
    const admin = createAdminSupabaseClient();
    if (!admin) {
      return {
        success: false,
        error: "Server admin key (SUPABASE_SECRET_KEY) is required.",
      };
    }

    const existing = await getMinisterAccountById(admin, id);
    if (!existing) {
      return { success: false, error: "Account not found." };
    }

    if (!canManageAccount(actor, existing)) {
      return {
        success: false,
        error: "You do not have permission to reset this password.",
      };
    }

    const { error: authError } = await admin.auth.admin.updateUserById(id, {
      password: DEFAULT_TEMP_PASSWORD,
    });
    if (authError) {
      return { success: false, error: authError.message };
    }

    await admin
      .from("profiles")
      .update({ must_change_password: true })
      .eq("id", id);

    await recordAuditLog(admin, {
      action: "Password Reset",
      performedBy: actor.id,
      performedByUsername: actor.username,
      targetUserId: id,
      targetUsername: existing.username,
      details: { reset_to_temporary: true },
    });

    invalidateProfileCaches({ userId: id });
    revalidatePath("/ministers");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to reset password.",
    };
  }
}
