import { Suspense } from "react";
import { connection } from "next/server";
import { Lock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ReportsWorkspace } from "@/components/reports/reports-workspace";
import { requireApprovedProfile } from "@/lib/auth/session";
import { canViewReports, getReportScope } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { withServerPerf } from "@/lib/perf/server";
import { getSatelliteChurchesWithZones } from "@/lib/supabase/churches";
import { getReportBuilderConfig } from "@/app/(dashboard)/reports/builder-actions";
import { getReportPageLayoutData } from "@/app/(dashboard)/reports/custom-builder-actions";
import {
  getFollowUpReportData,
  getReportsChartsStage,
  getReportsSummaryStage,
} from "@/lib/supabase/reports";
import type { ReportFilters } from "@/types/reports";

async function CrossZoneReportsContent() {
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
            Head, Cross Zone Leader, and Leader accounts.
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
    satellite_church_id: scope.lockedChurchId ?? "all",
    cross_zone: scope.lockedCrossZone ?? "all",
    level: scope.lockedLevel ?? "all",
    status: "all",
    action_step: "all",
  };

  const [
    initialSummary,
    initialCharts,
    churches,
    initialFollowUp,
    builderConfig,
    reportLayout,
  ] = await withServerPerf("reports-ssr:total", () =>
    Promise.all([
      withServerPerf("reports-ssr:summary", () =>
        getReportsSummaryStage(supabase, profile, initialFilters)
      ),
      withServerPerf("reports-ssr:totals_charts", () =>
        getReportsChartsStage(supabase, profile, initialFilters)
      ),
      withServerPerf("reports-ssr:churches", () =>
        getSatelliteChurchesWithZones(supabase)
      ),
      withServerPerf("reports-ssr:follow_up", () =>
        getFollowUpReportData(supabase, profile, initialFilters)
      ),
      withServerPerf("reports-ssr:builder_config", () =>
        getReportBuilderConfig(supabase)
      ),
      withServerPerf("reports-ssr:report_layout", () =>
        getReportPageLayoutData(supabase, "cross-zones")
      ),
    ])
  );

  const scopedChurches = scope.lockedChurchId
    ? churches.filter((c) => c.id === scope.lockedChurchId)
    : churches;

  return (
    <ReportsWorkspace
      initialSummary={initialSummary}
      initialCharts={initialCharts}
      initialFilters={initialFilters}
      churches={scopedChurches}
      initialFollowUp={initialFollowUp}
      widgetConfig={builderConfig["cross-zones"]}
      reportLayout={reportLayout}
      userRole={profile.role}
    />
  );
}

export default function CrossZoneReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl space-y-6">
          <Skeleton className="h-10 w-48" />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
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
      <CrossZoneReportsContent />
    </Suspense>
  );
}
