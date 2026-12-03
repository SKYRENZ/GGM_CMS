"use server";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { requireAdminProfile } from "@/lib/auth/session";
import { getAuditLogs, type AuditLogFilterParams } from "@/lib/supabase/audit";
import type { AuditLog } from "@/types/auth";

export interface AuditActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function fetchAuditLogsAction(
  filters: AuditLogFilterParams = {}
): Promise<AuditActionResult<AuditLog[]>> {
  try {
    await requireAdminProfile();
    const supabase = await createServerSupabaseClient();
    const logs = await getAuditLogs(supabase, filters);
    return { success: true, data: logs };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load audit logs.";
    return { success: false, error: message };
  }
}
