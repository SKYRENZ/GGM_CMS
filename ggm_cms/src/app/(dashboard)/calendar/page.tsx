import { Suspense } from "react";
import { connection } from "next/server";
import { Lock } from "lucide-react";
import { CalendarWorkspace } from "@/components/calendar/calendar-workspace";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { canViewCalendar } from "@/lib/auth/permissions";
import { requireApprovedProfile } from "@/lib/auth/session";
import {
  getCalendarColorConfig,
  getCalendarEventsForMonth,
  getCalendarPrograms,
} from "@/lib/supabase/calendar";
import { getSatelliteChurchesWithZones } from "@/lib/supabase/churches";
import { createServerSupabaseClient } from "@/lib/supabase/server";

async function CalendarContent() {
  await connection();
  const profile = await requireApprovedProfile();

  if (!canViewCalendar(profile.role)) {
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
            Calendar is available to approved ministry accounts only.
          </CardContent>
        </Card>
      </div>
    );
  }

  const now = new Date();
  const initialYear = now.getFullYear();
  const initialMonth = now.getMonth() + 1;
  const supabase = await createServerSupabaseClient();

  const [initialEvents, churches, initialColorConfig, initialPrograms] =
    await Promise.all([
      getCalendarEventsForMonth(supabase, initialYear, initialMonth),
      getSatelliteChurchesWithZones(supabase),
      getCalendarColorConfig(supabase),
      getCalendarPrograms(supabase),
    ]);

  return (
    <CalendarWorkspace
      profile={profile}
      churches={churches}
      initialYear={initialYear}
      initialMonth={initialMonth}
      initialEvents={initialEvents}
      initialColorConfig={initialColorConfig}
      initialPrograms={initialPrograms}
    />
  );
}

export default function CalendarPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-5">
          <Skeleton className="h-10 w-56" />
          <Skeleton className="h-[540px] w-full rounded-xl" />
        </div>
      }
    >
      <CalendarContent />
    </Suspense>
  );
}
