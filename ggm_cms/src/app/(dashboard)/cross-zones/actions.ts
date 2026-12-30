"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { requireApprovedProfile } from "@/lib/auth/session";
import { withServerPerf } from "@/lib/perf/server";
import {
  canAssignCrossZoneLeader,
  canBypassActionStepLock,
  canEditPeopleRecord,
  canManageChurches,
  canModifyActionStep,
  canModifyRecords,
  canSetMainChurch,
} from "@/lib/auth/permissions";
import {
  assignCrossZoneLeader,
  createCrossZone,
  createSatelliteChurch,
  deleteCrossZone,
  getCrossZoneById,
  getCrossZoneImpactSummary,
  getCrossZoneLeaderCandidates,
  getSatelliteChurchesWithZones,
  setMainSatelliteChurch,
  transferCrossZone,
  updateCrossZone,
  updateSatelliteChurch,
  type CrossZoneLeaderCandidate,
} from "@/lib/supabase/churches";
import { recordAuditLog } from "@/lib/supabase/audit";
import {
  invalidatePeopleCaches,
  queueMaterializedViewRefresh,
} from "@/lib/cache/tags";
import {
  getPersonGatheringAttendance,
  getPersonGatheringMemberships,
} from "@/lib/supabase/gatherings";
import {
  bulkCreatePersonActionSteps,
  createPerson,
  createPersonActionStep,
  getCrossZoneCounts,
  getCrossZoneMonthlySummaries,
  getMonthlyJourneyReport,
  getPeople,
  getPeoplePaginated,
  getPersonActionStepById,
  getPersonActionSteps,
  getPersonById,
  hardDeletePersonWithRelatedRecords,
  restorePersonActionStep,
  saveCrossZoneMonthlySummary,
  softDeletePerson,
  softDeletePersonActionStep,
  unlockPersonActionStep,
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
  type ActionStep,
  type CrossZone,
  type CrossZoneImpactSummary,
  type CrossZoneMonthlySummary,
  type CrossZoneRecord,
  type MonthlyJourneyReport,
  type PeopleFilterParams,
  type Person,
  type PersonActionStep,
  type PersonGatheringAttendanceItem,
  type PersonGatheringMembershipItem,
  type SatelliteChurch,
  type SatelliteChurchWithZones,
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
        parsed.data.cross_zone ?? null,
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
    const person = await withServerPerf(
      "createPersonAction",
      async (meta) => {
        const created = await createPerson(supabase, parsed.data);
        await recordAuditLog(supabase, {
          action: "Person Created",
          performedBy: profile.id,
          performedByUsername: profile.username,
          targetUsername: created.full_name,
          details: {
            person_id: created.id,
            cross_zone: created.cross_zone,
            level: created.level,
            status: created.status,
          },
        });
        meta.addSupabaseCalls(1);
        queueMaterializedViewRefresh(supabase, "people");
        meta.measureRevalidate(() => {
          invalidatePeopleCaches({
            crossZone: created.cross_zone,
            level: created.level,
          });
        });
        return created;
      },
      { defaultSupabaseCalls: 2 }
    );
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

    const person = await withServerPerf(
      "updatePersonAction",
      async (meta) => {
        const updated = await updatePerson(supabase, id, parsed.data);
        await recordAuditLog(supabase, {
          action: "Person Updated",
          performedBy: profile.id,
          performedByUsername: profile.username,
          targetUsername: updated.full_name,
          details: {
            person_id: updated.id,
            cross_zone: updated.cross_zone,
            level: updated.level,
            status: updated.status,
          },
        });
        meta.addSupabaseCalls(1);
        queueMaterializedViewRefresh(supabase, "people");
        meta.measureRevalidate(() => {
          invalidatePeopleCaches({
            crossZone: updated.cross_zone,
            level: updated.level,
          });
        });
        return updated;
      },
      { defaultSupabaseCalls: 2 }
    );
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

    if (profile.role === "admin") {
      const adminClient = createAdminSupabaseClient();
      await hardDeletePersonWithRelatedRecords(adminClient ?? supabase, id);
    } else {
      await softDeletePerson(supabase, id);
    }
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

export async function fetchPersonJourneyAction(personId: string): Promise<
  ActionResult<{
    steps: PersonActionStep[];
    gatherings: PersonGatheringAttendanceItem[];
    memberships: PersonGatheringMembershipItem[];
  }>
> {
  try {
    await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();
    const [steps, gatherings, memberships] = await Promise.all([
      getPersonActionSteps(supabase, personId),
      getPersonGatheringAttendance(supabase, personId),
      getPersonGatheringMemberships(supabase, personId),
    ]);
    return { success: true, data: { steps, gatherings, memberships } };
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
    await recordAuditLog(supabase, {
      action: "Action Step Created",
      performedBy: profile.id,
      performedByUsername: profile.username,
      targetUsername: person?.full_name ?? personId,
      details: {
        person_id: personId,
        step_id: result.step.id,
        new_value: {
          action_step: result.step.action_step,
          action_date: result.step.action_date,
          remarks: result.step.remarks,
        },
      },
    });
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
    const [existingStep, person] = await Promise.all([
      getPersonActionStepById(supabase, stepId, personId),
      getPersonById(supabase, personId),
    ]);

    if (!existingStep || existingStep.deleted_at) {
      return { success: false, error: "Action step record not found." };
    }

    if (!canModifyActionStep(profile.role, existingStep)) {
      return {
        success: false,
        error:
          "This record is older than 30 days and is locked. Contact an Admin or Pastor to unlock or edit it.",
      };
    }

    const result = await updatePersonActionStep(
      supabase,
      stepId,
      personId,
      parsed.data
    );
    await recordAuditLog(supabase, {
      action: "Action Step Edited",
      performedBy: profile.id,
      performedByUsername: profile.username,
      targetUsername: person?.full_name ?? personId,
      details: {
        person_id: personId,
        step_id: stepId,
        old_value: {
          action_step: existingStep.action_step,
          action_date: existingStep.action_date,
          remarks: existingStep.remarks,
        },
        new_value: {
          action_step: result.step.action_step,
          action_date: result.step.action_date,
          remarks: result.step.remarks,
        },
      },
    });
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

export async function deletePersonActionStepAction(
  stepId: string,
  personId: string,
  reason: string
): Promise<ActionResult<{ current_action_step: ActionStep | null }>> {
  if (!reason || !reason.trim()) {
    return { success: false, error: "Please select or enter a deletion reason." };
  }

  try {
    const profile = await requireApprovedProfile();
    if (!canModifyRecords(profile.role)) {
      return {
        success: false,
        error: "Members have read-only access and cannot delete action steps.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const [existingStep, person] = await Promise.all([
      getPersonActionStepById(supabase, stepId, personId),
      getPersonById(supabase, personId),
    ]);

    if (!existingStep || existingStep.deleted_at) {
      return { success: false, error: "Action step record not found." };
    }

    if (!canModifyActionStep(profile.role, existingStep)) {
      return {
        success: false,
        error:
          "This record is older than 30 days and is locked. Contact an Admin or Pastor to delete it.",
      };
    }

    const result = await softDeletePersonActionStep(
      supabase,
      stepId,
      personId,
      profile.id,
      reason
    );
    await recordAuditLog(supabase, {
      action: "Action Step Deleted",
      performedBy: profile.id,
      performedByUsername: profile.username,
      targetUsername: person?.full_name ?? personId,
      details: {
        person_id: personId,
        step_id: stepId,
        old_value: {
          action_step: existingStep.action_step,
          action_date: existingStep.action_date,
          remarks: existingStep.remarks,
        },
        new_value: null,
        reason: reason.trim(),
      },
    });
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
        err instanceof Error ? err.message : "Failed to delete action step.",
    };
  }
}

export async function restorePersonActionStepAction(
  stepId: string,
  personId: string,
  reason?: string
): Promise<
  ActionResult<{
    step: PersonActionStep;
    current_action_step: ActionStep | null;
  }>
> {
  try {
    const profile = await requireApprovedProfile();
    if (!canBypassActionStepLock(profile.role)) {
      return {
        success: false,
        error: "Only Admins and Pastors can restore deleted action steps.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const [result, person] = await Promise.all([
      restorePersonActionStep(supabase, stepId, personId),
      getPersonById(supabase, personId),
    ]);

    await recordAuditLog(supabase, {
      action: "Action Step Restored",
      performedBy: profile.id,
      performedByUsername: profile.username,
      targetUsername: person?.full_name ?? personId,
      details: {
        person_id: personId,
        step_id: stepId,
        old_value: null,
        new_value: {
          action_step: result.step.action_step,
          action_date: result.step.action_date,
          remarks: result.step.remarks,
        },
        reason: reason?.trim() || "Restored by Admin/Pastor",
      },
    });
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
        err instanceof Error ? err.message : "Failed to restore action step.",
    };
  }
}

export async function unlockPersonActionStepAction(
  stepId: string,
  personId: string,
  reason: string
): Promise<ActionResult<PersonActionStep>> {
  if (!reason || !reason.trim()) {
    return { success: false, error: "Please provide a reason to unlock this record." };
  }

  try {
    const profile = await requireApprovedProfile();
    if (!canBypassActionStepLock(profile.role)) {
      return {
        success: false,
        error: "Only Admins and Pastors can unlock locked action steps.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const [existingStep, person] = await Promise.all([
      getPersonActionStepById(supabase, stepId, personId),
      getPersonById(supabase, personId),
    ]);

    if (!existingStep || existingStep.deleted_at) {
      return { success: false, error: "Action step record not found." };
    }

    const updated = await unlockPersonActionStep(
      supabase,
      stepId,
      personId,
      profile.id,
      reason
    );

    await recordAuditLog(supabase, {
      action: "Action Step Unlocked",
      performedBy: profile.id,
      performedByUsername: profile.username,
      targetUsername: person?.full_name ?? personId,
      details: {
        person_id: personId,
        step_id: stepId,
        old_value: { locked: true, created_at: existingStep.created_at },
        new_value: { unlocked_at: updated.unlocked_at },
        reason: reason.trim(),
      },
    });
    revalidatePath("/cross-zones");
    return { success: true, data: updated };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to unlock action step.",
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
    const result = await withServerPerf(
      "bulkUpdateActionStepsAction",
      async (meta) => {
        const res = await bulkCreatePersonActionSteps(
          supabase,
          personIds,
          parsed.data,
          profile.id
        );
        meta.addSupabaseCalls(2);
        queueMaterializedViewRefresh(supabase, "action_steps");
        meta.measureRevalidate(() => {
          invalidatePeopleCaches({ crossZone });
        });
        return res;
      },
      { defaultSupabaseCalls: 2, metadata: { count: personIds.length } }
    );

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
  if (!input.cross_zone || !input.cross_zone.trim()) {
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
    const saved = await withServerPerf(
      "saveMonthlySummaryAction",
      () => saveCrossZoneMonthlySummary(supabase, input, profile.id),
      { defaultSupabaseCalls: 2, metadata: { crossZone: input.cross_zone } }
    );
    return { success: true, data: saved };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to save monthly summary.",
    };
  }
}

export async function fetchChurchesWithZonesAction(
  includeArchived = false
): Promise<ActionResult<SatelliteChurchWithZones[]>> {
  try {
    await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();
    const data = await getSatelliteChurchesWithZones(supabase, {
      includeArchived,
    });
    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to load satellite churches.",
    };
  }
}

