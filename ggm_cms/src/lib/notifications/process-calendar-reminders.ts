import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  addDaysToDateKey,
  expandRecurringEventForRange,
  toManilaDateKey,
} from "@/lib/calendar/recurrence";
import {
  computeReminderTriggerMs,
  formatManilaNotificationTime,
} from "@/lib/notifications/calendar-reminders";
import { sendWebPushNotification } from "@/lib/notifications/web-push";
import type {
  CalendarEvent,
  CalendarEventReminder,
  CalendarReminderNotifyScope,
} from "@/types/calendar";

interface ReminderRow extends CalendarEventReminder {
  calendar_events: CalendarEvent | null;
}

interface SubWithProfile {
  id: string;
  profile_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  profiles: {
    id: string;
    approval_status: string;
    status: string;
    role: string;
    assigned_cross_zone: string | null;
    push_notifications_enabled: boolean | null;
  } | null;
}

export async function processDueCalendarNotifications(): Promise<{
  ok: boolean;
  deliveriesSent: number;
  expiredCleaned: number;
  error?: string;
}> {
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return {
      ok: false,
      deliveriesSent: 0,
      expiredCleaned: 0,
      error: "Service role client is not configured.",
    };
  }

  const nowMs = Date.now();
  const windowStartMs = nowMs - 10 * 60 * 1000;
  const windowEndMs = nowMs + 2 * 60 * 1000;

  const todayKey = toManilaDateKey(new Date(nowMs));
  const rangeStartIso = new Date(
    `${addDaysToDateKey(todayKey, -1)}T00:00:00+08:00`
  ).toISOString();
  const rangeEndIso = new Date(
    `${addDaysToDateKey(todayKey, 8)}T23:59:59+08:00`
  ).toISOString();

  const [remindersRes, overridesRes, subsRes, churchesRes, zonesRes] =
    await Promise.all([
      admin
        .from("calendar_event_reminders")
        .select(
          "id, event_id, notify_scope, timing_type, custom_remind_at, is_enabled, calendar_events(*)"
        )
        .eq("is_enabled", true),
      admin
        .from("calendar_events")
        .select("id, recurrence_parent_id, recurrence_instance_date")
        .not("recurrence_parent_id", "is", null),
      admin
        .from("push_subscriptions")
        .select(
          "id, profile_id, endpoint, p256dh, auth, profiles!inner(id, approval_status, status, role, assigned_cross_zone, push_notifications_enabled)"
        )
        .eq("is_enabled", true),
      admin.from("calendar_event_churches").select("event_id, satellite_church_id"),
      admin.from("cross_zones").select("name, satellite_church_id"),
    ]);

  if (remindersRes.error) {
    return {
      ok: false,
      deliveriesSent: 0,
      expiredCleaned: 0,
      error: remindersRes.error.message,
    };
  }
  if (subsRes.error) {
    return {
      ok: false,
      deliveriesSent: 0,
      expiredCleaned: 0,
      error: subsRes.error.message,
    };
  }

  const overridesByParentDate = new Map<string, CalendarEvent>();
  for (const row of (overridesRes.data ?? []) as Array<{
    id: string;
    recurrence_parent_id: string;
    recurrence_instance_date: string;
  }>) {
    overridesByParentDate.set(
      `${row.recurrence_parent_id}::${row.recurrence_instance_date}`,
      row as unknown as CalendarEvent
    );
  }

  const churchIdsByEvent = new Map<string, Set<string>>();
  for (const link of (churchesRes.data ?? []) as Array<{
    event_id: string;
    satellite_church_id: string;
  }>) {
    const set = churchIdsByEvent.get(link.event_id) ?? new Set<string>();
    set.add(link.satellite_church_id);
    churchIdsByEvent.set(link.event_id, set);
  }

  const churchByZoneName = new Map<string, string>();
  for (const z of (zonesRes.data ?? []) as Array<{
    name: string;
    satellite_church_id: string | null;
  }>) {
    if (z.satellite_church_id) {
      churchByZoneName.set(z.name, z.satellite_church_id);
    }
  }

  const activeSubs = ((subsRes.data ?? []) as unknown as SubWithProfile[]).filter(
    (s) =>
      s.profiles &&
      s.profiles.approval_status === "approved" &&
      s.profiles.status === "Active" &&
      s.profiles.role !== "member" &&
      s.profiles.push_notifications_enabled !== false
  );

  const expiredSubIds: string[] = [];
  let deliveriesSent = 0;

  for (const rem of (remindersRes.data ?? []) as unknown as ReminderRow[]) {
    const ev = rem.calendar_events;
    if (!ev) continue;

    const occurrences: CalendarEvent[] =
      ev.is_recurring && ev.recurrence_rule
        ? expandRecurringEventForRange(
            ev,
            rangeStartIso,
            rangeEndIso,
            overridesByParentDate
          )
        : [ev];

    for (const occ of occurrences) {
      const occDateKey = occ.occurrence_date ?? toManilaDateKey(occ.start_at);
      const triggerMs = computeReminderTriggerMs(
        occ.start_at,
        rem.timing_type,
        rem.custom_remind_at
      );
      if (triggerMs === null) continue;
      if (triggerMs < windowStartMs || triggerMs > windowEndMs) continue;

      const { error: claimErr } = await admin
        .from("calendar_notification_deliveries")
        .insert({
          reminder_id: rem.id,
          occurrence_date: occDateKey,
          recipient_count: 0,
        });

      if (claimErr) {
        continue;
      }

      const eventChurches = churchIdsByEvent.get(ev.id) ?? new Set<string>();
      if (ev.satellite_church_id) eventChurches.add(ev.satellite_church_id);

      const recipients = activeSubs.filter((sub) => {
        const p = sub.profiles!;
        const scope = rem.notify_scope as CalendarReminderNotifyScope;
        if (scope === "all") return true;
        if (scope === "assigned_church") {
          if (eventChurches.size === 0) return true;
          const userChurchId = p.assigned_cross_zone
            ? churchByZoneName.get(p.assigned_cross_zone) ?? null
            : null;
          return Boolean(userChurchId) && eventChurches.has(userChurchId as string);
        }
        if (scope === "cross_zone") {
          if (!ev.cross_zone_name) return true;
          return p.assigned_cross_zone === ev.cross_zone_name;
        }
        return true;
      });

      const timeLabel = ev.is_all_day
        ? occDateKey
        : formatManilaNotificationTime(occ.start_at);

      let sentForOccurrence = 0;
      for (const sub of recipients) {
        const pushRes = await sendWebPushNotification(
          {
            endpoint: sub.endpoint,
            p256dh: sub.p256dh,
            auth: sub.auth,
          },
          {
            title: ev.title,
            body: `${timeLabel}${ev.venue ? ` • ${ev.venue}` : ""}`,
            url: `/calendar?eventId=${encodeURIComponent(ev.id)}`,
            tag: `cal-${rem.id}-${occDateKey}`,
          }
        );
        if (pushRes.ok) {
          sentForOccurrence += 1;
        } else if (pushRes.expired) {
          expiredSubIds.push(sub.id);
        }
      }

      await admin
        .from("calendar_notification_deliveries")
        .update({ recipient_count: sentForOccurrence })
        .eq("reminder_id", rem.id)
        .eq("occurrence_date", occDateKey);

      deliveriesSent += sentForOccurrence;
    }
  }

  if (expiredSubIds.length > 0) {
    await admin
      .from("push_subscriptions")
      .delete()
      .in("id", Array.from(new Set(expiredSubIds)));
  }

  return {
    ok: true,
    deliveriesSent,
    expiredCleaned: expiredSubIds.length,
  };
}
