"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import {
  canCreateCalendarEvent,
  canCustomizeCalendarColors,
  canManageCalendarEvent,
  canManageCalendarPrograms,
  canViewCalendar,
} from "@/lib/auth/permissions";
import {
  getCurrentUserProfile,
  requireApprovedProfile,
} from "@/lib/auth/session";
import {
  normalizeCalendarColorConfig,
  type CalendarColorConfig,
} from "@/lib/calendar/colors";
import {
  createCalendarEvent,
  createCalendarProgram,
  deleteCalendarEvent,
  deleteRecurringCalendarEvent,
  detectCalendarConflicts,
  duplicateCalendarEvent,
  editRecurringCalendarEvent,
  getCalendarColorConfig,
  getCalendarEventById,
  getCalendarEventsForMonth,
  getCalendarEventsForRange,
  getCalendarPrograms,
  updateCalendarEvent,
  updateCalendarProgram,
} from "@/lib/supabase/calendar";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  CalendarConflictWarning,
  CalendarEvent,
  CalendarEventInput,
  CalendarEventType,
  CalendarProgram,
  RecurringEditScope,
} from "@/types/calendar";

interface CalendarActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function fetchCalendarEventsAction(
  year: number,
  month: number
): Promise<CalendarActionResult<CalendarEvent[]>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewCalendar(profile)) {
      return { success: false, error: "Access restricted." };
    }
    const supabase = await createServerSupabaseClient();
    const events = await getCalendarEventsForMonth(supabase, year, month);
    return { success: true, data: events };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to load calendar events.",
    };
  }
}

export async function fetchCalendarProgramsAction(
  includeArchived = false
): Promise<CalendarActionResult<CalendarProgram[]>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewCalendar(profile)) {
      return { success: false, error: "Access restricted." };
    }
    const supabase = await createServerSupabaseClient();
    const programs = await getCalendarPrograms(supabase, { includeArchived });
    return { success: true, data: programs };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to load programs.",
    };
  }
}

export async function createCalendarProgramAction(input: {
  eventType: CalendarEventType;
  name: string;
}): Promise<CalendarActionResult<CalendarProgram>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canManageCalendarPrograms(profile)) {
      return {
        success: false,
        error: "Only Admins and Secretaries can add Calendar programs.",
      };
    }

    if (!input.name.trim()) {
      return { success: false, error: "Program name is required." };
    }

    const supabase = await createServerSupabaseClient();
    const created = await createCalendarProgram(supabase, input, profile.id);
    revalidatePath("/calendar");
    return { success: true, data: created };
  } catch (err) {
    unstable_rethrow(err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to add program.",
    };
  }
}

export async function updateCalendarProgramAction(
  id: string,
  input: { name?: string; isActive?: boolean }
): Promise<CalendarActionResult<CalendarProgram>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canManageCalendarPrograms(profile)) {
      return {
        success: false,
        error: "Only Admins and Secretaries can rename or archive programs.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const updated = await updateCalendarProgram(supabase, id, input);
    revalidatePath("/calendar");
    return { success: true, data: updated };
  } catch (err) {
    unstable_rethrow(err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to update program.",
    };
  }
}

export async function fetchCalendarEventsRangeAction(
  startYear: number,
  startMonth: number,
  endYear: number,
  endMonth: number
): Promise<CalendarActionResult<CalendarEvent[]>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewCalendar(profile)) {
      return { success: false, error: "Access restricted." };
    }
    const supabase = await createServerSupabaseClient();
    const events = await getCalendarEventsForRange(
      supabase,
      startYear,
      startMonth,
      endYear,
      endMonth
    );
    return { success: true, data: events };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to load calendar events.",
    };
  }
}

export async function createCalendarEventAction(
  input: CalendarEventInput
): Promise<CalendarActionResult<CalendarEvent>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canCreateCalendarEvent(profile)) {
      return {
        success: false,
        error: "You do not have permission to create calendar events.",
      };
    }

    if (!input.title.trim()) {
      return { success: false, error: "Event title is required." };
    }

    if (input.scope === "Church Level") {
      const levels =
        input.ministryLevels && input.ministryLevels.length > 0
          ? input.ministryLevels
          : input.ministryLevel
            ? [input.ministryLevel]
            : [];
      if (
        levels.length === 0 ||
        !levels.every((lvl) => canManageCalendarEvent(profile, input.scope, lvl))
      ) {
        return {
          success: false,
          error: "You cannot create calendar events outside your assigned Church Level.",
        };
      }
    } else {
      const ownerValue =
        input.scope === "Cross Zone"
          ? input.crossZoneName ?? input.ownerId
          : input.ownerId;
      if (!canManageCalendarEvent(profile, input.scope, ownerValue)) {
        return {
          success: false,
          error: "You cannot create calendar events outside your assigned scope.",
        };
      }
    }

    const supabase = await createServerSupabaseClient();
    const created = await createCalendarEvent(supabase, input, profile.id);
    revalidatePath("/calendar");
    return { success: true, data: created };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to create calendar event.",
    };
  }
}

