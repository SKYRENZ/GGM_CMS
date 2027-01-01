"use client";

import type { BenchmarkRunnerReport } from "@/lib/perf/benchmark-runner-types";

export type ApiKind = "query" | "mutation";

export interface QueryStepDetail {
  name: string;
  durationMs: number;
  rowsReturned: number;
  rowsProcessed: number;
  cacheStatus: "hit" | "miss";
}

export function computePercentile(values: number[], percentile: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((percentile / 100) * sorted.length) - 1)
  );
  return Number((sorted[idx] ?? 0).toFixed(2));
}

export interface ApiPerfStat {
  name: string;
  kind: ApiKind;
  callCount: number;
  totalMs: number;
  avgMs: number;
  medianMs: number;
  p95Ms: number;
  worstMs: number;
  lastMs: number;
  samples: number[];
  supabaseCalls: number;
  supabaseTimeMs: number;
  appProcessingMs: number;
  cacheReadMs: number;
  cacheWriteMs: number;
  lastQueryBreakdownMs: number[];
  lastStepDetails: QueryStepDetail[];
  slowestQueryMs: number;
  updatedAt: number;
}

export interface SlowQueryEntry {
  id: string;
  queryName: string;
  endpoint: string;
  durationMs: number;
  rowsReturned: number;
  rowsProcessed: number;
  cacheStatus: "hit" | "miss";
  pageSource: string;
  timestamp: number;
}

export interface ResourceCacheStat {
  resource: string;
  hits: number;
  misses: number;
  queriesPrevented: number;
}

export interface PagePerfStat {
  route: string;
  label: string;
  loadTimeMs: number;
  medianMs: number;
  p95Ms: number;
  samples: number[];
  loadMode: "cold" | "warm";
  navigationMs: number;
  skeletonMs: number;
  backgroundRefreshMs: number;
  cacheStatus: "hit" | "miss" | "ssr";
  queryCount: number;
  supabaseCalls: number;
  updatedAt: number;
}

export interface ReactRenderStat {
  id: string;
  renderCount: number;
  totalActualDurationMs: number;
  medianMs: number;
  p95Ms: number;
  worstMs: number;
  samples: number[];
  updatedAt: number;
}

export interface RevalidationEvent {
  id: string;
  type: "revalidatePath" | "cacheInvalidation" | "realtimeRefresh";
  target: string;
  durationMs: number;
  timestamp: number;
}

export interface ReportDiagnosticStat {
  name: string;
  queryCount: number;
  queryDurationMs: number | null;
  totalRowsProcessed: number;
  cacheHitStatus: "hit" | "miss" | "ssr";
  revalidationCount: number;
  updatedAt: number;
}

export interface AttendanceSearchPerfStat {
  searchCount: number;
  avgSearchMs: number;
  worstSearchMs: number;
  lastSearchMs: number;
  lastResultsReturned: number;
  totalResultsReturned: number;
  localCacheHits: number;
  supabaseFallbacks: number;
  cacheUsageRate: number;
}

export const OPTIMIZATION_PHASES = [
  { id: 1, name: "Phase 1: Database Query Optimization", defaultMetric: "Query Duration", unit: "ms" },
  { id: 2, name: "Phase 2: Bundle Size Reduction", defaultMetric: "Client Bundle Size", unit: "KB" },
  { id: 3, name: "Phase 3: Component Lazy Loading", defaultMetric: "Component / Page Load", unit: "ms" },
  { id: 4, name: "Phase 4: React Rendering Optimization", defaultMetric: "Render Duration / Count", unit: "ms" },
  { id: 5, name: "Phase 5: Request Deduplication & Caching", defaultMetric: "Requests Prevented", unit: "count" },
  { id: 6, name: "Phase 6: Server-Side Aggregation", defaultMetric: "Report Aggregation", unit: "ms" },
  { id: 7, name: "Phase 7: Virtualization & Pagination", defaultMetric: "Rendered Rows / Scroll", unit: "rows" },
  { id: 8, name: "Phase 8: Route & Data Prefetching", defaultMetric: "Navigation Duration", unit: "ms" },
  { id: 9, name: "Phase 9: Asset & Font Optimization", defaultMetric: "Asset Load / Size", unit: "KB" },
  { id: 10, name: "Phase 10: Main-Thread & Task Scheduling", defaultMetric: "Task Latency / Blocking", unit: "ms" },
  { id: 11, name: "Phase 11: Search & Filter Optimization", defaultMetric: "Search Duration", unit: "ms" },
  { id: 12, name: "Phase 12: Production Verification", defaultMetric: "Production Load", unit: "ms" },
] as const;

export interface OptimizationBenchmarkEntry {
  id: string;
  phase_id: number;
  phase_name: string;
  /** @deprecated legacy alias kept for backward compatibility */
  phaseName: string;
  module: string;
  operation: string;
  metric_name: string;
  metric_unit: string;
  before_value: number | null;
  after_value: number | null;
  before_median?: number | null;
  after_median?: number | null;
  before_p95?: number | null;
  after_p95?: number | null;
  sample_count: number;
  confidence?: "high" | "medium" | "low";
  route?: string;
  beforeAvgMs: number | null;
  afterAvgMs: number | null;
  beforeSizeKb?: number;
  afterSizeKb?: number;
  beforeP95Ms?: number;
  afterP95Ms?: number;
  beforeWorstMs?: number;
  afterWorstMs?: number;
  beforeRenderCount?: number;
  afterRenderCount?: number;
  beforeQueryCount?: number;
  afterQueryCount?: number;
  beforeRows?: number;
  afterRows?: number;
  improvementPct: number | null;
  environment: string;
  timestamp: string;
  status: "improved" | "neutral" | "regressed" | "inconclusive" | "pending";
  notes?: string;
}

