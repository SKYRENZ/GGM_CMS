import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  normalizeCalendarColorConfig,
  type CalendarColorConfig,
} from "@/lib/calendar/colors";
import {
  addDaysToDateKey,
  expandRecurringEventForRange,
  parseRecurrenceRule,
  serializeRecurrenceRule,
  toManilaDateKey,
  toManilaTimeHHmm,
} from "@/lib/calendar/recurrence";
import {
  calendarScopeToOwnerType,
  normalizeCalendarEventType,
  type CalendarConflictWarning,
  type CalendarEvent,
  type CalendarEventInput,
  type CalendarEventReminder,
  type CalendarEventReminderInput,
  type CalendarEventType,
  type CalendarProgram,
  type RecurringEditScope,
} from "@/types/calendar";

const CALENDAR_COLORS_KEY = "calendar_color_settings";

const CALENDAR_COLUMNS =
  "id, title, description, venue, program_id, program_name, start_at, end_at, is_all_day, event_type, scope, owner_type, owner_id, satellite_church_id, cross_zone_name, ministry_level, recurrence_rule, is_recurring, recurrence_parent_id, recurrence_instance_date, recurrence_exceptions, metadata, created_by, created_at, updated_at";

const LEGACY_CALENDAR_COLUMNS =
  "id, title, description, start_at, end_at, event_type, scope, owner_type, owner_id, satellite_church_id, cross_zone_name, ministry_level, recurrence_rule, metadata, created_by, created_at, updated_at";

export const DEFAULT_CALENDAR_PROGRAMS: CalendarProgram[] = [
  { id: "default-cp-1", event_type: "Church Program", name: "Sunday Service", is_default: true, is_active: true, sort_order: 1, created_by: null, created_at: "", updated_at: "" },
  { id: "default-cp-2", event_type: "Church Program", name: "Peniel Night", is_default: true, is_active: true, sort_order: 2, created_by: null, created_at: "", updated_at: "" },
  { id: "default-cp-3", event_type: "Church Program", name: "Peniel Moment", is_default: true, is_active: true, sort_order: 3, created_by: null, created_at: "", updated_at: "" },
  { id: "default-cp-4", event_type: "Church Program", name: "Peniel Conference", is_default: true, is_active: true, sort_order: 4, created_by: null, created_at: "", updated_at: "" },
  { id: "default-cp-5", event_type: "Church Program", name: "Small Group", is_default: true, is_active: true, sort_order: 5, created_by: null, created_at: "", updated_at: "" },
  { id: "default-cp-6", event_type: "Church Program", name: "Leadership Wired", is_default: true, is_active: true, sort_order: 6, created_by: null, created_at: "", updated_at: "" },
  { id: "default-cp-7", event_type: "Church Program", name: "Discipleship Training", is_default: true, is_active: true, sort_order: 7, created_by: null, created_at: "", updated_at: "" },
  { id: "default-lp-1", event_type: "Level Program", name: "Monthly Gathering", is_default: true, is_active: true, sort_order: 1, created_by: null, created_at: "", updated_at: "" },
  { id: "default-lp-2", event_type: "Level Program", name: "Fellowship", is_default: true, is_active: true, sort_order: 2, created_by: null, created_at: "", updated_at: "" },
  { id: "default-lp-3", event_type: "Level Program", name: "Evangelism Events", is_default: true, is_active: true, sort_order: 3, created_by: null, created_at: "", updated_at: "" },
  { id: "default-se-1", event_type: "Special Event", name: "IBMF Bulacan Sector", is_default: true, is_active: true, sort_order: 1, created_by: null, created_at: "", updated_at: "" },
];

/**
 * Computes an inclusive ISO range covering the visible month grid
 * (including up to 7 leading/trailing days from adjacent months).
 */
export function getVisibleMonthIsoRange(year: number, month: number): {
  startIso: string;
  endIso: string;
} {
  const firstOfMonth = new Date(year, month - 1, 1);
  const start = new Date(firstOfMonth);
  start.setDate(start.getDate() - 7);
  start.setHours(0, 0, 0, 0);

  const lastOfMonth = new Date(year, month, 0);
  const end = new Date(lastOfMonth);
  end.setDate(end.getDate() + 7);
  end.setHours(23, 59, 59, 999);

  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  };
}

