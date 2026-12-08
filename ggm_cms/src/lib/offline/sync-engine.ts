"use client";

import {
  markAttendanceBatchAction,
  removeAttendanceCheckInAction,
} from "@/app/(dashboard)/attendance/actions";
import {
  bulkUpdateActionStepsAction,
  createPersonAction,
  saveMonthlySummaryAction,
  updatePersonAction,
} from "@/app/(dashboard)/cross-zones/actions";
import {
  idbGetSyncQueue,
  idbRemoveSyncItem,
  idbUpdateSyncItem,
  type SyncQueueItem,
} from "@/lib/offline/idb";
import type { CheckInMethod, UnifiedAttendanceSubject } from "@/types/attendance";
import type { PersonFormValues } from "@/lib/validations/person";
import type { ActionStep, CrossZone } from "@/types/people";

export function isLikelyNetworkError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return (
    msg.includes("failed to fetch") ||
    msg.includes("network") ||
    msg.includes("load failed") ||
    msg.includes("fetch") ||
    msg.includes("offline")
  );
}

async function executeQueuedMutation(item: SyncQueueItem): Promise<void> {
  switch (item.kind) {
    case "attendance_checkin": {
      const payload = item.payload as {
        eventId: string;
        subjects: UnifiedAttendanceSubject[];
        method?: CheckInMethod;
      };
      const res = await markAttendanceBatchAction(payload);
      if (!res.success) throw new Error(res.error ?? "Attendance sync failed.");
      return;
    }
    case "attendance_remove": {
      const payload = item.payload as { recordId: string };
      const res = await removeAttendanceCheckInAction(payload.recordId);
      if (!res.success) throw new Error(res.error ?? "Remove check-in failed.");
      return;
    }
    case "action_step_add": {
      const payload = item.payload as {
        personIds: string[];
        crossZone: CrossZone;
        action_step: ActionStep;
        action_date: string;
        remarks?: string;
      };
      const res = await bulkUpdateActionStepsAction(
        payload.personIds,
        payload.crossZone,
        {
          action_step: payload.action_step,
          action_date: payload.action_date,
          remarks: payload.remarks,
        }
      );
      if (!res.success) throw new Error(res.error ?? "Action step sync failed.");
      return;
    }
    case "monthly_summary_submit": {
      const payload = item.payload as unknown as Parameters<
        typeof saveMonthlySummaryAction
      >[0];
      const res = await saveMonthlySummaryAction(payload);
      if (!res.success) {
        throw new Error(res.error ?? "Monthly summary sync failed.");
      }
      return;
    }
    case "person_create": {
      const payload = item.payload as { values: PersonFormValues };
      const res = await createPersonAction(payload.values);
      if (!res.success) throw new Error(res.error ?? "Create person failed.");
      return;
    }
    case "person_update": {
      const payload = item.payload as { id: string; values: PersonFormValues };
      const res = await updatePersonAction(payload.id, payload.values);
      if (!res.success) throw new Error(res.error ?? "Update person failed.");
      return;
    }
  }
}

export async function flushOfflineSyncQueue(): Promise<{
  syncedCount: number;
  remainingCount: number;
  hadError: boolean;
}> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    const queue = await idbGetSyncQueue();
    return { syncedCount: 0, remainingCount: queue.length, hadError: false };
  }

  const queue = await idbGetSyncQueue();
  let syncedCount = 0;
  let hadError = false;

  for (const item of queue) {
    try {
      await executeQueuedMutation(item);
      await idbRemoveSyncItem(item.id);
      syncedCount += 1;
    } catch (err) {
      hadError = true;
      await idbUpdateSyncItem({
        ...item,
        attempts: item.attempts + 1,
        lastError: err instanceof Error ? err.message : "Sync failed",
      });
      if (isLikelyNetworkError(err)) {
        break;
      }
    }
  }

  const remaining = await idbGetSyncQueue();
  return {
    syncedCount,
    remainingCount: remaining.length,
    hadError,
  };
}
