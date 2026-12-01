import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { ArrowRight, MapPin, ShieldCheck, Users } from "lucide-react";
import { DashboardShell } from "@/components/layout/sidebar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CROSS_ZONES } from "@/types/people";
import { ROLE_LABELS } from "@/types/auth";
import { requireApprovedProfile } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";

async function DashboardContent() {
  await connection();
  const profile = await requireApprovedProfile();

  let pendingUsersCount = 0;
  if (profile.role === "admin") {
    const supabase = await createServerSupabaseClient();
    const { count } = await supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("approval_status", "pending");
    pendingUsersCount = count ?? 0;
  }

  return (
    <DashboardShell profile={profile} pendingUsersCount={pendingUsersCount}>
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Dashboard
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Welcome,{" "}
              <span className="font-medium text-foreground">
                {profile.username}
              </span>{" "}
              — {ROLE_LABELS[profile.role]}
              {profile.assigned_level
                ? ` (${profile.assigned_level})`
                : ""}
              .
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href="/ministers">
                Ministers
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild>
              <Link href="/cross-zones">
                Open Cross Zones
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Active Cross Zones
              </CardTitle>
              <MapPin className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{CROSS_ZONES.length}</div>
              <p className="mt-1 text-xs text-muted-foreground">
                Evangelized communities currently tracked
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Your Editing Scope
              </CardTitle>
              <Users className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {profile.role === "admin"
                  ? "All Zones"
                  : profile.assigned_cross_zone}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {profile.role === "admin"
                  ? "Can manage people across all Cross Zones"
                  : "Can add, edit, and delete in your assigned zone"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Data Safety
              </CardTitle>
              <ShieldCheck className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">Soft Delete</div>
              <p className="mt-1 text-xs text-muted-foreground">
                Records are safely archived rather than permanently erased
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Cross Zones Quick Access */}
        <Card>
          <CardHeader>
            <CardTitle>Cross Zones Overview</CardTitle>
            <CardDescription>
              Select any evangelized community to view, add, or update people
              records.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
              {CROSS_ZONES.map((zone) => (
                <Link
                  key={zone}
                  href={`/cross-zones?zone=${encodeURIComponent(zone)}`}
                  className="group flex items-center justify-between rounded-lg border border-border bg-background px-3.5 py-2.5 text-sm font-medium transition-colors hover:border-primary/50 hover:bg-accent"
                >
                  <span className="truncate">{zone}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center p-8">
          <Skeleton className="h-12 w-48" />
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
