"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  ExternalLink,
  Loader2,
  Lock,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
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
import {
  getWidgetTitle,
  isWidgetVisibleForRole,
  type ReportWidgetConfig,
} from "@/lib/reports/builder-config";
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
  userRole?: UserRole;
}

export function GatheringsReportsWorkspace({
  initialData,
  initialFilters,
  scopeLabel,
  lockedLevel,
  widgetConfig = [],
  userRole = "admin",
}: GatheringsReportsWorkspaceProps) {
  const currentYear = new Date().getFullYear();
  const years = React.useMemo(
    () => [currentYear - 2, currentYear - 1, currentYear, currentYear + 1],
    [currentYear]
  );

  const [data, setData] = React.useState<GatheringReportsData>(initialData);
  const [filters, setFilters] = React.useState<ReportFilters>(initialFilters);
  const [isLoading, setIsLoading] = React.useState(false);

  const applyFilters = React.useCallback(async (next: ReportFilters) => {
    setFilters(next);
    setIsLoading(true);
    const res = await fetchGatheringReportsAction(next);
    setIsLoading(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to load Gathering reports.");
      return;
    }
    setData(res.data);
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
    const totalTracked = data.conversions.reduce(
      (sum, c) => sum + c.total_attendees,
      0
    );
    const convertedToCrossZone = data.conversions.reduce(
      (sum, c) => sum + c.assigned_to_cross_zones,
      0
    );
    const conversionRate =
      totalTracked > 0
        ? Math.round((convertedToCrossZone / totalTracked) * 100)
        : 0;
    return {
      attendance,
      firstTime,
      returning,
      conversionRate,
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
  const showNoCrossZone = isWidgetVisibleForRole(
    widgetConfig,
    "no_cross_zone_yet",
    userRole
  );
  const showConversion = isWidgetVisibleForRole(
    widgetConfig,
    "conversion_to_cross_zone",
    userRole
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Gathering Reports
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
          <Link href="/gatherings">
            Open Gatherings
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

      {/* Section 1: Gathering Growth Summary */}
      {(showAttendance || showFirstTime || showReturning || showConversion) && (
      <section aria-label="Gathering Growth" className="space-y-3">
        <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <TrendingUp className="h-3.5 w-3.5 text-primary" />
          Gathering Growth
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {showAttendance && (
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-muted-foreground">
                {getWidgetTitle(widgetConfig, "attendance", "Attendance")}
              </p>
              <p className="mt-1.5 text-3xl font-bold tabular-nums">
                {totals.attendance.toLocaleString()}
              </p>
            </CardContent>
          </Card>
          )}
          {showFirstTime && (
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-muted-foreground">
                {getWidgetTitle(
                  widgetConfig,
                  "first_time_visitors",
                  "First-Time Attendees"
                )}
              </p>
              <p className="mt-1.5 text-3xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {totals.firstTime.toLocaleString()}
              </p>
            </CardContent>
          </Card>
          )}
          {showReturning && (
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-muted-foreground">
                {getWidgetTitle(
                  widgetConfig,
                  "returning_visitors",
                  "Returning Attendees"
                )}
              </p>
              <p className="mt-1.5 text-3xl font-bold tabular-nums">
                {totals.returning.toLocaleString()}
              </p>
            </CardContent>
          </Card>
          )}
          {showConversion && (
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-muted-foreground">
                {getWidgetTitle(
                  widgetConfig,
                  "conversion_to_cross_zone",
                  "Conversion to Cross Zone"
                )}
              </p>
              <p className="mt-1.5 text-3xl font-bold tabular-nums">
                {totals.conversionRate}%
              </p>
            </CardContent>
          </Card>
          )}
        </div>
      </section>
      )}

      {/* Section 2: Attendance by Gathering */}
      {showAttendance && (
      <section aria-label="Attendance by Gathering" className="space-y-3">
        <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          Attendance by Gathering
        </h2>
        {data.summaries.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              No Gathering attendance recorded for the selected period.
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {data.summaries.map((item) => (
              <Card key={item.gathering_id}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold">
                    {item.gathering_name}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 pt-0">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-muted-foreground">
                      Attendance
                    </span>
                    <span className="text-2xl font-bold tabular-nums">
                      {item.total_attendance.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-border pt-2 text-xs">
                    <span className="text-muted-foreground">
                      First-Time:{" "}
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {item.new_attendees}
                      </span>
                    </span>
                    <span className="text-muted-foreground">
                      Returning:{" "}
                      <span className="font-semibold text-foreground">
                        {item.returning_attendees}
                      </span>
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
      )}

      {/* Section 3: Attendance Trends */}
      {showTrends && data.trends.length > 0 && (
        <section aria-label="Attendance Trends" className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {getWidgetTitle(
              widgetConfig,
              "attendance_trends",
              "Attendance Trends"
            )}
          </h2>
          <Card>
            <CardContent className="pt-4">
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
        </section>
      )}

      {/* Section 4: Conversion to Cross Zone & No Cross Zone Yet */}
      {(showConversion || showNoCrossZone) && (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {showConversion && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Users className="h-4 w-4 text-primary" />
              {getWidgetTitle(
                widgetConfig,
                "conversion_to_cross_zone",
                "Conversion to Cross Zone"
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 pt-0">
            {data.conversions.map((c) => (
              <div
                key={c.gathering_id}
                className="space-y-1.5 rounded-lg border border-border bg-muted/20 p-3"
              >
                <p className="text-xs font-semibold">{c.gathering_name}</p>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <Badge variant="secondary" className="tabular-nums">
                    Attendees: {c.total_attendees}
                  </Badge>
                  <ArrowRight className="h-3 w-3 text-muted-foreground" />
                  <Badge variant="outline" className="tabular-nums">
                    Cross Zones: {c.assigned_to_cross_zones}
                  </Badge>
                  <ArrowRight className="h-3 w-3 text-muted-foreground" />
                  <Badge variant="outline" className="tabular-nums">
                    Persons of Peace: {c.persons_of_peace}
                  </Badge>
                  <ArrowRight className="h-3 w-3 text-muted-foreground" />
                  <Badge variant="outline" className="tabular-nums">
                    Members: {c.members}
                  </Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
        )}

        {showNoCrossZone && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-sm font-semibold">
              <span className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-amber-500" />
                {getWidgetTitle(
                  widgetConfig,
                  "no_cross_zone_yet",
                  "No Cross Zone Yet"
                )}
              </span>
              <Badge variant="secondary" className="tabular-nums">
                {data.no_cross_zone_follow_ups.length}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {data.no_cross_zone_follow_ups.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
                Everyone attending Gatherings is connected to a Cross Zone.
              </p>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {data.no_cross_zone_follow_ups.map((person) => (
                  <div
                    key={person.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {person.full_name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {person.level} &bull; Attendance:{" "}
                        <span className="font-semibold text-foreground">
                          {person.attendance_count}
                        </span>
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className="shrink-0 border-amber-500/40 text-[11px] text-amber-600 dark:text-amber-400"
                    >
                      Needs Follow-Up
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        )}
      </div>
      )}
    </div>
  );
}
