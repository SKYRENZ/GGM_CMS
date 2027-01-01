"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Loader2,
  Lock,
  Printer,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  printReportRows,
  type DrilldownConfig,
} from "@/components/reports/report-drilldown-dialog";
import { FollowUpSection } from "@/components/reports/follow-up-section";
import { ReportTypeSwitcher } from "@/components/reports/report-type-switcher";
import { cn } from "@/lib/utils";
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
import type { UserRole } from "@/types/auth";
import {
  fetchFollowUpReportAction,
  fetchReportDrilldownAction,
  fetchReportsChartsAction,
  fetchReportsSummaryAction,
} from "@/app/(dashboard)/reports/actions";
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
import { exportReportToCsv, exportReportToExcel } from "@/lib/reports/export";
import {
  ACTION_STEPS,
  CROSS_ZONES,
  LEVELS,
  type ActionStep,
  type CrossZone,
  type Level,
  type SatelliteChurchWithZones,
} from "@/types/people";
import type {
  FollowUpReportData,
  ReportFilters,
  ReportPersonRow,
  ReportStatusFilter,
  ReportsChartsStageData,
  ReportsSummaryStageData,
} from "@/types/reports";

const ReportsCharts = dynamic(
  () =>
    import("@/components/reports/reports-charts").then((m) => m.ReportsCharts),
  {
    ssr: false,
    loading: () => (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Skeleton className="hidden h-[280px] w-full md:block" />
        <Skeleton className="h-[250px] w-full" />
        <Skeleton className="h-[250px] w-full lg:col-span-2" />
      </div>
    ),
  }
);

const ReportDrilldownDialog = dynamic(
  () =>
    import("@/components/reports/report-drilldown-dialog").then(
      (m) => m.ReportDrilldownDialog
    ),
  { ssr: false }
);

const CrossZoneMatrixTab = dynamic(
  () =>
    import("@/components/reports/cross-zone-matrix-tab").then(
      (m) => m.CrossZoneMatrixTab
    ),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[320px] w-full rounded-xl" />,
  }
);

const PeopleExplorerTab = dynamic(
  () =>
    import("@/components/reports/people-explorer-tab").then(
      (m) => m.PeopleExplorerTab
    ),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[420px] w-full rounded-xl" />,
  }
);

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

interface ReportsWorkspaceProps {
  initialSummary: ReportsSummaryStageData;
  initialCharts: ReportsChartsStageData;
  initialFilters: ReportFilters;
  churches: SatelliteChurchWithZones[];
  initialFollowUp: FollowUpReportData;
  widgetConfig?: ReportWidgetConfig[];
  reportLayout?: {
    pageConfig: ReportPageConfig;
    customResults: Record<string, BuilderWidgetResult>;
  };
  userRole?: UserRole;
}

function getDefaultDateValue(row: ReportPersonRow): string | null {
  return (
    row.accepted_christ_date ??
    row.salvation_shared_date ??
    row.regular_attendee_date ??
    row.action_date ??
    row.created_at
  );
}

const DEFAULT_WIDGET_CONFIG: ReportWidgetConfig[] = [];

