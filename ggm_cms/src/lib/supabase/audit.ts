import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuditAction, AuditLog } from "@/types/auth";

export interface AuditLogFilterParams {
  search?: string;
  action?: AuditAction | "all";
}

export async function recordAuditLog(
  supabase: SupabaseClient,
  entry: {
    action: AuditAction;
    performedBy: string;
    performedByUsername: string;
    targetUserId?: string | null;
    targetUsername?: string | null;
    details?: Record<string, unknown>;
  }
): Promise<void> {
  const { error } = await supabase.from("audit_logs").insert({
    action: entry.action,
    performed_by: entry.performedBy,
    performed_by_username: entry.performedByUsername,
    target_user_id: entry.targetUserId ?? null,
    target_username: entry.targetUsername ?? null,
    details: entry.details ?? {},
  });

  if (error) {
    console.error("Failed to record audit log:", error.message);
  }
}

export async function getAuditLogs(
  supabase: SupabaseClient,
  filters: AuditLogFilterParams = {}
): Promise<AuditLog[]> {
  let query = supabase
    .from("audit_logs")
    .select(
      "id, action, performed_by, performed_by_username, target_user_id, target_username, details, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(500);

  if (filters.action && filters.action !== "all") {
    query = query.eq("action", filters.action);
  }

  if (filters.search && filters.search.trim().length > 0) {
    const term = filters.search.trim();
    query = query.or(
      `performed_by_username.ilike.%${term}%,target_username.ilike.%${term}%,action.ilike.%${term}%`
    );
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Failed to load audit logs: ${error.message}`);
  }

  return (data ?? []) as AuditLog[];
}