export async function createChurchAction(input: {
  name: string;
  location: string;
}): Promise<ActionResult<SatelliteChurch>> {
  if (!input.name.trim()) {
    return { success: false, error: "Church name is required." };
  }
  try {
    const profile = await requireApprovedProfile();
    if (!canManageChurches(profile.role)) {
      return {
        success: false,
        error: "Only Admins and Pastors can manage churches.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const created = await createSatelliteChurch(supabase, input);
    await recordAuditLog(supabase, {
      performedBy: profile.id,
      performedByUsername: profile.username,
      action: "Church Created",
      targetUsername: created.name,
      details: { location: created.location },
    });
    revalidatePath("/cross-zones");
    revalidatePath("/reports");
    return { success: true, data: created };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to create church.",
    };
  }
}

export async function updateChurchAction(
  id: string,
  input: { name: string; location: string }
): Promise<ActionResult<SatelliteChurch>> {
  if (!input.name.trim()) {
    return { success: false, error: "Church name is required." };
  }
  try {
    const profile = await requireApprovedProfile();
    if (!canManageChurches(profile.role)) {
      return {
        success: false,
        error: "Only Admins and Pastors can manage churches.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const updated = await updateSatelliteChurch(supabase, id, input);
    await recordAuditLog(supabase, {
      performedBy: profile.id,
      performedByUsername: profile.username,
      action: "Church Updated",
      targetUsername: updated.name,
      details: { location: updated.location },
    });
    revalidatePath("/cross-zones");
    revalidatePath("/reports");
    return { success: true, data: updated };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to update church.",
    };
  }
}

export async function archiveChurchAction(
  id: string,
  isActive: boolean
): Promise<ActionResult<SatelliteChurch>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canManageChurches(profile.role)) {
      return {
        success: false,
        error: "Only Admins and Pastors can manage churches.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const updated = await updateSatelliteChurch(supabase, id, {
      is_active: isActive,
    });
    await recordAuditLog(supabase, {
      performedBy: profile.id,
      performedByUsername: profile.username,
      action: isActive ? "Church Restored" : "Church Archived",
      targetUsername: updated.name,
    });
    revalidatePath("/cross-zones");
    revalidatePath("/reports");
    return { success: true, data: updated };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to update church archive status.",
    };
  }
}

