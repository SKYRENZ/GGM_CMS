"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { requireApprovedProfile } from "@/lib/auth/session";
import { canBulkImport } from "@/lib/auth/permissions";
import { recordAuditLog } from "@/lib/supabase/audit";
import {
  invalidatePeopleCaches,
  queueMaterializedViewRefresh,
} from "@/lib/cache/tags";
import { buildDuplicateKey } from "@/lib/import/people-import";
import {
  ACTION_STEPS,
  CROSS_ZONES,
  GENDERS,
  LEVELS,
  STATUSES,
} from "@/types/people";
import type {
  BulkImportResult,
  BulkImportRowPayload,
  DuplicateCheckMatch,
  DuplicateStrategy,
} from "@/types/import";

export interface ActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function checkImportDuplicatesAction(
  candidates: Array<{
    rowId: string;
    full_name: string;
    cross_zone: string;
    level: string;
  }>
): Promise<ActionResult<DuplicateCheckMatch[]>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canBulkImport(profile.role)) {
      return {
        success: false,
        error:
          "Only Admin, Pastor, Level Pastor, and Level Head can perform bulk imports.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("people")
      .select("id, full_name, cross_zone, level")
      .is("deleted_at", null);

    if (error) {
      return {
        success: false,
        error: `Failed to check existing records: ${error.message}`,
      };
    }

    const existingMap = new Map<string, string>();
    for (const person of data ?? []) {
      const key = buildDuplicateKey(
        person.full_name,
        person.cross_zone,
        person.level
      );
      if (!existingMap.has(key)) {
        existingMap.set(key, person.id);
      }
    }

    const matches: DuplicateCheckMatch[] = [];
    for (const candidate of candidates) {
      const key = buildDuplicateKey(
        candidate.full_name,
        candidate.cross_zone,
        candidate.level
      );
      const existingPersonId = existingMap.get(key);
      if (existingPersonId) {
        matches.push({
          rowId: candidate.rowId,
          existingPersonId,
        });
      }
    }

    return { success: true, data: matches };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to check for duplicates.",
    };
  }
}

function isValidServerRow(row: BulkImportRowPayload): string | null {
  if (!row.full_name || row.full_name.trim().length < 2) {
    return "Full name must be at least 2 characters.";
  }
  if (!(CROSS_ZONES as readonly string[]).includes(row.cross_zone)) {
    return `Invalid Cross Zone: ${row.cross_zone}`;
  }
  if (!(LEVELS as readonly string[]).includes(row.level)) {
    return `Invalid Level: ${row.level}`;
  }
  if (!(STATUSES as readonly string[]).includes(row.status)) {
    return `Invalid Status: ${row.status}`;
  }
  if (
    row.current_action_step !== null &&
    !(ACTION_STEPS as readonly string[]).includes(row.current_action_step)
  ) {
    return `Invalid Action Step: ${row.current_action_step}`;
  }
  if (!(GENDERS as readonly string[]).includes(row.gender)) {
    return `Invalid Gender: ${row.gender}`;
  }
  return null;
}

