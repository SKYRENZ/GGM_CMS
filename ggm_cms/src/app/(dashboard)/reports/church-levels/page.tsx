import { Suspense } from "react";
import { connection } from "next/server";
import { Lock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { GatheringsReportsWorkspace } from "@/components/reports/gatherings-reports-workspace";
import { requireApprovedProfile } from "@/lib/auth/session";
import { canViewReports, getReportScope } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getGatheringReportsData } from "@/lib/supabase/gatherings";
import { getReportBuilderConfig } from "@/app/(dashboard)/reports/builder-actions";
import { getReportPageLayoutData } from "@/app/(dashboard)/reports/custom-builder-actions";
import type { ReportFilters } from "@/types/reports";

async function ChurchLevelReportsContent() {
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

  const [initialData, builderConfig, reportLayout] = await Promise.all([
    getGatheringReportsData(supabase, profile, initialFilters),
    getReportBuilderConfig(supabase),
    getReportPageLayoutData(supabase, "church-levels"),
  ]);

  return (
    <GatheringsReportsWorkspace
      initialData={initialData}
      initialFilters={initialFilters}
      scopeLabel={scope.scopeLabel}
      lockedLevel={scope.lockedLevel}
      widgetConfig={builderConfig.gatherings}
      reportLayout={reportLayout}
      userRole={profile.role}
    />
  );
}

export default function ChurchLevelReportsPage() {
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
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <ChurchLevelReportsContent />
    </Suspense>
  );
}
