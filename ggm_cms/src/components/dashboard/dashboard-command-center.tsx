"use client";

import * as React from "react";
import dynamic from "next/dynamic";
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
  ArrowRight,
  Lock,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CROSS_ZONES } from "@/types/people";
import { DashboardMapWorkspace } from "@/components/dashboard/dashboard-map-workspace";
import { StartTourButton } from "@/components/tutorials/start-tour-button";
import type { RecentActivityItem } from "@/lib/supabase/dashboard";
import type { DashboardMinistryMapData } from "@/lib/supabase/dashboard-map";
import { ROLE_LABELS, type UserProfile } from "@/types/auth";
import { canModifyRecords } from "@/lib/auth/permissions";
import { cn } from "@/lib/utils";

const DashboardRecentActivity = dynamic(
  () =>
    import("@/components/dashboard/dashboard-recent-activity").then(
      (mod) => mod.DashboardRecentActivity
    ),
  {
    loading: () => (
      <Card>
        <CardHeader className="pb-3">
          <Skeleton className="h-5 w-36" />
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </CardContent>
      </Card>
    ),
  }
);

interface DashboardCommandCenterProps {
  profile: UserProfile;
  mapData?: DashboardMinistryMapData;
  initialRecentActivity?: RecentActivityItem[];
}

export function DashboardCommandCenter({
  profile,
  mapData,
  initialRecentActivity,
}: DashboardCommandCenterProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isMapFocused, setIsMapFocused] = React.useState(false);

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

    const runPrefetches = () => {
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
            await idbSetCache(
              IDB_CACHE_KEYS.reportsAttendance(year, month),
              res.data
            );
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
    };

    const timer = setTimeout(runPrefetches, 1500);
    return () => clearTimeout(timer);
  }, [queryClient, router]);

  const displayName = profile.full_name || profile.username;
  const roleLabel = ROLE_LABELS[profile.role];
  const scopeLabel = profile.assigned_level || profile.assigned_cross_zone;

  const canAddPerson = canModifyRecords(profile.role);

  return (
    <div className="mx-auto max-w-6xl space-y-5 sm:space-y-6">
      {/* Header */}
      <div
        className={cn(
          "flex flex-col gap-1 transition-opacity duration-200",
          isMapFocused && "opacity-40"
        )}
      >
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
          <div className="flex items-center gap-2">
            {!canAddPerson && (
              <Badge variant="outline" className="gap-1.5 py-1 text-xs">
                <Lock className="h-3.5 w-3.5" />
                View Only
              </Badge>
            )}
            <StartTourButton tourId="onboarding" />
          </div>
        </div>
      </div>

      {/* Ministry Operations Map */}
      {mapData && (
        <DashboardMapWorkspace
          data={mapData}
          userRole={profile.role}
          onZoneFocusChange={setIsMapFocused}
        />
      )}

      {/* Lazy-loaded Recent Activity */}
      <div
        className={cn(
          "transition-opacity duration-200",
          isMapFocused && "opacity-40"
        )}
      >
        <DashboardRecentActivity initialItems={initialRecentActivity} />
      </div>

      {/* Desktop-only Quick Cross Zone Links */}
      <Card
        className={cn(
          "hidden transition-opacity duration-200 md:block",
          isMapFocused && "opacity-40"
        )}
      >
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
    </div>
  );
}
