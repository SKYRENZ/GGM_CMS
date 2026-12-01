import { Suspense } from "react";
import { connection } from "next/server";
import { DashboardContentSkeleton } from "@/components/layout/dashboard-skeleton";
import { DashboardCommandCenter } from "@/components/dashboard/dashboard-command-center";
import { requireApprovedProfile } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getRecentMinistryActivity } from "@/lib/supabase/dashboard";

async function DashboardContent() {
  await connection();
  const profile = await requireApprovedProfile();
  const supabase = await createServerSupabaseClient();
  const recentActivity = await getRecentMinistryActivity(supabase, 4);

  return (
    <DashboardCommandCenter
      profile={profile}
      recentActivity={recentActivity}
    />
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardContentSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
