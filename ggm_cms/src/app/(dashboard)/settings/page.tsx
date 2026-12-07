import { Suspense } from "react";
import { connection } from "next/server";
import { Skeleton } from "@/components/ui/skeleton";
import { SettingsWorkspace } from "@/components/settings/settings-workspace";
import { canAccessAdministration } from "@/lib/auth/permissions";
import { requireApprovedProfile } from "@/lib/auth/session";
import { getAuditLogs } from "@/lib/supabase/audit";
import { createServerSupabaseClient } from "@/lib/supabase/server";

async function SettingsContent() {
  await connection();
  const profile = await requireApprovedProfile();
  const hasAdminAccess = canAccessAdministration(profile.role);

  if (!hasAdminAccess) {
    return <SettingsWorkspace profile={profile} />;
  }

  const supabase = await createServerSupabaseClient();
  const [initialLogs, pendingRes] = await Promise.all([
    getAuditLogs(supabase),
    profile.role === "admin"
      ? supabase
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("approval_status", "pending")
      : Promise.resolve({ count: 0 }),
  ]);

  return (
    <SettingsWorkspace
      profile={profile}
      initialLogs={initialLogs}
      pendingUsersCount={pendingRes.count ?? 0}
    />
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-5">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-44 w-full max-w-3xl" />
          <Skeleton className="h-44 w-full max-w-3xl" />
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
