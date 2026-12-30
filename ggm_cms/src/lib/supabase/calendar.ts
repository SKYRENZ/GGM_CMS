import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  normalizeCalendarColorConfig,
  type CalendarColorConfig,
} from "@/lib/calendar/colors";
import {
  calendarScopeToOwnerType,
  normalizeCalendarEventType,
  type CalendarEvent,
  type CalendarEventInput,
  type CalendarEventType,
  type CalendarProgram,
} from "@/types/calendar";

const CALENDAR_COLORS_KEY = "calendar_color_settings";

const CALENDAR_COLUMNS =
  "id, title, description, venue, program_id, program_name, start_at, end_at, is_all_day, event_type, scope, owner_type, owner_id, satellite_church_id, cross_zone_name, ministry_level, recurrence_rule, metadata, created_by, created_at, updated_at";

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

  const [churchLinksRes, levelLinksRes, churchesRes] = await Promise.all([
    supabase
      .from("calendar_event_churches")
      .select("event_id, satellite_church_id")
      .in("event_id", eventIds),
    supabase
      .from("calendar_event_levels")
      .select("event_id, ministry_level")
      .in("event_id", eventIds),
    supabase.from("satellite_churches").select("id, name"),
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
      venue: ev.venue ?? null,
      program_id: ev.program_id ?? null,
      program_name: ev.program_name ?? null,
      church_ids: churchIds,
      church_names: churchNames,
      ministry_levels: ministryLevels,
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

  const { data, error } = await supabase
    .from("calendar_events")
    .select(CALENDAR_COLUMNS)
    .lte("start_at", endIso)
    .gte("end_at", startIso)
    .order("start_at", { ascending: true });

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
    if (error.message.includes("calendar_events")) {
      return [];
    }
    throw new Error(`Failed to load calendar events: ${error.message}`);
  }

  return hydrateEventAssignments(supabase, (data ?? []) as CalendarEvent[]);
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
