import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireApprovedProfile } from "@/lib/auth/session";
import {
  canManageUtilitiesInventory,
  canManageUtilitiesLogs,
  canViewUtilities,
} from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getInventoryWorkspaceData } from "@/lib/supabase/utilities";
import { InventoryWorkspace } from "@/components/utilities/inventory-workspace";
import { Skeleton } from "@/components/ui/skeleton";

async function InventoryContent() {
  await connection();
  const profile = await requireApprovedProfile();

  if (!canViewUtilities(profile)) {
    redirect("/");
  }

  const supabase = await createServerSupabaseClient();
  const initialData = await getInventoryWorkspaceData(supabase);

  const scopeKey = `${profile.id}:${profile.role}:${(profile.roles ?? []).join(",")}`;

  return (
    <InventoryWorkspace
      initialData={initialData}
      scopeKey={scopeKey}
      canManageInventory={canManageUtilitiesInventory(profile)}
      canManageLogs={canManageUtilitiesLogs(profile)}
      currentUserName={profile.full_name ?? ""}
    />
  );
}

export default function UtilitiesInventoryPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-4">
          <Skeleton className="h-10 w-64" />
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-5">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      }
    >
      <InventoryContent />
    </Suspense>
  );
}
