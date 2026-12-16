import { Suspense } from "react";
import { connection } from "next/server";
import { DashboardContentSkeleton } from "@/components/layout/dashboard-skeleton";
import { DashboardCommandCenter } from "@/components/dashboard/dashboard-command-center";
import { requireApprovedProfile } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getDashboardMinistryMapData } from "@/lib/supabase/dashboard-map";

async function DashboardContent() {
  await connection();
  const profile = await requireApprovedProfile();
  const supabase = await createServerSupabaseClient();
  const mapData = await getDashboardMinistryMapData(supabase);

  return <DashboardCommandCenter profile={profile} mapData={mapData} />;
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardContentSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
