import { Suspense } from "react";
import { connection } from "next/server";
import { requireApprovedProfile } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  getMinisterAccounts,
  getMinisterSummaryStats,
} from "@/lib/supabase/ministers";
import { MinistersWorkspace } from "@/components/ministers/ministers-workspace";
import { Skeleton } from "@/components/ui/skeleton";

async function MinistersContent() {
  await connection();
  const [profile, supabase] = await Promise.all([
    requireApprovedProfile(),
    createServerSupabaseClient(),
  ]);
  const [initialMinisters, initialStats] = await Promise.all([
    getMinisterAccounts(supabase, {}),
    getMinisterSummaryStats(supabase),
  ]);

  return (
    <MinistersWorkspace
      actorProfile={{
        id: profile.id,
        role: profile.role,
        assigned_cross_zone: profile.assigned_cross_zone,
        assigned_ministry: profile.assigned_ministry,
        assigned_level: profile.assigned_level,
      }}
      initialMinisters={initialMinisters}
      initialStats={initialStats}
    />
  );
}

export default function MinistersPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-6">
          <Skeleton className="h-9 w-44" />
          <div className="grid gap-4 sm:grid-cols-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <MinistersContent />
    </Suspense>
  );
}