export async function setMainChurchAction(
  id: string
): Promise<ActionResult<SatelliteChurch>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canSetMainChurch(profile.role)) {
      return {
        success: false,
        error: "Only Admins can change the main church designation.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const updated = await setMainSatelliteChurch(supabase, id);
    await recordAuditLog(supabase, {
      performedBy: profile.id,
      performedByUsername: profile.username,
      action: "Church Updated",
      targetUsername: updated.name,
      details: { church_id: updated.id, is_main: true },
    });
    revalidatePath("/");
    revalidatePath("/cross-zones");
    revalidatePath("/calendar");
    revalidatePath("/reports");
    revalidatePath("/settings");
    return { success: true, data: updated };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to set main church designation.",
    };
  }
}

export async function createCrossZoneAction(input: {
  name: string;
  satellite_church_id: string;
  reason?: string;
}): Promise<ActionResult<CrossZoneRecord>> {
  if (!input.name.trim()) {
    return { success: false, error: "Cross Zone name is required." };
  }
  if (!input.satellite_church_id) {
    return { success: false, error: "Please select a Satellite Church." };
  }
  try {
    const profile = await requireApprovedProfile();
    if (!canManageChurches(profile.role)) {
      return {
        success: false,
        error: "Only Admins and Pastors can create Cross Zones.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const created = await createCrossZone(supabase, input);
    const createdWithChurch = await getCrossZoneById(supabase, created.id);
    await recordAuditLog(supabase, {
      performedBy: profile.id,
      performedByUsername: profile.username,
      action: "Zone Created",
      targetUsername: created.name,
      details: {
        old_church: null,
        new_church: createdWithChurch?.church_name ?? created.satellite_church_id,
        reason: input.reason?.trim() || "Created Cross Zone",
      },
    });
    invalidatePeopleCaches({});
    revalidatePath("/cross-zones");
    revalidatePath("/reports");
    return { success: true, data: created };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to create Cross Zone.",
    };
  }
}

export async function updateCrossZoneAction(
  id: string,
  input: { name?: string; is_active?: boolean; reason?: string }
): Promise<ActionResult<CrossZoneRecord>> {
  if (input.name !== undefined && !input.name.trim()) {
    return { success: false, error: "Cross Zone name cannot be empty." };
  }
  try {
    const profile = await requireApprovedProfile();
    if (!canManageChurches(profile.role)) {
      return {
        success: false,
        error: "Only Admins and Pastors can edit Cross Zones.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const before = await getCrossZoneById(supabase, id);
    const updated = await updateCrossZone(supabase, id, input);
    await recordAuditLog(supabase, {
      performedBy: profile.id,
      performedByUsername: profile.username,
      action: "Zone Edited",
      targetUsername: updated.name,
      details: {
        old_name: before?.name ?? null,
        new_name: updated.name,
        old_church: before?.church_name ?? null,
        new_church: before?.church_name ?? null,
        reason: input.reason?.trim() || "Updated Cross Zone",
      },
    });
    invalidatePeopleCaches({ crossZone: updated.name });
    revalidatePath("/cross-zones");
    revalidatePath("/reports");
    return { success: true, data: updated };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to update Cross Zone.",
    };
  }
}

export async function transferCrossZoneAction(
  crossZoneId: string,
  targetChurchId: string,
  reason?: string
): Promise<ActionResult<CrossZoneRecord>> {
  if (!crossZoneId || !targetChurchId) {
    return {
      success: false,
      error: "Cross Zone and target Satellite Church are required.",
    };
  }
  try {
    const profile = await requireApprovedProfile();
    if (!canManageChurches(profile.role)) {
      return {
        success: false,
        error: "Only Admins and Pastors can transfer Cross Zones.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const before = await getCrossZoneById(supabase, crossZoneId);
    const updated = await transferCrossZone(
      supabase,
      crossZoneId,
      targetChurchId
    );
    const after = await getCrossZoneById(supabase, crossZoneId);
    await recordAuditLog(supabase, {
      performedBy: profile.id,
      performedByUsername: profile.username,
      action: "Zone Transferred",
      targetUsername: updated.name,
      details: {
        old_church: before?.church_name ?? before?.satellite_church_id ?? null,
        new_church: after?.church_name ?? targetChurchId,
        reason: reason?.trim() || "Transferred Cross Zone",
      },
    });
    invalidatePeopleCaches({ crossZone: updated.name });
    revalidatePath("/cross-zones");
    revalidatePath("/reports");
    return { success: true, data: updated };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to transfer Cross Zone.",
    };
  }
}

export async function fetchCrossZoneImpactAction(
  crossZoneId: string
): Promise<ActionResult<CrossZoneImpactSummary>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canManageChurches(profile.role)) {
      return {
        success: false,
        error: "Only Admins and Pastors can inspect Cross Zone impact.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const impact = await getCrossZoneImpactSummary(supabase, crossZoneId);
    return { success: true, data: impact };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to load Cross Zone impact summary.",
    };
  }
}

export async function archiveCrossZoneAction(
  crossZoneId: string,
  isActive: boolean,
  reason?: string
): Promise<ActionResult<CrossZoneRecord>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canManageChurches(profile.role)) {
      return {
        success: false,
        error: "Only Admins and Pastors can archive or restore Cross Zones.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const before = await getCrossZoneById(supabase, crossZoneId);
    const updated = await updateCrossZone(supabase, crossZoneId, {
      is_active: isActive,
    });
    await recordAuditLog(supabase, {
      performedBy: profile.id,
      performedByUsername: profile.username,
      action: isActive ? "Zone Restored" : "Zone Archived",
      targetUsername: updated.name,
      details: {
        old_church: before?.church_name ?? null,
        new_church: before?.church_name ?? null,
        reason:
          reason?.trim() ||
          (isActive ? "Restored Cross Zone" : "Archived Cross Zone"),
      },
    });
    invalidatePeopleCaches({ crossZone: updated.name });
    revalidatePath("/cross-zones");
    revalidatePath("/reports");
    return { success: true, data: updated };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to update Cross Zone status.",
    };
  }
}

