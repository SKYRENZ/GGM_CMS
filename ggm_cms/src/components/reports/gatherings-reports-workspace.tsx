"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ExternalLink,
  Loader2,
  Lock,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ReportTypeSwitcher } from "@/components/reports/report-type-switcher";
import { useRealtimeTableSync } from "@/hooks/use-realtime-sync";
import { idbGetCache, idbSetCache } from "@/lib/offline/idb";
import {
  recordCacheAccess,
  recordReportDiagnostics,
  trackClientQuery,
} from "@/lib/perf/logger";
import {
  getWidgetTitle,
  isWidgetVisibleForRole,
  type ReportWidgetConfig,
} from "@/lib/reports/builder-config";
import type { BuilderWidgetResult } from "@/lib/reports/custom-builder-types";
import {
  getDefaultPageConfig,
  getWidgetThemeBorderClass,
  type ReportPageConfig,
  type UnifiedReportWidgetConfig,
} from "@/lib/reports/report-registry";

const DynamicReportSections = dynamic(
  () =>
    import("@/components/reports/dynamic-report-sections").then(
      (m) => m.DynamicReportSections
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-32 animate-pulse rounded-xl border border-border/60 bg-muted/20" />
    ),
  }
);
import type { UserRole } from "@/types/auth";
import { fetchGatheringReportsAction } from "@/app/(dashboard)/reports/actions";
import { LEVELS, type GatheringReportsData, type Level } from "@/types/people";
import type { ReportFilters } from "@/types/reports";

const MONTHS = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
];

interface GatheringsReportsWorkspaceProps {
  initialData: GatheringReportsData;
  initialFilters: ReportFilters;
  scopeLabel: string;
  lockedLevel: Level | null;
  widgetConfig?: ReportWidgetConfig[];
  reportLayout?: {
    pageConfig: ReportPageConfig;
    customResults: Record<string, BuilderWidgetResult>;
  };
  userRole?: UserRole;
}

