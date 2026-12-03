import { Suspense } from "react";
import { connection } from "next/server";
import { requireApprovedProfile } from "@/lib/auth/session";
import { SettingsWorkspace } from "@/components/settings/settings-workspace";
import { Skeleton } from "@/components/ui/skeleton";

async function SettingsContent() {
  await connection();
  await requireApprovedProfile();
  return <SettingsWorkspace />;
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl space-y-6">
          <Skeleton className="h-9 w-40" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