export async function deleteCrossZoneAction(
  crossZoneId: string,
  reason?: string
): Promise<ActionResult<{ name: string }>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canManageChurches(profile.role)) {
      return {
        success: false,
        error: "Only Admins and Pastors can delete Cross Zones.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const before = await getCrossZoneById(supabase, crossZoneId);
    const deleted = await deleteCrossZone(supabase, crossZoneId);
    await recordAuditLog(supabase, {
      performedBy: profile.id,
      performedByUsername: profile.username,
      action: "Zone Deleted",
      targetUsername: deleted.name,
      details: {
        old_church: before?.church_name ?? null,
        new_church: null,
        reason: reason?.trim() || "Deleted empty Cross Zone",
      },
    });
    invalidatePeopleCaches({ crossZone: deleted.name });
    revalidatePath("/cross-zones");
    revalidatePath("/reports");
    return { success: true, data: deleted };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to delete Cross Zone.",
    };
  }
}

export async function fetchCrossZoneLeaderCandidatesAction(): Promise<
  ActionResult<CrossZoneLeaderCandidate[]>
> {
  try {
    const profile = await requireApprovedProfile();
    if (!canAssignCrossZoneLeader(profile.role)) {
      return {
        success: false,
        error: "Only Admins and Pastors can assign Cross Zone Leaders.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const candidates = await getCrossZoneLeaderCandidates(supabase);
    return { success: true, data: candidates };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to load Cross Zone Leader candidates.",
    };
  }
}

export async function assignCrossZoneLeaderAction(
  crossZoneId: string,
  leaderId: string | null
): Promise<ActionResult<CrossZoneRecord>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canAssignCrossZoneLeader(profile.role)) {
      return {
        success: false,
        error: "Only Admins and Pastors can assign Cross Zone Leaders.",
      };
    }
    const supabase = await createServerSupabaseClient();
    const before = await getCrossZoneById(supabase, crossZoneId);
    const updated = await assignCrossZoneLeader(supabase, crossZoneId, leaderId);
    await recordAuditLog(supabase, {
      performedBy: profile.id,
      performedByUsername: profile.username,
      action: leaderId
        ? "Cross Zone Leader Assigned"
        : "Cross Zone Leader Removed",
      targetUsername: updated.name,
      details: {
        cross_zone: updated.name,
        old_leader_id: before?.leader_id ?? null,
        new_leader_id: leaderId,
        new_leader_name: updated.leader_name ?? null,
      },
    });
    revalidatePath("/cross-zones");
    revalidatePath("/reports");
    revalidatePath("/settings");
    return { success: true, data: updated };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to assign Cross Zone Leader.",
    };
  }
}

