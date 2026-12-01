"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { requireApprovedProfile } from "@/lib/auth/session";
import { canEditPeopleRecord, canModifyRecords } from "@/lib/auth/permissions";
import {
  createPerson,
  getCrossZoneCounts,
  getPeople,
  getPersonById,
  softDeletePerson,
  updatePerson,
} from "@/lib/supabase/people";
import { personFormSchema, type PersonFormValues } from "@/lib/validations/person";
import type { CrossZone, PeopleFilterParams, Person } from "@/types/people";

export interface ActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function fetchPeopleAction(
  filters: PeopleFilterParams
): Promise<ActionResult<{ people: Person[]; counts: Record<CrossZone, number> }>> {
  try {
    await requireApprovedProfile();
    const supabase = await createServerSupabaseClient();
    const [people, counts] = await Promise.all([
      getPeople(supabase, filters),
      getCrossZoneCounts(supabase),
    ]);
    return { success: true, data: { people, counts } };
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
        error: "You do not have permission to add records in this Cross Zone or Level.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const person = await createPerson(supabase, parsed.data);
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
    revalidatePath("/cross-zones");
    return { success: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to delete person.";
    return { success: false, error: message };
  }
}
