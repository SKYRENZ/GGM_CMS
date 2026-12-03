import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { Lock } from "lucide-react";
import { BulkImportWizard } from "@/components/bulk-import/bulk-import-wizard";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { canBulkImport } from "@/lib/auth/permissions";
import { requireApprovedProfile } from "@/lib/auth/session";

function BulkImportFallback() {
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Skeleton className="h-10 w-56" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
      <Skeleton className="h-80 w-full" />
    </div>
  );
}

async function BulkImportContent() {
  await connection();
  const profile = await requireApprovedProfile();

  if (!canBulkImport(profile.role)) {
    return (
      <div className="mx-auto max-w-xl py-12">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-5 w-5 text-destructive" />
              Access Restricted
            </CardTitle>
            <CardDescription>
              Bulk Import is only available to Admin, Pastor, Level Pastor, and
              Level Head roles.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link href="/cross-zones">Return to Cross Zones</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <BulkImportWizard />;
}

export default function BulkImportPage() {
  return (
    <Suspense fallback={<BulkImportFallback />}>
      <BulkImportContent />
    </Suspense>
  );
}