export async function updateCrossZoneMapPositionAction(input: {
  zoneId: string;
  mapX: number | null;
  mapY: number | null;
}): Promise<ActionResult<{ id: string; map_x: number | null; map_y: number | null }>> {
  try {
    const profile = await requireApprovedProfile();
    if (profile.role !== "admin") {
      return {
        success: false,
        error: "Only Admins can edit Cross Zone map pin positions.",
      };
    }

    if (
      (input.mapX !== null && (input.mapX < -180 || input.mapX > 180)) ||
      (input.mapY !== null && (input.mapY < -90 || input.mapY > 90))
    ) {
      return {
        success: false,
        error: "Map coordinates must be valid longitude/latitude values.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const admin = createAdminSupabaseClient();
    const db = admin ?? supabase;

    const { data, error } = await db
      .from("cross_zones")
      .update({
        map_x: input.mapX,
        map_y: input.mapY,
        map_lat: input.mapY,
        map_lng: input.mapX,
      })
      .eq("id", input.zoneId)
      .select("id, map_x, map_y, map_lat, map_lng")
      .single();

    if (error && (error.message.includes("map_x") || error.message.includes("map_lat"))) {
      // Fallback: persist pin coordinates in app_settings if migration 038 has not been applied yet
      const { data: settingRow } = await db
        .from("app_settings")
        .select("value")
        .eq("key", "cross_zone_map_pins")
        .maybeSingle();

      const existingPins =
        settingRow?.value && typeof settingRow.value === "object"
          ? { ...(settingRow.value as Record<string, { map_lat: number | null; map_lng: number | null }>) }
          : {};

      if (input.mapX === null || input.mapY === null) {
        delete existingPins[input.zoneId];
      } else {
        existingPins[input.zoneId] = {
          map_lat: input.mapY,
          map_lng: input.mapX,
        };
      }

      const { error: upsertErr } = await db.from("app_settings").upsert(
        {
          key: "cross_zone_map_pins",
          value: existingPins,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "key" }
      );

      if (upsertErr) {
        return { success: false, error: upsertErr.message };
      }

      revalidatePath("/");
      revalidatePath("/cross-zones");
      return {
        success: true,
        data: { id: input.zoneId, map_x: input.mapX, map_y: input.mapY },
      };
    }

    if (error || !data) {
      return {
        success: false,
        error: error?.message ?? "Failed to save pin position.",
      };
    }

    revalidatePath("/");
    revalidatePath("/cross-zones");
    return {
      success: true,
      data: data as { id: string; map_x: number | null; map_y: number | null },
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to save pin position.",
    };
  }
}

export async function managePersonProgressAction(input: {
  personId: string;
  status: "Community" | "Person of Peace" | "Member";
  level:
    | "Adult"
    | "Young Adult"
    | "Singles"
    | "Youth"
    | "Bridging"
    | "Kids";
  cross_zone: string;
}): Promise<ActionResult<Person>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canModifyRecords(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to manage person progress.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("people")
      .update({
        status: input.status,
        engagement_stage: input.status,
        level: input.level,
        cross_zone: input.cross_zone,
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.personId)
      .is("deleted_at", null)
      .select("*")
      .single();

    if (error || !data) {
      return {
        success: false,
        error: error?.message ?? "Failed to update person progress.",
      };
    }

    invalidatePeopleCaches({
      crossZone: (data as Person).cross_zone,
      level: (data as Person).level,
    });
    revalidatePath("/cross-zones");
    revalidatePath("/church-levels");
    revalidatePath("/");
    return { success: true, data: data as Person };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to update person progress.",
    };
  }
}

export async function promoteChurchLevelPersonAction(input: {
  personId: string;
  mode: "level" | "role" | "special_role";
  level?:
    | "Adult"
    | "Young Adult"
    | "Singles"
    | "Youth"
    | "Bridging"
    | "Kids";
  leadershipRole?: string | null;
  specialRoles?: string[];
}): Promise<ActionResult<Person>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canModifyRecords(profile.role)) {
      return {
        success: false,
        error: "You do not have permission to promote this person.",
      };
    }

    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (input.mode === "level" && input.level) {
      patch.level = input.level;
    } else if (input.mode === "role") {
      patch.leadership_role = input.leadershipRole ?? null;
    } else if (input.mode === "special_role") {
      patch.special_roles = input.specialRoles ?? [];
    }

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("people")
      .update(patch)
      .eq("id", input.personId)
      .is("deleted_at", null)
      .select("*")
      .single();

    if (error || !data) {
      return {
        success: false,
        error: error?.message ?? "Failed to apply promotion.",
      };
    }

    invalidatePeopleCaches({
      crossZone: (data as Person).cross_zone,
      level: (data as Person).level,
    });
    revalidatePath("/church-levels");
    revalidatePath("/cross-zones");
    revalidatePath("/");
    return { success: true, data: data as Person };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to apply promotion.",
    };
  }
}
