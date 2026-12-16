import { Suspense } from "react";
import { connection } from "next/server";
import { Lock } from "lucide-react";
import { CustomExportBuilder } from "@/components/export/custom-export-builder";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { canCustomExport, getReportScope } from "@/lib/auth/permissions";
import { requireApprovedProfile } from "@/lib/auth/session";
import type { ExportPreset } from "@/lib/export/custom-export-types";
import { getSatelliteChurchesWithZones } from "@/lib/supabase/churches";
import { createServerSupabaseClient } from "@/lib/supabase/server";

async function CustomExportContent() {
  await connection();
  const profile = await requireApprovedProfile();

  if (!canCustomExport(profile.role)) {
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
            Custom Export Builder is only available to Admin, Pastor, Level
            Pastor, and Level Head accounts.
          </CardContent>
        </Card>
      </div>
    );
  }

  const supabase = await createServerSupabaseClient();
  const [churches, presetsRes] = await Promise.all([
    getSatelliteChurchesWithZones(supabase),
    supabase
      .from("app_settings")
      .select("value")
      .eq("key", `custom_export_presets:${profile.id}`)
      .maybeSingle(),
  ]);

  const scope = getReportScope(profile);
  let lockedChurchId = scope.lockedChurchId;
  let scopeLabel = scope.scopeLabel;
  if (
    (profile.role === "level_pastor" || profile.role === "level_head") &&
    !lockedChurchId
  ) {
    const matched = churches.find((c) =>
      c.cross_zones.some((z) => z.name === profile.assigned_cross_zone)
    );
    lockedChurchId = matched?.id ?? "__unassigned__";
    if (matched) {
      scopeLabel = `${matched.name} (All Levels & Cross Zones)`;
    }
  }

  const authorizedChurches = lockedChurchId
    ? churches.filter((c) => c.id === lockedChurchId)
    : churches;

  const initialPresets = Array.isArray(presetsRes.data?.value)
    ? (presetsRes.data.value as ExportPreset[])
    : [];

  return (
    <CustomExportBuilder
      churches={authorizedChurches}
      scopeLabel={scopeLabel}
      lockedChurchId={lockedChurchId}
      initialPresets={initialPresets}
    />
  );
}

export default function CustomExportPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl space-y-6">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      }
    >
      <CustomExportContent />
    </Suspense>
  );
}
