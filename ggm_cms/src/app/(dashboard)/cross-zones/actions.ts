"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { requireApprovedProfile } from "@/lib/auth/session";
import { canEditPeopleRecord, canModifyRecords } from "@/lib/auth/permissions";
import { recordAuditLog } from "@/lib/supabase/audit";
import {
  invalidatePeopleCaches,
  queueMaterializedViewRefresh,
} from "@/lib/cache/tags";
import {
  bulkCreatePersonActionSteps,
  createPerson,
  createPersonActionStep,
  getCrossZoneCounts,
  getCrossZoneMonthlySummaries,
  getMonthlyJourneyReport,
  getPeople,
  getPeoplePaginated,
  getPersonActionSteps,
  getPersonById,
  saveCrossZoneMonthlySummary,
  softDeletePerson,
  updatePerson,
  updatePersonActionStep,
} from "@/lib/supabase/people";
import {
  actionStepFormSchema,
  personFormSchema,
  type ActionStepFormValues,
  type PersonFormValues,
} from "@/lib/validations/person";
import {
  CROSS_ZONES,
  type ActionStep,
  type CrossZone,
  type CrossZoneMonthlySummary,
  type MonthlyJourneyReport,
  type PeopleFilterParams,
  type Person,
  type PersonActionStep,
  type SaveMonthlySummaryInput,
} from "@/types/people";

export interface ActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function fetchPeopleAction(
  filters: PeopleFilterParams
): Promise<
  ActionResult<{
    people: Person[];
    totalCount: number;
    limit: number;
    offset: number;
    counts: Record<CrossZone, number>;
  }>
> {
  try {
    await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();
    const [paginated, counts] = await Promise.all([
      getPeoplePaginated(supabase, filters),
      getCrossZoneCounts(supabase),
    ]);
    return {
      success: true,
      data: {
        people: paginated.people,
        totalCount: paginated.totalCount,
        limit: paginated.limit,
        offset: paginated.offset,
        counts,
      },
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unable to load Cross Zone records.";
    return { success: false, error: message };
  }
}

export async function createPersonAction(
  values: PersonFormValues
): Promise<ActionResult<Person>> {
  const parsed = personFormSchema.safeParse(values);
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message ?? "Invalid form input.";
    return { success: false, error: firstError };
  }

  try {
    const profile = await requireApprovedProfile();
    if (!canModifyRecords(profile.role)) {
      return {
        success: false,
        error: "Members have read-only access and cannot add records.",
      };
    }

    if (
      !canEditPeopleRecord(
        profile,
        parsed.data.cross_zone,
        parsed.data.level
      )
    ) {
      return {
        success: false,
        error:
          "You do not have permission to add records in this Cross Zone or Level.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const person = await createPerson(supabase, parsed.data);
    await recordAuditLog(supabase, {
      action: "Person Created",
      performedBy: profile.id,
      performedByUsername: profile.username,
      targetUsername: person.full_name,
      details: {
        person_id: person.id,
        cross_zone: person.cross_zone,
        level: person.level,
        status: person.status,
      },
    });
    queueMaterializedViewRefresh(supabase, "people");
    invalidatePeopleCaches({
      crossZone: person.cross_zone,
      level: person.level,
    });
    revalidatePath("/cross-zones");
    return { success: true, data: person };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create person.";
    return { success: false, error: message };
  }
}

export async function updatePersonAction(
  id: string,
  values: PersonFormValues
): Promise<ActionResult<Person>> {
  if (!id) {
    return { success: false, error: "Person ID is required." };
  }

  const parsed = personFormSchema.safeParse(values);
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message ?? "Invalid form input.";
    return { success: false, error: firstError };
  }

  try {
    const profile = await requireApprovedProfile();
    if (!canModifyRecords(profile.role)) {
      return {
        success: false,
        error: "Members have read-only access and cannot edit records.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const existing = await getPersonById(supabase, id);

    if (!existing) {
      return { success: false, error: "Person record not found." };
    }

    if (
      !canEditPeopleRecord(profile, existing.cross_zone, existing.level) ||
      !canEditPeopleRecord(
        profile,
        parsed.data.cross_zone,
        parsed.data.level
      )
    ) {
      return {
        success: false,
        error: "You do not have permission to edit this record.",
      };
    }

    const person = await updatePerson(supabase, id, parsed.data);
    await recordAuditLog(supabase, {
      action: "Person Updated",
      performedBy: profile.id,
      performedByUsername: profile.username,
      targetUsername: person.full_name,
      details: {
        person_id: person.id,
        cross_zone: person.cross_zone,
        level: person.level,
        status: person.status,
      },
    });
    queueMaterializedViewRefresh(supabase, "people");
    invalidatePeopleCaches({
      crossZone: person.cross_zone,
      level: person.level,
    });
    revalidatePath("/cross-zones");
    return { success: true, data: person };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update person.";
    return { success: false, error: message };
  }
}

export async function deletePersonAction(id: string): Promise<ActionResult> {
  if (!id) {
    return { success: false, error: "Person ID is required." };
  }

  try {
    const profile = await requireApprovedProfile();
    if (!canModifyRecords(profile.role)) {
      return {
        success: false,
        error: "Members have read-only access and cannot delete records.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const existing = await getPersonById(supabase, id);

    if (!existing) {
      return { success: false, error: "Person record not found." };
    }

    if (!canEditPeopleRecord(profile, existing.cross_zone, existing.level)) {
      return {
        success: false,
        error: "You do not have permission to delete this record.",
      };
    }

    await softDeletePerson(supabase, id);
    await recordAuditLog(supabase, {
      action: "Person Deleted",
      performedBy: profile.id,
      performedByUsername: profile.username,
      targetUsername: existing.full_name,
      details: {
        person_id: existing.id,
        cross_zone: existing.cross_zone,
        level: existing.level,
        status: existing.status,
      },
    });
    queueMaterializedViewRefresh(supabase, "people");
    invalidatePeopleCaches({
      crossZone: existing.cross_zone,
      level: existing.level,
    });
    revalidatePath("/cross-zones");
    return { success: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to delete person.";
    return { success: false, error: message };
  }
}

export async function fetchPersonActionStepsAction(
  personId: string
): Promise<ActionResult<PersonActionStep[]>> {
  try {
    await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();
    const steps = await getPersonActionSteps(supabase, personId);
    return { success: true, data: steps };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Unable to load journey history.",
    };
  }
}

export async function createPersonActionStepAction(
  personId: string,
  values: ActionStepFormValues
): Promise<
  ActionResult<{
    step: PersonActionStep;
    current_action_step: ActionStep | null;
  }>
> {
  const parsed = actionStepFormSchema.safeParse(values);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid action step.",
    };
  }

  try {
    const profile = await requireApprovedProfile();
    if (!canModifyRecords(profile.role)) {
      return {
        success: false,
        error: "Members have read-only access and cannot add action steps.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const [result, person] = await Promise.all([
      createPersonActionStep(supabase, personId, parsed.data, profile.id),
      getPersonById(supabase, personId),
    ]);
    queueMaterializedViewRefresh(supabase, "action_steps");
    invalidatePeopleCaches({
      crossZone: person?.cross_zone ?? null,
      level: person?.level ?? null,
    });
    revalidatePath("/cross-zones");
    return { success: true, data: result };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to add action step.",
    };
  }
}

export async function updatePersonActionStepAction(
  stepId: string,
  personId: string,
  values: ActionStepFormValues
): Promise<
  ActionResult<{
    step: PersonActionStep;
    current_action_step: ActionStep | null;
  }>
> {
  const parsed = actionStepFormSchema.safeParse(values);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid action step.",
    };
  }

  try {
    const profile = await requireApprovedProfile();
    if (!canModifyRecords(profile.role)) {
      return {
        success: false,
        error: "Members have read-only access and cannot edit action steps.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const [result, person] = await Promise.all([
      updatePersonActionStep(supabase, stepId, personId, parsed.data),
      getPersonById(supabase, personId),
    ]);
    queueMaterializedViewRefresh(supabase, "action_steps");
    invalidatePeopleCaches({
      crossZone: person?.cross_zone ?? null,
      level: person?.level ?? null,
    });
    revalidatePath("/cross-zones");
    return { success: true, data: result };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to update action step.",
    };
  }
}