async function hydrateEventAssignments(
  supabase: SupabaseClient,
  events: CalendarEvent[]
): Promise<CalendarEvent[]> {
  if (events.length === 0) return events;
  const eventIds = events.map((e) => e.id);

  const [churchLinksRes, levelLinksRes, churchesRes, remindersRes] =
    await Promise.all([
      supabase
        .from("calendar_event_churches")
        .select("event_id, satellite_church_id")
        .in("event_id", eventIds),
      supabase
        .from("calendar_event_levels")
        .select("event_id, ministry_level")
        .in("event_id", eventIds),
      supabase.from("satellite_churches").select("id, name"),
      supabase
        .from("calendar_event_reminders")
        .select(
          "id, event_id, notify_scope, timing_type, custom_remind_at, is_enabled"
        )
        .in("event_id", eventIds),
    ]);

  const churchNameById = new Map<string, string>(
    ((churchesRes.data ?? []) as Array<{ id: string; name: string }>).map(
      (c) => [c.id, c.name]
    )
  );

  const churchesByEvent = new Map<string, string[]>();
  if (!churchLinksRes.error && churchLinksRes.data) {
    for (const row of churchLinksRes.data as Array<{
      event_id: string;
      satellite_church_id: string;
    }>) {
      const list = churchesByEvent.get(row.event_id) ?? [];
      list.push(row.satellite_church_id);
      churchesByEvent.set(row.event_id, list);
    }
  }

  const levelsByEvent = new Map<string, string[]>();
  if (!levelLinksRes.error && levelLinksRes.data) {
    for (const row of levelLinksRes.data as Array<{
      event_id: string;
      ministry_level: string;
    }>) {
      const list = levelsByEvent.get(row.event_id) ?? [];
      list.push(row.ministry_level);
      levelsByEvent.set(row.event_id, list);
    }
  }

  const remindersByEvent = new Map<string, CalendarEventReminder[]>();
  if (!remindersRes.error && remindersRes.data) {
    for (const row of remindersRes.data as CalendarEventReminder[]) {
      const list = remindersByEvent.get(row.event_id) ?? [];
      list.push(row);
      remindersByEvent.set(row.event_id, list);
    }
  }

  return events.map((ev) => {
    const metaChurchIds = Array.isArray(ev.metadata?.church_ids)
      ? (ev.metadata.church_ids as unknown[]).filter(
          (id): id is string => typeof id === "string" && id.length > 0
        )
      : [];
    const linkedChurchIds = churchesByEvent.get(ev.id) ?? [];
    const churchIds =
      linkedChurchIds.length > 0
        ? linkedChurchIds
        : metaChurchIds.length > 0
          ? metaChurchIds
          : ev.satellite_church_id
            ? [ev.satellite_church_id]
            : [];
    const churchNames = churchIds
      .map((id) => churchNameById.get(id))
      .filter((n): n is string => Boolean(n));

    const metaLevels = Array.isArray(ev.metadata?.ministry_levels)
      ? (ev.metadata.ministry_levels as unknown[]).filter(
          (lvl): lvl is string => typeof lvl === "string" && lvl.length > 0
        )
      : [];
    const linkedLevels = levelsByEvent.get(ev.id) ?? [];
    const ministryLevels =
      linkedLevels.length > 0
        ? linkedLevels
        : metaLevels.length > 0
          ? metaLevels
          : ev.ministry_level
            ? [ev.ministry_level]
            : [];

    return {
      ...ev,
      event_type: normalizeCalendarEventType(ev.event_type),
      is_all_day: Boolean(ev.is_all_day),
      is_recurring: Boolean(ev.is_recurring),
      recurrence_exceptions: Array.isArray(ev.recurrence_exceptions)
        ? ev.recurrence_exceptions
        : [],
      venue: ev.venue ?? null,
      program_id: ev.program_id ?? null,
      program_name: ev.program_name ?? null,
      church_ids: churchIds,
      church_names: churchNames,
      ministry_levels: ministryLevels,
      reminders: remindersByEvent.get(ev.id) ?? [],
    };
  });
}

export async function getCalendarEventsForMonth(
  supabase: SupabaseClient,
  year: number,
  month: number
): Promise<CalendarEvent[]> {
  return getCalendarEventsForRange(supabase, year, month, year, month);
}

