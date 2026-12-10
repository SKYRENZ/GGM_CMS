"use server";

import { revalidatePath } from "next/cache";
import { canManageGathering, canViewGatherings } from "@/lib/auth/permissions";
import { requireApprovedProfile } from "@/lib/auth/session";
import { invalidatePeopleCaches } from "@/lib/cache/tags";
import { withServerPerf } from "@/lib/perf/server";
import {
  addPersonToGatheringDatabase,
  assignPersonToCrossZone,
  createGatheringMinistryNote,
  deleteGatheringMinistryNote,
  getGatheringAttendanceForDate,
  getGatheringMinistryNotes,
  getGatheringPeopleWithPerf,
  getGatherings,
  removePersonFromGathering,
  saveGatheringAttendance,
  searchExistingPeopleForGathering,
  toggleGatheringMemberFlag,
  transferPersonBetweenGatherings,
  type GatheringWorkspacePerf,
} from "@/lib/supabase/gatherings";
import { createPerson } from "@/lib/supabase/people";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  CrossZone,
  GatheringMinistryNote,
  GatheringMinistryNoteType,
  GatheringPersonRow,
  Gender,
  Level,
  Person,
} from "@/types/people";

export interface GatheringActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function fetchGatheringWorkspaceAction(
  gatheringId: string,
  date: string,
  search?: string
): Promise<
  GatheringActionResult<{
    people: GatheringPersonRow[];
    presentIds: string[];
    perf?: GatheringWorkspacePerf;
  }>
> {
  try {
    const totalStart = performance.now();
    const authStart = performance.now();
    const profile = await requireApprovedProfile();
    const authMs = Number((performance.now() - authStart).toFixed(2));
    if (!canViewGatherings(profile.role)) {
      return {
        success: false,
        error: "Members do not have access to Gatherings.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const gatheringsStart = performance.now();
    const presentStart = performance.now();
    const [gatherings, presentIds] = await Promise.all([
      getGatherings(supabase),
      getGatheringAttendanceForDate(supabase, gatheringId, date),
    ]);
    const gatheringsMs = Number((performance.now() - gatheringsStart).toFixed(2));
    const presentMs = Number((performance.now() - presentStart).toFixed(2));

    const gathering = gatherings.find((g) => g.id === gatheringId);
    if (!gathering) {
      return { success: false, error: "Gathering not found." };
    }

    const scopedZone =
      profile.role === "leader" ? profile.assigned_cross_zone : null;

    const peopleRes = await getGatheringPeopleWithPerf(
      supabase,
      gatheringId,
      gathering.levels,
      search,
      scopedZone
    );

    const steps = [
      {
        name: "Gatherings Metadata Query",
        durationMs: gatheringsMs,
        rowsReturned: gatherings.length,
        rowsProcessed: gatherings.length,
        cacheStatus: gatheringsMs < 15 ? ("hit" as const) : ("miss" as const),
      },
      {
        name: "Date Attendance Query",
        durationMs: presentMs,
        rowsReturned: presentIds.length,
        rowsProcessed: presentIds.length,
        cacheStatus: "miss" as const,
      },
      ...peopleRes.steps,
    ];

    const supabaseTimeMs = Number(
      steps.reduce((sum, s) => sum + s.durationMs, 0).toFixed(2)
    );
    const totalServerMs = Number((performance.now() - totalStart).toFixed(2));

    return {
      success: true,
      data: {
        people: peopleRes.people,
        presentIds,
        perf: {
          authMs,
          gatheringsMs,
          supabaseTimeMs,
          transformationsMs: peopleRes.transformationsMs,
          totalServerMs,
          supabaseCalls: 1 + peopleRes.supabaseCalls,
          steps,
        },
      },
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to load gathering workspace.",
    };
  }
}

export async function saveGatheringAttendanceAction(
  gatheringId: string,
  date: string,
  presentPersonIds: string[]
): Promise<
  GatheringActionResult<{ presentCount: number; firstTimeCount: number }>
> {
  if (!date) {
    return { success: false, error: "Please select a gathering date." };
  }
  try {
    const profile = await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();
    const gatherings = await getGatherings(supabase);
    const gathering = gatherings.find((g) => g.id === gatheringId);

    if (!gathering) {
      return { success: false, error: "Gathering not found." };
    }

    if (!canManageGathering(profile, gathering.levels)) {
      return {
        success: false,
        error: "You do not have permission to record attendance for this gathering.",
      };
    }

    const result = await withServerPerf(
      "saveGatheringAttendanceAction",
      () =>
        saveGatheringAttendance(
          supabase,
          gatheringId,
          date,
          presentPersonIds,
          profile.id
        ),
      { defaultSupabaseCalls: 4, metadata: { presentCount: presentPersonIds.length } }
    );
    return { success: true, data: result };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to save attendance.",
    };
  }
}

export async function searchExistingPeopleForGatheringAction(
  search: string,
  priorityLevels: readonly Level[] = []
): Promise<GatheringActionResult<Person[]>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewGatherings(profile.role)) {
      return { success: false, error: "Permission denied." };
    }
    if (search.trim().length === 0) {
      return { success: true, data: [] };
    }
    const supabase = await createServerSupabaseClient();
    const people = await searchExistingPeopleForGathering(
      supabase,
      search,
      priorityLevels
    );
    return { success: true, data: people };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to search people.",
    };
  }
}