export async function fetchMonthlyJourneyReportAction(
  year: number,
  month: number,
  crossZone: CrossZone | "all"
): Promise<ActionResult<MonthlyJourneyReport>> {
  try {
    await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();
    const report = await getMonthlyJourneyReport(
      supabase,
      year,
      month,
      crossZone
    );
    return { success: true, data: report };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to generate monthly report.",
    };
  }
}

export async function fetchActionStepsPeopleAction(
  filters: Omit<PeopleFilterParams, "limit" | "offset">
): Promise<ActionResult<Person[]>> {
  try {
    await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();
    const people = await getPeople(supabase, filters);
    return { success: true, data: people };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to load people for Action Steps.",
    };
  }
}

export async function bulkUpdateActionStepsAction(
  personIds: string[],
  crossZone: CrossZone,
  values: ActionStepFormValues
): Promise<ActionResult<{ updatedCount: number }>> {
  if (!personIds || personIds.length === 0) {
    return {
      success: false,
      error: "Please select at least one person.",
    };
  }

  const parsed = actionStepFormSchema.safeParse(values);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid action step input.",
    };
  }

  try {
    const profile = await requireApprovedProfile();
    if (!canModifyRecords(profile.role)) {
      return {
        success: false,
        error: "Members have read-only access and cannot update action steps.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const result = await bulkCreatePersonActionSteps(
      supabase,
      personIds,
      parsed.data,
      profile.id
    );

    queueMaterializedViewRefresh(supabase, "action_steps");
    invalidatePeopleCaches({ crossZone });
    revalidatePath("/cross-zones");
    return { success: true, data: result };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to bulk update action steps.",
    };
  }
}

export async function fetchMonthlySummariesAction(
  crossZone: CrossZone
): Promise<ActionResult<CrossZoneMonthlySummary[]>> {
  try {
    await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();
    const summaries = await getCrossZoneMonthlySummaries(supabase, crossZone);
    return { success: true, data: summaries };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to load monthly summaries.",
    };
  }
}

export async function saveMonthlySummaryAction(
  input: SaveMonthlySummaryInput
): Promise<ActionResult<CrossZoneMonthlySummary>> {
  if (!(CROSS_ZONES as readonly string[]).includes(input.cross_zone)) {
    return { success: false, error: "Invalid Cross Zone." };
  }
  if (input.month < 1 || input.month > 12 || input.year < 2000) {
    return { success: false, error: "Invalid month or year." };
  }

  try {
    const profile = await requireApprovedProfile();
    if (!canModifyRecords(profile.role)) {
      return {
        success: false,
        error: "Members have read-only access and cannot save summaries.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const saved = await saveCrossZoneMonthlySummary(
      supabase,
      input,
      profile.id
    );
    revalidatePath("/cross-zones");
    return { success: true, data: saved };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to save monthly summary.",
    };
  }
}