export async function getCalendarEventsForRange(
  supabase: SupabaseClient,
  startYear: number,
  startMonth: number,
  endYear: number,
  endMonth: number
): Promise<CalendarEvent[]> {
  const { startIso } = getVisibleMonthIsoRange(startYear, startMonth);
  const { endIso } = getVisibleMonthIsoRange(endYear, endMonth);

  const [rangeRes, recurringRes] = await Promise.all([
    supabase
      .from("calendar_events")
      .select(CALENDAR_COLUMNS)
      .lte("start_at", endIso)
      .gte("end_at", startIso)
      .order("start_at", { ascending: true }),
    supabase
      .from("calendar_events")
      .select(CALENDAR_COLUMNS)
      .eq("is_recurring", true)
      .lte("start_at", endIso)
      .order("start_at", { ascending: true }),
  ]);

  if (rangeRes.error) {
    if (
      rangeRes.error.message.includes("venue") ||
      rangeRes.error.message.includes("program_id") ||
      rangeRes.error.message.includes("program_name") ||
      rangeRes.error.message.includes("is_all_day") ||
      rangeRes.error.message.includes("is_recurring") ||
      rangeRes.error.message.includes("recurrence_")
    ) {
      const legacy = await supabase
        .from("calendar_events")
        .select(LEGACY_CALENDAR_COLUMNS)
        .lte("start_at", endIso)
        .gte("end_at", startIso)
        .order("start_at", { ascending: true });
      if (legacy.error) return [];
      return hydrateEventAssignments(
        supabase,
        (legacy.data ?? []).map((r) => ({
          ...(r as Omit<CalendarEvent, "venue">),
          venue: null,
          program_id: null,
          program_name: null,
        }))
      );
    }
    if (rangeRes.error.message.includes("calendar_events")) {
      return [];
    }
    throw new Error(`Failed to load calendar events: ${rangeRes.error.message}`);
  }

  const dedupedRaw = new Map<string, CalendarEvent>();
  for (const row of (rangeRes.data ?? []) as CalendarEvent[]) {
    dedupedRaw.set(row.id, row);
  }
  if (!recurringRes.error && recurringRes.data) {
    for (const row of recurringRes.data as CalendarEvent[]) {
      dedupedRaw.set(row.id, row);
    }
  }

  const hydrated = await hydrateEventAssignments(
    supabase,
    Array.from(dedupedRaw.values())
  );

  const overridesByParentDate = new Map<string, CalendarEvent>();
  for (const ev of hydrated) {
    if (ev.recurrence_parent_id && ev.recurrence_instance_date) {
      overridesByParentDate.set(
        `${ev.recurrence_parent_id}::${ev.recurrence_instance_date}`,
        ev
      );
    }
  }

  const result: CalendarEvent[] = [];
  for (const ev of hydrated) {
    if (ev.is_recurring && ev.recurrence_rule) {
      const instances = expandRecurringEventForRange(
        ev,
        startIso,
        endIso,
        overridesByParentDate
      );
      result.push(...instances);
    } else {
      result.push(ev);
    }
  }

  return result.sort(
    (a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime()
  );
}

export async function getCalendarEventById(
  supabase: SupabaseClient,
  id: string
): Promise<CalendarEvent | null> {
  const { data, error } = await supabase
    .from("calendar_events")
    .select(CALENDAR_COLUMNS)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    if (
      error.message.includes("venue") ||
      error.message.includes("program_id") ||
      error.message.includes("program_name") ||
      error.message.includes("is_all_day")
    ) {
      const legacy = await supabase
        .from("calendar_events")
        .select(LEGACY_CALENDAR_COLUMNS)
        .eq("id", id)
        .maybeSingle();
      if (legacy.error) {
        throw new Error(`Failed to load calendar event: ${legacy.error.message}`);
      }
      if (!legacy.data) return null;
      const hydrated = await hydrateEventAssignments(supabase, [
        {
          ...(legacy.data as Omit<CalendarEvent, "venue">),
          venue: null,
          program_id: null,
          program_name: null,
          is_all_day: false,
        },
      ]);
      return hydrated[0] ?? null;
    }
    throw new Error(`Failed to load calendar event: ${error.message}`);
  }
  if (!data) return null;
  const hydrated = await hydrateEventAssignments(supabase, [
    data as CalendarEvent,
  ]);
  return hydrated[0] ?? null;
}

function buildTimestamps(
  date: string,
  startTime?: string | null,
  endTime?: string | null,
  isAllDay?: boolean,
  startAtIso?: string | null,
  endAtIso?: string | null
) {
  const s = (startTime ?? "").trim();
  const e = (endTime ?? "").trim();
  const untimed = Boolean(isAllDay) || (!s && !e);

  if (!untimed && (!s || !e)) {
    throw new Error(
      "Please provide both Start Time and End Time, or enable Time not specified."
    );
  }

  const startAt =
    startAtIso && !Number.isNaN(new Date(startAtIso).getTime())
      ? new Date(startAtIso)
      : untimed
        ? new Date(`${date}T00:00:00`)
        : new Date(`${date}T${s}:00`);
  const endAt =
    endAtIso && !Number.isNaN(new Date(endAtIso).getTime())
      ? new Date(endAtIso)
      : untimed
        ? new Date(`${date}T23:59:59`)
        : new Date(`${date}T${e}:00`);

  if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
    throw new Error("Invalid event date or time.");
  }
  if (!untimed && endAt.getTime() <= startAt.getTime()) {
    throw new Error("End time must be after start time.");
  }
  return {
    start_at: startAt.toISOString(),
    end_at: endAt.toISOString(),
    is_all_day: untimed,
  };
}