export function GatheringsReportsWorkspace({
  initialData,
  initialFilters,
  scopeLabel,
  lockedLevel,
  widgetConfig = [],
  reportLayout,
  userRole = "admin",
}: GatheringsReportsWorkspaceProps) {
  const effectiveLayout = reportLayout ?? {
    pageConfig: getDefaultPageConfig("church-levels"),
    customResults: {},
  };
  const currentYear = new Date().getFullYear();
  const years = React.useMemo(
    () => [currentYear - 2, currentYear - 1, currentYear, currentYear + 1],
    [currentYear]
  );

  const [data, setData] = React.useState<GatheringReportsData>(initialData);
  const [filters, setFilters] = React.useState<ReportFilters>(initialFilters);
  const [isLoading, setIsLoading] = React.useState(false);

  React.useEffect(() => {
    const cacheKey = `reports:gatherings:${JSON.stringify(initialFilters)}`;
    void idbSetCache(cacheKey, initialData);
    const totalRows = initialData.summaries.reduce(
      (sum, s) => sum + s.total_attendance,
      0
    );
    recordReportDiagnostics({
      name: "Church Level Reports",
      queryCount: 3,
      queryDurationMs: null,
      totalRowsProcessed: totalRows,
      cacheHitStatus: "ssr",
    });
  }, [initialData, initialFilters]);

  const applyFilters = React.useCallback(async (next: ReportFilters) => {
    setFilters(next);
    const start = performance.now();
    const cacheKey = `reports:gatherings:${JSON.stringify(next)}`;
    const cached = await idbGetCache<GatheringReportsData>(cacheKey);
    if (cached?.data) {
      recordCacheAccess(true, "reports:gatherings");
      setData(cached.data);
      setIsLoading(false);
    } else {
      recordCacheAccess(false, "reports:gatherings");
      setIsLoading(true);
    }

    const res = await trackClientQuery(
      "reports:gatherings",
      () => fetchGatheringReportsAction(next),
      { supabaseCalls: 3 }
    );
    setIsLoading(false);
    if (!res.success || !res.data) {
      if (!cached?.data) {
        toast.error(res.error ?? "Failed to load Gathering reports.");
      }
      return;
    }
    setData(res.data);
    void idbSetCache(cacheKey, res.data);
    const totalRows = res.data.summaries.reduce(
      (sum, s) => sum + s.total_attendance,
      0
    );
    recordReportDiagnostics({
      name: "Church Level Reports",
      queryCount: 3,
      queryDurationMs: performance.now() - start,
      totalRowsProcessed: totalRows,
      cacheHitStatus: cached?.data ? "hit" : "miss",
    });
  }, []);

  const refreshQuietly = React.useCallback(async () => {
    const res = await fetchGatheringReportsAction(filters);
    if (res.success && res.data) {
      setData(res.data);
    }
  }, [filters]);

  const { recentUpdateLabel } = useRealtimeTableSync({
    channelName: "reports-gatherings-realtime",
    tables: ["gathering_attendance", "gathering_members", "people"],
    onSync: refreshQuietly,
    statusMessage: "Reports Updated",
  });

  const totals = React.useMemo(() => {
    const attendance = data.summaries.reduce(
      (sum, s) => sum + s.total_attendance,
      0
    );
    const firstTime = data.summaries.reduce(
      (sum, s) => sum + s.new_attendees,
      0
    );
    const returning = data.summaries.reduce(
      (sum, s) => sum + s.returning_attendees,
      0
    );
    return {
      attendance,
      firstTime,
      returning,
    };
  }, [data]);

  const showAttendance = isWidgetVisibleForRole(
    widgetConfig,
    "attendance",
    userRole
  );
  const showFirstTime = isWidgetVisibleForRole(
    widgetConfig,
    "first_time_visitors",
    userRole
  );
  const showReturning = isWidgetVisibleForRole(
    widgetConfig,
    "returning_visitors",
    userRole
  );
  const showTrends = isWidgetVisibleForRole(
    widgetConfig,
    "attendance_trends",
    userRole
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Church Level Reports
            </h1>
            {isLoading && (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            )}
            {recentUpdateLabel && (
              <Badge
                variant="secondary"
                className="border-emerald-500/30 bg-emerald-500/10 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
              >
                {recentUpdateLabel}
              </Badge>
            )}
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            {lockedLevel && <Lock className="h-3.5 w-3.5 shrink-0" />}
            <span>{scopeLabel}</span>
          </p>
        </div>

        <Button size="sm" variant="outline" asChild>
          <Link href="/church-levels">
            Open Church Levels
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>

      {/* Mobile Report Type Dropdown */}
      <ReportTypeSwitcher currentCategory="gatherings" />

      {/* Period & Level Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="min-w-0 flex-1 sm:w-44 sm:flex-none">
          <Select
            value={String(filters.month)}
            onValueChange={(v) =>
              void applyFilters({
                ...filters,
                month: v === "all" ? "all" : Number(v),
              })
            }
          >
            <SelectTrigger className="h-9 text-sm" aria-label="Month">
              <SelectValue placeholder="Month" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Months</SelectItem>
              {MONTHS.map((m) => (
                <SelectItem key={m.value} value={String(m.value)}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-32">
          <Select
            value={String(filters.year)}
            onValueChange={(v) =>
              void applyFilters({
                ...filters,
                year: v === "all" ? "all" : Number(v),
              })
            }
          >
            <SelectTrigger className="h-9 text-sm" aria-label="Year">
              <SelectValue placeholder="Year" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Years</SelectItem>
              {years.map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-40">
          <Select
            value={filters.level}
            disabled={Boolean(lockedLevel)}
            onValueChange={(v) =>
              void applyFilters({
                ...filters,
                level: v as Level | "all",
              })
            }
          >
            <SelectTrigger className="h-9 text-sm" aria-label="Level">
              <SelectValue placeholder="Level" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Levels</SelectItem>
              {LEVELS.map((lvl) => (
                <SelectItem key={lvl} value={lvl}>
                  {lvl}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <DynamicReportSections
        pageConfig={effectiveLayout.pageConfig}
        userRole={userRole}
        customResults={effectiveLayout.customResults}
        renderSystemWidget={(widget: UnifiedReportWidgetConfig) => {
          const themeClass = getWidgetThemeBorderClass(widget.colorTheme);
          if (widget.systemKey === "attendance") {
            return (
              <Card className={themeClass}>
                <CardContent className="p-4">
                  <p className="text-xs font-medium text-muted-foreground">
                    {widget.title}
                  </p>
                  <p className="mt-1.5 text-3xl font-bold tabular-nums">
                    {totals.attendance.toLocaleString()}
                  </p>
                  {data.summaries.length > 0 && (
                    <div className="mt-3 space-y-1 border-t border-border pt-2">
                      {data.summaries.map((item) => (
                        <div
                          key={item.gathering_id}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="text-muted-foreground">
                            {item.gathering_name}
                          </span>
                          <span className="font-semibold tabular-nums">
                            {item.total_attendance.toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          }

          if (widget.systemKey === "first_time_visitors") {
            return (
              <Card className={themeClass}>
                <CardContent className="p-4">
                  <p className="text-xs font-medium text-muted-foreground">
                    {widget.title}
                  </p>
                  <p className="mt-1.5 text-3xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {totals.firstTime.toLocaleString()}
                  </p>
                </CardContent>
              </Card>
            );
          }

          if (widget.systemKey === "returning_visitors") {
            return (
              <Card className={themeClass}>
                <CardContent className="p-4">
                  <p className="text-xs font-medium text-muted-foreground">
                    {widget.title}
                  </p>
                  <p className="mt-1.5 text-3xl font-bold tabular-nums">
                    {totals.returning.toLocaleString()}
                  </p>
                </CardContent>
              </Card>
            );
          }

          if (widget.systemKey === "attendance_trends") {
            if (data.trends.length === 0) return null;
            return (
              <Card className={themeClass}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold">
                    {widget.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-2">
                  <div className="h-[240px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={data.trends}
                        margin={{ top: 8, right: 12, left: -16, bottom: 8 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip
                          contentStyle={{
                            borderRadius: "0.5rem",
                            fontSize: "12px",
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: "11px" }} />
                        <Line
                          type="monotone"
                          dataKey="attendance"
                          name="Total Attendance"
                          stroke="#2563eb"
                          strokeWidth={2}
                        />
                        <Line
                          type="monotone"
                          dataKey="new_attendees"
                          name="First-Time Attendees"
                          stroke="#10b981"
                          strokeWidth={2}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            );
          }

          return null;
        }}
      />
    </div>
  );
}