export async function updateCalendarEventAction(
  eventId: string,
  input: CalendarEventInput
): Promise<CalendarActionResult<CalendarEvent>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canCreateCalendarEvent(profile)) {
      return {
        success: false,
        error: "You do not have permission to edit calendar events.",
      };
    }

    if (!input.title.trim()) {
      return { success: false, error: "Event title is required." };
    }

    const supabase = await createServerSupabaseClient();
    const existing = await getCalendarEventById(supabase, eventId);
    if (!existing) {
      return { success: false, error: "Calendar event not found." };
    }

    const existingOwner =
      existing.scope === "Cross Zone"
        ? existing.cross_zone_name ?? existing.owner_id
        : existing.scope === "Church Level"
          ? existing.ministry_level ?? existing.owner_id
          : existing.owner_id;

    if (!canManageCalendarEvent(profile, existing.scope, existingOwner)) {
      return {
        success: false,
        error: "You do not have permission to edit this calendar event.",
      };
    }

    if (input.scope === "Church Level") {
      const levels =
        input.ministryLevels && input.ministryLevels.length > 0
          ? input.ministryLevels
          : input.ministryLevel
            ? [input.ministryLevel]
            : [];
      if (
        levels.length === 0 ||
        !levels.every((lvl) => canManageCalendarEvent(profile, input.scope, lvl))
      ) {
        return {
          success: false,
          error: "You cannot move this event outside your assigned Church Level.",
        };
      }
    } else {
      const nextOwner =
        input.scope === "Cross Zone"
          ? input.crossZoneName ?? input.ownerId
          : input.ownerId;
      if (!canManageCalendarEvent(profile, input.scope, nextOwner)) {
        return {
          success: false,
          error: "You cannot move this event outside your assigned scope.",
        };
      }
    }

    const updated = await updateCalendarEvent(supabase, eventId, input);
    revalidatePath("/calendar");
    return { success: true, data: updated };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to update calendar event.",
    };
  }
}

export async function deleteCalendarEventAction(
  eventId: string
): Promise<CalendarActionResult> {
  try {
    const profile = await requireApprovedProfile();
    if (!canCreateCalendarEvent(profile)) {
      return {
        success: false,
        error: "You do not have permission to delete calendar events.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const { data: existing, error: fetchErr } = await supabase
      .from("calendar_events")
      .select("id, scope, owner_id, cross_zone_name, ministry_level")
      .eq("id", eventId)
      .maybeSingle();

    if (fetchErr) {
      return { success: false, error: fetchErr.message };
    }
    if (!existing) {
      return { success: false, error: "Calendar event not found." };
    }

    const existingOwner =
      existing.scope === "Cross Zone"
        ? existing.cross_zone_name ?? existing.owner_id
        : existing.scope === "Church Level"
          ? existing.ministry_level ?? existing.owner_id
          : existing.owner_id;

    if (!canManageCalendarEvent(profile, existing.scope, existingOwner)) {
      return {
        success: false,
        error: "You do not have permission to delete this calendar event.",
      };
    }

    await deleteCalendarEvent(supabase, eventId);
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to delete calendar event.",
    };
  }
}

export async function fetchCalendarColorsAction(): Promise<
  CalendarActionResult<CalendarColorConfig>
> {
  try {
    const profile = await getCurrentUserProfile();
    if (
      !profile ||
      profile.approval_status !== "approved" ||
      profile.status === "Inactive"
    ) {
      return { success: false, error: "Access restricted." };
    }
    const supabase = await createServerSupabaseClient();
    const config = await getCalendarColorConfig(supabase);
    return { success: true, data: config };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to load calendar colors.",
    };
  }
}