export interface BenchmarkRunSnapshot {
  id: string;
  label: string;
  environment: string;
  timestamp: string;
  cacheHitRate: number;
  totalQueries: number;
  queriesPrevented: number;
  supabaseCalls: number;
  jsTransferredKb: number | null;
  jsResourceCount: number;
  attendanceSearchAvgMs: number;
  attendanceSearchCount: number;
  apiMetrics: Array<{
    name: string;
    avgMs: number;
    medianMs: number;
    p95Ms: number;
    worstMs: number;
    callCount: number;
    supabaseCalls: number;
  }>;
  pageMetrics: Array<{
    route: string;
    label: string;
    loadTimeMs: number;
    medianMs: number;
    p95Ms: number;
    sampleCount: number;
    navigationMs: number;
    loadMode: "cold" | "warm";
    cacheStatus: "hit" | "miss" | "ssr";
    queryCount: number;
  }>;
  renderMetrics: Array<{
    id: string;
    renderCount: number;
    medianMs: number;
    p95Ms: number;
    worstMs: number;
  }>;
  reportMetrics: Array<{
    name: string;
    queryDurationMs: number | null;
    totalRowsProcessed: number;
    queryCount: number;
  }>;
}

export interface PerfMetricSummary {
  queries: {
    count: number;
    avgDurationMs: number;
    lastDurationMs: number;
    cacheHits: number;
    cacheMisses: number;
    cacheHitRate: number;
    queriesPrevented: number;
  };
  mutations: {
    count: number;
    avgDurationMs: number;
    lastDurationMs: number;
  };
  supabaseCalls: number;
  supabaseTimeMs: number;
  appProcessingMs: number;
  cacheReadMs: number;
  cacheWriteMs: number;
  activeRealtimeConnections: string[];
  apiStats: ApiPerfStat[];
  slowestQueries: SlowQueryEntry[];
  cacheByResource: ResourceCacheStat[];
  pageMetrics: PagePerfStat[];
  revalidation: {
    revalidatePathCount: number;
    cacheInvalidationCount: number;
    realtimeRefreshCount: number;
    recentEvents: RevalidationEvent[];
  };
  reportMetrics: ReportDiagnosticStat[];
  attendanceSearch: AttendanceSearchPerfStat;
  optimizationBenchmarks: OptimizationBenchmarkEntry[];
  benchmarkSnapshots: BenchmarkRunSnapshot[];
}

const DEBUG_OVERLAY_STORAGE_KEY = "ggm_admin_debug_overlay";
const BENCHMARK_HISTORY_STORAGE_KEY = "ggm_perf_optimization_benchmarks_v1";
const BENCHMARK_SNAPSHOTS_STORAGE_KEY = "ggm_perf_benchmark_snapshots_v1";

interface InternalPerfState {
  queryCount: number;
  totalQueryMs: number;
  lastQueryMs: number;
  cacheHits: number;
  cacheMisses: number;
  queriesPrevented: number;
  mutationCount: number;
  totalMutationMs: number;
  lastMutationMs: number;
  supabaseCalls: number;
  supabaseTimeMs: number;
  appProcessingMs: number;
  cacheReadMs: number;
  cacheWriteMs: number;
  activeRealtimeChannels: Set<string>;
  apiMap: Map<string, ApiPerfStat>;
  slowestQueries: SlowQueryEntry[];
  resourceCacheMap: Map<string, ResourceCacheStat>;
  pageMap: Map<string, PagePerfStat>;
  renderMap: Map<string, ReactRenderStat>;
  revalidatePathCount: number;
  cacheInvalidationCount: number;
  realtimeRefreshCount: number;
  recentRevalidations: RevalidationEvent[];
  reportMap: Map<string, ReportDiagnosticStat>;
  attendanceSearchCount: number;
  attendanceSearchTotalMs: number;
  attendanceSearchWorstMs: number;
  attendanceSearchLastMs: number;
  attendanceSearchLastResults: number;
  attendanceSearchTotalResults: number;
  attendanceSearchLocalHits: number;
  attendanceSearchSupabaseFallbacks: number;
  debugOverlayEnabled: boolean;
  optimizationBenchmarks: OptimizationBenchmarkEntry[];
  benchmarkSnapshots: BenchmarkRunSnapshot[];
}