async function syncEventAssignments(
  supabase: SupabaseClient,
  eventId: string,
  churchIds: string[],
  ministryLevels: string[]
) {
  const writer = createAdminSupabaseClient() ?? supabase;
  await writer
    .from("calendar_event_churches")
    .delete()
    .eq("event_id", eventId);

  if (churchIds.length > 0) {
    await writer.from("calendar_event_churches").insert(
      churchIds.map((cid) => ({
        event_id: eventId,
        satellite_church_id: cid,
      }))
    );
  }

  await writer
    .from("calendar_event_levels")
    .delete()
    .eq("event_id", eventId);

  if (ministryLevels.length > 0) {
    await writer.from("calendar_event_levels").insert(
      ministryLevels.map((lvl) => ({
        event_id: eventId,
        ministry_level: lvl,
      }))
    );
  }
}

async function syncEventReminders(
  supabase: SupabaseClient,
  eventId: string,
  reminders: CalendarEventReminderInput[],
  createdBy: string | null
): Promise<void> {
  const { error: delErr } = await supabase
    .from("calendar_event_reminders")
    .delete()
    .eq("event_id", eventId);

  if (delErr && delErr.message.includes("calendar_event_reminders")) {
    return;
  }

  const enabledRows = reminders
    .filter((r) => r.isEnabled !== false)
    .map((r) => ({
      event_id: eventId,
      notify_scope: r.notifyScope,
      timing_type: r.timingType,
      custom_remind_at:
        r.timingType === "custom" ? r.customRemindAt ?? null : null,
      is_enabled: true,
      created_by: createdBy,
    }));

  if (enabledRows.length > 0) {
    const { error: insErr } = await supabase
      .from("calendar_event_reminders")
      .insert(enabledRows);
    if (insErr && !insErr.message.includes("calendar_event_reminders")) {
      throw new Error(`Failed to save event reminders: ${insErr.message}`);
    }
  }
}

export async function createCalendarEvent(
  supabase: SupabaseClient,
  input: CalendarEventInput,
  createdBy: string
): Promise<CalendarEvent> {
  const timestamps = buildTimestamps(
    input.date,
    input.startTime,
    input.endTime,
    input.isAllDay,
    input.startAtIso,
    input.endAtIso
  );
  const ownerType = calendarScopeToOwnerType(input.scope);

  const churchIds = Array.from(
    new Set(
      input.satelliteChurchIds && input.satelliteChurchIds.length > 0
        ? input.satelliteChurchIds
        : input.satelliteChurchId
          ? [input.satelliteChurchId]
          : []
    )
  );
  const ministryLevels = Array.from(
    new Set(
      input.ministryLevels && input.ministryLevels.length > 0
        ? input.ministryLevels
        : input.ministryLevel
          ? [input.ministryLevel]
          : []
    )
  );

  const primaryChurchId =
    input.scope === "Satellite Church" ? churchIds[0] ?? null : null;
  const primaryLevel =
    input.scope === "Church Level" ? ministryLevels[0] ?? null : null;

  const resolvedOwnerId =
    input.scope === "Church-wide"
      ? "All Churches"
      : input.ownerId?.trim() ||
        input.crossZoneName?.trim() ||
        primaryLevel ||
        primaryChurchId ||
        null;

  const hasRecurrence = Boolean(parseRecurrenceRule(input.recurrenceRule, input.date));

  const baseInsertPayload = {
    title: input.title.trim(),
    description: input.description?.trim() || null,
    start_at: timestamps.start_at,
    end_at: timestamps.end_at,
    event_type: input.eventType,
    scope: input.scope,
    owner_type: ownerType,
    owner_id: resolvedOwnerId,
    satellite_church_id: primaryChurchId,
    cross_zone_name:
      input.scope === "Cross Zone" ? input.crossZoneName ?? resolvedOwnerId : null,
    ministry_level: primaryLevel,
    recurrence_rule: hasRecurrence ? input.recurrenceRule ?? null : null,
    metadata: {
      church_ids: churchIds,
      ministry_levels: ministryLevels,
    },
    created_by: createdBy,
  };

  const validProgramId =
    input.programId && !input.programId.startsWith("default-")
      ? input.programId
      : null;

  let { data, error } = await supabase
    .from("calendar_events")
    .insert({
      ...baseInsertPayload,
      is_all_day: timestamps.is_all_day,
      is_recurring: hasRecurrence,
      venue: input.venue?.trim() || null,
      program_id: validProgramId,
      program_name: input.programName?.trim() || null,
    })
    .select(CALENDAR_COLUMNS)
    .single();

  if (
    error &&
    (error.message.toLowerCase().includes("venue") ||
      error.message.toLowerCase().includes("program_") ||
      error.message.toLowerCase().includes("is_all_day"))
  ) {
    const legacyEventType =
      input.eventType === "Church Program"
        ? "Sunday Service"
        : input.eventType === "Level Program"
          ? "Church Level Gathering"
          : "Special Event";
    const legacyRes = await supabase
      .from("calendar_events")
      .insert({ ...baseInsertPayload, event_type: legacyEventType })
      .select(LEGACY_CALENDAR_COLUMNS)
      .single();
    data = legacyRes.data
      ? ({ ...legacyRes.data, venue: null, program_id: null, program_name: input.programName?.trim() || null } as typeof data)
      : null;
    error = legacyRes.error;
  }

  if (error || !data) {
    throw new Error(
      `Failed to create calendar event: ${error?.message ?? "Unknown error"}`
    );
  }

  await syncEventAssignments(
    supabase,
    (data as CalendarEvent).id,
    churchIds,
    ministryLevels
  );

  if (input.reminders && input.reminders.length > 0) {
    await syncEventReminders(
      supabase,
      (data as CalendarEvent).id,
      input.reminders,
      createdBy
    );
  }

  const hydrated = await hydrateEventAssignments(supabase, [
    data as CalendarEvent,
  ]);
  return hydrated[0] ?? (data as CalendarEvent);
}

