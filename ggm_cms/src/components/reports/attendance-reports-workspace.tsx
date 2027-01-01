"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  Church,
  ExternalLink,
  Eye,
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
import { ReportTypeSwitcher } from "@/components/reports/report-type-switcher";
import { StartTourButton } from "@/components/tutorials/start-tour-button";
import { emitTutorialAction } from "@/lib/tutorials/tutorial-registry";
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
import { fetchAttendanceReportsAction } from "@/app/(dashboard)/attendance/actions";
import { useRealtimeTableSync } from "@/hooks/use-realtime-sync";
import { idbGetCache, idbSetCache } from "@/lib/offline/idb";
import {
  recordCacheAccess,
  recordReportDiagnostics,
  trackClientQuery,
} from "@/lib/perf/logger";
import {
  AttendanceEventDetailsDialog,
  formatReportDate,
  LevelAttendeesDialog,
  SpecialEventsDirectoryDialog,
  type AttendanceDetailsEventTarget,
} from "@/components/reports/attendance-report-modals";
import {
  ATTENDANCE_GATHERING_LEVELS,
  type AttendanceLevelBucket,
  type AttendanceReportData,
} from "@/types/attendance";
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
  const [showAllFinished, setShowAllFinished] = React.useState(false);
  const [selectedEvent, setSelectedEvent] =
    React.useState<AttendanceDetailsEventTarget | null>(null);
  const [selectedLevel, setSelectedLevel] =
    React.useState<AttendanceLevelBucket | null>(null);
  const [isSpecialDirectoryOpen, setIsSpecialDirectoryOpen] =
    React.useState(false);

  React.useEffect(() => {
    const key = `reports:attendance:${initialFilters.year}:${initialFilters.month}`;
    void idbSetCache(key, initialData);
    recordReportDiagnostics({
      name: "Attendance Reports",
      queryCount: 3,
      queryDurationMs: null,
      totalRowsProcessed: initialData.totalCheckIns,
      cacheHitStatus: "ssr",
    });
  }, [initialData, initialFilters.month, initialFilters.year]);

  const applyFilters = React.useCallback(
    async (next: Pick<ReportFilters, "month" | "year">) => {
      emitTutorialAction("rep:apply_filters");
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

        <div className="flex items-center gap-2">
          <StartTourButton tourId="reports" />
          <Button size="sm" variant="outline" asChild>
            <Link href="/attendance">
              Open Attendance
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </div>

      {/* Mobile Report Type Dropdown */}
      <ReportTypeSwitcher currentCategory="attendance" />

      {/* Period Filters */}
      <div
        data-tour="rep-filters"
        className="flex flex-wrap items-center gap-2.5"
      >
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
          if (widget.systemKey === "finished_attendance") {
            const finished = data.finishedEvents ?? [];
            const visibleFinished = showAllFinished
              ? finished
              : finished.slice(0, 6);
            return (
              <Card className={themeClass}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                    <CheckCircle2 className="h-4 w-4 text-primary" />
                    {widget.title}
                  </CardTitle>
                  {finished.length > 6 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      onClick={() => setShowAllFinished((prev) => !prev)}
                    >
                      {showAllFinished
                        ? "Show Latest"
                        : `Show All (${finished.length})`}
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="pt-0">
                  {finished.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      No finished attendance events recorded for this period.
                    </p>
                  ) : (
                    <div className="divide-y divide-border rounded-lg border border-border">
                      {visibleFinished.map((ev, idx) => (
                        <div
                          key={ev.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">
                              {ev.title}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {formatReportDate(ev.event_date)}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-sm font-bold tabular-nums">
                              {ev.count.toLocaleString()}
                            </span>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              data-tour={idx === 0 ? "rep-view-event" : undefined}
                              className="h-7 px-2.5 text-xs"
                              onClick={() => {
                                emitTutorialAction("rep:view_names");
                                setSelectedEvent(ev);
                              }}
                            >
                              <Eye className="mr-1 h-3.5 w-3.5" />
                              View
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          }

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
            const groups = data.gatheringGroups ?? [];
            return (
              <Card className={themeClass}>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                    <Sparkles className="h-4 w-4 text-primary" />
                    {widget.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 pt-0">
                  {groups.length === 0 && data.gatheringTotals.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      No Gathering attendance recorded for this period.
                    </p>
                  ) : groups.length > 0 ? (
                    groups.map((g) => (
                      <div
                        key={`${g.level}::${g.gathering_type ?? ""}`}
                        className="rounded-lg border border-border bg-muted/20 p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold">{g.level}</p>
                            {g.gathering_type && (
                              <p className="text-xs text-muted-foreground">
                                {g.gathering_type}
                              </p>
                            )}
                          </div>
                          <Badge variant="secondary" className="tabular-nums">
                            {g.totalCount.toLocaleString()}
                          </Badge>
                        </div>
                        <div className="mt-2.5 divide-y divide-border/60 rounded-md border border-border/60 bg-background">
                          {g.dates.map((d) => (
                            <button
                              key={d.eventId}
                              type="button"
                              onClick={() =>
                                setSelectedEvent({
                                  id: d.eventId,
                                  title: d.title,
                                  event_type: "gathering",
                                  event_date: d.event_date,
                                  level: g.level,
                                  gathering_type: g.gathering_type,
                                  count: d.count,
                                })
                              }
                              className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-muted/50"
                            >
                              <span className="text-muted-foreground">
                                {d.label}
                              </span>
                              <span className="font-semibold tabular-nums">
                                {d.count.toLocaleString()}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))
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
            const latestSpecialEvents = data.specialEventTotals.slice(0, 4);
            const displayTitle =
              widget.title === "Special Event Attendance"
                ? "Recent Special Events"
                : widget.title;
            return (
              <Card className={themeClass}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                    <Star className="h-4 w-4 text-primary" />
                    {displayTitle}
                  </CardTitle>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2.5 text-xs"
                    onClick={() => {
                      emitTutorialAction("rep:drill_down");
                      setIsSpecialDirectoryOpen(true);
                    }}
                  >
                    View All
                  </Button>
                </CardHeader>
                <CardContent className="space-y-2 pt-0">
                  {latestSpecialEvents.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      No Special Event attendance recorded for this period.
                    </p>
                  ) : (
                    latestSpecialEvents.map((ev) => (
                      <div
                        key={ev.id || `${ev.title}-${ev.event_date}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">
                            {ev.title}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatReportDate(ev.event_date)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className="text-base font-bold tabular-nums">
                            {ev.count.toLocaleString()}
                          </span>
                          {ev.id && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs"
                              onClick={() =>
                                setSelectedEvent({
                                  id: ev.id,
                                  title: ev.title,
                                  event_type: "special_event",
                                  event_date: ev.event_date,
                                  special_event_type: ev.special_event_type,
                                  event_scope: ev.event_scope,
                                  event_owner: ev.event_owner,
                                  status: ev.status,
                                  count: ev.count,
                                })
                              }
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            );
          }

          if (widget.systemKey === "attendance_by_level") {
            return (
              <Card data-tour="rep-level-chart" className={themeClass}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-semibold">
                    {widget.title}
                  </CardTitle>
                  <span className="text-[11px] text-muted-foreground">
                    Click a bar to view attendees
                  </span>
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
                          className="cursor-pointer"
                          onClick={(barData) => {
                            const lvl = (
                              barData as unknown as {
                                level?: string;
                                payload?: { level?: string };
                              }
                            )?.level ??
                              (
                                barData as unknown as {
                                  payload?: { level?: string };
                                }
                              )?.payload?.level;
                            if (
                              lvl &&
                              (
                                ATTENDANCE_GATHERING_LEVELS as readonly string[]
                              ).includes(lvl)
                            ) {
                              setSelectedLevel(lvl as AttendanceLevelBucket);
                              emitTutorialAction("rep:drill_down");
                            }
                          }}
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

      <AttendanceEventDetailsDialog
        key={`event-${selectedEvent?.id ?? "closed"}`}
        event={selectedEvent}
        open={Boolean(selectedEvent)}
        onOpenChange={(open) => {
          if (!open) setSelectedEvent(null);
        }}
      />

      <LevelAttendeesDialog
        key={`level-${selectedLevel ?? "closed"}`}
        level={selectedLevel}
        filters={filters}
        open={Boolean(selectedLevel)}
        onOpenChange={(open) => {
          if (!open) setSelectedLevel(null);
        }}
        onSelectEvent={(ev) => {
          setSelectedLevel(null);
          setSelectedEvent(ev);
        }}
      />

      <SpecialEventsDirectoryDialog
        key={`dir-${isSpecialDirectoryOpen ? "open" : "closed"}`}
        open={isSpecialDirectoryOpen}
        onOpenChange={setIsSpecialDirectoryOpen}
        onViewEvent={(ev) => {
          setIsSpecialDirectoryOpen(false);
          setSelectedEvent(ev);
        }}
      />
    </div>
  );
}
