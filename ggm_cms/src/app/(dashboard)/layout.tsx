import { Suspense } from "react";
import { connection } from "next/server";
import { DashboardShell } from "@/components/layout/sidebar";
import { requireApprovedProfile } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { Skeleton } from "@/components/ui/skeleton";

async function AuthenticatedShell({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const profile = await requireApprovedProfile();

  let pendingUsersCount = 0;
  if (profile.role === "admin") {
    const supabase = await createServerSupabaseClient();
    const { count } = await supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("approval_status", "pending");
    pendingUsersCount = count ?? 0;
  }

  return (
    <DashboardShell profile={profile} pendingUsersCount={pendingUsersCount}>
      {children}
    </DashboardShell>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center p-8">
          <Skeleton className="h-12 w-48" />
        </div>
      }
    >
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
