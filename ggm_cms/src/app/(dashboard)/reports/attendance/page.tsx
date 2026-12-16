import { Suspense } from "react";
import { connection } from "next/server";
import { Lock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AttendanceReportsWorkspace } from "@/components/reports/attendance-reports-workspace";
import { requireApprovedProfile } from "@/lib/auth/session";
import { canViewReports, getReportScope } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAttendanceReportsData } from "@/lib/supabase/attendance";
import { getReportPageLayoutData } from "@/app/(dashboard)/reports/custom-builder-actions";

async function AttendanceReportsContent() {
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
  const initialFilters = {
    month: now.getMonth() + 1,
    year: now.getFullYear(),
  };

  const [initialData, reportLayout] = await Promise.all([
    getAttendanceReportsData(supabase, initialFilters, profile),
    getReportPageLayoutData(supabase, "attendance"),
  ]);

  return (
    <AttendanceReportsWorkspace
      initialData={initialData}
      initialFilters={initialFilters}
      scopeLabel={scope.scopeLabel}
      reportLayout={reportLayout}
      userRole={profile.role}
    />
  );
}

export default function AttendanceReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl space-y-6">
          <Skeleton className="h-10 w-56" />
          <Skeleton className="h-64 w-full" />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Skeleton className="h-56 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
        </div>
      }
    >
      <AttendanceReportsContent />
    </Suspense>
  );
}