export async function saveCalendarColorsAction(
  nextConfig: CalendarColorConfig
): Promise<CalendarActionResult<CalendarColorConfig>> {
  try {
    const profile = await getCurrentUserProfile();
    if (
      !profile ||
      profile.approval_status !== "approved" ||
      profile.status === "Inactive"
    ) {
      return {
        success: false,
        error: "Session expired or unapproved. Please refresh and sign in.",
      };
    }
    if (!canCustomizeCalendarColors(profile)) {
      return {
        success: false,
        error: "You do not have permission to customize calendar colors.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const merged = normalizeCalendarColorConfig(nextConfig);

    const db = createAdminSupabaseClient() ?? supabase;
    const { error } = await db.from("app_settings").upsert(
      {
        key: "calendar_color_settings",
        value: merged,
        updated_by: profile.id,
      },
      { onConflict: "key" }
    );

    if (error) {
      return {
        success: false,
        error: `Failed to save calendar colors: ${error.message}`,
      };
    }

    revalidatePath("/calendar");
    return { success: true, data: merged };
  } catch (err) {
    unstable_rethrow(err);
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to save calendar colors.",
    };
  }
}

export async function checkCalendarConflictsAction(candidate: {
  dates: string[];
  title: string;
  venue?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  isAllDay?: boolean;
  churchIds?: string[];
  excludeSeriesId?: string | null;
}): Promise<CalendarActionResult<CalendarConflictWarning[]>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewCalendar(profile)) {
      return { success: false, error: "Access restricted." };
    }
    const supabase = await createServerSupabaseClient();
    const warnings = await detectCalendarConflicts(supabase, candidate);
    return { success: true, data: warnings };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to check conflicts.",
    };
  }
}

export async function editRecurringCalendarEventAction(
  seriesId: string,
  occurrenceDate: string,
  scopeMode: RecurringEditScope,
  input: CalendarEventInput
): Promise<CalendarActionResult<CalendarEvent>> {
  try {
    const profile = await requireApprovedProfile();
    const ownerValue =
      input.scope === "Cross Zone"
        ? input.crossZoneName ?? input.ownerId
        : input.scope === "Church Level"
          ? input.ministryLevels?.[0] ?? input.ministryLevel ?? input.ownerId
          : input.ownerId;
    if (!canManageCalendarEvent(profile, input.scope, ownerValue)) {
      return {
        success: false,
        error: "You do not have permission to edit this recurring event.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const updated = await editRecurringCalendarEvent(
      supabase,
      seriesId,
      occurrenceDate,
      scopeMode,
      input,
      profile.id
    );
    revalidatePath("/calendar");
    return { success: true, data: updated };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to update recurring event.",
    };
  }
}

export async function deleteRecurringCalendarEventAction(
  seriesId: string,
  occurrenceDate: string,
  scopeMode: RecurringEditScope
): Promise<CalendarActionResult> {
  try {
    const profile = await requireApprovedProfile();
    if (!canCreateCalendarEvent(profile)) {
      return {
        success: false,
        error: "You do not have permission to delete this recurring event.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const { data: existing, error: fetchErr } = await supabase
      .from("calendar_events")
      .select("id, scope, owner_id, cross_zone_name, ministry_level")
      .eq("id", seriesId)
      .maybeSingle();

    if (fetchErr) {
      return { success: false, error: fetchErr.message };
    }
    if (!existing) {
      return { success: false, error: "Recurring event series not found." };
    }
    const existingOwner =
      existing.scope === "Cross Zone"
        ? existing.cross_zone_name ?? existing.owner_id
        : existing.scope === "Church Level"
          ? existing.ministry_level ?? existing.owner_id
          : existing.owner_id;
    if (!canManageCalendarEvent(profile, existing.scope, existingOwner)) {
      return {
        success: false,
        error: "You do not have permission to delete this recurring event.",
      };
    }
    await deleteRecurringCalendarEvent(
      supabase,
      seriesId,
      occurrenceDate,
      scopeMode
    );
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to delete recurring event.",
    };
  }
}

export async function duplicateCalendarEventAction(options: {
  input: CalendarEventInput;
  dates: string[];
  recurrenceRule?: string | null;
}): Promise<CalendarActionResult<CalendarEvent[]>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canCreateCalendarEvent(profile)) {
      return {
        success: false,
        error: "You do not have permission to duplicate calendar events.",
      };
    }
    const ownerValue =
      options.input.scope === "Cross Zone"
        ? options.input.crossZoneName ?? options.input.ownerId
        : options.input.scope === "Church Level"
          ? options.input.ministryLevels?.[0] ??
            options.input.ministryLevel ??
            options.input.ownerId
          : options.input.ownerId;
    if (!canManageCalendarEvent(profile, options.input.scope, ownerValue)) {
      return {
        success: false,
        error: "You cannot duplicate an event outside your authorized scope.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const created = await duplicateCalendarEvent(
      supabase,
      options,
      profile.id
    );
    revalidatePath("/calendar");
    return { success: true, data: created };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to duplicate event.",
    };
  }
}
