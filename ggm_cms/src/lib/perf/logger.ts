"use client";

export type ApiKind = "query" | "mutation";

export interface QueryStepDetail {
  name: string;
  durationMs: number;
  rowsReturned: number;
  rowsProcessed: number;
  cacheStatus: "hit" | "miss";
}

export interface ApiPerfStat {
  name: string;
  kind: ApiKind;
  callCount: number;
  totalMs: number;
  avgMs: number;
  worstMs: number;
  lastMs: number;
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
  loadMode: "cold" | "warm";
  navigationMs: number;
  skeletonMs: number;
  backgroundRefreshMs: number;
  cacheStatus: "hit" | "miss" | "ssr";
  queryCount: number;
  supabaseCalls: number;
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
  queryDurationMs: number;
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
}

const DEBUG_OVERLAY_STORAGE_KEY = "ggm_admin_debug_overlay";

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
}

function readInitialDebugOverlay(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(DEBUG_OVERLAY_STORAGE_KEY) === "true";
  } catch {
    return false;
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
    state.apiMap.set(name, {
      name,
      kind,
      callCount: nextCalls,
      totalMs: nextTotal,
      avgMs: Number((nextTotal / nextCalls).toFixed(2)),
      worstMs: Number(Math.max(prev.worstMs, durationMs).toFixed(2)),
      lastMs: Number(durationMs.toFixed(2)),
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
    state.apiMap.set(name, {
      name,
      kind,
      callCount: 1,
      totalMs: durationMs,
      avgMs: Number(durationMs.toFixed(2)),
      worstMs: Number(durationMs.toFixed(2)),
      lastMs: Number(durationMs.toFixed(2)),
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

  state.pageMap.set(input.route, {
    route: input.route,
    label: input.label,
    loadTimeMs: Number(input.loadTimeMs.toFixed(2)),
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

export function recordNavigationTiming(input: {
  route: string;
  label: string;
  navigationMs: number;
  isWarm: boolean;
}): void {
  const prev = state.pageMap.get(input.route);
  state.pageMap.set(input.route, {
    route: input.route,
    label: input.label,
    loadTimeMs: prev?.loadTimeMs ?? Number(input.navigationMs.toFixed(2)),
    loadMode: input.isWarm ? "warm" : "cold",
    navigationMs: Number(input.navigationMs.toFixed(2)),
    skeletonMs: prev?.skeletonMs ?? (input.isWarm ? 0 : Number(input.navigationMs.toFixed(2))),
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
  queryDurationMs: number;
  totalRowsProcessed: number;
  cacheHitStatus: "hit" | "miss" | "ssr";
  revalidationCount?: number;
}): void {
  state.reportMap.set(input.name, {
    name: input.name,
    queryCount: input.queryCount,
    queryDurationMs: Number(input.queryDurationMs.toFixed(2)),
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
            `- ${p.label} (${p.route}): ${p.loadTimeMs}ms [${p.loadMode}] | nav=${p.navigationMs}ms | skeleton=${p.skeletonMs}ms | bgRefresh=${p.backgroundRefreshMs}ms | cache=${p.cacheStatus} | queries=${p.queryCount}`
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
            `- ${r.name}: ${r.queryDurationMs}ms | queries=${r.queryCount} | rows=${r.totalRowsProcessed} | cache=${r.cacheHitStatus} | revalidations=${r.revalidationCount}`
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
  ];

  return lines.join("\n");
}
