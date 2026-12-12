"use client";

import * as React from "react";
import Link from "next/link";
import {
  Building2,
  Church,
  ExternalLink,
  Loader2,
  Sparkles,
  Star,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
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
import {
  DynamicReportSections,
  getWidgetThemeBorderClass,
} from "@/components/reports/dynamic-report-sections";
import { ReportTypeSwitcher } from "@/components/reports/report-type-switcher";
import type { BuilderWidgetResult } from "@/lib/reports/custom-builder-types";
import {
  getDefaultPageConfig,
  type ReportPageConfig,
  type UnifiedReportWidgetConfig,
} from "@/lib/reports/report-registry";
import type { UserRole } from "@/types/auth";
import { fetchAttendanceReportsAction } from "@/app/(dashboard)/attendance/actions";
import { useRealtimeTableSync } from "@/hooks/use-realtime-sync";
import { idbGetCache, idbSetCache } from "@/lib/offline/idb";
import {
  recordCacheAccess,
  recordReportDiagnostics,
  trackClientQuery,
} from "@/lib/perf/logger";
import type { AttendanceReportData } from "@/types/attendance";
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

interface AttendanceReportsWorkspaceProps {
  initialData: AttendanceReportData;
  initialFilters: Pick<ReportFilters, "month" | "year">;
  scopeLabel: string;
  userRole?: UserRole;
  reportLayout?: {
    pageConfig: ReportPageConfig;
    customResults: Record<string, BuilderWidgetResult>;
  };
}

export function AttendanceReportsWorkspace({
  initialData,
  initialFilters,
  scopeLabel,
  userRole = "admin",
  reportLayout,
}: AttendanceReportsWorkspaceProps) {
  const effectiveLayout = reportLayout ?? {
    pageConfig: getDefaultPageConfig("attendance"),
    customResults: {},
  };
  const currentYear = new Date().getFullYear();
  const years = React.useMemo(
    () => [currentYear - 2, currentYear - 1, currentYear, currentYear + 1],
    [currentYear]
  );

  const [data, setData] = React.useState<AttendanceReportData>(initialData);
  const [filters, setFilters] = React.useState(initialFilters);
  const [isLoading, setIsLoading] = React.useState(false);

  React.useEffect(() => {
    const key = `reports:attendance:${initialFilters.year}:${initialFilters.month}`;
    void idbSetCache(key, initialData);
    recordReportDiagnostics({
      name: "Attendance Reports",
      queryCount: 3,
      queryDurationMs: 0,
      totalRowsProcessed: initialData.totalCheckIns,
      cacheHitStatus: "ssr",
    });
  }, [initialData, initialFilters.month, initialFilters.year]);

  const applyFilters = React.useCallback(
    async (next: Pick<ReportFilters, "month" | "year">) => {
      setFilters(next);
      const start = performance.now();
      const cacheKey = `reports:attendance:${next.year}:${next.month}`;
      const cached = await idbGetCache<AttendanceReportData>(cacheKey);
      if (cached?.data) {
        recordCacheAccess(true, "reports:attendance");
        setData(cached.data);
        setIsLoading(false);
      } else {
        recordCacheAccess(false, "reports:attendance");
        setIsLoading(true);
      }

      const res = await trackClientQuery(
        "reports:attendance",
        () => fetchAttendanceReportsAction(next),
        { supabaseCalls: 3 }
      );
      setIsLoading(false);
      if (!res.success || !res.data) {
        if (!cached?.data) {
          toast.error(res.error ?? "Failed to load attendance reports.");
        }
        return;
      }
      setData(res.data);
      void idbSetCache(cacheKey, res.data);
      recordReportDiagnostics({
        name: "Attendance Reports",
        queryCount: 3,
        queryDurationMs: performance.now() - start,
        totalRowsProcessed: res.data.totalCheckIns,
        cacheHitStatus: cached?.data ? "hit" : "miss",
      });
    },
    []
  );

  const refreshQuietly = React.useCallback(async () => {
    const res = await fetchAttendanceReportsAction(filters);
    if (res.success && res.data) {
      setData(res.data);
    }
  }, [filters]);

  const { recentUpdateLabel } = useRealtimeTableSync({
    channelName: "reports-attendance-realtime",
    tables: ["attendance_records", "attendance_events"],
    onSync: refreshQuietly,
    statusMessage: "Reports Updated",
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Attendance Reports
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
          <p className="mt-1 text-sm text-muted-foreground">{scopeLabel}</p>
        </div>

        <Button size="sm" variant="outline" asChild>
          <Link href="/attendance">
            Open Attendance
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>

      {/* Mobile Report Type Dropdown */}
      <ReportTypeSwitcher currentCategory="attendance" />

      {/* Period Filters */}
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

        <Badge variant="outline" className="h-9 px-3 text-xs tabular-nums">
          Total Check-Ins: {data.totalCheckIns.toLocaleString()}
        </Badge>
      </div>

      <DynamicReportSections
        pageConfig={effectiveLayout.pageConfig}
        userRole={userRole}
        customResults={effectiveLayout.customResults}
        renderSystemWidget={(widget: UnifiedReportWidgetConfig) => {
          const themeClass = getWidgetThemeBorderClass(widget.colorTheme);
          if (widget.systemKey === "sunday_service_trends") {
            return (
              <Card className={themeClass}>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                    <Church className="h-4 w-4 text-primary" />
                    {widget.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-2">
                  {data.sundayTrends.length === 0 ? (
                    <p className="py-8 text-center text-xs text-muted-foreground">
                      No Sunday Service check-ins recorded for this period.
                    </p>
                  ) : (
                    <div className="h-[220px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                          data={data.sundayTrends}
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
                          <Line
                            type="monotone"
                            dataKey="count"
                            name="Sunday Attendance"
                            stroke="#2563eb"
                            strokeWidth={2.5}
                            dot={{ r: 3 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          }

          if (widget.systemKey === "gathering_attendance") {
            return (
              <Card className={themeClass}>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                    <Sparkles className="h-4 w-4 text-primary" />
                    {widget.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 pt-0">
                  {data.gatheringTotals.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      No Gathering attendance recorded for this period.
                    </p>
                  ) : (
                    data.gatheringTotals.map((g) => (
                      <div
                        key={g.title}
                        className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2.5"
                      >
                        <div>
                          <p className="text-sm font-medium">
                            {g.level ?? g.title}
                          </p>
                          {g.gathering_type && (
                            <p className="text-[11px] text-muted-foreground">
                              {g.gathering_type}
                            </p>
                          )}
                        </div>
                        <span className="text-base font-bold tabular-nums">
                          {g.count.toLocaleString()}
                        </span>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            );
          }

          if (widget.systemKey === "special_event_attendance") {
            return (
              <Card className={themeClass}>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                    <Star className="h-4 w-4 text-primary" />
                    {widget.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 pt-0">
                  {data.specialEventTotals.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      No Special Event attendance recorded for this period.
                    </p>
                  ) : (
                    data.specialEventTotals.map((ev) => (
                      <div
                        key={`${ev.title}-${ev.event_date}`}
                        className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2.5"
                      >
                        <div>
                          <p className="text-sm font-medium">{ev.title}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {ev.event_date}
                          </p>
                        </div>
                        <span className="text-base font-bold tabular-nums">
                          {ev.count.toLocaleString()}
                        </span>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            );
          }

          if (widget.systemKey === "attendance_by_level") {
            return (
              <Card className={themeClass}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold">
                    {widget.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-2">
                  <div className="h-[220px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.byLevel}
                        margin={{ top: 8, right: 12, left: -16, bottom: 20 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                        <XAxis
                          dataKey="level"
                          tick={{ fontSize: 10 }}
                          interval={0}
                        />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip
                          contentStyle={{
                            borderRadius: "0.5rem",
                            fontSize: "12px",
                          }}
                        />
                        <Bar
                          dataKey="count"
                          name="Present"
                          fill="#2563eb"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            );
          }

          if (widget.systemKey === "attendance_by_church") {
            return (
              <Card className={themeClass}>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                    <Building2 className="h-4 w-4 text-primary" />
                    {widget.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 pt-2">
                  {data.byChurch.length === 0 ? (
                    <p className="py-10 text-center text-xs text-muted-foreground">
                      No church-linked check-ins recorded for this period.
                    </p>
                  ) : (
                    data.byChurch.map((c) => (
                      <div
                        key={c.church}
                        className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2.5"
                      >
                        <span className="text-sm font-medium">{c.church}</span>
                        <span className="text-base font-bold tabular-nums">
                          {c.count.toLocaleString()}
                        </span>
                      </div>
                    ))
                  )}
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