function readInitialDebugOverlay(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(DEBUG_OVERLAY_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function readStoredBenchmarks(): OptimizationBenchmarkEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(BENCHMARK_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((rawItem: Record<string, unknown>) => {
      const legacyPhaseName = String(rawItem.phase_name ?? rawItem.phaseName ?? "Phase 1: Database Query Optimization");
      const phaseMatch = legacyPhaseName.match(/Phase\s+(\d+)/i);
      const phaseId = Number(rawItem.phase_id ?? (phaseMatch ? Number(phaseMatch[1]) : 1)) || 1;
      const beforeVal =
        typeof rawItem.before_value === "number"
          ? rawItem.before_value
          : typeof rawItem.beforeSizeKb === "number"
            ? rawItem.beforeSizeKb
            : typeof rawItem.beforeAvgMs === "number"
              ? rawItem.beforeAvgMs
              : null;
      const afterVal =
        typeof rawItem.after_value === "number"
          ? rawItem.after_value
          : typeof rawItem.afterSizeKb === "number"
            ? rawItem.afterSizeKb
            : typeof rawItem.afterAvgMs === "number"
              ? rawItem.afterAvgMs
              : null;
      return {
        ...(rawItem as unknown as OptimizationBenchmarkEntry),
        phase_id: phaseId,
        phase_name: legacyPhaseName,
        phaseName: legacyPhaseName,
        metric_name: String(
          rawItem.metric_name ??
            (typeof rawItem.beforeSizeKb === "number" ? "Client Bundle Size" : "Query Duration")
        ),
        metric_unit: String(
          rawItem.metric_unit ?? (typeof rawItem.beforeSizeKb === "number" ? "KB" : "ms")
        ),
        before_value: beforeVal,
        after_value: afterVal,
        sample_count: Number(rawItem.sample_count ?? 1),
      };
    });
  } catch {
    return [];
  }
}

function readStoredSnapshots(): BenchmarkRunSnapshot[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(BENCHMARK_SNAPSHOTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((snap: Record<string, unknown>) => ({
      ...(snap as unknown as BenchmarkRunSnapshot),
      totalQueries: Number(snap.totalQueries ?? 0),
      queriesPrevented: Number(snap.queriesPrevented ?? 0),
      jsTransferredKb:
        typeof snap.jsTransferredKb === "number" ? snap.jsTransferredKb : null,
      jsResourceCount: Number(snap.jsResourceCount ?? 0),
      attendanceSearchAvgMs: Number(snap.attendanceSearchAvgMs ?? 0),
      attendanceSearchCount: Number(snap.attendanceSearchCount ?? 0),
      apiMetrics: Array.isArray(snap.apiMetrics) ? snap.apiMetrics : [],
      pageMetrics: Array.isArray(snap.pageMetrics) ? snap.pageMetrics : [],
      renderMetrics: Array.isArray(snap.renderMetrics) ? snap.renderMetrics : [],
      reportMetrics: Array.isArray(snap.reportMetrics) ? snap.reportMetrics : [],
    }));
  } catch {
    return [];
  }
}

const state: InternalPerfState = {
  queryCount: 0,
  totalQueryMs: 0,
  lastQueryMs: 0,
  cacheHits: 0,
  cacheMisses: 0,
  queriesPrevented: 0,
  mutationCount: 0,
  totalMutationMs: 0,
  lastMutationMs: 0,
  supabaseCalls: 0,
  supabaseTimeMs: 0,
  appProcessingMs: 0,
  cacheReadMs: 0,
  cacheWriteMs: 0,
  activeRealtimeChannels: new Set(),
  apiMap: new Map(),
  slowestQueries: [],
  resourceCacheMap: new Map(),
  pageMap: new Map(),
  renderMap: new Map(),
  revalidatePathCount: 0,
  cacheInvalidationCount: 0,
  realtimeRefreshCount: 0,
  recentRevalidations: [],
  reportMap: new Map(),
  attendanceSearchCount: 0,
  attendanceSearchTotalMs: 0,
  attendanceSearchWorstMs: 0,
  attendanceSearchLastMs: 0,
  attendanceSearchLastResults: 0,
  attendanceSearchTotalResults: 0,
  attendanceSearchLocalHits: 0,
  attendanceSearchSupabaseFallbacks: 0,
  debugOverlayEnabled: readInitialDebugOverlay(),
  optimizationBenchmarks: readStoredBenchmarks(),
  benchmarkSnapshots: readStoredSnapshots(),
};

const listeners = new Set<() => void>();
let cachedSnapshot: PerfMetricSummary | null = null;
let snapshotDirty = true;

function emitChange(): void {
  snapshotDirty = true;
  if (typeof window !== "undefined") {
    (
      window as unknown as {
        __GGM_PERF__?: () => PerfMetricSummary;
      }
    ).__GGM_PERF__ = getPerfSummary;
  }
  for (const listener of listeners) {
    listener();
  }
}

export function subscribePerf(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function normalizeResourceBucket(resource: string): string {
  const lower = resource.toLowerCase();
  if (lower.includes("people") || lower.includes("person") || lower.includes("monthly")) {
    return "People";
  }
  if (lower.includes("cross-zone") || lower.includes("crosszone") || lower.includes("church")) {
    return "Cross Zones";
  }
  if (lower.includes("gathering")) {
    return "Gatherings";
  }
  if (lower.includes("attendance")) {
    return "Attendance";
  }
  if (lower.includes("report")) {
    return "Reports";
  }
  if (lower.includes("minister")) {
    return "Ministers";
  }
  if (lower.includes("config")) {
    return "Configurations";
  }
  return resource;
}

export function recordCacheAccess(
  hit: boolean,
  resource: string,
  queriesPrevented = hit ? 1 : 0
): void {
  if (hit) {
    state.cacheHits += 1;
    state.queriesPrevented += queriesPrevented;
  } else {
    state.cacheMisses += 1;
  }

  const bucket = normalizeResourceBucket(resource);
  const existing = state.resourceCacheMap.get(bucket) ?? {
    resource: bucket,
    hits: 0,
    misses: 0,
    queriesPrevented: 0,
  };
  if (hit) {
    existing.hits += 1;
    existing.queriesPrevented += queriesPrevented;
  } else {
    existing.misses += 1;
  }
  state.resourceCacheMap.set(bucket, existing);
  emitChange();
}

function recordApiExecution(
  name: string,
  kind: ApiKind,
  durationMs: number,
  supabaseCalls: number,
  queryBreakdownMs?: number[],
  extra?: {
    supabaseTimeMs?: number;
    appProcessingMs?: number;
    cacheReadMs?: number;
    cacheWriteMs?: number;
    stepDetails?: QueryStepDetail[];
    pageSource?: string;
  }
): void {
  const stepDetails = extra?.stepDetails ?? [];
  const breakdown =
    stepDetails.length > 0
      ? stepDetails.map((s) => Number(s.durationMs.toFixed(2)))
      : queryBreakdownMs && queryBreakdownMs.length > 0
        ? queryBreakdownMs.map((n) => Number(n.toFixed(2)))
        : [Number(durationMs.toFixed(2))];
  const slowest = breakdown.length > 0 ? Math.max(...breakdown) : durationMs;

  const supaMs = extra?.supabaseTimeMs ?? durationMs;
  const appMs = extra?.appProcessingMs ?? Math.max(0, durationMs - supaMs);
  const cReadMs = extra?.cacheReadMs ?? 0;
  const cWriteMs = extra?.cacheWriteMs ?? 0;

  state.supabaseTimeMs += supaMs;
  state.appProcessingMs += appMs;
  state.cacheReadMs += cReadMs;
  state.cacheWriteMs += cWriteMs;

  const pageSource =
    extra?.pageSource ??
    (typeof window !== "undefined" ? window.location.pathname : "server");

  if (stepDetails.length > 0) {
    for (const step of stepDetails) {
      state.slowestQueries.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        queryName: step.name,
        endpoint: name,
        durationMs: Number(step.durationMs.toFixed(2)),
        rowsReturned: step.rowsReturned,
        rowsProcessed: step.rowsProcessed,
        cacheStatus: step.cacheStatus,
        pageSource,
        timestamp: Date.now(),
      });
    }
    state.slowestQueries.sort((a, b) => b.durationMs - a.durationMs);
    if (state.slowestQueries.length > 30) {
      state.slowestQueries.length = 30;
    }
  } else {
    state.slowestQueries.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      queryName: name,
      endpoint: name,
      durationMs: Number(durationMs.toFixed(2)),
      rowsReturned: 0,
      rowsProcessed: 0,
      cacheStatus: "miss",
      pageSource,
      timestamp: Date.now(),
    });
    state.slowestQueries.sort((a, b) => b.durationMs - a.durationMs);
    if (state.slowestQueries.length > 30) {
      state.slowestQueries.length = 30;
    }
  }

  const prev = state.apiMap.get(name);
  if (prev) {
    const nextCalls = prev.callCount + 1;
    const nextTotal = prev.totalMs + durationMs;
    const nextSamples = [...prev.samples, Number(durationMs.toFixed(2))].slice(-50);
    state.apiMap.set(name, {
      name,
      kind,
      callCount: nextCalls,
      totalMs: nextTotal,
      avgMs: Number((nextTotal / nextCalls).toFixed(2)),
      medianMs: computePercentile(nextSamples, 50),
      p95Ms: computePercentile(nextSamples, 95),
      worstMs: Number(Math.max(prev.worstMs, durationMs).toFixed(2)),
      lastMs: Number(durationMs.toFixed(2)),
      samples: nextSamples,
      supabaseCalls: prev.supabaseCalls + supabaseCalls,
      supabaseTimeMs: Number((prev.supabaseTimeMs + supaMs).toFixed(2)),
      appProcessingMs: Number((prev.appProcessingMs + appMs).toFixed(2)),
      cacheReadMs: Number((prev.cacheReadMs + cReadMs).toFixed(2)),
      cacheWriteMs: Number((prev.cacheWriteMs + cWriteMs).toFixed(2)),
      lastQueryBreakdownMs: breakdown,
      lastStepDetails: stepDetails.length > 0 ? stepDetails : prev.lastStepDetails,
      slowestQueryMs: Number(Math.max(prev.slowestQueryMs, slowest).toFixed(2)),
      updatedAt: Date.now(),
    });
  } else {
    const firstSample = Number(durationMs.toFixed(2));
    state.apiMap.set(name, {
      name,
      kind,
      callCount: 1,
      totalMs: durationMs,
      avgMs: firstSample,
      medianMs: firstSample,
      p95Ms: firstSample,
      worstMs: firstSample,
      lastMs: firstSample,
      samples: [firstSample],
      supabaseCalls,
      supabaseTimeMs: Number(supaMs.toFixed(2)),
      appProcessingMs: Number(appMs.toFixed(2)),
      cacheReadMs: Number(cReadMs.toFixed(2)),
      cacheWriteMs: Number(cWriteMs.toFixed(2)),
      lastQueryBreakdownMs: breakdown,
      lastStepDetails: stepDetails,
      slowestQueryMs: Number(slowest.toFixed(2)),
      updatedAt: Date.now(),
    });
  }
}

