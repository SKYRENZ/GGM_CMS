"use client";

import * as React from "react";
import { Activity } from "lucide-react";
import { fetchRecentMinistryActivityAction } from "@/app/(dashboard)/dashboard/actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { idbGetCache, idbSetCache } from "@/lib/offline/idb";
import { recordCacheAccess, trackClientQuery } from "@/lib/perf/logger";
import type { RecentActivityItem } from "@/lib/supabase/dashboard";

const DASHBOARD_ACTIVITY_CACHE_KEY = "dashboard:recent-activity";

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

interface DashboardRecentActivityProps {
  initialItems?: RecentActivityItem[];
}

export function DashboardRecentActivity({
  initialItems,
}: DashboardRecentActivityProps) {
  const [fetchedItems, setFetchedItems] = React.useState<
    RecentActivityItem[] | null
  >(null);
  const items = initialItems ?? fetchedItems;

  React.useEffect(() => {
    if (initialItems) {
      recordCacheAccess(
        true,
        "dashboard:recent-activity:ssr",
        initialItems.length
      );
      void idbSetCache(DASHBOARD_ACTIVITY_CACHE_KEY, initialItems);
      return;
    }

    let cancelled = false;

    async function load() {
      const cached = await idbGetCache<RecentActivityItem[]>(
        DASHBOARD_ACTIVITY_CACHE_KEY
      );
      if (!cancelled && cached?.data) {
        setFetchedItems(cached.data);
        recordCacheAccess(true, "dashboard:recent-activity", 1);
        const ageMs = Date.now() - cached.updatedAt;
        if (ageMs < 60_000) {
          return;
        }
      } else {
        recordCacheAccess(false, "dashboard:recent-activity", 0);
      }

      const res = await trackClientQuery(
        "dashboard:recentActivity",
        () => fetchRecentMinistryActivityAction(4),
        { supabaseCalls: 2 }
      );
      if (!cancelled && res.success && res.data) {
        setFetchedItems(res.data);
        void idbSetCache(DASHBOARD_ACTIVITY_CACHE_KEY, res.data);
      } else if (!cancelled && !cached?.data) {
        setFetchedItems([]);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [initialItems]);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Activity className="h-4 w-4 text-primary" />
          Recent Activity
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {items === null ? (
          <div className="space-y-3 px-6 pb-5">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 pb-6 text-sm text-muted-foreground">
            No recent ministry updates yet. Start by adding a person or
            recording an action step in Cross Zones.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {items.map((item) => (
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
                <span
                  suppressHydrationWarning
                  className="shrink-0 text-[11px] text-muted-foreground"
                >
                  {formatRelativeTime(item.timestamp)}
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
