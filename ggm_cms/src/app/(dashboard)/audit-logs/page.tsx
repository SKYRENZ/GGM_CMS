import { Suspense } from "react";
import { connection } from "next/server";
import { requireAdminProfile } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAuditLogs } from "@/lib/supabase/audit";
import { AuditLogsWorkspace } from "@/components/audit-logs/audit-logs-workspace";
import { Skeleton } from "@/components/ui/skeleton";

async function AuditLogsContent() {
  await connection();
  await requireAdminProfile();
  const supabase = await createServerSupabaseClient();
  const initialLogs = await getAuditLogs(supabase);

  return <AuditLogsWorkspace initialLogs={initialLogs} />;
}

export default function AuditLogsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl space-y-5">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      }
    >
      <AuditLogsContent />
    </Suspense>
  );
}