export function recordDetailedApiPerf(input: {
  name: string;
  kind?: ApiKind;
  durationMs: number;
  supabaseCalls: number;
  supabaseTimeMs: number;
  appProcessingMs: number;
  cacheReadMs?: number;
  cacheWriteMs?: number;
  stepDetails: QueryStepDetail[];
}): void {
  const kind = input.kind ?? "query";
  if (kind === "query") {
    state.queryCount += 1;
    state.totalQueryMs += input.durationMs;
    state.lastQueryMs = input.durationMs;
  } else {
    state.mutationCount += 1;
    state.totalMutationMs += input.durationMs;
    state.lastMutationMs = input.durationMs;
  }
  state.supabaseCalls += input.supabaseCalls;
  recordApiExecution(
    input.name,
    kind,
    input.durationMs,
    input.supabaseCalls,
    undefined,
    {
      supabaseTimeMs: input.supabaseTimeMs,
      appProcessingMs: input.appProcessingMs,
      cacheReadMs: input.cacheReadMs,
      cacheWriteMs: input.cacheWriteMs,
      stepDetails: input.stepDetails,
    }
  );
  emitChange();
}

export async function trackClientQuery<T>(
  name: string,
  fn: () => Promise<T>,
  options: { supabaseCalls?: number; queryBreakdownMs?: number[] } = {}
): Promise<T> {
  const start = performance.now();
  try {
    return await fn();
  } finally {
    const durationMs = performance.now() - start;
    const calls = options.supabaseCalls ?? 1;
    state.queryCount += 1;
    state.totalQueryMs += durationMs;
    state.lastQueryMs = durationMs;
    state.supabaseCalls += calls;
    recordApiExecution(name, "query", durationMs, calls, options.queryBreakdownMs);
    emitChange();
  }
}

export async function trackClientMutation<T>(
  name: string,
  fn: () => Promise<T>,
  options: { supabaseCalls?: number; queryBreakdownMs?: number[] } = {}
): Promise<T> {
  const start = performance.now();
  try {
    return await fn();
  } finally {
    const durationMs = performance.now() - start;
    const calls = options.supabaseCalls ?? 1;
    state.mutationCount += 1;
    state.totalMutationMs += durationMs;
    state.lastMutationMs = durationMs;
    state.supabaseCalls += calls;
    recordApiExecution(
      name,
      "mutation",
      durationMs,
      calls,
      options.queryBreakdownMs
    );
    emitChange();
  }
}

export function recordPagePerformance(input: {
  route: string;
  label: string;
  loadTimeMs: number;
  cacheStatus: "hit" | "miss" | "ssr";
  loadMode?: "cold" | "warm";
  navigationMs?: number;
  skeletonMs?: number;
  backgroundRefreshMs?: number;
  queryCount?: number;
  supabaseCalls?: number;
}): void {
  const prev = state.pageMap.get(input.route);
  const loadMode: "cold" | "warm" =
    input.loadMode ??
    (prev || input.cacheStatus === "hit" ? "warm" : "cold");
  const sampleVal = Number(input.loadTimeMs.toFixed(2));
  const nextSamples = [...(prev?.samples ?? []), sampleVal].slice(-50);

  state.pageMap.set(input.route, {
    route: input.route,
    label: input.label,
    loadTimeMs: sampleVal,
    medianMs: computePercentile(nextSamples, 50),
    p95Ms: computePercentile(nextSamples, 95),
    samples: nextSamples,
    loadMode,
    navigationMs: Number((input.navigationMs ?? prev?.navigationMs ?? 0).toFixed(2)),
    skeletonMs: Number((input.skeletonMs ?? (loadMode === "cold" ? input.loadTimeMs : 0)).toFixed(2)),
    backgroundRefreshMs: Number((input.backgroundRefreshMs ?? prev?.backgroundRefreshMs ?? 0).toFixed(2)),
    cacheStatus: input.cacheStatus,
    queryCount: input.queryCount ?? state.queryCount,
    supabaseCalls: input.supabaseCalls ?? state.supabaseCalls,
    updatedAt: Date.now(),
  });
  emitChange();
}

