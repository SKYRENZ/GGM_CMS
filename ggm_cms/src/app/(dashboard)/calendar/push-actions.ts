"use server";

import { requireApprovedProfile } from "@/lib/auth/session";
import { canCreateCalendarEvent } from "@/lib/auth/permissions";
import { processDueCalendarNotifications } from "@/lib/notifications/process-calendar-reminders";
import { sendWebPushNotification } from "@/lib/notifications/web-push";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export interface UserPushStatus {
  enabled: boolean;
  deviceCount: number;
  vapidPublicKey: string | null;
}

export async function getUserPushStatusAction(): Promise<{
  success: boolean;
  data?: UserPushStatus;
  error?: string;
}> {
  try {
    const profile = await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();

    const [profileRes, subsRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("push_notifications_enabled")
        .eq("id", profile.id)
        .maybeSingle(),
      supabase
        .from("push_subscriptions")
        .select("id", { count: "exact", head: true })
        .eq("profile_id", profile.id)
        .eq("is_enabled", true),
    ]);

    return {
      success: true,
      data: {
        enabled: profileRes.data?.push_notifications_enabled ?? true,
        deviceCount: subsRes.count ?? 0,
        vapidPublicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || null,
      },
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to load notification status.",
    };
  }
}

export async function savePushSubscriptionAction(input: {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string | null;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const profile = await requireApprovedProfile();
    if (!input.endpoint || !input.p256dh || !input.auth) {
      return { success: false, error: "Invalid push subscription payload." };
    }

    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.from("push_subscriptions").upsert(
      {
        profile_id: profile.id,
        endpoint: input.endpoint,
        p256dh: input.p256dh,
        auth: input.auth,
        user_agent: input.userAgent?.slice(0, 200) || null,
        is_enabled: true,
        last_used_at: new Date().toISOString(),
      },
      { onConflict: "endpoint" }
    );

    if (error) {
      return { success: false, error: error.message };
    }

    await supabase
      .from("profiles")
      .update({ push_notifications_enabled: true })
      .eq("id", profile.id);

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to save subscription.",
    };
  }
}

export async function removePushSubscriptionAction(
  endpoint?: string | null
): Promise<{ success: boolean; error?: string }> {
  try {
    const profile = await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();

    let query = supabase
      .from("push_subscriptions")
      .delete()
      .eq("profile_id", profile.id);

    if (endpoint) {
      query = query.eq("endpoint", endpoint);
    }

    const { error } = await query;
    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to remove subscription.",
    };
  }
}

export async function removeOtherPushSubscriptionsAction(
  currentEndpoint: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const profile = await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();

    const { error } = await supabase
      .from("push_subscriptions")
      .delete()
      .eq("profile_id", profile.id)
      .neq("endpoint", currentEndpoint);

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to remove other device subscriptions.",
    };
  }
}

export async function toggleUserPushPreferenceAction(
  enabled: boolean
): Promise<{ success: boolean; error?: string }> {
  try {
    const profile = await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();

    const { error } = await supabase
      .from("profiles")
      .update({ push_notifications_enabled: enabled })
      .eq("id", profile.id);

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to update notification preference.",
    };
  }
}

export async function sendTestPushNotificationAction(): Promise<{
  success: boolean;
  sentCount?: number;
  error?: string;
}> {
  try {
    const profile = await requireApprovedProfile();
    if (profile.role !== "admin") {
      return {
        success: false,
        error: "Only Admin accounts can send test push notifications.",
      };
    }

    const db = createAdminSupabaseClient() ?? (await createServerSupabaseClient());
    const { data: subs, error } = await db
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("profile_id", profile.id)
      .eq("is_enabled", true);

    if (error) {
      return { success: false, error: error.message };
    }
    if (!subs || subs.length === 0) {
      return {
        success: false,
        error:
          "No active push subscription found on your account. Click 'Subscribe This Device' first.",
      };
    }

    let sentCount = 0;
    const expiredIds: string[] = [];
    let lastError = "";

    for (const sub of subs) {
      const res = await sendWebPushNotification(
        {
          endpoint: sub.endpoint as string,
          p256dh: sub.p256dh as string,
          auth: sub.auth as string,
        },
        {
          title: "GGM CMS Test Notification",
          body: "Push notifications are active on this device. Click to open Calendar.",
          url: "/calendar",
          tag: `ggm-test-${Date.now()}`,
        }
      );

      if (res.ok) {
        sentCount += 1;
      } else {
        if (res.expired) expiredIds.push(sub.id as string);
        if (res.error) lastError = res.error;
      }
    }

    if (expiredIds.length > 0) {
      await db.from("push_subscriptions").delete().in("id", expiredIds);
    }

    if (sentCount === 0) {
      return {
        success: false,
        error: lastError || "Push delivery failed for all subscribed devices.",
      };
    }

    return { success: true, sentCount };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to send test notification.",
    };
  }
}

export async function dispatchDueCalendarRemindersAction(): Promise<{
  success: boolean;
  deliveriesSent?: number;
  error?: string;
}> {
  try {
    const profile = await requireApprovedProfile();
    if (!canCreateCalendarEvent(profile)) {
      return {
        success: false,
        error: "Only Admin or Secretary accounts can dispatch reminders.",
      };
    }

    const result = await processDueCalendarNotifications();
    if (!result.ok) {
      return { success: false, error: result.error };
    }
    return { success: true, deliveriesSent: result.deliveriesSent };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to dispatch due reminders.",
    };
  }
}
