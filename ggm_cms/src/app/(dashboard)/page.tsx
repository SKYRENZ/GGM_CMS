import { Suspense } from "react";
import { connection } from "next/server";
import { DashboardContentSkeleton } from "@/components/layout/dashboard-skeleton";
import { DashboardCommandCenter } from "@/components/dashboard/dashboard-command-center";
import { requireApprovedProfile } from "@/lib/auth/session";

async function DashboardContent() {
  await connection();
  const profile = await requireApprovedProfile();

  return <DashboardCommandCenter profile={profile} />;
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardContentSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