export async function updateCalendarEvent(
  supabase: SupabaseClient,
  eventId: string,
  input: CalendarEventInput
): Promise<CalendarEvent> {
  const timestamps = buildTimestamps(
    input.date,
    input.startTime,
    input.endTime,
    input.isAllDay,
    input.startAtIso,
    input.endAtIso
  );
  const ownerType = calendarScopeToOwnerType(input.scope);

  const churchIds = Array.from(
    new Set(
      input.satelliteChurchIds && input.satelliteChurchIds.length > 0
        ? input.satelliteChurchIds
        : input.satelliteChurchId
          ? [input.satelliteChurchId]
          : []
    )
  );
  const ministryLevels = Array.from(
    new Set(
      input.ministryLevels && input.ministryLevels.length > 0
        ? input.ministryLevels
        : input.ministryLevel
          ? [input.ministryLevel]
          : []
    )
  );

  const primaryChurchId =
    input.scope === "Satellite Church" ? churchIds[0] ?? null : null;
  const primaryLevel =
    input.scope === "Church Level" ? ministryLevels[0] ?? null : null;

  const resolvedOwnerId =
    input.scope === "Church-wide"
      ? "All Churches"
      : input.ownerId?.trim() ||
        input.crossZoneName?.trim() ||
        primaryLevel ||
        primaryChurchId ||
        null;

  const hasRecurrence = Boolean(parseRecurrenceRule(input.recurrenceRule, input.date));

  const baseUpdatePayload = {
    title: input.title.trim(),
    description: input.description?.trim() || null,
    start_at: timestamps.start_at,
    end_at: timestamps.end_at,
    event_type: input.eventType,
    scope: input.scope,
    owner_type: ownerType,
    owner_id: resolvedOwnerId,
    satellite_church_id: primaryChurchId,
    cross_zone_name:
      input.scope === "Cross Zone" ? input.crossZoneName ?? resolvedOwnerId : null,
    ministry_level: primaryLevel,
    recurrence_rule: hasRecurrence ? input.recurrenceRule ?? null : null,
    metadata: {
      church_ids: churchIds,
      ministry_levels: ministryLevels,
    },
  };

  const validProgramId =
    input.programId && !input.programId.startsWith("default-")
      ? input.programId
      : null;

  let { data, error } = await supabase
    .from("calendar_events")
    .update({
      ...baseUpdatePayload,
      is_all_day: timestamps.is_all_day,
      is_recurring: hasRecurrence,
      venue: input.venue?.trim() || null,
      program_id: validProgramId,
      program_name: input.programName?.trim() || null,
    })
    .eq("id", eventId)
    .select(CALENDAR_COLUMNS)
    .single();

  if (
    error &&
    (error.message.toLowerCase().includes("venue") ||
      error.message.toLowerCase().includes("program_") ||
      error.message.toLowerCase().includes("is_all_day"))
  ) {
    const legacyEventType =
      input.eventType === "Church Program"
        ? "Sunday Service"
        : input.eventType === "Level Program"
          ? "Church Level Gathering"
          : "Special Event";
    const legacyRes = await supabase
      .from("calendar_events")
      .update({ ...baseUpdatePayload, event_type: legacyEventType })
      .eq("id", eventId)
      .select(LEGACY_CALENDAR_COLUMNS)
      .single();
    data = legacyRes.data
      ? ({ ...legacyRes.data, venue: null, program_id: null, program_name: input.programName?.trim() || null } as typeof data)
      : null;
    error = legacyRes.error;
  }

  if (error || !data) {
    throw new Error(
      `Failed to update calendar event: ${error?.message ?? "Unknown error"}`
    );
  }

  await syncEventAssignments(supabase, eventId, churchIds, ministryLevels);

  if (input.reminders !== undefined) {
    await syncEventReminders(supabase, eventId, input.reminders, null);
  }

  const hydrated = await hydrateEventAssignments(supabase, [
    data as CalendarEvent,
  ]);
  return hydrated[0] ?? (data as CalendarEvent);
}

