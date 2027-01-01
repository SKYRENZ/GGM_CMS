import type {
  CalendarReminderNotifyScope,
  CalendarReminderTimingType,
} from "@/types/calendar";

export const REMINDER_TIMING_OPTIONS: Array<{
  value: CalendarReminderTimingType;
  label: string;
}> = [
  { value: "at_time", label: "At event time" },
  { value: "15m_before", label: "15 minutes before" },
  { value: "1h_before", label: "1 hour before" },
  { value: "1d_before", label: "1 day before" },
  { value: "1w_before", label: "1 week before" },
  { value: "custom", label: "Custom date & time" },
];

export const REMINDER_SCOPE_OPTIONS: Array<{
  value: CalendarReminderNotifyScope;
  label: string;
}> = [
  { value: "all", label: "All Users" },
  { value: "assigned_church", label: "Assigned Church" },
  { value: "cross_zone", label: "Cross Zone" },
];

export function computeReminderTriggerMs(
  occurrenceStartIso: string,
  timingType: CalendarReminderTimingType,
  customRemindAt?: string | null
): number | null {
  if (timingType === "custom") {
    if (!customRemindAt) return null;
    const ms = new Date(customRemindAt).getTime();
    return Number.isNaN(ms) ? null : ms;
  }

  const startMs = new Date(occurrenceStartIso).getTime();
  if (Number.isNaN(startMs)) return null;

  switch (timingType) {
    case "at_time":
      return startMs;
    case "15m_before":
      return startMs - 15 * 60 * 1000;
    case "1h_before":
      return startMs - 60 * 60 * 1000;
    case "1d_before":
      return startMs - 24 * 60 * 60 * 1000;
    case "1w_before":
      return startMs - 7 * 24 * 60 * 60 * 1000;
    default:
      return null;
  }
}

export function formatManilaNotificationTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-US", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}
