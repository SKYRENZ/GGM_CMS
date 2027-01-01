import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireApprovedProfile } from "@/lib/auth/session";
import {
  canApproveVehicleReservations,
  canManageUtilitiesVehicles,
  canViewUtilities,
} from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getCarSchedulingWorkspaceData } from "@/lib/supabase/utilities";
import { CarSchedulingWorkspace } from "@/components/utilities/car-scheduling-workspace";
import { Skeleton } from "@/components/ui/skeleton";

async function CarSchedulingContent() {
  await connection();
  const profile = await requireApprovedProfile();

  if (!canViewUtilities(profile)) {
    redirect("/");
  }

  const now = new Date();
  const initialYear = now.getFullYear();
  const initialMonth = now.getMonth() + 1;

  const supabase = await createServerSupabaseClient();
  const initialData = await getCarSchedulingWorkspaceData(
    supabase,
    initialYear,
    initialMonth
  );

  const scopeKey = `${profile.id}:${profile.role}:${(profile.roles ?? []).join(",")}`;

  return (
    <CarSchedulingWorkspace
      initialData={initialData}
      initialYear={initialYear}
      initialMonth={initialMonth}
      scopeKey={scopeKey}
      canApproveReservations={canApproveVehicleReservations(profile)}
      canManageVehicles={canManageUtilitiesVehicles(profile)}
      currentUserId={profile.id}
      currentUserName={profile.full_name ?? ""}
    />
  );
}

export default function UtilitiesCarSchedulingPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-4">
          <Skeleton className="h-10 w-64" />
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
          <Skeleton className="h-[460px] w-full rounded-xl" />
        </div>
      }
    >
      <CarSchedulingContent />
    </Suspense>
  );
}