export async function getCalendarColorConfig(
  supabase: SupabaseClient
): Promise<CalendarColorConfig> {
  const { data, error } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", CALENDAR_COLORS_KEY)
    .maybeSingle();

  if (error || !data?.value) {
    return normalizeCalendarColorConfig(null);
  }
  return normalizeCalendarColorConfig(data.value);
}

export async function deleteCalendarEvent(
  supabase: SupabaseClient,
  eventId: string
): Promise<void> {
  const { error } = await supabase
    .from("calendar_events")
    .delete()
    .eq("id", eventId);

  if (error) {
    throw new Error(`Failed to delete calendar event: ${error.message}`);
  }
}

export async function getCalendarPrograms(
  supabase: SupabaseClient,
  options: { includeArchived?: boolean } = {}
): Promise<CalendarProgram[]> {
  let query = supabase
    .from("calendar_programs")
    .select(
      "id, event_type, name, is_default, is_active, sort_order, created_by, created_at, updated_at"
    )
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (!options.includeArchived) {
    query = query.eq("is_active", true);
  }

  const { data, error } = await query;
  if (error) {
    // Graceful fallback if migration 045 is not yet applied
    return DEFAULT_CALENDAR_PROGRAMS;
  }

  const rows = (data ?? []) as CalendarProgram[];
  return rows.length > 0 ? rows : DEFAULT_CALENDAR_PROGRAMS;
}

export async function createCalendarProgram(
  supabase: SupabaseClient,
  input: { eventType: CalendarEventType; name: string },
  createdBy: string
): Promise<CalendarProgram> {
  const trimmedName = input.name.trim();
  const { data: existing } = await supabase
    .from("calendar_programs")
    .select("id, name, is_active")
    .eq("event_type", input.eventType)
    .ilike("name", trimmedName)
    .maybeSingle();

  if (existing) {
    throw new Error(
      `Program "${trimmedName}" already exists under ${input.eventType}.`
    );
  }

  const { data: maxRow } = await supabase
    .from("calendar_programs")
    .select("sort_order")
    .eq("event_type", input.eventType)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextOrder = ((maxRow?.sort_order as number | undefined) ?? 0) + 1;

  const { data, error } = await supabase
    .from("calendar_programs")
    .insert({
      event_type: input.eventType,
      name: trimmedName,
      is_default: false,
      is_active: true,
      sort_order: nextOrder,
      created_by: createdBy,
    })
    .select(
      "id, event_type, name, is_default, is_active, sort_order, created_by, created_at, updated_at"
    )
    .single();

  if (error || !data) {
    throw new Error(
      `Failed to create program: ${error?.message ?? "Unknown error"}`
    );
  }
  return data as CalendarProgram;
}

export async function updateCalendarProgram(
  supabase: SupabaseClient,
  id: string,
  input: { name?: string; isActive?: boolean }
): Promise<CalendarProgram> {
  const payload: Record<string, unknown> = {};
  if (input.name !== undefined) {
    const trimmed = input.name.trim();
    if (!trimmed) throw new Error("Program name cannot be empty.");
    const { data: current } = await supabase
      .from("calendar_programs")
      .select("event_type")
      .eq("id", id)
      .single();
    if (current?.event_type) {
      const { data: dup } = await supabase
        .from("calendar_programs")
        .select("id")
        .eq("event_type", current.event_type)
        .ilike("name", trimmed)
        .neq("id", id)
        .maybeSingle();
      if (dup) {
        throw new Error(
          `Program "${trimmed}" already exists under ${current.event_type}.`
        );
      }
    }
    payload.name = trimmed;
  }
  if (input.isActive !== undefined) {
    payload.is_active = input.isActive;
  }

  const { data, error } = await supabase
    .from("calendar_programs")
    .update(payload)
    .eq("id", id)
    .select(
      "id, event_type, name, is_default, is_active, sort_order, created_by, created_at, updated_at"
    )
    .single();

  if (error || !data) {
    throw new Error(
      `Failed to update program: ${error?.message ?? "Unknown error"}`
    );
  }
  return data as CalendarProgram;
}

