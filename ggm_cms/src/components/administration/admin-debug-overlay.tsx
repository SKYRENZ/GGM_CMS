"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Activity, X } from "lucide-react";
import {
  getPerfSummary,
  isDebugOverlayEnabled,
  recordPagePerformance,
  setDebugOverlayEnabled,
  subscribePerf,
} from "@/lib/perf/logger";
import { queryKeys } from "@/lib/queries/keys";

const ROUTE_META: Array<{ match: string; label: string; queryKey?: readonly unknown[] }> = [
  { match: "/cross-zones", label: "Cross Zones", queryKey: queryKeys.crossZones.churchesWithZones() },
  { match: "/church-levels", label: "Church Levels", queryKey: queryKeys.gatherings.all },
  { match: "/attendance", label: "Attendance", queryKey: queryKeys.attendance.events() },
  { match: "/reports", label: "Reports", queryKey: queryKeys.reports.all },
  { match: "/ministers", label: "Ministers", queryKey: queryKeys.ministers.all },
  { match: "/", label: "Dashboard" },
];

function resolveRouteInfo(pathname: string) {
  if (pathname === "/") {
    return { route: "/", label: "Dashboard" };
  }
  const found = ROUTE_META.find(
    (item) => item.match !== "/" && pathname.startsWith(item.match)
  );
  if (found) {
    return { route: found.match, label: found.label, queryKey: found.queryKey };
  }
  return { route: pathname, label: pathname };
}

export function AdminDebugOverlay({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const navStartRef = React.useRef<number>(0);
  const hasNavigatedRef = React.useRef<boolean>(false);

  const summary = React.useSyncExternalStore(
    subscribePerf,
    getPerfSummary,
    getPerfSummary
  );
  const overlayEnabled = React.useSyncExternalStore(
    subscribePerf,
    isDebugOverlayEnabled,
    () => false
  );

  // Capture navigation click timestamps so page load measures actual route transition time.
  React.useEffect(() => {
    function handleLinkClick(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      navStartRef.current = performance.now();
    }
    document.addEventListener("click", handleLinkClick, true);
    return () => document.removeEventListener("click", handleLinkClick, true);
  }, []);

  // Track route load performance across Dashboard, Cross Zones, Gatherings, Attendance, Reports.
  React.useEffect(() => {
    const info = resolveRouteInfo(pathname);
    const isInitial = !hasNavigatedRef.current;
    hasNavigatedRef.current = true;

    const rafId = window.requestAnimationFrame(() => {
      let elapsed = 0;
      if (isInitial) {
        const navEntry = performance.getEntriesByType("navigation")[0] as
          | PerformanceNavigationTiming
          | undefined;
        elapsed =
          navEntry && navEntry.domContentLoadedEventEnd > 0
            ? navEntry.domContentLoadedEventEnd
            : Math.min(performance.now(), 1500);
      } else if (navStartRef.current > 0) {
        elapsed = Math.max(1, performance.now() - navStartRef.current);
      } else {
        elapsed = 1;
      }
      navStartRef.current = 0;

      const hasCached =
        info.queryKey !== undefined &&
        queryClient.getQueriesData({ queryKey: info.queryKey }).some(([, d]) => d !== undefined);
      const snap = getPerfSummary();
      recordPagePerformance({
        route: info.route,
        label: info.label,
        loadTimeMs: elapsed,
        cacheStatus: isInitial ? "ssr" : hasCached ? "hit" : "miss",
        queryCount: snap.queries.count,
        supabaseCalls: snap.supabaseCalls,
      });
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [pathname, queryClient]);

  if (!isAdmin || !overlayEnabled) {
    return null;
  }

  const info = resolveRouteInfo(pathname);
  const currentPagePerf = summary.pageMetrics.find((p) => p.route === info.route);

  return (
    <div
      className="fixed bottom-4 right-4 z-50 w-64 rounded-xl border border-border bg-card/95 p-3 text-xs shadow-xl backdrop-blur-sm"
      role="status"
      aria-label="Admin Performance Debug Overlay"
    >
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-semibold text-foreground">
          <Activity className="h-3.5 w-3.5 text-primary" />
          <span>Perf Debug ({info.label})</span>
        </div>
        <button
          type="button"
          onClick={() => setDebugOverlayEnabled(false)}
          className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          aria-label="Close debug overlay"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-1.5 tabular-nums">
        <div className="rounded-md bg-muted/60 px-2 py-1">
          <div className="text-[10px] text-muted-foreground">Page Load</div>
          <div className="font-semibold">
            {currentPagePerf ? `${Math.round(currentPagePerf.loadTimeMs)}ms` : "—"}
          </div>
        </div>
        <div className="rounded-md bg-muted/60 px-2 py-1">
          <div className="text-[10px] text-muted-foreground">Cache Hit</div>
          <div className="font-semibold">{summary.queries.cacheHitRate}%</div>
        </div>
        <div className="rounded-md bg-muted/60 px-2 py-1">
          <div className="text-[10px] text-muted-foreground">Query Count</div>
          <div className="font-semibold">{summary.queries.count}</div>
        </div>
        <div className="rounded-md bg-muted/60 px-2 py-1">
          <div className="text-[10px] text-muted-foreground">Supabase Calls</div>
          <div className="font-semibold">{summary.supabaseCalls}</div>
        </div>
      </div>
    </div>
  );
}