export function recordReactRenderPerf(id: string, actualDurationMs: number): void {
  if (!Number.isFinite(actualDurationMs) || actualDurationMs < 0) return;
  const val = Number(actualDurationMs.toFixed(2));
  const prev = state.renderMap.get(id);
  const nextSamples = [...(prev?.samples ?? []), val].slice(-50);
  state.renderMap.set(id, {
    id,
    renderCount: (prev?.renderCount ?? 0) + 1,
    totalActualDurationMs: Number(((prev?.totalActualDurationMs ?? 0) + val).toFixed(2)),
    medianMs: computePercentile(nextSamples, 50),
    p95Ms: computePercentile(nextSamples, 95),
    worstMs: Number(Math.max(prev?.worstMs ?? 0, val).toFixed(2)),
    samples: nextSamples,
    updatedAt: Date.now(),
  });
  // Do NOT emitChange() or dirty cachedSnapshot during React Profiler commit to avoid useSyncExternalStore render loops.
}

let pendingNavigation: { route: string; startMs: number } | null = null;

export function markNavigationStart(route: string): void {
  if (typeof performance === "undefined") return;
  pendingNavigation = { route, startMs: performance.now() };
}

export function consumeNavigationDuration(route: string): number {
  if (!pendingNavigation || typeof performance === "undefined") return 0;
  // Match exact route or prefix (e.g. /utilities -> /utilities/inventory)
  const matches =
    pendingNavigation.route === route ||
    route.startsWith(`${pendingNavigation.route}/`);
  if (!matches) {
    pendingNavigation = null;
    return 0;
  }
  const duration = Math.max(1, performance.now() - pendingNavigation.startMs);
  pendingNavigation = null;
  return Number(duration.toFixed(2));
}

export function recordNavigationTiming(input: {
  route: string;
  label: string;
  navigationMs: number;
  isWarm: boolean;
}): void {
  const prev = state.pageMap.get(input.route);
  const navVal = Number(input.navigationMs.toFixed(2));
  const nextSamples = prev?.samples ?? [navVal];
  state.pageMap.set(input.route, {
    route: input.route,
    label: input.label,
    loadTimeMs: prev?.loadTimeMs ?? navVal,
    medianMs: prev?.medianMs ?? computePercentile(nextSamples, 50),
    p95Ms: prev?.p95Ms ?? computePercentile(nextSamples, 95),
    samples: nextSamples,
    loadMode: input.isWarm ? "warm" : "cold",
    navigationMs: navVal,
    skeletonMs: prev?.skeletonMs ?? (input.isWarm ? 0 : navVal),
    backgroundRefreshMs: prev?.backgroundRefreshMs ?? 0,
    cacheStatus: input.isWarm ? "hit" : prev?.cacheStatus ?? "ssr",
    queryCount: prev?.queryCount ?? 0,
    supabaseCalls: prev?.supabaseCalls ?? 0,
    updatedAt: Date.now(),
  });
  emitChange();
}

export function recordRevalidationEvent(
  type: RevalidationEvent["type"],
  target: string,
  durationMs = 0
): void {
  if (type === "revalidatePath") state.revalidatePathCount += 1;
  if (type === "cacheInvalidation") state.cacheInvalidationCount += 1;
  if (type === "realtimeRefresh") state.realtimeRefreshCount += 1;

  state.recentRevalidations.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    target,
    durationMs: Number(durationMs.toFixed(2)),
    timestamp: Date.now(),
  });
  if (state.recentRevalidations.length > 25) {
    state.recentRevalidations.length = 25;
  }
  emitChange();
}

export function recordReportDiagnostics(input: {
  name: string;
  queryCount: number;
  queryDurationMs: number | null;
  totalRowsProcessed: number;
  cacheHitStatus: "hit" | "miss" | "ssr";
  revalidationCount?: number;
}): void {
  state.reportMap.set(input.name, {
    name: input.name,
    queryCount: input.queryCount,
    queryDurationMs:
      input.queryDurationMs !== null
        ? Number(input.queryDurationMs.toFixed(2))
        : null,
    totalRowsProcessed: input.totalRowsProcessed,
    cacheHitStatus: input.cacheHitStatus,
    revalidationCount:
      input.revalidationCount ??
      state.revalidatePathCount + state.cacheInvalidationCount,
    updatedAt: Date.now(),
  });
  emitChange();
}

export function recordAttendanceSearchPerf(input: {
  durationMs: number;
  resultsReturned: number;
  cacheHit: boolean;
}): void {
  state.attendanceSearchCount += 1;
  state.attendanceSearchTotalMs += input.durationMs;
  state.attendanceSearchWorstMs = Math.max(
    state.attendanceSearchWorstMs,
    input.durationMs
  );
  state.attendanceSearchLastMs = input.durationMs;
  state.attendanceSearchLastResults = input.resultsReturned;
  state.attendanceSearchTotalResults += input.resultsReturned;
  if (input.cacheHit) {
    state.attendanceSearchLocalHits += 1;
  } else {
    state.attendanceSearchSupabaseFallbacks += 1;
  }
  emitChange();
}

export function registerRealtimeConnection(channelName: string): void {
  state.activeRealtimeChannels.add(channelName);
  emitChange();
}

export function unregisterRealtimeConnection(channelName: string): void {
  state.activeRealtimeChannels.delete(channelName);
  emitChange();
}

export function isDebugOverlayEnabled(): boolean {
  return state.debugOverlayEnabled;
}

export function setDebugOverlayEnabled(enabled: boolean): void {
  state.debugOverlayEnabled = enabled;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        DEBUG_OVERLAY_STORAGE_KEY,
        enabled ? "true" : "false"
      );
    } catch {
      // Ignore storage errors
    }
  }
  emitChange();
}

