import { Suspense } from "react";
import { connection } from "next/server";
import { Skeleton } from "@/components/ui/skeleton";
import { SettingsWorkspace } from "@/components/settings/settings-workspace";
import { canAccessAdministration } from "@/lib/auth/permissions";
import { requireApprovedProfile } from "@/lib/auth/session";
import { getAuditLogs } from "@/lib/supabase/audit";
import { createServerSupabaseClient } from "@/lib/supabase/server";

async function SettingsContent({
  searchParams,
}: {
  searchParams: Promise<{ section?: string; tab?: string }>;
}) {
  await connection();
  const [profile, resolvedSearch] = await Promise.all([
    requireApprovedProfile(),
    searchParams,
  ]);
  const hasAdminAccess = canAccessAdministration(profile.role);
  const isAdministrationSection =
    hasAdminAccess && resolvedSearch?.section === "administration";

  if (!isAdministrationSection) {
    return <SettingsWorkspace profile={profile} />;
  }

  const activeTab = resolvedSearch?.tab ?? (profile.role === "admin" ? "users" : "churches");
  const shouldFetchAuditLogs = activeTab === "audit-logs";
  const shouldFetchPendingCount = profile.role === "admin";

  const supabase = await createServerSupabaseClient();
  const [initialLogs, pendingRes] = await Promise.all([
    shouldFetchAuditLogs ? getAuditLogs(supabase) : Promise.resolve([]),
    shouldFetchPendingCount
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

export default function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string; tab?: string }>;
}) {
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
      <SettingsContent searchParams={searchParams} />
    </Suspense>
  );
}
