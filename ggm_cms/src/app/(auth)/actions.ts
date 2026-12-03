"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  getCurrentUserProfile,
  usernameToInternalEmail,
} from "@/lib/auth/session";
import { DEFAULT_TEMP_PASSWORD } from "@/lib/auth/permissions";
import { invalidateProfileCaches } from "@/lib/cache/tags";
import { recordAuditLog } from "@/lib/supabase/audit";
import {
  loginSchema,
  signupSchema,
  type LoginValues,
  type SignupValues,
} from "@/lib/validations/auth";

export interface AuthActionResult {
  success: boolean;
  error?: string;
  redirectTo?: string;
}

const changePasswordSchema = z
  .object({
    new_password: z
      .string()
      .min(6, "New password must be at least 6 characters")
      .refine((val) => val !== DEFAULT_TEMP_PASSWORD, {
        message: "Please choose a password different from the temporary password.",
      }),
    confirm_password: z.string().min(6, "Please confirm your new password"),
  })
  .refine((data) => data.new_password === data.confirm_password, {
    message: "Passwords do not match",
    path: ["confirm_password"],
  });

export async function loginAction(
  values: LoginValues
): Promise<AuthActionResult> {
  const parsed = loginSchema.safeParse(values);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid login credentials.",
    };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const email = usernameToInternalEmail(parsed.data.username);

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: parsed.data.password,
    });

    if (error || !data.user) {
      return {
        success: false,
        error: "Invalid username or password.",
      };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("approval_status, status, must_change_password")
      .eq("id", data.user.id)
      .single();

    if (
      !profile ||
      profile.approval_status !== "approved" ||
      profile.status === "Inactive"
    ) {
      invalidateProfileCaches({ userId: data.user.id });
      return { success: true, redirectTo: "/pending" };
    }

    if (profile.must_change_password) {
      invalidateProfileCaches({ userId: data.user.id });
      return { success: true, redirectTo: "/change-password" };
    }

    invalidateProfileCaches({ userId: data.user.id });
    return { success: true, redirectTo: "/" };
  } catch {
    return {
      success: false,
      error: "Unable to sign in right now. Please try again.",
    };
  }
}

export async function signupAction(
  values: SignupValues
): Promise<AuthActionResult> {
  const parsed = signupSchema.safeParse(values);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid sign up details.",
    };
  }

  try {
    const { username, password, assigned_cross_zone } = parsed.data;
    const email = usernameToInternalEmail(username);
    const admin = createAdminSupabaseClient();

    if (admin) {
      const { data: existing } = await admin
        .from("profiles")
        .select("id")
        .eq("username", username)
        .maybeSingle();

      if (existing) {
        return {
          success: false,
          error: "That username is already taken.",
        };
      }

      const { data: created, error: createError } =
        await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: {
            username,
            full_name: username,
            assigned_cross_zone,
          },
        });

      if (createError) {
        if (createError.message.toLowerCase().includes("already")) {
          return { success: false, error: "That username is already taken." };
        }
        return { success: false, error: createError.message };
      }

      if (created.user) {
        // Self-signup users already chose their own password
        await admin
          .from("profiles")
          .update({ must_change_password: false })
          .eq("id", created.user.id);
      }

      const supabase = await createServerSupabaseClient();
      await supabase.auth.signInWithPassword({ email, password });

      invalidateProfileCaches({ userId: created.user?.id });
      return { success: true, redirectTo: "/pending" };
    }

    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          username,
          full_name: username,
          assigned_cross_zone,
        },
      },
    });

    if (error) {
      return { success: false, error: error.message };
    }

    invalidateProfileCaches({});
    return { success: true, redirectTo: "/pending" };
  } catch {
    return {
      success: false,
      error: "Unable to create account right now. Please try again.",
    };
  }
}

export async function changePasswordAction(values: {
  new_password: string;
  confirm_password: string;
}): Promise<AuthActionResult> {
  const parsed = changePasswordSchema.safeParse(values);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid password.",
    };
  }

  try {
    const profile = await getCurrentUserProfile();
    if (!profile) {
      return { success: false, error: "You must be signed in." };
    }

    const supabase = await createServerSupabaseClient();
    const { error: authError } = await supabase.auth.updateUser({
      password: parsed.data.new_password,
    });

    if (authError) {
      return { success: false, error: authError.message };
    }

    const { error: profileError } = await supabase
      .from("profiles")
      .update({ must_change_password: false })
      .eq("id", profile.id);

    if (profileError) {
      return { success: false, error: profileError.message };
    }

    await recordAuditLog(supabase, {
      action: "Password Reset",
      performedBy: profile.id,
      performedByUsername: profile.username,
      targetUserId: profile.id,
      targetUsername: profile.username,
      details: { reason: "First login password change" },
    });

    invalidateProfileCaches({ userId: profile.id });
    return { success: true, redirectTo: "/" };
  } catch {
    return {
      success: false,
      error: "Unable to update password. Please try again.",
    };
  }
}

export async function logoutAction() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    invalidateProfileCaches({ userId: user.id });
  }
  await supabase.auth.signOut();
  redirect("/login");
}