export async function addExistingAttendeeToGatheringAction(
  gatheringId: string,
  personId: string,
  date?: string
): Promise<GatheringActionResult<{ presentCount: number; firstTimeCount: number }>> {
  try {
    const profile = await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();
    const gatherings = await getGatherings(supabase);
    const gathering = gatherings.find((g) => g.id === gatheringId);

    if (!gathering || !canManageGathering(profile, gathering.levels)) {
      return {
        success: false,
        error: "You do not have permission to add attendees to this gathering.",
      };
    }

    await addPersonToGatheringDatabase(
      supabase,
      gatheringId,
      personId,
      profile.id
    );

    let result = { presentCount: 0, firstTimeCount: 0 };
    if (date) {
      const currentPresent = await getGatheringAttendanceForDate(
        supabase,
        gatheringId,
        date
      );
      const merged = Array.from(new Set([...currentPresent, personId]));
      result = await saveGatheringAttendance(
        supabase,
        gatheringId,
        date,
        merged,
        profile.id
      );
    }

    revalidatePath("/gatherings");
    revalidatePath("/cross-zones");
    revalidatePath("/reports");
    return { success: true, data: result };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to add attendee.",
    };
  }
}

export async function quickAddGatheringPersonAction(input: {
  gatheringId: string;
  full_name: string;
  age?: number;
  gender?: Gender;
  level: Level;
  mobile_number?: string;
  notes?: string;
  cross_zone?: CrossZone | null;
  markPresentDate?: string;
}): Promise<GatheringActionResult<Person>> {
  if (!input.full_name.trim() || input.full_name.trim().length < 2) {
    return { success: false, error: "Full name must be at least 2 characters." };
  }

  try {
    const profile = await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();
    const gatherings = await getGatherings(supabase);
    const gathering = gatherings.find((g) => g.id === input.gatheringId);

    if (!gathering || !canManageGathering(profile, gathering.levels)) {
      return {
        success: false,
        error: "You do not have permission to add attendees to this gathering.",
      };
    }

    const normalizedZone = input.cross_zone?.trim() || null;
    const person = await createPerson(supabase, {
      full_name: input.full_name,
      age: input.age ?? 0,
      gender: input.gender ?? "Male",
      mobile_number: input.mobile_number ?? null,
      social_media: input.notes?.trim() ? input.notes.trim() : null,
      cross_zone: normalizedZone,
      level: input.level,
      status: "Community",
      engagement_stage: normalizedZone
        ? "Cross Zone Contact"
        : "Gathering Attendee",
    });

    await addPersonToGatheringDatabase(
      supabase,
      input.gatheringId,
      person.id,
      profile.id
    );

    if (input.markPresentDate) {
      const currentPresent = await getGatheringAttendanceForDate(
        supabase,
        input.gatheringId,
        input.markPresentDate
      );
      await saveGatheringAttendance(
        supabase,
        input.gatheringId,
        input.markPresentDate,
        [...currentPresent, person.id],
        profile.id
      );
    }

    invalidatePeopleCaches({
      crossZone: person.cross_zone,
      level: person.level,
    });
    revalidatePath("/gatherings");
    revalidatePath("/cross-zones");
    revalidatePath("/reports");
    return { success: true, data: person };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to add attendee.",
    };
  }
}

