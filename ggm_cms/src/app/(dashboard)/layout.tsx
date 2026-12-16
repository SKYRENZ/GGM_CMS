import { Suspense } from "react";
import { connection } from "next/server";
import { DashboardShell } from "@/components/layout/sidebar";
import { DashboardShellSkeleton } from "@/components/layout/dashboard-skeleton";
import {
  getActiveRolePreview,
  getPendingUsersCount,
  requireApprovedProfile,
} from "@/lib/auth/session";

async function AuthenticatedShell({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const [profile, activePreview] = await Promise.all([
    requireApprovedProfile(),
    getActiveRolePreview(),
  ]);
  const pendingUsersCount =
    profile.role === "admin" ? await getPendingUsersCount() : 0;

  return (
    <DashboardShell
      profile={profile}
      pendingUsersCount={pendingUsersCount}
      activePreview={activePreview}
    >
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
    <Suspense fallback={<DashboardShellSkeleton />}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