export async function editRecurringCalendarEvent(
  supabase: SupabaseClient,
  seriesId: string,
  occurrenceDate: string,
  scopeMode: RecurringEditScope,
  input: CalendarEventInput,
  createdBy: string
): Promise<CalendarEvent> {
  const parent = await getCalendarEventById(supabase, seriesId);
  if (!parent) {
    throw new Error("Recurring calendar event series not found.");
  }

  if (scopeMode === "series") {
    const parentDate = toManilaDateKey(parent.start_at);
    return updateCalendarEvent(supabase, seriesId, {
      ...input,
      date: parentDate,
      recurrenceRule: input.recurrenceRule ?? parent.recurrence_rule ?? null,
    });
  }

  if (scopeMode === "single") {
    const existingExceptions = Array.from(
      new Set([...(parent.recurrence_exceptions ?? []), occurrenceDate])
    );
    const { error: exErr } = await supabase
      .from("calendar_events")
      .update({ recurrence_exceptions: existingExceptions })
      .eq("id", seriesId);
    if (exErr) {
      throw new Error(`Failed to update series exceptions: ${exErr.message}`);
    }

    // Create standalone override row linked to parent series
    const created = await createCalendarEvent(
      supabase,
      { ...input, date: occurrenceDate, recurrenceRule: null },
      createdBy
    );
    await supabase
      .from("calendar_events")
      .update({
        recurrence_parent_id: seriesId,
        recurrence_instance_date: occurrenceDate,
        is_recurring: false,
      })
      .eq("id", created.id);

    const hydrated = await getCalendarEventById(supabase, created.id);
    return hydrated ?? created;
  }

  // "following": split the series safely at occurrenceDate
  const parentStartKey = toManilaDateKey(parent.start_at);
  if (occurrenceDate <= parentStartKey) {
    return updateCalendarEvent(supabase, seriesId, {
      ...input,
      date: occurrenceDate,
      recurrenceRule: input.recurrenceRule ?? parent.recurrence_rule ?? null,
    });
  }

  const prevRule = parseRecurrenceRule(parent.recurrence_rule, parentStartKey);
  if (prevRule) {
    const dayBefore = addDaysToDateKey(occurrenceDate, -1);
    const cappedRule = serializeRecurrenceRule({
      ...prevRule,
      endType: "until",
      untilDate: dayBefore,
      count: null,
    });
    const { error: capErr } = await supabase
      .from("calendar_events")
      .update({ recurrence_rule: cappedRule })
      .eq("id", seriesId);
    if (capErr) {
      throw new Error(`Failed to split recurring series: ${capErr.message}`);
    }
  }

  return createCalendarEvent(
    supabase,
    {
      ...input,
      date: occurrenceDate,
      recurrenceRule: input.recurrenceRule ?? parent.recurrence_rule ?? null,
    },
    createdBy
  );
}

export async function deleteRecurringCalendarEvent(
  supabase: SupabaseClient,
  seriesId: string,
  occurrenceDate: string,
  scopeMode: RecurringEditScope
): Promise<void> {
  const parent = await getCalendarEventById(supabase, seriesId);
  if (!parent) {
    throw new Error("Recurring calendar event series not found.");
  }

  if (scopeMode === "series") {
    await deleteCalendarEvent(supabase, seriesId);
    return;
  }

  if (scopeMode === "single") {
    const existingExceptions = Array.from(
      new Set([...(parent.recurrence_exceptions ?? []), occurrenceDate])
    );
    const { error } = await supabase
      .from("calendar_events")
      .update({ recurrence_exceptions: existingExceptions })
      .eq("id", seriesId);
    if (error) {
      throw new Error(`Failed to delete occurrence: ${error.message}`);
    }
    return;
  }

  // "following"
  const parentStartKey = toManilaDateKey(parent.start_at);
  if (occurrenceDate <= parentStartKey) {
    await deleteCalendarEvent(supabase, seriesId);
    return;
  }

  const prevRule = parseRecurrenceRule(parent.recurrence_rule, parentStartKey);
  if (prevRule) {
    const dayBefore = addDaysToDateKey(occurrenceDate, -1);
    const cappedRule = serializeRecurrenceRule({
      ...prevRule,
      endType: "until",
      untilDate: dayBefore,
      count: null,
    });
    const { error } = await supabase
      .from("calendar_events")
      .update({ recurrence_rule: cappedRule })
      .eq("id", seriesId);
    if (error) {
      throw new Error(
        `Failed to delete following occurrences: ${error.message}`
      );
    }
  }
}

