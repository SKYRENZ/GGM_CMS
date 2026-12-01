import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuditAction } from "@/types/auth";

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
