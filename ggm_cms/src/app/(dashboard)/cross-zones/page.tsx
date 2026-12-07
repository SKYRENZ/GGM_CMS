import { Suspense } from "react";
import { connection } from "next/server";
import { CrossZonesWorkspace } from "@/components/cross-zones/cross-zones-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { requireApprovedProfile } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSatelliteChurchesWithZones } from "@/lib/supabase/churches";
import { getCrossZoneCounts, getPeoplePaginated } from "@/lib/supabase/people";
import type { CrossZone } from "@/types/people";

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

async function CrossZonesContent({
  searchParams,
}: {
  searchParams: Promise<{ zone?: string }>;
}) {
  await connection();
  const [profile, resolvedSearchParams, supabase] = await Promise.all([
    requireApprovedProfile(),
    searchParams,
    createServerSupabaseClient(),
  ]);

  const [initialChurches, initialCounts] = await Promise.all([
    getSatelliteChurchesWithZones(supabase),
    getCrossZoneCounts(supabase),
  ]);

  const activeZoneNames = initialChurches.flatMap((c) =>
    c.cross_zones.map((z) => z.name)
  );
  const zoneParam = resolvedSearchParams?.zone;
  const initialZone: CrossZone =
    zoneParam && activeZoneNames.includes(zoneParam)
      ? zoneParam
      : activeZoneNames.includes(profile.assigned_cross_zone)
        ? profile.assigned_cross_zone
        : activeZoneNames[0] ?? profile.assigned_cross_zone;

  const initialPage = await getPeoplePaginated(supabase, {
    cross_zone: initialZone,
    limit: 10,
    offset: 0,
  });

  return (
    <CrossZonesWorkspace
      userRole={profile.role}
      assignedCrossZone={profile.assigned_cross_zone}
      assignedLevel={profile.assigned_level}
      initialZone={initialZone}
      initialChurches={initialChurches}
      initialPeople={initialPage.people}
      initialTotalCount={initialPage.totalCount}
      initialCounts={initialCounts}
    />
  );
}

export default function CrossZonesPage({
  searchParams,
}: {
  searchParams: Promise<{ zone?: string }>;
}) {
  return (
    <Suspense fallback={<CrossZonesFallback />}>
      <CrossZonesContent searchParams={searchParams} />
    </Suspense>
  );
}