export async function duplicateCalendarEvent(
  supabase: SupabaseClient,
  options: {
    input: CalendarEventInput;
    dates: string[];
    recurrenceRule?: string | null;
  },
  createdBy: string
): Promise<CalendarEvent[]> {
  if (options.recurrenceRule) {
    const firstDate = options.dates[0] ?? options.input.date;
    const created = await createCalendarEvent(
      supabase,
      {
        ...options.input,
        date: firstDate,
        recurrenceRule: options.recurrenceRule,
      },
      createdBy
    );
    return [created];
  }

  const uniqueDates = Array.from(new Set(options.dates)).filter(Boolean);
  const createdEvents: CalendarEvent[] = [];
  for (const dateKey of uniqueDates) {
    const created = await createCalendarEvent(
      supabase,
      {
        ...options.input,
        date: dateKey,
        recurrenceRule: null,
      },
      createdBy
    );
    createdEvents.push(created);
  }
  return createdEvents;
}

export async function detectCalendarConflicts(
  supabase: SupabaseClient,
  candidate: {
    dates: string[];
    title: string;
    venue?: string | null;
    startTime?: string | null;
    endTime?: string | null;
    isAllDay?: boolean;
    churchIds?: string[];
    excludeSeriesId?: string | null;
  }
): Promise<CalendarConflictWarning[]> {
  const uniqueDates = Array.from(new Set(candidate.dates)).filter(Boolean).sort();
  if (uniqueDates.length === 0) return [];

  const firstParts = uniqueDates[0]!.split("-").map(Number);
  const lastParts = uniqueDates[uniqueDates.length - 1]!.split("-").map(Number);

  const existing = await getCalendarEventsForRange(
    supabase,
    firstParts[0] || new Date().getFullYear(),
    firstParts[1] || 1,
    lastParts[0] || new Date().getFullYear(),
    lastParts[1] || 12
  );

  const candidateVenue = candidate.venue?.trim().toLowerCase() ?? "";
  const candidateTitle = candidate.title.trim().toLowerCase();
  const candidateChurchSet = new Set(candidate.churchIds ?? []);
  const candStart = candidate.isAllDay ? "00:00" : (candidate.startTime || "00:00");
  const candEnd = candidate.isAllDay ? "23:59" : (candidate.endTime || "23:59");

  const warnings: CalendarConflictWarning[] = [];
  const seen = new Set<string>();

  for (const dateKey of uniqueDates) {
    for (const ev of existing) {
      if (
        candidate.excludeSeriesId &&
        (ev.id === candidate.excludeSeriesId ||
          ev.series_id === candidate.excludeSeriesId)
      ) {
        continue;
      }

      const evDateKey = toManilaDateKey(ev.start_at);
      if (evDateKey !== dateKey) continue;

      const evStart = ev.is_all_day ? "00:00" : toManilaTimeHHmm(ev.start_at);
      const evEnd = ev.is_all_day ? "23:59" : toManilaTimeHHmm(ev.end_at);
      const timesOverlap =
        candidate.isAllDay ||
        ev.is_all_day ||
        (candStart < evEnd && candEnd > evStart);

      if (!timesOverlap) continue;

      const evTitle = ev.title.trim().toLowerCase();
      const evVenue = ev.venue?.trim().toLowerCase() ?? "";
      const evChurchIds = ev.church_ids ?? (ev.satellite_church_id ? [ev.satellite_church_id] : []);
      const sameChurch = evChurchIds.some((cid) => candidateChurchSet.has(cid));

      let reason: string | null = null;
      if (evTitle === candidateTitle && evStart === candStart) {
        reason = "Duplicate event at the same date and time";
      } else if (candidateVenue && evVenue && candidateVenue === evVenue) {
        reason = `Same venue (${ev.venue}) with overlapping time`;
      } else if (sameChurch) {
        reason = "Same assigned church with overlapping time";
      }

      if (reason) {
        const dedupKey = `${dateKey}::${ev.title}::${reason}`;
        if (!seen.has(dedupKey)) {
          seen.add(dedupKey);
          warnings.push({
            date: dateKey,
            reason,
            conflictingTitle: ev.title,
          });
        }
      }
    }
  }

  return warnings.slice(0, 15);
}
