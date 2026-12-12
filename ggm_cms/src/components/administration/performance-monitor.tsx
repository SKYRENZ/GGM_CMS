"use client";

import * as React from "react";
import {
  Activity,
  CheckCircle2,
  Copy,
  Database,
  Gauge,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Wifi,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { idbGetCacheStats } from "@/lib/offline/idb";
import {
  formatDiagnosticsReport,
  getPerfSummary,
  isDebugOverlayEnabled,
  resetPerfMetrics,
  setDebugOverlayEnabled,
  subscribePerf,
} from "@/lib/perf/logger";
import { cn } from "@/lib/utils";

const TRACKED_PAGES = [
  { route: "/", label: "Dashboard" },
  { route: "/cross-zones", label: "Cross Zones" },
  { route: "/church-levels", label: "Church Levels" },
  { route: "/attendance", label: "Attendance" },
  { route: "/reports", label: "Reports" },
] as const;

const CACHE_MODULES = [
  "People",
  "Cross Zones",
  "Gatherings",
  "Attendance",
  "Reports",
] as const;

export function PerformanceMonitor() {
  const summary = React.useSyncExternalStore(
    subscribePerf,
    getPerfSummary,
    getPerfSummary
  );
  const debugOverlay = React.useSyncExternalStore(
    subscribePerf,
    isDebugOverlayEnabled,
    () => false
  );

  const [idbStats, setIdbStats] = React.useState<{
    entryCount: number;
    totalRecords: number;
  }>({ entryCount: 0, totalRecords: 0 });
  const [selectedApiName, setSelectedApiName] = React.useState<string>("");

  const refreshIdbStats = React.useCallback(async () => {
    const stats = await idbGetCacheStats();
    setIdbStats({
      entryCount: stats.entryCount,
      totalRecords: stats.totalRecords,
    });
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    void idbGetCacheStats().then((stats) => {
      if (cancelled) return;
      setIdbStats({
        entryCount: stats.entryCount,
        totalRecords: stats.totalRecords,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [summary.queries.count, summary.mutations.count]);

  const slowestApis = React.useMemo(
    () => [...summary.apiStats].sort((a, b) => b.avgMs - a.avgMs).slice(0, 8),
    [summary.apiStats]
  );

  const mostCalledApis = React.useMemo(
    () =>
      [...summary.apiStats].sort((a, b) => b.callCount - a.callCount).slice(0, 8),
    [summary.apiStats]
  );

  const inspectedApi = React.useMemo(() => {
    if (selectedApiName) {
      const match = summary.apiStats.find((a) => a.name === selectedApiName);
      if (match) return match;
    }
    return slowestApis[0] ?? null;
  }, [selectedApiName, slowestApis, summary.apiStats]);

  const totalCacheOps = summary.queries.cacheHits + summary.queries.cacheMisses;
  const cacheMissRate =
    totalCacheOps > 0
      ? Number((100 - summary.queries.cacheHitRate).toFixed(1))
      : 0;

  const worstAvgApi = slowestApis[0]?.avgMs ?? 0;
  const healthStatus: "Healthy" | "Attention" | "Slow" =
    worstAvgApi > 1000 ? "Slow" : worstAvgApi > 400 ? "Attention" : "Healthy";

  async function handleCopyDiagnostics() {
    const report = formatDiagnosticsReport(summary, idbStats);
    try {
      await navigator.clipboard.writeText(report);
      toast.success("Diagnostics report copied to clipboard.");
    } catch {
      toast.error("Unable to copy diagnostics to clipboard.");
    }
  }

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Activity className="h-5 w-5 text-primary" />
              Performance Monitor
            </CardTitle>
            <CardDescription>
              Admin-only diagnostics for cache effectiveness, query breakdowns,
              API latency, and Realtime sync activity.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={debugOverlay ? "default" : "outline"}
              onClick={() => {
                const next = !debugOverlay;
                setDebugOverlayEnabled(next);
                toast.success(
                  next ? "Debug overlay enabled." : "Debug overlay hidden."
                );
              }}
              className="gap-1.5"
            >
              <Gauge className="h-4 w-4" />
              {debugOverlay ? "Overlay: On" : "Debug Overlay"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void refreshIdbStats()}
              className="gap-1.5"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                resetPerfMetrics();
                toast.success("Session performance metrics reset.");
              }}
              className="gap-1.5"
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => void handleCopyDiagnostics()}
              className="gap-1.5"
            >
              <Copy className="h-4 w-4" />
              Copy Diagnostics
            </Button>
          </div>
        </CardHeader>
      </Card>

      {/* 1. System Health */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Overall Health Status
              </p>
              <div className="mt-1 flex items-center gap-2">
                <Badge
                  variant="secondary"
                  className={cn(
                    healthStatus === "Healthy" &&
                      "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
                    healthStatus === "Attention" &&
                      "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
                    healthStatus === "Slow" &&
                      "border-destructive/30 bg-destructive/10 text-destructive"
                  )}
                >
                  {healthStatus}
                </Badge>
              </div>
            </div>
            {healthStatus === "Healthy" ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            ) : (
              <ShieldAlert className="h-5 w-5 text-amber-500" />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Cache Hit Rate
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums">
                {summary.queries.cacheHitRate}%
              </p>
            </div>
            <Zap className="h-5 w-5 text-primary" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Cached Records Count
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums">
                {idbStats.totalRecords}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {idbStats.entryCount} cache buckets
              </p>
            </div>
            <Database className="h-5 w-5 text-primary" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Active Realtime Connections
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums">
                {summary.activeRealtimeConnections.length}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {summary.supabaseCalls} Supabase calls
              </p>
            </div>
            <Wifi className="h-5 w-5 text-emerald-500" />
          </CardContent>
        </Card>
      </div>

      {/* 1b. Time Breakdown */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-muted-foreground">Supabase Time</p>
            <p className="mt-1 text-lg font-bold tabular-nums">
              {summary.supabaseTimeMs}ms
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-muted-foreground">App Processing Time</p>
            <p className="mt-1 text-lg font-bold tabular-nums">
              {summary.appProcessingMs}ms
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-muted-foreground">Cache Read Time</p>
            <p className="mt-1 text-lg font-bold tabular-nums">
              {summary.cacheReadMs}ms
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-muted-foreground">Cache Write Time</p>
            <p className="mt-1 text-lg font-bold tabular-nums">
              {summary.cacheWriteMs}ms
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 1c. Attendance Search Performance */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Search className="h-4 w-4 text-primary" />
                Attendance Search
              </CardTitle>
              <CardDescription>
                In-memory search latency, results returned, and local cache usage
                (target &le; 100ms).
              </CardDescription>
            </div>
            <Badge
              variant="outline"
              className={cn(
                "text-xs",
                summary.attendanceSearch.searchCount === 0
                  ? "border-border text-muted-foreground"
                  : summary.attendanceSearch.avgSearchMs <= 100
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    : "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
              )}
            >
              {summary.attendanceSearch.searchCount} searches
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-border bg-muted/20 p-3">
              <p className="text-xs text-muted-foreground">Average Search Time</p>
              <p className="mt-1 text-lg font-bold tabular-nums">
                {summary.attendanceSearch.avgSearchMs}ms
              </p>
            </div>
            <div className="rounded-lg border border-border bg-muted/20 p-3">
              <p className="text-xs text-muted-foreground">Worst Search Time</p>
              <p className="mt-1 text-lg font-bold tabular-nums">
                {summary.attendanceSearch.worstSearchMs}ms
              </p>
            </div>
            <div className="rounded-lg border border-border bg-muted/20 p-3">
              <p className="text-xs text-muted-foreground">Results Returned</p>
              <p className="mt-1 text-lg font-bold tabular-nums">
                {summary.attendanceSearch.lastResultsReturned}
              </p>
              <p className="text-[11px] text-muted-foreground tabular-nums">
                {summary.attendanceSearch.totalResultsReturned} total
              </p>
            </div>
            <div className="rounded-lg border border-border bg-muted/20 p-3">
              <p className="text-xs text-muted-foreground">Cache Usage</p>
              <p className="mt-1 text-lg font-bold tabular-nums">
                {summary.attendanceSearch.cacheUsageRate}%
              </p>
              <p className="text-[11px] text-muted-foreground tabular-nums">
                {summary.attendanceSearch.localCacheHits} local /{" "}
                {summary.attendanceSearch.supabaseFallbacks} fallback
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2. Cache Metrics */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cache Metrics</CardTitle>
          <CardDescription>
            Local IndexedDB and TanStack Query cache effectiveness across modules.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Cache Hit %</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {summary.queries.cacheHitRate}%
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Cache Miss %</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                {cacheMissRate}%
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Cached Queries</p>
              <p className="mt-1 text-xl font-bold tabular-nums">
                {summary.queries.cacheHits}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Queries Prevented</p>
              <p className="mt-1 text-xl font-bold tabular-nums">
                {summary.queries.queriesPrevented}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
            {CACHE_MODULES.map((mod) => {
              const stat = summary.cacheByResource.find(
                (r) => r.resource === mod
              );
              const hits = stat?.hits ?? 0;
              const misses = stat?.misses ?? 0;
              const total = hits + misses;
              const rate = total > 0 ? Math.round((hits / total) * 100) : 0;
              return (
                <div
                  key={mod}
                  className="rounded-lg bg-muted/40 p-2.5 text-xs"
                >
                  <div className="font-semibold">{mod}</div>
                  <div className="mt-1 flex items-center justify-between text-muted-foreground tabular-nums">
                    <span>{rate}% hit</span>
                    <span>
                      {hits}H / {misses}M
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* 3. Slowest APIs & 4. Most Called APIs */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Slowest APIs</CardTitle>
            <CardDescription>
              Ranked by average duration in the current session.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {slowestApis.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No API calls recorded yet. Navigate or trigger actions to collect
                live timings.
              </p>
            ) : (
              <div className="space-y-2">
                {slowestApis.map((api) => (
                  <div
                    key={api.name}
                    className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-mono font-semibold">
                        {api.name}
                      </p>
                      <p className="text-muted-foreground">
                        Worst: {api.worstMs}ms · Calls: {api.callCount}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className={cn(
                        "ml-2 shrink-0 tabular-nums",
                        api.avgMs > 500 && "border-destructive/40 text-destructive",
                        api.avgMs <= 300 &&
                          "border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                      )}
                    >
                      {api.avgMs}ms avg
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Most Called APIs</CardTitle>
            <CardDescription>
              Highest-frequency endpoints and their average latency.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {mostCalledApis.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No API calls recorded yet.
              </p>
            ) : (
              <div className="space-y-2">
                {mostCalledApis.map((api) => (
                  <div
                    key={api.name}
                    className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-mono font-semibold">
                        {api.name}
                      </p>
                      <p className="text-muted-foreground">
                        Avg: {api.avgMs}ms · Supabase calls: {api.supabaseCalls}
                      </p>
                    </div>
                    <Badge variant="secondary" className="ml-2 shrink-0 tabular-nums">
                      {api.callCount} {api.callCount === 1 ? "call" : "calls"}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 4b. Top 10 Slowest Queries */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Top 10 Slowest Queries</CardTitle>
          <CardDescription>
            Slowest individual query steps and operations with duration, rows
            returned, cache status, and page source.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {summary.slowestQueries.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No queries recorded yet in this session.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">#</th>
                    <th className="py-2 pr-3 font-medium">Query</th>
                    <th className="py-2 pr-3 font-medium">Duration</th>
                    <th className="py-2 pr-3 font-medium">Rows Returned</th>
                    <th className="py-2 pr-3 font-medium">Cache Status</th>
                    <th className="py-2 font-medium">Page Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {summary.slowestQueries.map((q, idx) => (
                    <tr key={q.id}>
                      <td className="py-2 pr-3 text-muted-foreground tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-2 pr-3">
                        <p className="font-medium">{q.queryName}</p>
                        {q.endpoint !== q.queryName && (
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {q.endpoint}
                          </p>
                        )}
                      </td>
                      <td className="py-2 pr-3 font-mono font-semibold tabular-nums">
                        <span
                          className={cn(
                            q.durationMs > 1000
                              ? "text-destructive"
                              : q.durationMs > 500
                                ? "text-amber-600 dark:text-amber-400"
                                : "text-emerald-600 dark:text-emerald-400"
                          )}
                        >
                          {q.durationMs}ms
                        </span>
                      </td>
                      <td className="py-2 pr-3 tabular-nums">
                        {q.rowsReturned.toLocaleString()}
                      </td>
                      <td className="py-2 pr-3">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] uppercase",
                            q.cacheStatus === "hit"
                              ? "border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                              : "border-border text-muted-foreground"
                          )}
                        >
                          {q.cacheStatus}
                        </Badge>
                      </td>
                      <td className="py-2 font-mono text-[11px] text-muted-foreground">
                        {q.pageSource}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 5. Query Inspector & 6. Page Performance */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Search className="h-4 w-4 text-primary" />
              Query Inspector
            </CardTitle>
            <CardDescription>
              Inspect query breakdown and identify the slowest query step.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {summary.apiStats.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Execute a query or mutation to inspect its query breakdown.
              </p>
            ) : (
              <>
                <Select
                  value={inspectedApi?.name ?? ""}
                  onValueChange={setSelectedApiName}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select operation" />
                  </SelectTrigger>
                  <SelectContent>
                    {summary.apiStats.map((api) => (
                      <SelectItem key={api.name} value={api.name}>
                        {api.name} ({api.lastMs}ms)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {inspectedApi && (
                  <div className="space-y-2 rounded-lg border border-border p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">
                        {inspectedApi.name} (
                        {inspectedApi.lastStepDetails.length > 0
                          ? inspectedApi.lastStepDetails.length
                          : inspectedApi.lastQueryBreakdownMs.length}{" "}
                        {(inspectedApi.lastStepDetails.length > 0
                          ? inspectedApi.lastStepDetails.length
                          : inspectedApi.lastQueryBreakdownMs.length) === 1
                          ? "Step"
                          : "Steps"}
                        )
                      </span>
                      <Badge variant="outline" className="tabular-nums">
                        Total: {inspectedApi.lastMs}ms
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px] text-muted-foreground tabular-nums sm:grid-cols-4">
                      <span>Supabase: {inspectedApi.supabaseTimeMs}ms</span>
                      <span>App: {inspectedApi.appProcessingMs}ms</span>
                      <span>Cache R: {inspectedApi.cacheReadMs}ms</span>
                      <span>Cache W: {inspectedApi.cacheWriteMs}ms</span>
                    </div>
                    <div className="space-y-1.5">
                      {inspectedApi.lastStepDetails.length > 0
                        ? inspectedApi.lastStepDetails.map((step, idx) => {
                            const isSlowest =
                              step.durationMs === inspectedApi.slowestQueryMs;
                            return (
                              <div
                                key={`${step.name}-${idx}`}
                                className={cn(
                                  "flex items-center justify-between rounded px-2 py-1 tabular-nums",
                                  isSlowest
                                    ? "bg-amber-500/10 font-semibold"
                                    : "bg-muted/40"
                                )}
                              >
                                <span className="truncate">
                                  {step.name}{" "}
                                  <span className="text-[10px] text-muted-foreground">
                                    ({step.rowsReturned} rows · {step.cacheStatus})
                                  </span>
                                </span>
                                <span className="ml-2 shrink-0">
                                  {step.durationMs}ms
                                </span>
                              </div>
                            );
                          })
                        : inspectedApi.lastQueryBreakdownMs.map((ms, idx) => {
                            const isSlowest =
                              ms === Math.max(...inspectedApi.lastQueryBreakdownMs);
                            return (
                              <div
                                key={idx}
                                className={cn(
                                  "flex items-center justify-between rounded px-2 py-1 tabular-nums",
                                  isSlowest
                                    ? "bg-amber-500/10 font-semibold"
                                    : "bg-muted/40"
                                )}
                              >
                                <span>Query {idx + 1}</span>
                                <span>
                                  {ms}ms {isSlowest ? "(slowest)" : ""}
                                </span>
                              </div>
                            );
                          })}
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Page Performance</CardTitle>
            <CardDescription>
              Load time, cache status, and query count across key workspaces.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {TRACKED_PAGES.map((page) => {
              const stat = summary.pageMetrics.find(
                (p) => p.route === page.route
              );
              return (
                <div
                  key={page.route}
                  className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-semibold">{page.label}</p>
                    <p className="text-muted-foreground">
                      {stat
                        ? `Queries: ${stat.queryCount} · Cache: ${stat.cacheStatus.toUpperCase()}`
                        : "Not visited in this session"}
                    </p>
                  </div>
                  <Badge variant="outline" className="tabular-nums">
                    {stat ? `${stat.loadTimeMs}ms` : "—"}
                  </Badge>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* 7. Revalidation Monitor */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Revalidation Monitor</CardTitle>
          <CardDescription>
            Tracks revalidatePath calls, TanStack cache invalidations, and
            Supabase Realtime refreshes.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">
                revalidatePath Calls
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums">
                {summary.revalidation.revalidatePathCount}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">
                Cache Invalidations
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums">
                {summary.revalidation.cacheInvalidationCount}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">
                Realtime Refreshes
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums">
                {summary.revalidation.realtimeRefreshCount}
              </p>
            </div>
          </div>

          {summary.revalidation.recentEvents.length > 0 && (
            <div className="space-y-1.5">
              {summary.revalidation.recentEvents.slice(0, 6).map((evt) => (
                <div
                  key={evt.id}
                  className="flex items-center justify-between rounded bg-muted/40 px-2.5 py-1.5 text-xs"
                >
                  <span className="font-mono">
                    {evt.type} → {evt.target}
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    {evt.durationMs > 0 ? `${evt.durationMs}ms` : "instant"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 8. Report Diagnostics */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Report Diagnostics</CardTitle>
          <CardDescription>
            Query count, duration, total rows processed, cache hit status, and
            revalidation count per report module.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {summary.reportMetrics.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Open or filter Cross Zones, Gatherings, or Attendance reports to
              record live report diagnostics.
            </p>
          ) : (
            <div className="space-y-2">
              {summary.reportMetrics.map((rep) => (
                <div
                  key={rep.name}
                  className="flex flex-col gap-1.5 rounded-lg border border-border px-3 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="font-semibold">{rep.name}</p>
                    <p className="text-muted-foreground tabular-nums">
                      Queries: {rep.queryCount} · Rows Processed:{" "}
                      {rep.totalRowsProcessed} · Revalidations:{" "}
                      {rep.revalidationCount}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant="secondary"
                      className={cn(
                        "uppercase",
                        rep.cacheHitStatus === "hit" &&
                          "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      )}
                    >
                      cache: {rep.cacheHitStatus}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={cn(
                        "tabular-nums",
                        rep.queryDurationMs > 1000
                          ? "border-destructive/40 text-destructive"
                          : "border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                      )}
                    >
                      {rep.queryDurationMs}ms
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      {/* 9. Top 10 Slowest Queries */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Top 10 Slowest Queries</CardTitle>
          <CardDescription>
            Individual Supabase query and processing steps ranked by duration.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {summary.slowestQueries.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Switch gatherings or run instrumented queries to inspect query-level
              durations, row counts, and cache status.
            </p>
          ) : (
            <div className="space-y-2">
              {summary.slowestQueries.map((q) => (
                <div
                  key={q.id}
                  className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {q.queryName}{" "}
                      <span className="font-mono text-[11px] font-normal text-muted-foreground">
                        ({q.endpoint})
                      </span>
                    </p>
                    <p className="text-muted-foreground tabular-nums">
                      Rows Returned: {q.rowsReturned} · Rows Processed:{" "}
                      {q.rowsProcessed} · Cache: {q.cacheStatus.toUpperCase()}
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      "ml-2 shrink-0 tabular-nums",
                      q.durationMs > 400
                        ? "border-destructive/40 text-destructive"
                        : "border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                    )}
                  >
                    {q.durationMs}ms
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
