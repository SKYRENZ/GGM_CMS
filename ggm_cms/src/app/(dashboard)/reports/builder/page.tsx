import { Suspense } from "react";
import { connection } from "next/server";
import { Lock } from "lucide-react";
import { getReportEngineConfig } from "@/app/(dashboard)/reports/custom-builder-actions";
import { CustomReportBuilderWorkspace } from "@/components/reports/custom-report-builder-workspace";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireApprovedProfile } from "@/lib/auth/session";
import { getSatelliteChurchesWithZones } from "@/lib/supabase/churches";
import { executeCustomWidgetsQueries } from "@/lib/supabase/custom-report-builder";
import { createServerSupabaseClient } from "@/lib/supabase/server";

async function ReportBuilderContent() {
  await connection();
  const profile = await requireApprovedProfile();

  if (profile.role !== "admin") {
    return (
      <div className="mx-auto max-w-xl py-12">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Lock className="h-5 w-5 text-destructive" />
              Admin Access Required
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Only Administrators can access the Report Builder module.
          </CardContent>
        </Card>
      </div>
    );
  }

  const supabase = await createServerSupabaseClient();
  const [engineConfig, churchesWithZones] = await Promise.all([
    getReportEngineConfig(supabase),
    getSatelliteChurchesWithZones(supabase),
  ]);

  const allWidgets = Object.values(engineConfig.pages).flatMap((p) => p.widgets);
  const initialResults = await executeCustomWidgetsQueries(
    supabase,
    allWidgets
  );

  const churches = churchesWithZones.map((c) => c.name);
  const crossZones = churchesWithZones.flatMap((c) =>
    c.cross_zones.map((z) => z.name)
  );

  return (
    <CustomReportBuilderWorkspace
      initialConfig={engineConfig}
      initialResults={initialResults}
      churches={churches}
      crossZones={crossZones}
    />
  );
}

export default function ReportBuilderPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-6">
          <Skeleton className="h-10 w-56" />
          <Skeleton className="h-12 w-full" />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Skeleton className="h-52 w-full" />
            <Skeleton className="h-52 w-full" />
            <Skeleton className="h-52 w-full" />
          </div>
        </div>
      }
    >
      <ReportBuilderContent />
    </Suspense>
  );
}
