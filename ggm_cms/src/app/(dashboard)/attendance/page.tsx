import { Suspense } from "react";
import { connection } from "next/server";
import { Lock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AttendanceWorkspace } from "@/components/attendance/attendance-workspace";
import { requireApprovedProfile } from "@/lib/auth/session";
import { canViewAttendance } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAttendanceEvents, getSpecialEvents } from "@/lib/supabase/attendance";
import { getSatelliteChurchesWithZones } from "@/lib/supabase/churches";

async function AttendanceContent() {
  await connection();
  const profile = await requireApprovedProfile();

  if (!canViewAttendance(profile.role)) {
    return (
      <div className="mx-auto max-w-xl py-12">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Lock className="h-5 w-5 text-muted-foreground" />
              Access Restricted
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Attendance check-in is not available for Member accounts.
          </CardContent>
        </Card>
      </div>
    );
  }

  const supabase = await createServerSupabaseClient();
  const [initialEvents, initialSpecialEvents, churches] = await Promise.all([
    getAttendanceEvents(supabase),
    getSpecialEvents(supabase),
    getSatelliteChurchesWithZones(supabase),
  ]);
  const churchNames = churches.map((c) => c.name);
  const crossZones = churches.flatMap((c) => c.cross_zones.map((z) => z.name));
  const initialDate = new Date().toISOString().slice(0, 10);

  return (
    <AttendanceWorkspace
      userRole={profile.role}
      assignedCrossZone={profile.assigned_cross_zone}
      assignedMinistry={profile.assigned_ministry ?? null}
      assignedLevel={profile.assigned_level ?? null}
      initialEvents={initialEvents}
      initialSpecialEvents={initialSpecialEvents}
      initialDate={initialDate}
      churches={churchNames}
      crossZones={crossZones}
    />
  );
}

export default function AttendancePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-6">
          <Skeleton className="h-10 w-56" />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
          <Skeleton className="h-72 w-full" />
        </div>
      }
    >
      <AttendanceContent />
    </Suspense>
  );
}
