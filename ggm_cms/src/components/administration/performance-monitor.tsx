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
import { readLatestBenchmarkRunAction } from "@/app/(dashboard)/settings/perf-benchmark-actions";
import { idbGetCacheStats } from "@/lib/offline/idb";
import {
  BENCHMARK_MODULES,
  type BenchmarkRunnerReport,
} from "@/lib/perf/benchmark-runner-types";
import {
  clearOptimizationBenchmarks,
  computePercentile,
  formatDiagnosticsReport,
  getPerfSummary,
  importRunnerReport,
  isDebugOverlayEnabled,
  OPTIMIZATION_PHASES,
  recordOptimizationBenchmark,
  recordPagePerformance,
  resetPerfMetrics,
  saveBenchmarkSnapshot,
  setDebugOverlayEnabled,
  subscribePerf,
  type OptimizationBenchmarkEntry,
} from "@/lib/perf/logger";
import { cn } from "@/lib/utils";

const TRACKED_PAGES = [
  { route: "/", label: "Dashboard" },
  { route: "/cross-zones", label: "Cross Zones" },
  { route: "/church-levels", label: "Church Levels" },
  { route: "/attendance", label: "Attendance" },
  { route: "/calendar", label: "Calendar" },
  { route: "/utilities/inventory", label: "Utilities: Inventory" },
  { route: "/utilities/car-scheduling", label: "Utilities: Car Scheduling" },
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
  const [selectedBenchmarkId, setSelectedBenchmarkId] = React.useState<
    string | null
  >(null);
  const [baselineSnapId, setBaselineSnapId] = React.useState<string>("");
  const [afterSnapId, setAfterSnapId] = React.useState<string>("");
  const [comparePhaseId, setComparePhaseId] = React.useState<string>("1");
  const [phaseFilter, setPhaseFilter] = React.useState<string>("all");
  const [moduleFilter, setModuleFilter] = React.useState<string>("all");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");

  // Automated Benchmark Runner state
  const [selectedRunnerModules, setSelectedRunnerModules] = React.useState<
    string[]
  >(() => BENCHMARK_MODULES.map((m) => m.id));
  const [runnerPhase, setRunnerPhase] = React.useState<string>("all");
  const [runnerStatus, setRunnerStatus] = React.useState<
    "idle" | "running" | "completed" | "failed"
  >("idle");
  const [runnerCurrentModule, setRunnerCurrentModule] = React.useState<string>("");
  const [runnerCompletedCount, setRunnerCompletedCount] = React.useState(0);
  const [runnerFailedCount, setRunnerFailedCount] = React.useState(0);
  const [latestRunnerReport, setLatestRunnerReport] =
    React.useState<BenchmarkRunnerReport | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const runControlledBrowserProbe = React.useCallback(
    async (moduleIds: string[], phaseSelection: string) => {
      const targets = BENCHMARK_MODULES.filter((m) => moduleIds.includes(m.id));
      if (targets.length === 0) {
        toast.error("Select at least one module to benchmark.");
        return;
      }

      setRunnerStatus("running");
      setRunnerCompletedCount(0);
      setRunnerFailedCount(0);
      setRunnerCurrentModule("");

      const modulesOut: BenchmarkRunnerReport["modules"] = [];
      const failedTests: BenchmarkRunnerReport["failedTests"] = [];
      const samplesPerModule = 3;

      for (const mod of targets) {
        setRunnerCurrentModule(mod.label);
        const warmDurations: number[] = [];
        let coldLoadMs: number | null = null;
        let errorMsg: string | undefined;

        for (let i = 0; i < samplesPerModule + 1; i += 1) {
          const t0 = performance.now();
          try {
            const res = await fetch(mod.route, {
              method: "GET",
              credentials: "same-origin",
              cache: i === 0 ? "no-store" : "default",
            });
            if (!res.ok) {
              throw new Error(`HTTP ${res.status}`);
            }
            await res.text();
            const elapsed = Number((performance.now() - t0).toFixed(2));
            if (i === 0) {
              coldLoadMs = elapsed;
              recordPagePerformance({
                route: mod.route,
                label: mod.label,
                loadTimeMs: elapsed,
                loadMode: "cold",
                cacheStatus: "miss",
              });
            } else {
              warmDurations.push(elapsed);
              recordPagePerformance({
                route: mod.route,
                label: mod.label,
                loadTimeMs: elapsed,
                loadMode: "warm",
                cacheStatus: "hit",
              });
            }
          } catch (err) {
            errorMsg = err instanceof Error ? err.message : String(err);
            break;
          }
        }

        if (errorMsg) {
          failedTests.push({
            moduleId: mod.id,
            route: mod.route,
            error: errorMsg,
          });
          modulesOut.push({
            moduleId: mod.id,
            label: mod.label,
            route: mod.route,
            status: "failed",
            error: errorMsg,
            coldLoadMs,
            warmMedianMs: null,
            warmP95Ms: null,
            warmWorstMs: null,
            searchMedianMs: null,
            jsTransferredKb: null,
            assetTransferredKb: null,
            sampleCount: warmDurations.length,
          });
          setRunnerFailedCount((c) => c + 1);
        } else {
          modulesOut.push({
            moduleId: mod.id,
            label: mod.label,
            route: mod.route,
            status: "passed",
            coldLoadMs,
            warmMedianMs: computePercentile(warmDurations, 50),
            warmP95Ms: computePercentile(warmDurations, 95),
            warmWorstMs:
              warmDurations.length > 0 ? Math.max(...warmDurations) : null,
            searchMedianMs: null,
            jsTransferredKb: null,
            assetTransferredKb: null,
            sampleCount: warmDurations.length,
          });
        }
        setRunnerCompletedCount((c) => c + 1);
      }

      const report: BenchmarkRunnerReport = {
        runId: `browser-probe-${Date.now()}`,
        mode: "read-only",
        environment:
          typeof window !== "undefined"
            ? `${window.location.hostname} (Read-Only Probe)`
            : "Browser",
        viewport:
          typeof window !== "undefined"
            ? `${window.innerWidth}x${window.innerHeight}`
            : "1440x900",
        buildSha: "browser-session",
        timestamp: new Date().toISOString(),
        samplesPerModule,
        selectedPhases:
          phaseSelection === "all"
            ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
            : [Number(phaseSelection) || 3],
        modules: modulesOut,
        phaseMetrics: [],
        failedTests,
      };

      const snap = importRunnerReport(report);
      if (!baselineSnapId) setBaselineSnapId(snap.id);
      else setAfterSnapId(snap.id);

      setLatestRunnerReport(report);
      setRunnerCurrentModule("");
      setRunnerStatus(failedTests.length > 0 ? "failed" : "completed");
      toast.success(
        `Benchmark finished: ${modulesOut.filter((m) => m.status === "passed").length}/${modulesOut.length} modules passed (read-only).`
      );
    },
    [baselineSnapId]
  );

  const handleImportCliRun = React.useCallback(async () => {
    const res = await readLatestBenchmarkRunAction();
    if (!res.success || !res.report) {
      toast.error(res.error ?? "No CLI benchmark run found.");
      return;
    }
    const snap = importRunnerReport(res.report);
    if (!baselineSnapId) setBaselineSnapId(snap.id);
    else setAfterSnapId(snap.id);
    setLatestRunnerReport(res.report);
    setRunnerStatus(res.report.failedTests.length > 0 ? "failed" : "completed");
    setRunnerCompletedCount(res.report.modules.length);
    setRunnerFailedCount(res.report.failedTests.length);
    toast.success(`Imported Playwright CLI run (${res.report.modules.length} modules).`);
  }, [baselineSnapId]);

  const handleUploadRunnerJson = React.useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as BenchmarkRunnerReport;
        if (!Array.isArray(parsed.modules) || !parsed.runId) {
          toast.error("Invalid benchmark runner JSON format.");
          return;
        }
        const snap = importRunnerReport(parsed);
        if (!baselineSnapId) setBaselineSnapId(snap.id);
        else setAfterSnapId(snap.id);
        setLatestRunnerReport(parsed);
        setRunnerStatus(parsed.failedTests?.length ? "failed" : "completed");
        setRunnerCompletedCount(parsed.modules.length);
        setRunnerFailedCount(parsed.failedTests?.length ?? 0);
        toast.success(`Imported "${file.name}" (${parsed.modules.length} modules).`);
      } catch {
        toast.error("Failed to parse JSON file.");
      } finally {
        e.target.value = "";
      }
    },
    [baselineSnapId]
  );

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
                        rep.queryDurationMs !== null && rep.queryDurationMs > 1000
                          ? "border-destructive/40 text-destructive"
                          : "border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                      )}
                    >
                      {rep.queryDurationMs !== null
                        ? `${rep.queryDurationMs}ms`
                        : "Not Measured"}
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

      {/* 10. Automated Benchmark Runner */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">
              Automated Benchmark Runner (Read-Only)
            </CardTitle>
            <CardDescription>
              Run controlled read-only module probes in-app or import
              Playwright CLI / CI runs (
              <code className="text-[11px]">npm run perf:benchmark</code>).
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              className="gap-1.5"
              disabled={runnerStatus === "running"}
              onClick={() =>
                void runControlledBrowserProbe(
                  BENCHMARK_MODULES.map((m) => m.id),
                  "all"
                )
              }
            >
              <Zap className="h-3.5 w-3.5" />
              Run Full Benchmark
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={runnerStatus === "running"}
              onClick={() =>
                void runControlledBrowserProbe(
                  selectedRunnerModules,
                  runnerPhase
                )
              }
            >
              Run Selected Modules
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={runnerStatus === "running"}
              onClick={() =>
                void runControlledBrowserProbe(
                  selectedRunnerModules,
                  runnerPhase
                )
              }
            >
              Run Selected Phase
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void handleImportCliRun()}
            >
              Import CLI Run
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => fileInputRef.current?.click()}
            >
              Upload JSON
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => void handleUploadRunnerJson(e)}
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {BENCHMARK_MODULES.map((m) => {
                const checked = selectedRunnerModules.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setSelectedRunnerModules((prev) =>
                        checked
                          ? prev.filter((id) => id !== m.id)
                          : [...prev, m.id]
                      )
                    }
                    className={cn(
                      "rounded-md border px-2 py-1 text-[11px] font-medium transition-colors",
                      checked
                        ? "border-primary/50 bg-primary/10 text-primary"
                        : "border-border bg-muted/20 text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
            <div className="w-full shrink-0 sm:w-56">
              <Select value={runnerPhase} onValueChange={setRunnerPhase}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="All Phases" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Phases (1–12)</SelectItem>
                  {OPTIMIZATION_PHASES.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-border/60 bg-muted/20 p-2.5 text-xs">
              <span className="text-[11px] text-muted-foreground">Test Status</span>
              <p className="mt-0.5 font-semibold uppercase">{runnerStatus}</p>
            </div>
            <div className="rounded-lg border border-border/60 bg-muted/20 p-2.5 text-xs">
              <span className="text-[11px] text-muted-foreground">
                Current Module
              </span>
              <p className="mt-0.5 truncate font-semibold">
                {runnerCurrentModule || "—"}
              </p>
            </div>
            <div className="rounded-lg border border-border/60 bg-muted/20 p-2.5 text-xs">
              <span className="text-[11px] text-muted-foreground">
                Completed Tests
              </span>
              <p className="mt-0.5 font-semibold tabular-nums">
                {runnerCompletedCount}
              </p>
            </div>
            <div className="rounded-lg border border-border/60 bg-muted/20 p-2.5 text-xs">
              <span className="text-[11px] text-muted-foreground">
                Failed Tests
              </span>
              <p className="mt-0.5 font-semibold tabular-nums text-destructive">
                {runnerFailedCount}
              </p>
            </div>
          </div>

          {latestRunnerReport && (
            <div className="space-y-2 rounded-lg border border-border/70 bg-muted/15 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">
                  Runner Summary ({latestRunnerReport.runId})
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {latestRunnerReport.environment} ·{" "}
                  {latestRunnerReport.viewport} ·{" "}
                  {latestRunnerReport.samplesPerModule} warm samples/module
                </span>
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {latestRunnerReport.modules.map((m) => (
                  <div
                    key={m.moduleId}
                    className="flex items-center justify-between rounded border border-border/50 bg-card/70 px-2.5 py-1.5"
                  >
                    <span className="truncate font-medium">{m.label}</span>
                    <span className="ml-2 shrink-0 tabular-nums text-[11px] text-muted-foreground">
                      {m.status === "failed"
                        ? `Failed (${m.error ?? "error"})`
                        : `Cold: ${m.coldLoadMs ?? "Not Measured"}ms · Warm Med: ${m.warmMedianMs ?? "Not Measured"}ms`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 11. Optimization Benchmarks */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Optimization Benchmarks</CardTitle>
            <CardDescription>
              Capture baseline and post-optimization telemetry runs to compare
              verified Before → After query durations.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() => {
                const snap = saveBenchmarkSnapshot(
                  `Run ${summary.benchmarkSnapshots.length + 1}`,
                  typeof window !== "undefined"
                    ? window.location.hostname
                    : "Browser"
                );
                if (!baselineSnapId) setBaselineSnapId(snap.id);
                else setAfterSnapId(snap.id);
                toast.success(`Captured "${snap.label}" (${snap.apiMetrics.length} APIs)`);
              }}
            >
              <Zap className="h-3.5 w-3.5" />
              Capture Run
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    formatDiagnosticsReport(summary, idbStats)
                  );
                  toast.success("Diagnostics copied to clipboard.");
                } catch {
                  toast.error("Failed to copy diagnostics.");
                }
              }}
            >
              <Copy className="h-3.5 w-3.5" />
              Copy Diagnostics
            </Button>
            {(summary.optimizationBenchmarks.length > 0 ||
              summary.benchmarkSnapshots.length > 0) && (
              <Button
                size="sm"
                variant="ghost"
                className="gap-1.5 text-muted-foreground hover:text-destructive"
                onClick={() => {
                  clearOptimizationBenchmarks();
                  setBaselineSnapId("");
                  setAfterSnapId("");
                  setSelectedBenchmarkId(null);
                  toast.success("Cleared benchmark history.");
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear History
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {summary.benchmarkSnapshots.length >= 2 && (
            <div className="flex flex-col gap-2 rounded-lg border border-border/70 bg-muted/20 p-3 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-1">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Before Run
                </span>
                <Select
                  value={baselineSnapId}
                  onValueChange={setBaselineSnapId}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Select baseline run" />
                  </SelectTrigger>
                  <SelectContent>
                    {summary.benchmarkSnapshots.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.label} ({new Date(s.timestamp).toLocaleTimeString()})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1 space-y-1">
                <span className="text-[11px] font-medium text-muted-foreground">
                  After Run
                </span>
                <Select value={afterSnapId} onValueChange={setAfterSnapId}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Select after run" />
                  </SelectTrigger>
                  <SelectContent>
                    {summary.benchmarkSnapshots.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.label} ({new Date(s.timestamp).toLocaleTimeString()})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1 space-y-1">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Phase
                </span>
                <Select value={comparePhaseId} onValueChange={setComparePhaseId}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Select phase" />
                  </SelectTrigger>
                  <SelectContent>
                    {OPTIMIZATION_PHASES.map((p) => (
                      <SelectItem key={p.id} value={String(p.id)}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                size="sm"
                className="h-8 gap-1.5"
                disabled={!baselineSnapId || !afterSnapId || baselineSnapId === afterSnapId}
                onClick={() => {
                  const before = summary.benchmarkSnapshots.find(
                    (s) => s.id === baselineSnapId
                  );
                  const after = summary.benchmarkSnapshots.find(
                    (s) => s.id === afterSnapId
                  );
                  if (!before || !after) return;
                  if (before.environment !== after.environment) {
                    toast.error(
                      "Cannot compare runs from different environments."
                    );
                    return;
                  }

                  const pid = Number(comparePhaseId) || 1;
                  const phaseMeta =
                    OPTIMIZATION_PHASES.find((p) => p.id === pid) ??
                    OPTIMIZATION_PHASES[0];
                  const notes = `Compared "${before.label}" vs "${after.label}"`;
                  let recorded = 0;

                  if (pid === 1) {
                    for (const afterApi of after.apiMetrics ?? []) {
                      const beforeApi = (before.apiMetrics ?? []).find(
                        (b) => b.name === afterApi.name
                      );
                      if (!beforeApi) continue;
                      const moduleName = afterApi.name.split(":")[0] || "Core";
                      recordOptimizationBenchmark({
                        phase_id: 1,
                        phase_name: phaseMeta.name,
                        module: moduleName,
                        operation: afterApi.name,
                        metric_name: "Query Duration",
                        metric_unit: "ms",
                        before_value: beforeApi.avgMs,
                        after_value: afterApi.avgMs,
                        before_median: beforeApi.medianMs ?? beforeApi.avgMs,
                        after_median: afterApi.medianMs ?? afterApi.avgMs,
                        before_p95: beforeApi.p95Ms ?? beforeApi.worstMs,
                        after_p95: afterApi.p95Ms ?? afterApi.worstMs,
                        sample_count: beforeApi.callCount + afterApi.callCount,
                        beforeWorstMs: beforeApi.worstMs,
                        afterWorstMs: afterApi.worstMs,
                        beforeQueryCount: beforeApi.supabaseCalls,
                        afterQueryCount: afterApi.supabaseCalls,
                        environment: after.environment,
                        notes,
                      });
                      recorded += 1;
                    }
                  } else if (pid === 2) {
                    const hasJsSizes =
                      before.jsTransferredKb !== null &&
                      after.jsTransferredKb !== null;
                    recordOptimizationBenchmark({
                      phase_id: 2,
                      phase_name: phaseMeta.name,
                      module: "Bundle",
                      operation: "Client JS Transferred",
                      metric_name: "JS Transferred",
                      metric_unit: "KB",
                      before_value: before.jsTransferredKb,
                      after_value: after.jsTransferredKb,
                      sample_count: hasJsSizes
                        ? before.jsResourceCount + after.jsResourceCount
                        : 0,
                      environment: after.environment,
                      notes: hasJsSizes
                        ? notes
                        : `${notes} (JS resource transfer size unavailable)`,
                    });
                    recorded += 1;
                  } else if (pid === 4) {
                    for (const afterR of after.renderMetrics ?? []) {
                      const beforeR = (before.renderMetrics ?? []).find(
                        (r) => r.id === afterR.id
                      );
                      if (!beforeR) continue;
                      recordOptimizationBenchmark({
                        phase_id: 4,
                        phase_name: phaseMeta.name,
                        module: afterR.id === "/" ? "Dashboard" : afterR.id,
                        operation: "React Commit Duration",
                        route: afterR.id,
                        metric_name: "Render Median",
                        metric_unit: "ms",
                        before_value: beforeR.medianMs,
                        after_value: afterR.medianMs,
                        before_median: beforeR.medianMs,
                        after_median: afterR.medianMs,
                        before_p95: beforeR.p95Ms,
                        after_p95: afterR.p95Ms,
                        sample_count: beforeR.renderCount + afterR.renderCount,
                        beforeRenderCount: beforeR.renderCount,
                        afterRenderCount: afterR.renderCount,
                        beforeWorstMs: beforeR.worstMs,
                        afterWorstMs: afterR.worstMs,
                        environment: after.environment,
                        notes,
                      });
                      recorded += 1;
                    }
                  } else if (pid === 5) {
                    const totalSamples =
                      (before.totalQueries ?? 0) + (after.totalQueries ?? 0);
                    recordOptimizationBenchmark({
                      phase_id: 5,
                      phase_name: phaseMeta.name,
                      module: "Cache",
                      operation: "Duplicate Requests Prevented",
                      metric_name: "Requests Prevented",
                      metric_unit: "count",
                      before_value: before.queriesPrevented ?? 0,
                      after_value: after.queriesPrevented ?? 0,
                      sample_count: totalSamples,
                      higherIsBetter: true,
                      environment: after.environment,
                      notes: `${notes} (total queries: ${before.totalQueries ?? 0} vs ${after.totalQueries ?? 0})`,
                    });
                    recorded += 1;
                  } else if (pid === 6) {
                    for (const afterRep of after.reportMetrics ?? []) {
                      const beforeRep = (before.reportMetrics ?? []).find(
                        (r) => r.name === afterRep.name
                      );
                      if (!beforeRep) continue;
                      recordOptimizationBenchmark({
                        phase_id: 6,
                        phase_name: phaseMeta.name,
                        module: "Reports",
                        operation: afterRep.name,
                        metric_name: "Aggregation Duration",
                        metric_unit: "ms",
                        before_value: beforeRep.queryDurationMs,
                        after_value: afterRep.queryDurationMs,
                        sample_count:
                          beforeRep.queryDurationMs !== null &&
                          afterRep.queryDurationMs !== null
                            ? beforeRep.queryCount + afterRep.queryCount
                            : 0,
                        beforeRows: beforeRep.totalRowsProcessed,
                        afterRows: afterRep.totalRowsProcessed,
                        environment: after.environment,
                        notes,
                      });
                      recorded += 1;
                    }
                    for (const afterApi of after.apiMetrics ?? []) {
                      if (!afterApi.name.startsWith("reports:")) continue;
                      const beforeApi = (before.apiMetrics ?? []).find(
                        (b) => b.name === afterApi.name
                      );
                      if (!beforeApi) continue;
                      recordOptimizationBenchmark({
                        phase_id: 6,
                        phase_name: phaseMeta.name,
                        module: "Reports",
                        operation: afterApi.name,
                        metric_name: "Aggregation Query",
                        metric_unit: "ms",
                        before_value: beforeApi.avgMs,
                        after_value: afterApi.avgMs,
                        before_median: beforeApi.medianMs ?? beforeApi.avgMs,
                        after_median: afterApi.medianMs ?? afterApi.avgMs,
                        before_p95: beforeApi.p95Ms ?? beforeApi.worstMs,
                        after_p95: afterApi.p95Ms ?? afterApi.worstMs,
                        sample_count: beforeApi.callCount + afterApi.callCount,
                        beforeWorstMs: beforeApi.worstMs,
                        afterWorstMs: afterApi.worstMs,
                        environment: after.environment,
                        notes,
                      });
                      recorded += 1;
                    }
                  } else if (pid === 3 || pid === 8 || pid === 12) {
                    for (const afterPage of after.pageMetrics ?? []) {
                      const beforePage = (before.pageMetrics ?? []).find(
                        (p) =>
                          p.route === afterPage.route &&
                          p.loadMode === afterPage.loadMode
                      );
                      if (!beforePage) continue;
                      const isNav = pid === 8;
                      const bVal = isNav
                        ? beforePage.navigationMs > 0
                          ? beforePage.navigationMs
                          : null
                        : beforePage.loadTimeMs;
                      const aVal = isNav
                        ? afterPage.navigationMs > 0
                          ? afterPage.navigationMs
                          : null
                        : afterPage.loadTimeMs;
                      const samples =
                        (beforePage.sampleCount || 1) +
                        (afterPage.sampleCount || 1);
                      recordOptimizationBenchmark({
                        phase_id: pid,
                        phase_name: phaseMeta.name,
                        module: afterPage.label,
                        operation: `${isNav ? "Route Navigation" : "Page / Component Load"} (${afterPage.loadMode})`,
                        route: afterPage.route,
                        metric_name: isNav ? "Navigation Duration" : "Load Duration",
                        metric_unit: "ms",
                        before_value: bVal,
                        after_value: aVal,
                        before_median: isNav ? null : (beforePage.medianMs ?? bVal),
                        after_median: isNav ? null : (afterPage.medianMs ?? aVal),
                        before_p95: isNav ? null : (beforePage.p95Ms ?? bVal),
                        after_p95: isNav ? null : (afterPage.p95Ms ?? aVal),
                        sample_count: bVal !== null && aVal !== null ? samples : 0,
                        environment: after.environment,
                        notes,
                      });
                      recorded += 1;
                    }
                  } else if (pid === 11) {
                    if (
                      before.attendanceSearchCount > 0 ||
                      after.attendanceSearchCount > 0
                    ) {
                      recordOptimizationBenchmark({
                        phase_id: 11,
                        phase_name: phaseMeta.name,
                        module: "Attendance",
                        operation: "Attendance Search",
                        metric_name: "Search Duration",
                        metric_unit: "ms",
                        before_value:
                          before.attendanceSearchCount > 0
                            ? before.attendanceSearchAvgMs
                            : null,
                        after_value:
                          after.attendanceSearchCount > 0
                            ? after.attendanceSearchAvgMs
                            : null,
                        sample_count:
                          before.attendanceSearchCount +
                          after.attendanceSearchCount,
                        environment: after.environment,
                        notes,
                      });
                      recorded += 1;
                    }
                  } else {
                    recordOptimizationBenchmark({
                      phase_id: pid,
                      phase_name: phaseMeta.name,
                      module: "System",
                      operation: phaseMeta.defaultMetric,
                      metric_name: phaseMeta.defaultMetric,
                      metric_unit: phaseMeta.unit,
                      before_value: null,
                      after_value: null,
                      sample_count: 0,
                      environment: after.environment,
                      notes: `${notes} (runtime telemetry unavailable for this phase)`,
                    });
                    recorded += 1;
                  }

                  toast.success(
                    recorded > 0
                      ? `Recorded ${recorded} ${phaseMeta.name} benchmark(s).`
                      : `No overlapping telemetry found for ${phaseMeta.name}.`
                  );
                }}
              >
                <Activity className="h-3.5 w-3.5" />
                Compare Runs
              </Button>
            </div>
          )}

          {summary.optimizationBenchmarks.length > 0 && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Select value={phaseFilter} onValueChange={setPhaseFilter}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="All Phases" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Phases</SelectItem>
                  {OPTIMIZATION_PHASES.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={moduleFilter} onValueChange={setModuleFilter}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="All Modules" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Modules</SelectItem>
                  {Array.from(
                    new Set(summary.optimizationBenchmarks.map((b) => b.module))
                  )
                    .sort()
                    .map((mod) => (
                      <SelectItem key={mod} value={mod}>
                        {mod}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="All Statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="improved">Improved</SelectItem>
                  <SelectItem value="neutral">Neutral</SelectItem>
                  <SelectItem value="regressed">Regressed</SelectItem>
                  <SelectItem value="inconclusive">Inconclusive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {summary.optimizationBenchmarks.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No optimization benchmarks recorded yet. Visit modules to collect
              telemetry, click <strong>Capture Run</strong> before and after
              changes, and use <strong>Compare Runs</strong> to persist verified
              improvements.
            </p>
          ) : (
            <div className="space-y-4">
              {OPTIMIZATION_PHASES.filter(
                (p) => phaseFilter === "all" || String(p.id) === phaseFilter
              ).map((phase) => {
                const phaseEntries = summary.optimizationBenchmarks.filter(
                  (b) =>
                    b.phase_id === phase.id &&
                    (moduleFilter === "all" || b.module === moduleFilter) &&
                    (statusFilter === "all" || b.status === statusFilter)
                );
                if (phaseEntries.length === 0) return null;

                return (
                  <div key={phase.id} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {phase.name}
                      </h4>
                      <Badge variant="outline" className="text-[10px]">
                        {phaseEntries.length}
                      </Badge>
                    </div>
                    {phaseEntries.map((b: OptimizationBenchmarkEntry) => {
                      const isExpanded = selectedBenchmarkId === b.id;
                      const beforeStr =
                        b.before_value !== null
                          ? `${b.before_value} ${b.metric_unit}`
                          : "Not Measured";
                      const afterStr =
                        b.after_value !== null
                          ? `${b.after_value} ${b.metric_unit}`
                          : "Not Measured";

                      return (
                        <div
                          key={b.id}
                          className="rounded-lg border border-border px-3 py-2.5 text-xs"
                        >
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge variant="secondary" className="text-[10px]">
                                  {b.metric_name}
                                </Badge>
                                <span className="font-semibold text-foreground">
                                  {b.module}
                                </span>
                                <span className="font-mono text-[11px] text-muted-foreground">
                                  {b.operation}
                                </span>
                              </div>
                              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-muted-foreground tabular-nums">
                                {b.route && (
                                  <span className="font-mono text-foreground">
                                    {b.route} ·
                                  </span>
                                )}
                                <span>Before: {beforeStr}</span>
                                <span>→</span>
                                <span>After: {afterStr}</span>
                                <span>· Env: {b.environment}</span>
                                <span>
                                  · {new Date(b.timestamp).toLocaleString()}
                                </span>
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge
                                variant="outline"
                                className={cn(
                                  "tabular-nums",
                                  b.status === "improved" &&
                                    "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
                                  b.status === "regressed" &&
                                    "border-destructive/40 bg-destructive/10 text-destructive"
                                )}
                              >
                                {b.improvementPct !== null
                                  ? `${b.improvementPct >= 0 ? "+" : ""}${b.improvementPct}% (${b.status})`
                                  : b.status}
                              </Badge>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-[11px]"
                                onClick={() =>
                                  setSelectedBenchmarkId(
                                    isExpanded ? null : b.id
                                  )
                                }
                              >
                                {isExpanded ? "Hide Details" : "View Details"}
                              </Button>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-border/60 pt-2 text-[11px] text-muted-foreground sm:grid-cols-4">
                              <div>
                                <span className="block font-medium text-foreground">
                                  Samples &amp; Confidence
                                </span>
                                {b.sample_count} sample(s) · Confidence:{" "}
                                <span className="uppercase">
                                  {b.confidence ?? (b.sample_count >= 5 ? "high" : b.sample_count >= 3 ? "medium" : "low")}
                                </span>
                              </div>
                              <div>
                                <span className="block font-medium text-foreground">
                                  Median / p95
                                </span>
                                Median:{" "}
                                {typeof b.before_median === "number"
                                  ? `${b.before_median}${b.metric_unit}`
                                  : "Not Measured"}{" "}
                                →{" "}
                                {typeof b.after_median === "number"
                                  ? `${b.after_median}${b.metric_unit}`
                                  : "Not Measured"}
                                {" · "}p95:{" "}
                                {typeof b.before_p95 === "number"
                                  ? `${b.before_p95}${b.metric_unit}`
                                  : "Not Measured"}{" "}
                                →{" "}
                                {typeof b.after_p95 === "number"
                                  ? `${b.after_p95}${b.metric_unit}`
                                  : "Not Measured"}
                              </div>
                              <div>
                                <span className="block font-medium text-foreground">
                                  Counts / Rows
                                </span>
                                {typeof b.beforeRenderCount === "number" ||
                                typeof b.afterRenderCount === "number"
                                  ? `${b.beforeRenderCount ?? "Not Measured"} → ${b.afterRenderCount ?? "Not Measured"} renders`
                                  : `${b.beforeRows ?? b.beforeQueryCount ?? "Not Measured"} → ${b.afterRows ?? b.afterQueryCount ?? "Not Measured"}`}
                              </div>
                              <div>
                                <span className="block font-medium text-foreground">
                                  Notes
                                </span>
                                {b.notes ?? "—"}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
