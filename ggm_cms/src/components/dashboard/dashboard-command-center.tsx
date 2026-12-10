"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  fetchAttendanceEventsAction,
  fetchAttendanceReportsAction,
} from "@/app/(dashboard)/attendance/actions";
import { fetchChurchesWithZonesAction } from "@/app/(dashboard)/cross-zones/actions";
import { fetchMinistersAction } from "@/app/(dashboard)/ministers/actions";
import { fetchReportBuilderConfigAction } from "@/app/(dashboard)/reports/builder-actions";
import { IDB_CACHE_KEYS, idbSetCache } from "@/lib/offline/idb";
import { queryKeys } from "@/lib/queries/keys";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Lock,
  MapPin,
  Plus,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PersonFormModal } from "@/components/cross-zones/person-form-modal";
import { MinisterFormModal } from "@/components/ministers/minister-form-modal";
import { CROSS_ZONES } from "@/types/people";
import { ROLE_LABELS, type UserProfile } from "@/types/auth";
import { canModifyRecords, getCreatableRoles } from "@/lib/auth/permissions";
import type { RecentActivityItem } from "@/lib/supabase/dashboard";

interface DashboardCommandCenterProps {
  profile: UserProfile;
  recentActivity: RecentActivityItem[];
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.max(1, Math.floor(diffMs / 60000));
  if (minutes < 60) {
    return minutes === 1 ? "1 minute ago" : `${minutes} minutes ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  }
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function DashboardCommandCenter({
  profile,
  recentActivity,
}: DashboardCommandCenterProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isAddPersonOpen, setIsAddPersonOpen] = React.useState(false);
  const [isAddMinisterOpen, setIsAddMinisterOpen] = React.useState(false);

  React.useEffect(() => {
    const routes = [
      "/cross-zones",
      "/church-levels",
      "/attendance",
      "/ministers",
      "/reports/cross-zones",
      "/reports/attendance",
    ];
    for (const r of routes) {
      router.prefetch(r);
    }

    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();

    void queryClient.prefetchQuery({
      queryKey: queryKeys.attendance.events(),
      queryFn: async () => {
        const res = await fetchAttendanceEventsAction();
        if (res.success && res.data) {
          await idbSetCache(IDB_CACHE_KEYS.attendanceEvents, res.data);
          return res.data;
        }
        return [];
      },
    });

    void queryClient.prefetchQuery({
      queryKey: queryKeys.reports.attendance(year, month),
      queryFn: async () => {
        const res = await fetchAttendanceReportsAction({ month, year });
        if (res.success && res.data) {
          await idbSetCache(IDB_CACHE_KEYS.reportsAttendance(year, month), res.data);
          return res.data;
        }
        return null;
      },
    });

    void queryClient.prefetchQuery({
      queryKey: queryKeys.crossZones.churchesWithZones(),
      queryFn: async () => {
        const res = await fetchChurchesWithZonesAction();
        if (res.success && res.data) {
          await idbSetCache(IDB_CACHE_KEYS.crossZones, res.data);
          return res.data;
        }
        return [];
      },
    });

    void queryClient.prefetchQuery({
      queryKey: queryKeys.ministers.all,
      queryFn: async () => {
        const res = await fetchMinistersAction({});
        if (res.success && res.data) {
          await idbSetCache(IDB_CACHE_KEYS.ministers, res.data);
          return res.data;
        }
        return null;
      },
    });

    void queryClient.prefetchQuery({
      queryKey: queryKeys.configurations.reportBuilder(),
      queryFn: async () => {
        const res = await fetchReportBuilderConfigAction();
        if (res.success && res.data) {
          await idbSetCache(IDB_CACHE_KEYS.configurations, res.data);
          return res.data;
        }
        return null;
      },
    });
  }, [queryClient, router]);

  const displayName = profile.full_name || profile.username;
  const roleLabel = ROLE_LABELS[profile.role];
  const scopeLabel = profile.assigned_level || profile.assigned_cross_zone;

  const canAddPerson = canModifyRecords(profile.role);
  const canAddMinister = getCreatableRoles(profile.role).length > 0;

  return (
    <div className="mx-auto max-w-5xl space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Dashboard
        </span>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome, {displayName}
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {roleLabel} &bull; {scopeLabel}
            </p>
          </div>
          {!canAddPerson && (
            <Badge variant="outline" className="gap-1.5 py-1 text-xs">
              <Lock className="h-3.5 w-3.5" />
              View Only
            </Badge>
          )}
        </div>
      </div>

      {/* Primary Actions */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <Button
            asChild
            size="lg"
            className="h-12 justify-between px-4 text-sm font-semibold"
          >
            <Link href="/cross-zones">
              <span className="flex items-center gap-2.5">
                <MapPin className="h-4 w-4" />
                Open Cross Zones
              </span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>

          <Button
            asChild
            variant="outline"
            size="lg"
            className="h-12 justify-between px-4 text-sm font-semibold"
          >
            <Link href="/ministers">
              <span className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Open Ministers
              </span>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </Link>
          </Button>

          {profile.role !== "member" && (
            <Button
              asChild
              variant="outline"
              size="lg"
              className="h-12 justify-between px-4 text-sm font-semibold"
            >
              <Link href="/reports">
                <span className="flex items-center gap-2.5">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  View Reports
                </span>
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            </Button>
          )}
        </div>

        {/* Role-based Quick Add Actions */}
        {canAddPerson && (
          <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsAddPersonOpen(true)}
              className="h-10 gap-2"
            >
              <Plus className="h-4 w-4" />
              Add Person
            </Button>

            {canAddMinister && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsAddMinisterOpen(true)}
                className="h-10 gap-2"
              >
                <UserPlus className="h-4 w-4" />
                Add Minister
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Recent Activity */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Activity className="h-4 w-4 text-primary" />
            Recent Activity
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {recentActivity.length === 0 ? (
            <div className="px-6 pb-6 text-sm text-muted-foreground">
              No recent ministry updates yet. Start by adding a person or
              recording an action step in Cross Zones.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {recentActivity.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-3 px-6 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {item.subject}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {item.description}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] text-muted-foreground">
                    {formatRelativeTime(item.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Desktop-only Quick Cross Zone Links */}
      <Card className="hidden md:block">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Quick Jump to Cross Zone</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {CROSS_ZONES.map((zone) => (
              <Link
                key={zone}
                href={`/cross-zones?zone=${encodeURIComponent(zone)}`}
                className="group flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium transition-colors hover:border-primary/50 hover:bg-accent"
              >
                <span className="truncate">{zone}</span>
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Quick Action Modals */}
      <PersonFormModal
        key={`dash-person-${isAddPersonOpen}`}
        open={isAddPersonOpen}
        onOpenChange={setIsAddPersonOpen}
        defaultCrossZone={profile.assigned_cross_zone}
        onSuccess={() => router.refresh()}
      />

      <MinisterFormModal
        key={`dash-minister-${isAddMinisterOpen}`}
        open={isAddMinisterOpen}
        onOpenChange={setIsAddMinisterOpen}
        actorRole={profile.role}
        actorCrossZone={profile.assigned_cross_zone}
        actorLevel={profile.assigned_level}
        onSuccess={() => router.refresh()}
      />
    </div>
  );
}
