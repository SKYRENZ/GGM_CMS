export const CALENDAR_EVENT_TYPES = [
  "Church Program",
  "Level Program",
  "Special Event",
] as const;

export type CalendarEventType = (typeof CALENDAR_EVENT_TYPES)[number];

export function normalizeCalendarEventType(raw: string): CalendarEventType {
  if (raw === "Church Program" || raw === "Sunday Service") {
    return "Church Program";
  }
  if (raw === "Level Program" || raw === "Church Level Gathering") {
    return "Level Program";
  }
  return "Special Event";
}

export interface CalendarProgram {
  id: string;
  event_type: CalendarEventType;
  name: string;
  is_default: boolean;
  is_active: boolean;
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export const CALENDAR_SCOPES = [
  "Church-wide",
  "Satellite Church",
  "Cross Zone",
  "Church Level",
] as const;

export type CalendarScope = (typeof CALENDAR_SCOPES)[number];

export type CalendarOwnerType =
  | "church_wide"
  | "church"
  | "cross_zone"
  | "church_level";

export type CalendarReminderTimingType =
  | "at_time"
  | "15m_before"
  | "1h_before"
  | "1d_before"
  | "1w_before"
  | "custom";

export type CalendarReminderNotifyScope =
  | "all"
  | "assigned_church"
  | "cross_zone";

export interface CalendarEventReminder {
  id: string;
  event_id: string;
  notify_scope: CalendarReminderNotifyScope;
  timing_type: CalendarReminderTimingType;
  custom_remind_at: string | null;
  is_enabled: boolean;
}

export interface CalendarEventReminderInput {
  notifyScope: CalendarReminderNotifyScope;
  timingType: CalendarReminderTimingType;
  customRemindAt?: string | null;
  isEnabled?: boolean;
}

export interface CalendarEvent {
  id: string;
  title: string;
  description: string | null;
  venue: string | null;
  start_at: string;
  end_at: string;
  is_all_day?: boolean;
  event_type: CalendarEventType;
  program_id?: string | null;
  program_name?: string | null;
  scope: CalendarScope;
  owner_type: CalendarOwnerType;
  owner_id: string | null;
  satellite_church_id: string | null;
  cross_zone_name: string | null;
  ministry_level: string | null;
  church_ids?: string[];
  church_names?: string[];
  ministry_levels?: string[];
  recurrence_rule?: string | null;
  is_recurring?: boolean;
  recurrence_parent_id?: string | null;
  recurrence_instance_date?: string | null;
  recurrence_exceptions?: string[];
  series_id?: string;
  occurrence_date?: string;
  is_virtual_occurrence?: boolean;
  reminders?: CalendarEventReminder[];
  metadata?: Record<string, unknown>;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CalendarEventInput {
  title: string;
  description?: string | null;
  venue?: string | null;
  date: string; // YYYY-MM-DD
  startTime?: string | null; // HH:mm
  endTime?: string | null; // HH:mm
  startAtIso?: string | null;
  endAtIso?: string | null;
  isAllDay?: boolean;
  eventType: CalendarEventType;
  programId?: string | null;
  programName?: string | null;
  scope: CalendarScope;
  ownerId?: string | null;
  satelliteChurchId?: string | null;
  satelliteChurchIds?: string[];
  crossZoneName?: string | null;
  ministryLevel?: string | null;
  ministryLevels?: string[];
  recurrenceRule?: string | null;
  reminders?: CalendarEventReminderInput[];
}

export type RecurringEditScope = "single" | "following" | "series";

export interface CalendarConflictWarning {
  date: string;
  reason: string;
  conflictingTitle: string;
}

export function calendarScopeToOwnerType(
  scope: CalendarScope
): CalendarOwnerType {
  switch (scope) {
    case "Satellite Church":
      return "church";
    case "Cross Zone":
      return "cross_zone";
    case "Church Level":
      return "church_level";
    default:
      return "church_wide";
  }
}
