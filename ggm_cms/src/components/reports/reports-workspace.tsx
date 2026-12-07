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
import {
  fetchReportDrilldownAction,
  fetchReportsChartsAction,
  fetchReportsSummaryAction,
} from "@/app/(dashboard)/reports/actions";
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

export function ReportsWorkspace({
  initialSummary,
  initialCharts,
  initialFilters,
  churches,
}: ReportsWorkspaceProps) {
  const currentYear = new Date().getFullYear();
  const years = React.useMemo(
    () => [currentYear - 2, currentYear - 1, currentYear, currentYear + 1],
    [currentYear]
  );

  const [data, setData] = React.useState<ReportsSummaryStageData>(initialSummary);
  const [charts, setCharts] = React.useState<ReportsChartsStageData | null>(
    initialCharts
  );
  const [isChartsLoading, setIsChartsLoading] = React.useState(false);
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
  const [drilldown, setDrilldown] = React.useState<DrilldownConfig | null>(null);
  const [drilldownRows, setDrilldownRows] = React.useState<ReportPersonRow[]>(
    []
  );
  const [isDrilldownLoading, setIsDrilldownLoading] = React.useState(false);

  const lockedCrossZone = data.appliedScope.lockedCrossZone;
  const lockedLevel = data.appliedScope.lockedLevel;
  const scopeLabel = data.appliedScope.scopeLabel;

  const applyFilters = React.useCallback(async (next: ReportFilters) => {
    setFilters(next);
    setIsLoading(true);
    setIsChartsLoading(true);

    // Stage 1 Summary first, Stage 2 Charts in parallel
    const summaryPromise = fetchReportsSummaryAction(next).then((res) => {
      setIsLoading(false);
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to load report summary.");
        return;
      }
      setData(res.data);
    });

    const chartsPromise = fetchReportsChartsAction(next).then((res) => {
      setIsChartsLoading(false);
      if (res.success && res.data) {
        setCharts(res.data);
      }
    });

    await Promise.all([summaryPromise, chartsPromise]);
  }, []);

  const openDrilldown = React.useCallback(
    async (config: DrilldownConfig) => {
      setDrilldown(config);
      setDrilldownRows([]);
      setIsDrilldownLoading(true);

      const res = await fetchReportDrilldownAction(filters, config.metricKey);
      setIsDrilldownLoading(false);

      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to load matching records.");
        return;
      }
      setDrilldownRows(res.data);
    },
    [filters]
  );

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
  }, [filters, lockedCrossZone, lockedLevel]);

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

  const summaryCards = React.useMemo<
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
    ],
    [data.summary]
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Clean Header: Title + Current Scope + [More Actions] */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Reports
            </h1>
            {(isLoading || isExporting) && (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            )}
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            {(lockedCrossZone || lockedLevel) && (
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

      {/* 6 Primary Summary Cards (2 cols on mobile, 3 cols on tablet/desktop) */}
      <section aria-label="Report Summary">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {summaryCards.map((card) => (
            <button
              key={card.key}
              type="button"
              onClick={() =>
                openDrilldown({
                  metricKey: card.key,
                  title: card.label,
                  dateLabel: card.dateLabel,
                  getDateValue: card.getDateValue,
                })
              }
              className="group flex items-center justify-between rounded-xl border border-border bg-card p-4 text-left shadow-xs transition-all hover:border-primary/50 hover:shadow-sm cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-2xl font-bold tracking-tight tabular-nums sm:text-3xl">
                  {card.value.toLocaleString()}
                </p>
                <p className="mt-0.5 truncate text-xs font-medium text-muted-foreground sm:text-sm">
                  {card.label}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
            </button>
          ))}
        </div>
      </section>

      {/* Visual Insights (Stage 2: Progressive & Lazy-loaded Recharts) */}
      <section aria-label="Visual Insights" className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Visual Insights
        </h2>
        {isChartsLoading || !charts ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Skeleton className="hidden h-[260px] w-full md:block" />
            <Skeleton className="h-[230px] w-full" />
            <Skeleton className="h-[230px] w-full lg:col-span-2" />
          </div>
        ) : (
          <ReportsCharts charts={charts} />
        )}
      </section>

      {/* Action Step Reports (Simple Clickable List) */}
      <section aria-label="Action Steps" className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Action Steps
        </h2>
        <Card className="overflow-hidden">
          <div className="divide-y divide-border">
            {ACTION_STEPS.map((step) => {
              const count = data?.summary?.action_steps?.[step] ?? 0;
              return (
                <button
                  key={step}
                  type="button"
                  onClick={() =>
                    openDrilldown({
                      metricKey: `action_step:${step}`,
                      title: step,
                      dateLabel: "Date",
                      getDateValue: (r) => r.action_date ?? r.created_at,
                    })
                  }
                  className="group flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-accent/50 cursor-pointer"
                >
                  <span className="text-sm font-medium">{step}</span>
                  <span className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span className="tabular-nums font-medium text-foreground">
                      {count.toLocaleString()}
                    </span>{" "}
                    {count === 1 ? "person" : "people"}
                    <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                  </span>
                </button>
              );
            })}
          </div>
        </Card>
      </section>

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
                  disabled={Boolean(lockedCrossZone)}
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
                      satellite_church_id: "all",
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
          isLoading={isDrilldownLoading}
          filterSummary={filterSummary}
        />
      )}
    </div>
  );
}