function measureClientJsTransfer(): { kb: number | null; count: number } {
  if (typeof performance === "undefined" || typeof performance.getEntriesByType !== "function") {
    return { kb: null, count: 0 };
  }
  const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
  let totalBytes = 0;
  let jsCount = 0;
  for (const res of resources) {
    if (res.name.includes(".js") || res.initiatorType === "script") {
      const bytes = res.transferSize > 0 ? res.transferSize : res.encodedBodySize;
      if (bytes > 0) {
        totalBytes += bytes;
        jsCount += 1;
      }
    }
  }
  if (jsCount === 0 || totalBytes === 0) {
    return { kb: null, count: 0 };
  }
  return {
    kb: Number((totalBytes / 1024).toFixed(1)),
    count: jsCount,
  };
}

export function saveBenchmarkSnapshot(
  label: string,
  environment = "Local / Next.js 16"
): BenchmarkRunSnapshot {
  const summary = getPerfSummary();
  const jsTransfer = measureClientJsTransfer();
  const snapshot: BenchmarkRunSnapshot = {
    id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: label.trim() || `Run ${state.benchmarkSnapshots.length + 1}`,
    environment,
    timestamp: new Date().toISOString(),
    cacheHitRate: summary.queries.cacheHitRate,
    totalQueries: summary.queries.count,
    queriesPrevented: summary.queries.queriesPrevented,
    supabaseCalls: summary.supabaseCalls,
    jsTransferredKb: jsTransfer.kb,
    jsResourceCount: jsTransfer.count,
    attendanceSearchAvgMs: summary.attendanceSearch.avgSearchMs,
    attendanceSearchCount: summary.attendanceSearch.searchCount,
    apiMetrics: summary.apiStats.map((a) => ({
      name: a.name,
      avgMs: a.avgMs,
      medianMs: a.medianMs,
      p95Ms: a.p95Ms,
      worstMs: a.worstMs,
      callCount: a.callCount,
      supabaseCalls: a.supabaseCalls,
    })),
    pageMetrics: summary.pageMetrics.map((p) => ({
      route: p.route,
      label: p.label,
      loadTimeMs: p.loadTimeMs,
      medianMs: p.medianMs,
      p95Ms: p.p95Ms,
      sampleCount: p.samples.length,
      navigationMs: p.navigationMs,
      loadMode: p.loadMode,
      cacheStatus: p.cacheStatus,
      queryCount: p.queryCount,
    })),
    renderMetrics: Array.from(state.renderMap.values()).map((r) => ({
      id: r.id,
      renderCount: r.renderCount,
      medianMs: r.medianMs,
      p95Ms: r.p95Ms,
      worstMs: r.worstMs,
    })),
    reportMetrics: summary.reportMetrics.map((r) => ({
      name: r.name,
      queryDurationMs: r.queryDurationMs,
      totalRowsProcessed: r.totalRowsProcessed,
      queryCount: r.queryCount,
    })),
  };

  state.benchmarkSnapshots = [snapshot, ...state.benchmarkSnapshots].slice(0, 12);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        BENCHMARK_SNAPSHOTS_STORAGE_KEY,
        JSON.stringify(state.benchmarkSnapshots)
      );
    } catch {
      // Ignore storage errors
    }
  }
  emitChange();
  return snapshot;
}

export function importRunnerReport(
  report: BenchmarkRunnerReport
): BenchmarkRunSnapshot {
  const existing = state.benchmarkSnapshots.find((s) => s.id === report.runId);
  if (existing) return existing;

  const passedModules = report.modules.filter((m) => m.status === "passed");
  const jsSamples = passedModules
    .map((m) => m.jsTransferredKb)
    .filter((v): v is number => typeof v === "number" && v > 0);
  const searchSamples = passedModules
    .map((m) => m.searchMedianMs)
    .filter((v): v is number => typeof v === "number" && v > 0);

  const snapshot: BenchmarkRunSnapshot = {
    id: report.runId,
    label: `Runner (${passedModules.length}/${report.modules.length} modules · ${report.buildSha})`,
    environment: report.environment,
    timestamp: report.timestamp,
    cacheHitRate: 0,
    totalQueries: report.modules.reduce((sum, m) => sum + m.sampleCount, 0),
    queriesPrevented: 0,
    supabaseCalls: 0,
    jsTransferredKb:
      jsSamples.length > 0
        ? Number((jsSamples.reduce((a, b) => a + b, 0) / jsSamples.length).toFixed(1))
        : null,
    jsResourceCount: jsSamples.length,
    attendanceSearchAvgMs:
      searchSamples.length > 0
        ? Number((searchSamples.reduce((a, b) => a + b, 0) / searchSamples.length).toFixed(2))
        : 0,
    attendanceSearchCount: searchSamples.length,
    apiMetrics: [],
    pageMetrics: passedModules.map((m) => ({
      route: m.route,
      label: m.label,
      loadTimeMs: m.warmMedianMs ?? m.coldLoadMs ?? 0,
      medianMs: m.warmMedianMs ?? m.coldLoadMs ?? 0,
      p95Ms: m.warmP95Ms ?? m.coldLoadMs ?? 0,
      sampleCount: m.sampleCount,
      navigationMs: m.warmMedianMs ?? 0,
      loadMode: m.warmMedianMs !== null ? "warm" : "cold",
      cacheStatus: m.warmMedianMs !== null ? "hit" : "ssr",
      queryCount: 0,
    })),
    renderMetrics: [],
    reportMetrics: [],
  };

  state.benchmarkSnapshots = [snapshot, ...state.benchmarkSnapshots].slice(0, 12);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        BENCHMARK_SNAPSHOTS_STORAGE_KEY,
        JSON.stringify(state.benchmarkSnapshots)
      );
    } catch {
      // Ignore storage errors
    }
  }
  emitChange();
  return snapshot;
}