export async function executeBulkImportAction(
  rows: BulkImportRowPayload[],
  duplicateStrategy: DuplicateStrategy
): Promise<ActionResult<BulkImportResult>> {
  try {
    const profile = await requireApprovedProfile();
    if (!canBulkImport(profile.role)) {
      return {
        success: false,
        error:
          "Only Admin, Pastor, Level Pastor, and Level Head can import people records.",
      };
    }

    if (!rows || rows.length === 0) {
      return {
        success: false,
        error: "No valid rows provided for import.",
      };
    }

    const supabase = await createServerSupabaseClient();
    const todayIso = new Date().toISOString().slice(0, 10);

    // Fetch current active records to resolve duplicates authoritatively on the server
    const { data: existingData, error: existingError } = await supabase
      .from("people")
      .select("id, full_name, cross_zone, level")
      .is("deleted_at", null);

    if (existingError) {
      return {
        success: false,
        error: `Failed to verify existing records: ${existingError.message}`,
      };
    }

    const existingMap = new Map<string, string>();
    for (const person of existingData ?? []) {
      const key = buildDuplicateKey(
        person.full_name,
        person.cross_zone,
        person.level
      );
      if (!existingMap.has(key)) {
        existingMap.set(key, person.id);
      }
    }

    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    let actionStepsCreatedCount = 0;
    const failedRows: BulkImportResult["failedRows"] = [];
    const seenInBatch = new Map<string, string>();

    const toInsert: Array<{
      row: BulkImportRowPayload;
      dupKey: string;
    }> = [];
    const toUpdate: Array<{
      id: string;
      row: BulkImportRowPayload;
    }> = [];

    for (const row of rows) {
      const validationError = isValidServerRow(row);
      if (validationError) {
        failedRows.push({
          rowNumber: row.rowNumber,
          sheetName: row.sheetName,
          fullName: row.full_name || "(Blank)",
          error: validationError,
        });
        skippedCount += 1;
        continue;
      }

      const dupKey = buildDuplicateKey(
        row.full_name,
        row.cross_zone,
        row.level
      );
      const matchedId =
        row.duplicateOfId ??
        existingMap.get(dupKey) ??
        seenInBatch.get(dupKey) ??
        null;

      if (matchedId) {
        if (duplicateStrategy === "skip") {
          skippedCount += 1;
          continue;
        }
        if (duplicateStrategy === "update" && matchedId !== "in-batch") {
          toUpdate.push({ id: matchedId, row });
          continue;
        }
      }

      if (!seenInBatch.has(dupKey)) {
        seenInBatch.set(dupKey, "in-batch");
      }
      toInsert.push({ row, dupKey });
    }

    const actionStepsToInsert: Array<{
      person_id: string;
      action_step: string;
      action_date: string;
      remarks: string | null;
      created_by: string;
    }> = [];

    // Batch insert new people in chunks of 100
    const CHUNK_SIZE = 100;
    for (let i = 0; i < toInsert.length; i += CHUNK_SIZE) {
      const chunk = toInsert.slice(i, i + CHUNK_SIZE);
      const payloads = chunk.map(({ row }) => ({
        full_name: row.full_name.trim(),
        age: row.age,
        gender: row.gender,
        mobile_number: row.mobile_number?.trim() || null,
        social_media: row.social_media?.trim() || null,
        cross_zone: row.cross_zone,
        level: row.level,
        status: row.status,
        regular_attendee_date: row.regular_attendee_date || null,
        salvation_shared_date: row.salvation_shared_date || null,
        accepted_christ_date: row.accepted_christ_date || null,
        current_action_step: row.current_action_step ?? null,
      }));

      const { data: insertedPeople, error: insertError } = await supabase
        .from("people")
        .insert(payloads)
        .select("id, current_action_step");

      if (insertError) {
        for (const { row } of chunk) {
          failedRows.push({
            rowNumber: row.rowNumber,
            sheetName: row.sheetName,
            fullName: row.full_name,
            error: insertError.message,
          });
          skippedCount += 1;
        }
        continue;
      }

      const insertedList = insertedPeople ?? [];
      createdCount += insertedList.length;

      for (let j = 0; j < insertedList.length; j++) {
        const inserted = insertedList[j];
        const sourceRow = chunk[j]?.row;
        if (inserted && sourceRow?.current_action_step) {
          const actionDate =
            sourceRow.action_date ||
            sourceRow.accepted_christ_date ||
            sourceRow.salvation_shared_date ||
            sourceRow.regular_attendee_date ||
            todayIso;
          actionStepsToInsert.push({
            person_id: inserted.id,
            action_step: sourceRow.current_action_step,
            action_date: actionDate,
            remarks: sourceRow.remarks || "Imported via Bulk Import",
            created_by: profile.id,
          });
        }
      }
    }

    // Update existing records in parallel chunks when duplicateStrategy === "update"
    const UPDATE_CHUNK_SIZE = 20;
    for (let i = 0; i < toUpdate.length; i += UPDATE_CHUNK_SIZE) {
      const chunk = toUpdate.slice(i, i + UPDATE_CHUNK_SIZE);
      const results = await Promise.all(
        chunk.map(async ({ id, row }) => {
          const { error: updateError } = await supabase
            .from("people")
            .update({
              full_name: row.full_name.trim(),
              cross_zone: row.cross_zone,
              level: row.level,
              status: row.status,
              regular_attendee_date: row.regular_attendee_date || null,
              salvation_shared_date: row.salvation_shared_date || null,
              accepted_christ_date: row.accepted_christ_date || null,
              current_action_step: row.current_action_step ?? null,
              ...(row.mobile_number ? { mobile_number: row.mobile_number } : {}),
              ...(row.social_media ? { social_media: row.social_media } : {}),
            })
            .eq("id", id)
            .is("deleted_at", null);
          return { id, row, updateError };
        })
      );

      for (const { id, row, updateError } of results) {
        if (updateError) {
          failedRows.push({
            rowNumber: row.rowNumber,
            sheetName: row.sheetName,
            fullName: row.full_name,
            error: updateError.message,
          });
          skippedCount += 1;
          continue;
        }

        updatedCount += 1;
        if (row.current_action_step) {
          const actionDate =
            row.action_date ||
            row.accepted_christ_date ||
            row.salvation_shared_date ||
            row.regular_attendee_date ||
            todayIso;
          actionStepsToInsert.push({
            person_id: id,
            action_step: row.current_action_step,
            action_date: actionDate,
            remarks: row.remarks || "Updated via Bulk Import",
            created_by: profile.id,
          });
        }
      }
    }

    // Batch insert person_action_steps history records
    for (let i = 0; i < actionStepsToInsert.length; i += CHUNK_SIZE) {
      const stepChunk = actionStepsToInsert.slice(i, i + CHUNK_SIZE);
      const { data: insertedSteps, error: stepError } = await supabase
        .from("person_action_steps")
        .insert(stepChunk)
        .select("id");

      if (!stepError) {
        actionStepsCreatedCount += insertedSteps?.length ?? stepChunk.length;
      }
    }

    await recordAuditLog(supabase, {
      action: "Bulk Import",
      performedBy: profile.id,
      performedByUsername: profile.username,
      targetUsername: `${createdCount + updatedCount} people records`,
      details: {
        created_count: createdCount,
        updated_count: updatedCount,
        skipped_count: skippedCount,
        action_steps_created: actionStepsCreatedCount,
        duplicate_strategy: duplicateStrategy,
      },
    });

    queueMaterializedViewRefresh(supabase, "all");
    invalidatePeopleCaches({});
    revalidatePath("/cross-zones");
    revalidatePath("/reports");
    revalidatePath("/");

    return {
      success: true,
      data: {
        createdCount,
        updatedCount,
        skippedCount,
        actionStepsCreatedCount,
        failedRows,
      },
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to complete bulk import.",
    };
  }
}
