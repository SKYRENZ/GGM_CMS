import { Suspense } from "react";
import { connection } from "next/server";
import { CrossZonesWorkspace } from "@/components/cross-zones/cross-zones-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { requireApprovedProfile } from "@/lib/auth/session";

function CrossZonesFallback() {
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Skeleton className="h-9 w-48" />
      <div className="flex flex-col gap-6 lg:flex-row">
        <Skeleton className="h-96 w-full lg:w-60" />
        <div className="flex-1 space-y-4">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    </div>
  );
}

async function CrossZonesContent() {
  await connection();
  const profile = await requireApprovedProfile();
  return (
    <CrossZonesWorkspace
      userRole={profile.role}
      assignedCrossZone={profile.assigned_cross_zone}
      assignedLevel={profile.assigned_level}
    />
  );
}

export default function CrossZonesPage() {
  return (
    <Suspense fallback={<CrossZonesFallback />}>
      <CrossZonesContent />
    </Suspense>
  );
}