export function recordOptimizationBenchmark(
  entry: Omit<
    OptimizationBenchmarkEntry,
    | "id"
    | "timestamp"
    | "improvementPct"
    | "status"
    | "phaseName"
    | "beforeAvgMs"
    | "afterAvgMs"
  > & {
    phaseName?: string;
    beforeAvgMs?: number;
    afterAvgMs?: number;
    higherIsBetter?: boolean;
  }
): OptimizationBenchmarkEntry {
  const phaseMeta =
    OPTIMIZATION_PHASES.find((p) => p.id === entry.phase_id) ??
    OPTIMIZATION_PHASES[0];
  const phaseName = entry.phase_name || entry.phaseName || phaseMeta.name;
  const beforeVal = entry.before_value;
  const afterVal = entry.after_value;

  let improvementPct: number | null = null;
  let status: OptimizationBenchmarkEntry["status"] = "inconclusive";
  const confidence: OptimizationBenchmarkEntry["confidence"] =
    entry.sample_count >= 5 ? "high" : entry.sample_count >= 3 ? "medium" : "low";

  const hasEnoughSamples = entry.sample_count >= 3;

  if (
    hasEnoughSamples &&
    typeof beforeVal === "number" &&
    typeof afterVal === "number" &&
    beforeVal > 0
  ) {
    const rawPct = entry.higherIsBetter
      ? ((afterVal - beforeVal) / beforeVal) * 100
      : ((beforeVal - afterVal) / beforeVal) * 100;
    improvementPct = Number(rawPct.toFixed(1));
    status =
      improvementPct > 2
        ? "improved"
        : improvementPct < -2
          ? "regressed"
          : "neutral";
  } else if (
    hasEnoughSamples &&
    entry.higherIsBetter &&
    beforeVal === 0 &&
    typeof afterVal === "number" &&
    afterVal > 0
  ) {
    improvementPct = 100;
    status = "improved";
  }

  // Deduplicate identical comparison runs
  const existing = state.optimizationBenchmarks.find(
    (b) =>
      b.phase_id === entry.phase_id &&
      b.module === entry.module &&
      b.operation === entry.operation &&
      b.metric_name === entry.metric_name &&
      b.notes === entry.notes
  );
  if (existing) {
    return existing;
  }

  const fullEntry: OptimizationBenchmarkEntry = {
    ...entry,
    phase_id: entry.phase_id,
    phase_name: phaseName,
    phaseName,
    confidence,
    beforeAvgMs:
      entry.beforeAvgMs ??
      (entry.metric_unit === "ms" && beforeVal !== null ? beforeVal : null),
    afterAvgMs:
      entry.afterAvgMs ??
      (entry.metric_unit === "ms" && afterVal !== null ? afterVal : null),
    id: `bench-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    improvementPct,
    status,
  };

  state.optimizationBenchmarks = [
    fullEntry,
    ...state.optimizationBenchmarks,
  ].slice(0, 100);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        BENCHMARK_HISTORY_STORAGE_KEY,
        JSON.stringify(state.optimizationBenchmarks)
      );
    } catch {
      // Ignore storage errors
    }
  }
  emitChange();
  return fullEntry;
}

export function clearOptimizationBenchmarks(): void {
  state.optimizationBenchmarks = [];
  state.benchmarkSnapshots = [];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(BENCHMARK_HISTORY_STORAGE_KEY);
      window.localStorage.removeItem(BENCHMARK_SNAPSHOTS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  emitChange();
}

export function resetPerfMetrics(): void {
  state.queryCount = 0;
  state.totalQueryMs = 0;
  state.lastQueryMs = 0;
  state.cacheHits = 0;
  state.cacheMisses = 0;
  state.queriesPrevented = 0;
  state.mutationCount = 0;
  state.totalMutationMs = 0;
  state.lastMutationMs = 0;
  state.supabaseCalls = 0;
  state.supabaseTimeMs = 0;
  state.appProcessingMs = 0;
  state.cacheReadMs = 0;
  state.cacheWriteMs = 0;
  state.apiMap.clear();
  state.slowestQueries = [];
  state.resourceCacheMap.clear();
  state.pageMap.clear();
  state.revalidatePathCount = 0;
  state.cacheInvalidationCount = 0;
  state.realtimeRefreshCount = 0;
  state.recentRevalidations = [];
  state.reportMap.clear();
  state.attendanceSearchCount = 0;
  state.attendanceSearchTotalMs = 0;
  state.attendanceSearchWorstMs = 0;
  state.attendanceSearchLastMs = 0;
  state.attendanceSearchLastResults = 0;
  state.attendanceSearchTotalResults = 0;
  state.attendanceSearchLocalHits = 0;
  state.attendanceSearchSupabaseFallbacks = 0;
  emitChange();
}

export function getPerfSummary(): PerfMetricSummary {
  if (!snapshotDirty && cachedSnapshot) {
    return cachedSnapshot;
  }

  const totalCache = state.cacheHits + state.cacheMisses;
  cachedSnapshot = {
    queries: {
      count: state.queryCount,
      avgDurationMs:
        state.queryCount > 0
          ? Number((state.totalQueryMs / state.queryCount).toFixed(2))
          : 0,
      lastDurationMs: Number(state.lastQueryMs.toFixed(2)),
      cacheHits: state.cacheHits,
      cacheMisses: state.cacheMisses,
      cacheHitRate:
        totalCache > 0
          ? Number(((state.cacheHits / totalCache) * 100).toFixed(1))
          : 0,
      queriesPrevented: state.queriesPrevented,
    },
    mutations: {
      count: state.mutationCount,
      avgDurationMs:
        state.mutationCount > 0
          ? Number((state.totalMutationMs / state.mutationCount).toFixed(2))
          : 0,
      lastDurationMs: Number(state.lastMutationMs.toFixed(2)),
    },
    supabaseCalls: state.supabaseCalls,
    supabaseTimeMs: Number(state.supabaseTimeMs.toFixed(2)),
    appProcessingMs: Number(state.appProcessingMs.toFixed(2)),
    cacheReadMs: Number(state.cacheReadMs.toFixed(2)),
    cacheWriteMs: Number(state.cacheWriteMs.toFixed(2)),
    activeRealtimeConnections: Array.from(state.activeRealtimeChannels),
    apiStats: Array.from(state.apiMap.values()),
    slowestQueries: state.slowestQueries.slice(0, 10),
    cacheByResource: Array.from(state.resourceCacheMap.values()),
    pageMetrics: Array.from(state.pageMap.values()),
    revalidation: {
      revalidatePathCount: state.revalidatePathCount,
      cacheInvalidationCount: state.cacheInvalidationCount,
      realtimeRefreshCount: state.realtimeRefreshCount,
      recentEvents: [...state.recentRevalidations],
    },
    reportMetrics: Array.from(state.reportMap.values()),
    attendanceSearch: {
      searchCount: state.attendanceSearchCount,
      avgSearchMs:
        state.attendanceSearchCount > 0
          ? Number(
              (
                state.attendanceSearchTotalMs / state.attendanceSearchCount
              ).toFixed(2)
            )
          : 0,
      worstSearchMs: Number(state.attendanceSearchWorstMs.toFixed(2)),
      lastSearchMs: Number(state.attendanceSearchLastMs.toFixed(2)),
      lastResultsReturned: state.attendanceSearchLastResults,
      totalResultsReturned: state.attendanceSearchTotalResults,
      localCacheHits: state.attendanceSearchLocalHits,
      supabaseFallbacks: state.attendanceSearchSupabaseFallbacks,
      cacheUsageRate:
        state.attendanceSearchCount > 0
          ? Number(
              (
                (state.attendanceSearchLocalHits /
                  state.attendanceSearchCount) *
                100
              ).toFixed(1)
            )
          : 0,
    },
    optimizationBenchmarks: [...state.optimizationBenchmarks],
    benchmarkSnapshots: [...state.benchmarkSnapshots],
  };
  snapshotDirty = false;
  return cachedSnapshot;
}

export function formatDiagnosticsReport(
  summary: PerfMetricSummary,
  idbStats: { entryCount: number; totalRecords: number }
): string {
  const slowest = [...summary.apiStats]
    .sort((a, b) => b.avgMs - a.avgMs)
    .slice(0, 5);
  const mostCalled = [...summary.apiStats]
    .sort((a, b) => b.callCount - a.callCount)
    .slice(0, 5);

  const lines: string[] = [
    "GGM CMS PERFORMANCE DIAGNOSTICS",
    `Generated: ${new Date().toISOString()}`,
    "",
    "== SYSTEM HEALTH ==",
    `Cache Hit Rate: ${summary.queries.cacheHitRate}% (${summary.queries.cacheHits} hits / ${summary.queries.cacheMisses} misses)`,
    `Queries Prevented: ${summary.queries.queriesPrevented}`,
    `Cached Entries: ${idbStats.entryCount} (${idbStats.totalRecords} cached records)`,
    `Active Realtime Connections: ${summary.activeRealtimeConnections.length}`,
    `Total Supabase Calls (session): ${summary.supabaseCalls}`,
    "",
    "== SLOWEST APIS ==",
    ...(slowest.length > 0
      ? slowest.map(
          (a) =>
            `- ${a.name} (${a.kind}): avg ${a.avgMs}ms | worst ${a.worstMs}ms | calls ${a.callCount}`
        )
      : ["- No API calls recorded yet in this session."]),
    "",
    "== MOST CALLED APIS ==",
    ...(mostCalled.length > 0
      ? mostCalled.map(
          (a) => `- ${a.name}: ${a.callCount} calls | avg ${a.avgMs}ms`
        )
      : ["- No API calls recorded yet in this session."]),
    "",
    "== PAGE PERFORMANCE ==",
    ...(summary.pageMetrics.length > 0
      ? summary.pageMetrics.map(
          (p) =>
            `- ${p.label} (${p.route}): ${p.loadTimeMs}ms [${p.loadMode}] | nav=${p.navigationMs > 0 ? `${p.navigationMs}ms` : "Not Measured"} | skeleton=${p.skeletonMs}ms | bgRefresh=${p.backgroundRefreshMs}ms | cache=${p.cacheStatus} | queries=${p.queryCount}`
        )
      : ["- No page navigations recorded yet in this session."]),
    "",
    "== REVALIDATION & REALTIME ==",
    `revalidatePath calls: ${summary.revalidation.revalidatePathCount}`,
    `Cache invalidations: ${summary.revalidation.cacheInvalidationCount}`,
    `Realtime refreshes: ${summary.revalidation.realtimeRefreshCount}`,
    "",
    "== REPORT DIAGNOSTICS ==",
    ...(summary.reportMetrics.length > 0
      ? summary.reportMetrics.map(
          (r) =>
            `- ${r.name}: ${r.queryDurationMs !== null ? `${r.queryDurationMs}ms` : "Not Measured"} | queries=${r.queryCount} | rows=${r.totalRowsProcessed} | cache=${r.cacheHitStatus} | revalidations=${r.revalidationCount}`
        )
      : ["- No report diagnostics recorded yet in this session."]),
    "",
    "== ATTENDANCE SEARCH ==",
    `Searches: ${summary.attendanceSearch.searchCount} | Avg: ${summary.attendanceSearch.avgSearchMs}ms | Worst: ${summary.attendanceSearch.worstSearchMs}ms | Last Results: ${summary.attendanceSearch.lastResultsReturned} | Cache Usage: ${summary.attendanceSearch.cacheUsageRate}% (${summary.attendanceSearch.localCacheHits} local / ${summary.attendanceSearch.supabaseFallbacks} supabase)`,
    "",
    "== TOP 10 SLOWEST QUERIES ==",
    ...(summary.slowestQueries.length > 0
      ? summary.slowestQueries.map(
          (q, idx) =>
            `${idx + 1}. ${q.queryName} (${q.endpoint}): ${q.durationMs}ms | rows=${q.rowsReturned} | cache=${q.cacheStatus} | page=${q.pageSource}`
        )
      : ["- No queries recorded yet in this session."]),
    "",
    "== OPTIMIZATION BENCHMARKS ==",
    ...(summary.optimizationBenchmarks.length > 0
      ? summary.optimizationBenchmarks.map((b) => {
          const beforeStr =
            b.before_value !== null ? `${b.before_value}${b.metric_unit}` : "Not Measured";
          const afterStr =
            b.after_value !== null ? `${b.after_value}${b.metric_unit}` : "Not Measured";
          const pctStr =
            b.improvementPct !== null
              ? `${b.improvementPct >= 0 ? "+" : ""}${b.improvementPct}%`
              : "N/A";
          const routeText = b.route ? ` (${b.route})` : "";
          return `- [${b.phase_name}] ${b.module}${routeText} → ${b.operation} [${b.metric_name}]: ${beforeStr} → ${afterStr} (${pctStr}) | samples=${b.sample_count} | env=${b.environment} | status=${b.status}`;
        })
      : ["- No optimization benchmarks recorded yet."]),
  ];

  return lines.join("\n");
}
