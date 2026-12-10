import { Suspense } from "react";
import { connection } from "next/server";
import { Lock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { GatheringsWorkspace } from "@/components/gatherings/gatherings-workspace";
import { canViewGatherings } from "@/lib/auth/permissions";
import { requireApprovedProfile } from "@/lib/auth/session";
import { getSatelliteChurchesWithZones } from "@/lib/supabase/churches";
import {
  getGatheringAttendanceForDate,
  getGatheringPeople,
  getGatherings,
} from "@/lib/supabase/gatherings";
import { createServerSupabaseClient } from "@/lib/supabase/server";

async function ChurchLevelsContent() {
  await connection();
  const profile = await requireApprovedProfile();

  if (!canViewGatherings(profile.role)) {
    return (
      <div className="mx-auto max-w-xl py-12">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Lock className="h-5 w-5 text-destructive" />
              Access Restricted
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Members do not have access to the Church Levels module.
          </CardContent>
        </Card>
      </div>
    );
  }

  const supabase = await createServerSupabaseClient();
  const [gatherings, churches] = await Promise.all([
    getGatherings(supabase),
    getSatelliteChurchesWithZones(supabase),
  ]);

  const initialGathering =
    (profile.assigned_level &&
      gatherings.find((g) => g.levels.includes(profile.assigned_level!))) ||
    gatherings[0];

  const today = new Date().toISOString().slice(0, 10);
  const scopedZone =
    profile.role === "leader" ? profile.assigned_cross_zone : null;

  const [initialPeople, initialPresentIds] = initialGathering
    ? await Promise.all([
        getGatheringPeople(
          supabase,
          initialGathering.id,
          initialGathering.levels,
          undefined,
          scopedZone
        ),
        getGatheringAttendanceForDate(supabase, initialGathering.id, today),
      ])
    : [[], []];

  return (
    <GatheringsWorkspace
      userRole={profile.role}
      assignedLevel={profile.assigned_level}
      gatherings={gatherings}
      churches={churches}
      initialGatheringId={initialGathering?.id ?? ""}
      initialDate={today}
      initialPeople={initialPeople}
      initialPresentIds={initialPresentIds}
    />
  );
}

export default function ChurchLevelsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-4">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      }
    >
      <ChurchLevelsContent />
    </Suspense>
  );
}