export function ReportsWorkspace({
  initialSummary,
  initialCharts,
  initialFilters,
  churches,
  initialFollowUp,
  widgetConfig = DEFAULT_WIDGET_CONFIG,
  reportLayout,
  userRole = "admin",
}: ReportsWorkspaceProps) {
  const effectiveLayout = reportLayout ?? {
    pageConfig: getDefaultPageConfig("cross-zones"),
    customResults: {},
  };
  const currentYear = new Date().getFullYear();
  const years = React.useMemo(
    () => [currentYear - 2, currentYear - 1, currentYear, currentYear + 1],
    [currentYear]
  );

  const [data, setData] = React.useState<ReportsSummaryStageData>(initialSummary);
  const [charts, setCharts] = React.useState<ReportsChartsStageData | null>(
    initialCharts
  );
  const [followUp, setFollowUp] = React.useState<FollowUpReportData | null>(
    initialFollowUp
  );
  const [isChartsLoading, setIsChartsLoading] = React.useState(false);
  const [isFollowUpLoading, setIsFollowUpLoading] = React.useState(false);
  const [filters, setFilters] = React.useState<ReportFilters>(initialFilters);
  const [isLoading, setIsLoading] = React.useState(false);

  // Header More Actions dropdown & on-demand export state
  const [isActionsOpen, setIsActionsOpen] = React.useState(false);
  const [isExporting, setIsExporting] = React.useState(false);

  // Filter Panel (Desktop) & Bottom Sheet (Mobile)
  const [isFilterOpen, setIsFilterOpen] = React.useState(false);
  const [draftFilters, setDraftFilters] =
    React.useState<ReportFilters>(initialFilters);

  // Progressive Drill-down state (Stage 3: loaded on demand when a card/row is clicked)
  const [activeTab, setActiveTab] = React.useState<"summary" | "matrix" | "explorer">("summary");
  const [drilldown, setDrilldown] = React.useState<DrilldownConfig | null>(null);
  const [drilldownRows, setDrilldownRows] = React.useState<ReportPersonRow[]>(
    []
  );
  const [isDrilldownLoading, setIsDrilldownLoading] = React.useState(false);

  const lockedChurchId = data.appliedScope.lockedChurchId ?? null;
  const lockedCrossZone = data.appliedScope.lockedCrossZone;
  const lockedLevel = data.appliedScope.lockedLevel;
  const scopeLabel = data.appliedScope.scopeLabel;

  React.useEffect(() => {
    const cacheKey = `reports:main:${JSON.stringify(initialFilters)}`;
    void idbSetCache(cacheKey, {
      summary: initialSummary,
      charts: initialCharts,
      followUp: initialFollowUp,
    });
    recordReportDiagnostics({
      name: "Reports: Summary",
      queryCount: 1,
      queryDurationMs: null,
      totalRowsProcessed: initialSummary.summary.total_people,
      cacheHitStatus: "ssr",
    });
    recordReportDiagnostics({
      name: "Reports: Totals",
      queryCount: 2,
      queryDurationMs: null,
      totalRowsProcessed: initialSummary.summary.total_people,
      cacheHitStatus: "ssr",
    });
  }, [initialCharts, initialFilters, initialFollowUp, initialSummary]);

  const applyFilters = React.useCallback(async (next: ReportFilters) => {
    setFilters(next);
    const cacheKey = `reports:main:${JSON.stringify(next)}`;
    const cached = await idbGetCache<{
      summary: ReportsSummaryStageData;
      charts: ReportsChartsStageData | null;
      followUp: FollowUpReportData | null;
    }>(cacheKey);

    if (cached?.data) {
      recordCacheAccess(true, "reports:cross-zones");
      setData(cached.data.summary);
      if (cached.data.charts) setCharts(cached.data.charts);
      if (cached.data.followUp) setFollowUp(cached.data.followUp);
      setIsLoading(false);
      setIsChartsLoading(false);
      setIsFollowUpLoading(false);
    } else {
      recordCacheAccess(false, "reports:cross-zones");
      setIsLoading(true);
      setIsChartsLoading(true);
      setIsFollowUpLoading(true);
    }

    let latestSummary = cached?.data?.summary;
    let latestCharts = cached?.data?.charts ?? null;
    let latestFollowUp = cached?.data?.followUp ?? null;

    // Stage 1 Summary, Follow-Up, and Stage 2 Charts/Totals in parallel
    const summaryStart = performance.now();
    const summaryPromise = trackClientQuery(
      "reports:crossZonesSummary",
      () => fetchReportsSummaryAction(next),
      { supabaseCalls: 1 }
    ).then((res) => {
      setIsLoading(false);
      if (!res.success || !res.data) {
        if (!cached?.data) {
          toast.error(res.error ?? "Failed to load report summary.");
        }
        return;
      }
      latestSummary = res.data;
      setData(res.data);
      recordReportDiagnostics({
        name: "Reports: Summary",
        queryCount: 1,
        queryDurationMs: performance.now() - summaryStart,
        totalRowsProcessed: res.data.summary.total_people,
        cacheHitStatus: cached?.data ? "hit" : "miss",
      });
    });

    const totalsStart = performance.now();
    const followUpPromise = trackClientQuery(
      "reports:crossZonesFollowUp",
      () => fetchFollowUpReportAction(next),
      { supabaseCalls: 4 }
    ).then((res) => {
      setIsFollowUpLoading(false);
      if (res.success && res.data) {
        latestFollowUp = res.data;
        setFollowUp(res.data);
      }
    });

    const chartsPromise = trackClientQuery(
      "reports:crossZonesCharts",
      () => fetchReportsChartsAction(next),
      { supabaseCalls: 2 }
    ).then((res) => {
      setIsChartsLoading(false);
      if (res.success && res.data) {
        latestCharts = res.data;
        setCharts(res.data);
      }
    });

    await Promise.all([summaryPromise, followUpPromise, chartsPromise]);
    if (latestSummary) {
      void idbSetCache(cacheKey, {
        summary: latestSummary,
        charts: latestCharts,
        followUp: latestFollowUp,
      });
      recordReportDiagnostics({
        name: "Reports: Totals",
        queryCount: 6,
        queryDurationMs: performance.now() - totalsStart,
        totalRowsProcessed: latestSummary.summary.total_people,
        cacheHitStatus: cached?.data ? "hit" : "miss",
      });
    }
  }, []);

  const refreshQuietly = React.useCallback(async () => {
    const [sumRes, followRes, chartRes] = await Promise.all([
      fetchReportsSummaryAction(filters),
      fetchFollowUpReportAction(filters),
      fetchReportsChartsAction(filters),
    ]);
    if (sumRes.success && sumRes.data) setData(sumRes.data);
    if (followRes.success && followRes.data) setFollowUp(followRes.data);
    if (chartRes.success && chartRes.data) setCharts(chartRes.data);
  }, [filters]);

  const { recentUpdateLabel } = useRealtimeTableSync({
    channelName: "reports-cross-zones-realtime",
    tables: [
      "people",
      "person_action_steps",
      "cross_zone_monthly_summaries",
      "cross_zones",
      "satellite_churches",
      "profiles",
    ],
    onSync: refreshQuietly,
    statusMessage: "Reports Updated",
  });

  const openDrilldown = async (
    config: DrilldownConfig,
    overrideFilters?: Partial<ReportFilters>
  ) => {
    setDrilldown(config);
    setDrilldownRows([]);
    setIsDrilldownLoading(true);

    const effectiveFilters = overrideFilters
      ? { ...filters, ...overrideFilters }
      : filters;

    const res = await fetchReportDrilldownAction(
      effectiveFilters,
      config.metricKey
    );
    setIsDrilldownLoading(false);

    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to load matching records.");
      return;
    }
    setDrilldownRows(res.data);
  };

  const filterSummary = React.useMemo(() => {
    const parts: string[] = [];
    if (filters.month !== "all") {
      const m = MONTHS.find((item) => item.value === filters.month)?.label;
      if (m) parts.push(m);
    }
    if (filters.year !== "all") parts.push(String(filters.year));
    if (
      filters.satellite_church_id &&
      filters.satellite_church_id !== "all"
    ) {
      const cName = churches.find(
        (c) => c.id === filters.satellite_church_id
      )?.name;
      if (cName) parts.push(cName);
    }
    parts.push(
      filters.cross_zone === "all" ? "All Cross Zones" : filters.cross_zone
    );
    parts.push(filters.level === "all" ? "All Levels" : filters.level);
    if (filters.status !== "all") parts.push(filters.status);
    if (filters.action_step !== "all") parts.push(filters.action_step);
    return parts.join(" • ");
  }, [filters, churches]);

  const handleBulkAction = React.useCallback(
    async (mode: "csv" | "excel" | "print") => {
      setIsActionsOpen(false);
      setIsExporting(true);
      const res = await fetchReportDrilldownAction(filters, "total_people");
      setIsExporting(false);

      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to export report records.");
        return;
      }

      if (mode === "csv") {
        exportReportToCsv(res.data, "ggm-ministry-report");
      } else if (mode === "excel") {
        await exportReportToExcel(
          res.data,
          "ggm-ministry-report",
          "Ministry Report"
        );
      } else {
        printReportRows(
          "Ministry Report",
          filterSummary,
          res.data,
          "Date",
          getDefaultDateValue
        );
      }
    },
    [filters, filterSummary]
  );

  const activeSecondaryFilterCount = React.useMemo(() => {
    let count = 0;
    if (
      !lockedCrossZone &&
      !lockedChurchId &&
      filters.satellite_church_id &&
      filters.satellite_church_id !== "all"
    ) {
      count += 1;
    }
    if (!lockedCrossZone && filters.cross_zone !== "all") count += 1;
    if (!lockedLevel && filters.level !== "all") count += 1;
    if (filters.status !== "all") count += 1;
    if (filters.action_step !== "all") count += 1;
    return count;
  }, [filters, lockedChurchId, lockedCrossZone, lockedLevel]);

  const draftZoneOptions = React.useMemo(() => {
    const selectedChurchId = draftFilters.satellite_church_id;
    if (selectedChurchId && selectedChurchId !== "all") {
      return (
        churches
          .find((c) => c.id === selectedChurchId)
          ?.cross_zones.map((z) => z.name) ?? []
      );
    }
    const fromChurches = churches.flatMap((c) =>
      c.cross_zones.map((z) => z.name)
    );
    return fromChurches.length > 0 ? fromChurches : [...CROSS_ZONES];
  }, [churches, draftFilters.satellite_church_id]);

  const primaryActivitySteps: ActionStep[] = [
    "Kidstory",
    "Nuggets of Truth",
    "Share the Gospel",
    "Seed Group",
  ];
  const secondaryActivitySteps = ACTION_STEPS.filter(
    (s) => !primaryActivitySteps.includes(s)
  );

  const spiritualProgressCards = React.useMemo<
    Array<{
      key: string;
      label: string;
      value: number;
      dateLabel: string;
      getDateValue: (r: ReportPersonRow) => string | null;
    }>
  >(
    () => [
      {
        key: "regular_attendees",
        label: "Regular Attendees",
        value: data?.summary?.regular_attendees ?? 0,
        dateLabel: "Regular Since",
        getDateValue: (r) => r.regular_attendee_date,
      },
      {
        key: "salvation_shared",
        label: "Gospel Shared",
        value: data?.summary?.salvation_shared ?? 0,
        dateLabel: "Date Gospel Shared",
        getDateValue: (r) => r.salvation_shared_date,
      },
      {
        key: "accepted_christ",
        label: "Accepted Christ",
        value: data?.summary?.accepted_christ ?? 0,
        dateLabel: "Date Accepted Christ",
        getDateValue: (r) => r.accepted_christ_date,
      },
      {
        key: "members",
        label: "New Members",
        value: data?.summary?.members ?? 0,
        dateLabel: "Date Joined",
        getDateValue: (r) => r.created_at,
      },
    ],
    [data.summary]
  );

  const overallTotalCards = React.useMemo<
    Array<{
      key: string;
      label: string;
      value: number;
      dateLabel: string;
      getDateValue: (r: ReportPersonRow) => string | null;
    }>
  >(
    () => [
      {
        key: "total_people",
        label: "Total People",
        value: data?.summary?.total_people ?? 0,
        dateLabel: "Date",
        getDateValue: getDefaultDateValue,
      },
      {
        key: "communities",
        label: "Communities",
        value: data?.summary?.communities ?? 0,
        dateLabel: "Date Added",
        getDateValue: (r) => r.created_at,
      },
      {
        key: "persons_of_peace",
        label: "Persons of Peace",
        value: data?.summary?.persons_of_peace ?? 0,
        dateLabel: "Date Added",
        getDateValue: (r) => r.created_at,
      },
      {
        key: "members",
        label: "Members",
        value: data?.summary?.members ?? 0,
        dateLabel: "Date Joined",
        getDateValue: (r) => r.created_at,
      },
    ],
    [data.summary]
  );

  const churchByZone = React.useMemo(() => {
    const map: Record<string, string> = {};
    for (const church of churches) {
      for (const zone of church.cross_zones) {
        map[zone.name] = church.name;
      }
    }
    return map;
  }, [churches]);

  const periodHeading = React.useMemo(() => {
    if (filters.month !== "all" && filters.year !== "all") {
      const m = MONTHS.find((mo) => mo.value === filters.month)?.label;
      return m ? `${m} ${filters.year} Activity` : "Selected Period Activity";
    }
    if (filters.year !== "all") return `${filters.year} Activity`;
    return "All-Time Activity";
  }, [filters.month, filters.year]);

  const stepWidgetIdMap: Record<string, string> = {
    Kidstory: "kidstory",
    "Nuggets of Truth": "nuggets_of_truth",
    "Share the Gospel": "share_the_gospel",
    "Seed Group": "seed_group",
    Visitation: "visitation",
    Discipleship: "discipleship",
    "Special Events": "special_events",
  };

  const visiblePrimarySteps = primaryActivitySteps.filter((step) => {
    const wid = stepWidgetIdMap[step];
    return wid ? isWidgetVisibleForRole(widgetConfig, wid, userRole) : true;
  });

  const visibleSecondarySteps = secondaryActivitySteps.filter((step) => {
    const wid = stepWidgetIdMap[step];
    return wid ? isWidgetVisibleForRole(widgetConfig, wid, userRole) : true;
  });

  const showMonthlySummary = isWidgetVisibleForRole(
    widgetConfig,
    "monthly_summary_submission",
    userRole
  );
  const showMissingZones = isWidgetVisibleForRole(
    widgetConfig,
    "cross_zones_missing_summary",
    userRole
  );
  const showSpiritualProgress = isWidgetVisibleForRole(
    widgetConfig,
    "spiritual_progress",
    userRole
  );
  const showTopPerformingZones = isWidgetVisibleForRole(
    widgetConfig,
    "top_performing_zones",
    userRole
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Clean Header: Title + Current Scope + [More Actions] */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Cross Zone Reports
            </h1>
            {(isLoading || isExporting) && (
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
            {(lockedChurchId || lockedCrossZone || lockedLevel) && (
              <Lock className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{scopeLabel}</span>
          </p>
        </div>

        {/* More Actions Dropdown */}
        <div className="relative">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={isExporting}
            onClick={() => setIsActionsOpen((prev) => !prev)}
          >
            More Actions
            <ChevronDown className="h-3.5 w-3.5" />
          </Button>

          {isActionsOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setIsActionsOpen(false)}
              />
              <div className="absolute right-0 top-10 z-40 w-44 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg">
                <button
                  type="button"
                  onClick={() => handleBulkAction("csv")}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-accent cursor-pointer"
                >
                  <Download className="h-4 w-4 text-muted-foreground" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkAction("excel")}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-accent cursor-pointer"
                >
                  <FileSpreadsheet className="h-4 w-4 text-muted-foreground" />
                  <span>Export Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkAction("print")}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-accent cursor-pointer"
                >
                  <Printer className="h-4 w-4 text-muted-foreground" />
                  <span>Print Report</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Mobile Report Type Dropdown */}
      <ReportTypeSwitcher currentCategory="cross-zones" />

      {/* Filter Bar: Desktop (Month, Year, Filter Button) | Mobile (Month, Filter Button) */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="min-w-0 flex-1 sm:w-44 sm:flex-none">
          <Select
            value={String(filters.month)}
            onValueChange={(v) =>
              applyFilters({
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

        <div className="hidden w-32 sm:block">
          <Select
            value={String(filters.year)}
            onValueChange={(v) =>
              applyFilters({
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

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 gap-2"
          onClick={() => {
            setDraftFilters(filters);
            setIsFilterOpen(true);
          }}
        >
          <SlidersHorizontal className="h-4 w-4" />
          Filter
          {activeSecondaryFilterCount > 0 && (
            <Badge className="h-5 min-w-5 px-1.5 text-[11px]">
              {activeSecondaryFilterCount}
            </Badge>
          )}
        </Button>
      </div>

      {/* Report View Tabs: Summary | Cross Zone Matrix | People Explorer */}
      <div
        className="flex items-center gap-2 overflow-x-auto border-b border-border pb-2"
        role="tablist"
        aria-label="Cross Zone Report Views"
      >
        {(
          [
            { id: "summary", label: "Summary" },
            { id: "matrix", label: "Cross Zone Matrix" },
            { id: "explorer", label: "People Explorer" },
          ] as const
        ).map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "inline-flex shrink-0 cursor-pointer items-center rounded-lg px-3.5 py-2 text-xs font-medium transition-colors sm:text-sm",
                isActive
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "matrix" && (
        <CrossZoneMatrixTab
          filters={filters}
          onCellDrilldown={(actionStep, label, crossZone) => {
            const title =
              crossZone === "all"
                ? `${label} (All Cross Zones)`
                : `${crossZone} — ${label}`;
            void openDrilldown(
              {
                metricKey: `action_step:${actionStep}`,
                title,
                dateLabel: "Activity Date",
                getDateValue: (r) => r.action_date ?? r.created_at,
              },
              { cross_zone: crossZone }
            );
          }}
        />
      )}

      {activeTab === "explorer" && (
        <PeopleExplorerTab
          initialFilters={filters}
          churches={churches}
          churchByZone={churchByZone}
          lockedCrossZone={data.appliedScope.lockedCrossZone}
          lockedLevel={data.appliedScope.lockedLevel}
        />
      )}

      {activeTab === "summary" && (
      <>
      <DynamicReportSections
        pageConfig={effectiveLayout.pageConfig}
        userRole={userRole}
        customResults={effectiveLayout.customResults}
        renderSystemWidget={(widget: UnifiedReportWidgetConfig) => {
          const themeClass = getWidgetThemeBorderClass(widget.colorTheme);
          const widgetIdToStep: Record<string, ActionStep> = {
            kidstory: "Kidstory",
            nuggets_of_truth: "Nuggets of Truth",
            share_the_gospel: "Share the Gospel",
            seed_group: "Seed Group",
            visitation: "Visitation (CARE)",
            discipleship: "Discipleship Group",
            special_events: "Special Events",
          };

          const step = widget.systemKey
            ? widgetIdToStep[widget.systemKey]
            : undefined;
          if (step) {
            const count = data?.summary?.action_steps?.[step] ?? 0;
            const canClick =
              widget.drillDownEnabled && widget.clickAction !== "none";
            return (
              <button
                type="button"
                disabled={!canClick}
                onClick={() => {
                  if (!canClick) return;
                  void openDrilldown({
                    metricKey: `action_step:${step}`,
                    title: widget.title,
                    dateLabel: "Date",
                    getDateValue: (r) => r.action_date ?? r.created_at,
                  });
                }}
                className={cn(
                  "group flex flex-col justify-between rounded-xl border border-primary/20 bg-card p-5 text-left shadow-xs transition-all",
                  themeClass,
                  canClick
                    ? "cursor-pointer hover:border-primary hover:shadow-md"
                    : "cursor-default"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-primary">
                    {widget.title}
                  </span>
                  {canClick && (
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                  )}
                </div>
                <p className="mt-3 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
                  {count.toLocaleString()}
                </p>
              </button>
            );
          }

          if (widget.systemKey === "monthly_summary_submission") {
            return (
              <div className="lg:col-span-full">
                <FollowUpSection
                  data={followUp}
                  isLoading={isFollowUpLoading}
                  title={widget.title}
                  showMissingList={showMissingZones}
                />
              </div>
            );
          }

          if (widget.systemKey === "cross_zones_missing_summary") {
            return null;
          }

          if (widget.systemKey === "spiritual_progress") {
            return (
              <div className="lg:col-span-full grid grid-cols-2 gap-3 lg:grid-cols-4">
                {spiritualProgressCards.map((card) => {
                  const canClick =
                    widget.drillDownEnabled && widget.clickAction !== "none";
                  return (
                    <button
                      key={card.key}
                      type="button"
                      disabled={!canClick}
                      onClick={() => {
                        if (!canClick) return;
                        void openDrilldown({
                          metricKey: card.key,
                          title: card.label,
                          dateLabel: card.dateLabel,
                          getDateValue: card.getDateValue,
                        });
                      }}
                      className={cn(
                        "group flex items-center justify-between rounded-xl border border-border bg-card p-4 text-left shadow-xs transition-all",
                        themeClass,
                        canClick
                          ? "cursor-pointer hover:border-primary/50 hover:shadow-sm"
                          : "cursor-default"
                      )}
                    >
                      <div className="min-w-0">
                        <p className="text-2xl font-bold tracking-tight tabular-nums sm:text-3xl">
                          {card.value.toLocaleString()}
                        </p>
                        <p className="mt-0.5 truncate text-xs font-medium text-muted-foreground sm:text-sm">
                          {card.label}
                        </p>
                      </div>
                      {canClick && (
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                      )}
                    </button>
                  );
                })}
              </div>
            );
          }

          if (widget.systemKey === "top_performing_zones") {
            return (
              <div className="lg:col-span-full space-y-4">
                {!lockedCrossZone &&
                  !lockedChurchId &&
                  (charts?.byChurch?.length ?? 0) > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    {(charts?.byChurch ?? []).map((church) => (
                      <button
                        key={church.satellite_church_id}
                        type="button"
                        onClick={() =>
                          applyFilters({
                            ...filters,
                            satellite_church_id:
                              filters.satellite_church_id ===
                              church.satellite_church_id
                                ? "all"
                                : church.satellite_church_id,
                            cross_zone: "all",
                          })
                        }
                        className={`rounded-xl border p-4 text-left shadow-xs transition-all cursor-pointer ${
                          filters.satellite_church_id ===
                          church.satellite_church_id
                            ? "border-primary bg-primary/5"
                            : "border-border bg-card hover:border-primary/40"
                        }`}
                      >
                        <p className="truncate text-xs font-semibold text-muted-foreground">
                          {church.satellite_church_name}
                        </p>
                        <p className="mt-1.5 text-2xl font-bold tabular-nums">
                          {church.count.toLocaleString()}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
                {isChartsLoading || !charts ? (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <Skeleton className="h-[220px] w-full" />
                    <Skeleton className="h-[220px] w-full" />
                    <Skeleton className="h-[220px] w-full" />
                    <Skeleton className="h-[220px] w-full" />
                  </div>
                ) : (
                  <ReportsCharts charts={charts} />
                )}
              </div>
            );
          }

          if (widget.systemKey === "overall_totals") {
            const canClick =
              widget.drillDownEnabled && widget.clickAction !== "none";
            return (
              <div className="lg:col-span-full grid grid-cols-2 gap-3 lg:grid-cols-4">
                {overallTotalCards.map((card) => (
                  <button
                    key={card.key}
                    type="button"
                    disabled={!canClick}
                    onClick={() => {
                      if (!canClick) return;
                      void openDrilldown({
                        metricKey: card.key,
                        title: card.label,
                        dateLabel: card.dateLabel,
                        getDateValue: card.getDateValue,
                      });
                    }}
                    className={cn(
                      "group flex items-center justify-between rounded-xl border border-border bg-muted/20 p-4 text-left transition-all",
                      themeClass,
                      canClick
                        ? "cursor-pointer hover:border-primary/50 hover:bg-card"
                        : "cursor-default"
                    )}
                  >
                    <div className="min-w-0">
                      <p className="text-xl font-bold tracking-tight tabular-nums sm:text-2xl">
                        {card.value.toLocaleString()}
                      </p>
                      <p className="mt-0.5 truncate text-xs font-medium text-muted-foreground">
                        {card.label}
                      </p>
                    </div>
                    {canClick && (
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                    )}
                  </button>
                ))}
              </div>
            );
          }

          if (widget.systemKey === "level_analytics") {
            const canClick =
              widget.drillDownEnabled && widget.clickAction !== "none";
            return (
              <div className="lg:col-span-full grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {LEVELS.map((lvl) => {
                  const count =
                    charts?.byLevel?.find((item) => item.level === lvl)
                      ?.count ?? 0;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      disabled={!canClick}
                      onClick={() => {
                        if (!canClick) return;
                        void openDrilldown({
                          metricKey: `level:${lvl}`,
                          title: `${lvl} Level`,
                          dateLabel: "Date Added",
                          getDateValue: (r) => r.created_at,
                        });
                      }}
                      className={cn(
                        "group flex flex-col justify-between rounded-xl border border-border bg-card p-3.5 text-left shadow-xs transition-all",
                        themeClass,
                        canClick
                          ? "cursor-pointer hover:border-primary/50 hover:shadow-sm"
                          : "cursor-default"
                      )}
                    >
                      <span className="truncate text-xs font-medium text-muted-foreground">
                        {lvl}
                      </span>
                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-xl font-bold tabular-nums">
                          {count.toLocaleString()}
                        </span>
                        {canClick && (
                          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          }

          return null;
        }}
      />
      </>
      )}

      {/* Filter Panel (Desktop Modal / Mobile Bottom Sheet) */}
      {isFilterOpen && (
        <div className="fixed inset-0 z-50">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setIsFilterOpen(false)}
          />
          <div className="fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-border bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold">Filter Reports</h3>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setIsFilterOpen(false)}
                aria-label="Close filters"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="space-y-4">
              {/* Year (mobile only; desktop has it in bar) */}
              <div className="space-y-1.5 sm:hidden">
                <Label className="text-xs">Year</Label>
                <Select
                  value={String(draftFilters.year)}
                  onValueChange={(v) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      year: v === "all" ? "all" : Number(v),
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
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

              {/* Satellite Church */}
              <div className="space-y-1.5">
                <Label className="text-xs">Satellite Church</Label>
                <Select
                  value={draftFilters.satellite_church_id ?? "all"}
                  disabled={Boolean(lockedCrossZone || lockedChurchId)}
                  onValueChange={(v) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      satellite_church_id: v,
                      cross_zone: "all",
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Satellite Churches</SelectItem>
                    {churches.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Cross Zone */}
              <div className="space-y-1.5">
                <Label className="text-xs">Cross Zone</Label>
                <Select
                  value={draftFilters.cross_zone}
                  disabled={Boolean(lockedCrossZone)}
                  onValueChange={(v) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      cross_zone: v as CrossZone | "all",
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Cross Zones</SelectItem>
                    {draftZoneOptions.map((z) => (
                      <SelectItem key={z} value={z}>
                        {z}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Level */}
              <div className="space-y-1.5">
                <Label className="text-xs">Level</Label>
                <Select
                  value={draftFilters.level}
                  disabled={Boolean(lockedLevel)}
                  onValueChange={(v) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      level: v as Level | "all",
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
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

              {/* Status */}
              <div className="space-y-1.5">
                <Label className="text-xs">Status</Label>
                <Select
                  value={draftFilters.status}
                  onValueChange={(v) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      status: v as ReportStatusFilter,
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="Community">Community</SelectItem>
                    <SelectItem value="Person of Peace">
                      Person of Peace
                    </SelectItem>
                    <SelectItem value="Member">Member</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Action Step */}
              <div className="space-y-1.5">
                <Label className="text-xs">Action Step</Label>
                <Select
                  value={draftFilters.action_step}
                  onValueChange={(v) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      action_step: v as ActionStep | "all",
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Action Steps</SelectItem>
                    {ACTION_STEPS.map((step) => (
                      <SelectItem key={step} value={step}>
                        {step}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Clear & Apply */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const cleared: ReportFilters = {
                      month: "all",
                      year: "all",
                      satellite_church_id: lockedChurchId ?? "all",
                      cross_zone: lockedCrossZone ?? "all",
                      level: lockedLevel ?? "all",
                      status: "all",
                      action_step: "all",
                    };
                    setDraftFilters(cleared);
                    setIsFilterOpen(false);
                    applyFilters(cleared);
                  }}
                >
                  Clear
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setIsFilterOpen(false);
                    applyFilters(draftFilters);
                  }}
                >
                  Apply
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Drill-down Detail Dialog (Lazy-loaded & progressive) */}
      {drilldown && (
        <ReportDrilldownDialog
          open={Boolean(drilldown)}
          onOpenChange={(open) => {
            if (!open) setDrilldown(null);
          }}
          config={drilldown}
          rows={drilldownRows}
          churchByZone={churchByZone}
          isLoading={isDrilldownLoading}
          filterSummary={filterSummary}
        />
      )}
    </div>
  );
}
