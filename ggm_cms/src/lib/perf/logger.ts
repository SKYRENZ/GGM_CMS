"use client";

export type ApiKind = "query" | "mutation";

export interface ApiPerfStat {
  name: string;
  kind: ApiKind;
  callCount: number;
  totalMs: number;
  avgMs: number;
  worstMs: number;
  lastMs: number;
  supabaseCalls: number;
  lastQueryBreakdownMs: number[];
  slowestQueryMs: number;
  updatedAt: number;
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
  activeRealtimeConnections: string[];
  apiStats: ApiPerfStat[];
  cacheByResource: ResourceCacheStat[];
  pageMetrics: PagePerfStat[];
  revalidation: {
    revalidatePathCount: number;
    cacheInvalidationCount: number;
    realtimeRefreshCount: number;
    recentEvents: RevalidationEvent[];
  };
  reportMetrics: ReportDiagnosticStat[];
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
  activeRealtimeChannels: Set<string>;
  apiMap: Map<string, ApiPerfStat>;
  resourceCacheMap: Map<string, ResourceCacheStat>;
  pageMap: Map<string, PagePerfStat>;
  revalidatePathCount: number;
  cacheInvalidationCount: number;
  realtimeRefreshCount: number;
  recentRevalidations: RevalidationEvent[];
  reportMap: Map<string, ReportDiagnosticStat>;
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
  activeRealtimeChannels: new Set(),
  apiMap: new Map(),
  resourceCacheMap: new Map(),
  pageMap: new Map(),
  revalidatePathCount: 0,
  cacheInvalidationCount: 0,
  realtimeRefreshCount: 0,
  recentRevalidations: [],
  reportMap: new Map(),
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
  queryBreakdownMs?: number[]
): void {
  const breakdown =
    queryBreakdownMs && queryBreakdownMs.length > 0
      ? queryBreakdownMs.map((n) => Number(n.toFixed(2)))
      : [Number(durationMs.toFixed(2))];
  const slowest = Math.max(...breakdown);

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
      lastQueryBreakdownMs: breakdown,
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
      lastQueryBreakdownMs: breakdown,
      slowestQueryMs: Number(slowest.toFixed(2)),
      updatedAt: Date.now(),
    });
  }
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
  queryCount?: number;
  supabaseCalls?: number;
}): void {
  state.pageMap.set(input.route, {
    route: input.route,
    label: input.label,
    loadTimeMs: Number(input.loadTimeMs.toFixed(2)),
    cacheStatus: input.cacheStatus,
    queryCount: input.queryCount ?? state.queryCount,
    supabaseCalls: input.supabaseCalls ?? state.supabaseCalls,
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
  state.apiMap.clear();
  state.resourceCacheMap.clear();
  state.pageMap.clear();
  state.revalidatePathCount = 0;
  state.cacheInvalidationCount = 0;
  state.realtimeRefreshCount = 0;
  state.recentRevalidations = [];
  state.reportMap.clear();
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
    activeRealtimeConnections: Array.from(state.activeRealtimeChannels),
    apiStats: Array.from(state.apiMap.values()),
    cacheByResource: Array.from(state.resourceCacheMap.values()),
    pageMetrics: Array.from(state.pageMap.values()),
    revalidation: {
      revalidatePathCount: state.revalidatePathCount,
      cacheInvalidationCount: state.cacheInvalidationCount,
      realtimeRefreshCount: state.realtimeRefreshCount,
      recentEvents: [...state.recentRevalidations],
    },
    reportMetrics: Array.from(state.reportMap.values()),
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
            `- ${p.label} (${p.route}): ${p.loadTimeMs}ms | cache=${p.cacheStatus} | queries=${p.queryCount}`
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
  ];

  return lines.join("\n");
}
