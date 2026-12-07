import { Suspense } from "react";
import { connection } from "next/server";
import { Lock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ReportsWorkspace } from "@/components/reports/reports-workspace";
import { requireApprovedProfile } from "@/lib/auth/session";
import { canViewReports, getReportScope } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSatelliteChurchesWithZones } from "@/lib/supabase/churches";
import { getGatheringReportsData } from "@/lib/supabase/gatherings";
import {
  getFollowUpReportData,
  getReportsChartsStage,
  getReportsSummaryStage,
} from "@/lib/supabase/reports";
import type { ReportFilters } from "@/types/reports";

async function ReportsContent() {
  await connection();
  const profile = await requireApprovedProfile();

  if (!canViewReports(profile.role)) {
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
            Reports are only available to Admin, Pastor, Level Pastor, Level
            Head, and Leader accounts.
          </CardContent>
        </Card>
      </div>
    );
  }

  const supabase = await createServerSupabaseClient();
  const scope = getReportScope(profile);
  const now = new Date();
  const initialFilters: ReportFilters = {
    month: now.getMonth() + 1,
    year: now.getFullYear(),
    satellite_church_id: "all",
    cross_zone: scope.lockedCrossZone ?? "all",
    level: scope.lockedLevel ?? "all",
    status: "all",
    action_step: "all",
  };

  const [initialSummary, initialCharts, churches, initialFollowUp, initialGatheringReports] =
    await Promise.all([
      getReportsSummaryStage(supabase, profile, initialFilters),
      getReportsChartsStage(supabase, profile, initialFilters),
      getSatelliteChurchesWithZones(supabase),
      getFollowUpReportData(supabase, profile, initialFilters),
      getGatheringReportsData(supabase, profile, initialFilters),
    ]);

  return (
    <ReportsWorkspace
      initialSummary={initialSummary}
      initialCharts={initialCharts}
      initialFilters={initialFilters}
      churches={churches}
      initialFollowUp={initialFollowUp}
      initialGatheringReports={initialGatheringReports}
    />
  );
}

export default function ReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl space-y-6">
          <Skeleton className="h-10 w-48" />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Skeleton className="h-64 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        </div>
      }
    >
      <ReportsContent />
    </Suspense>
  );
}