export async function assignPersonCrossZoneAction(
  personId: string,
  crossZone: CrossZone
): Promise<GatheringActionResult<Person>> {
  if (!crossZone.trim()) {
    return { success: false, error: "Please select a Cross Zone." };
  }

  try {
    const profile = await requireApprovedProfile();
    if (!canViewGatherings(profile.role)) {
      return { success: false, error: "Permission denied." };
    }

    const supabase = await createServerSupabaseClient();
    const updated = await assignPersonToCrossZone(supabase, personId, crossZone);

    invalidatePeopleCaches({
      crossZone: updated.cross_zone,
      level: updated.level,
    });
    revalidatePath("/gatherings");
    revalidatePath("/cross-zones");
    revalidatePath("/reports");
    return { success: true, data: updated };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to assign Cross Zone.",
    };
  }
}

export async function toggleGatheringFollowUpFlagAction(
  gatheringId: string,
  personId: string,
  flagged: boolean
): Promise<GatheringActionResult> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewGatherings(profile.role)) {
      return { success: false, error: "Permission denied." };
    }
    const supabase = await createServerSupabaseClient();
    await toggleGatheringMemberFlag(supabase, gatheringId, personId, flagged);
    revalidatePath("/gatherings");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to update follow-up flag.",
    };
  }
}

export async function transferGatheringMemberAction(input: {
  personId: string;
  fromGatheringId: string;
  toGatheringId: string;
}): Promise<GatheringActionResult> {
  if (input.fromGatheringId === input.toGatheringId) {
    return { success: false, error: "Please select a different gathering." };
  }
  try {
    const profile = await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();
    const gatherings = await getGatherings(supabase);
    const fromGathering = gatherings.find(
      (g) => g.id === input.fromGatheringId
    );
    const toGathering = gatherings.find((g) => g.id === input.toGatheringId);

    if (!fromGathering || !toGathering) {
      return { success: false, error: "Gathering not found." };
    }

    if (
      !canManageGathering(profile, fromGathering.levels) &&
      !canManageGathering(profile, toGathering.levels)
    ) {
      return {
        success: false,
        error: "You do not have permission to transfer members in this gathering.",
      };
    }

    await transferPersonBetweenGatherings(supabase, {
      personId: input.personId,
      fromGatheringId: input.fromGatheringId,
      toGatheringId: input.toGatheringId,
      targetLevels: toGathering.levels,
      transferredBy: profile.id,
    });

    invalidatePeopleCaches({ level: toGathering.levels[0] });
    revalidatePath("/gatherings");
    revalidatePath("/cross-zones");
    revalidatePath("/reports");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to transfer member.",
    };
  }
}

export async function removePersonFromGatheringAction(
  gatheringId: string,
  personId: string
): Promise<GatheringActionResult> {
  try {
    const profile = await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();
    const gatherings = await getGatherings(supabase);
    const gathering = gatherings.find((g) => g.id === gatheringId);

    if (!gathering || !canManageGathering(profile, gathering.levels)) {
      return {
        success: false,
        error:
          "You do not have permission to remove members from this gathering.",
      };
    }

    await removePersonFromGathering(supabase, gatheringId, personId);
    revalidatePath("/gatherings");
    revalidatePath("/reports");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to remove member from gathering.",
    };
  }
}

export async function fetchGatheringMinistryNotesAction(
  gatheringId: string
): Promise<GatheringActionResult<GatheringMinistryNote[]>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewGatherings(profile.role)) {
      return { success: false, error: "Permission denied." };
    }
    const supabase = await createServerSupabaseClient();
    const notes = await getGatheringMinistryNotes(supabase, gatheringId);
    return { success: true, data: notes };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to load ministry notes.",
    };
  }
}

export async function createGatheringMinistryNoteAction(input: {
  gatheringId: string;
  personId?: string | null;
  noteType: GatheringMinistryNoteType;
  content: string;
}): Promise<GatheringActionResult<GatheringMinistryNote>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewGatherings(profile.role)) {
      return { success: false, error: "Permission denied." };
    }
    if (!input.content.trim()) {
      return { success: false, error: "Note content is required." };
    }
    const supabase = await createServerSupabaseClient();
    const note = await createGatheringMinistryNote(supabase, {
      ...input,
      createdBy: profile.id,
      createdByName: profile.full_name?.trim() || profile.username,
    });
    revalidatePath("/gatherings");
    return { success: true, data: note };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to create ministry note.",
    };
  }
}

export async function deleteGatheringMinistryNoteAction(
  noteId: string
): Promise<GatheringActionResult> {
  try {
    const profile = await requireApprovedProfile();
    if (!canViewGatherings(profile.role)) {
      return { success: false, error: "Permission denied." };
    }
    const supabase = await createServerSupabaseClient();
    await deleteGatheringMinistryNote(supabase, noteId);
    revalidatePath("/gatherings");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to delete ministry note.",
    };
  }
}
