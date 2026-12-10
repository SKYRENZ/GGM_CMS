"use client";

import * as React from "react";
import { Download, FileSpreadsheet, Loader2, Printer, Search, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fetchReportDrilldownAction } from "@/app/(dashboard)/reports/actions";
import { printReportRows } from "@/components/reports/report-drilldown-dialog";
import { idbGetCache, idbSetCache } from "@/lib/offline/idb";
import {
  recordCacheAccess,
  recordReportDiagnostics,
  trackClientQuery,
} from "@/lib/perf/logger";
import { exportReportToCsv, exportReportToExcel } from "@/lib/reports/export";
import {
  ACTION_STEPS,
  ENGAGEMENT_STAGES,
  LEVELS,
  type ActionStep,
  type CrossZone,
  type EngagementStage,
  type Level,
  type SatelliteChurchWithZones,
} from "@/types/people";
import type { ReportFilters, ReportPersonRow } from "@/types/reports";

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

interface PeopleExplorerTabProps {
  initialFilters: ReportFilters;
  churches: SatelliteChurchWithZones[];
  churchByZone: Record<string, string>;
  lockedCrossZone: CrossZone | null;
  lockedLevel: Level | null;
}

export function PeopleExplorerTab({
  initialFilters,
  churches,
  churchByZone,
  lockedCrossZone,
  lockedLevel,
}: PeopleExplorerTabProps) {
  const currentYear = new Date().getFullYear();
  const years = React.useMemo(
    () => [currentYear - 2, currentYear - 1, currentYear, currentYear + 1],
    [currentYear]
  );

  const [filters, setFilters] = React.useState<ReportFilters>({
    ...initialFilters,
    engagement_stage: initialFilters.engagement_stage ?? "all",
  });
  const [search, setSearch] = React.useState("");
  const [rows, setRows] = React.useState<ReportPersonRow[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);

  const availableZones = React.useMemo(() => {
    if (filters.satellite_church_id && filters.satellite_church_id !== "all") {
      return (
        churches
          .find((c) => c.id === filters.satellite_church_id)
          ?.cross_zones.map((z) => z.name) ?? []
      );
    }
    return churches.flatMap((c) => c.cross_zones.map((z) => z.name));
  }, [churches, filters.satellite_church_id]);

  React.useEffect(() => {
    let cancelled = false;
    const cacheKey = `reports:explorer:${JSON.stringify(filters)}`;

    async function load() {
      const cached = await idbGetCache<ReportPersonRow[]>(cacheKey);
      if (cancelled) return;
      if (cached?.data) {
        recordCacheAccess(true, "reports:explorer");
        setRows(cached.data);
        setIsLoading(false);
      } else {
        recordCacheAccess(false, "reports:explorer");
        setIsLoading(true);
      }

      const start = performance.now();
      const res = await trackClientQuery(
        "reports:peopleExplorer",
        () => fetchReportDrilldownAction(filters, "total_people"),
        { supabaseCalls: 2 }
      );
      if (cancelled) return;
      setIsLoading(false);
      if (!res.success || !res.data) {
        if (!cached?.data) {
          toast.error(res.error ?? "Failed to load people explorer.");
        }
        return;
      }
      setRows(res.data);
      void idbSetCache(cacheKey, res.data);
      recordReportDiagnostics({
        name: "Reports: People Explorer",
        queryCount: 2,
        queryDurationMs: performance.now() - start,
        totalRowsProcessed: res.data.length,
        cacheHitStatus: cached?.data ? "hit" : "miss",
      });
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [filters]);

  const filteredRows = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.full_name.toLowerCase().includes(q) ||
        r.cross_zone.toLowerCase().includes(q) ||
        (churchByZone[r.cross_zone] ?? "").toLowerCase().includes(q) ||
        r.level.toLowerCase().includes(q) ||
        (r.engagement_stage ?? "").toLowerCase().includes(q) ||
        (r.current_action_step ?? "").toLowerCase().includes(q)
    );
  }, [rows, search, churchByZone]);

  const getDateVal = (r: ReportPersonRow) =>
    r.action_date ??
    r.accepted_christ_date ??
    r.salvation_shared_date ??
    r.regular_attendee_date ??
    r.created_at;

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-primary" />
            People Explorer ({filteredRows.length})
          </CardTitle>
          <CardDescription>
            Filter ministry records by period, Church, Cross Zone, Level, Action
            Step, and Engagement Stage.
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              exportReportToCsv(filteredRows, "people-explorer.csv", {
                dateLabel: "Activity Date",
                getDateValue: getDateVal,
              })
            }
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              exportReportToExcel(
                filteredRows,
                "people-explorer.xlsx",
                "People Explorer",
                {
                  dateLabel: "Activity Date",
                  getDateValue: getDateVal,
                }
              )
            }
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Excel
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              printReportRows(
                "People Explorer",
                `${filteredRows.length} records`,
                filteredRows,
                "Date",
                getDateVal
              )
            }
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Advanced Filter Grid */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
          <Select
            value={String(filters.month)}
            onValueChange={(v) =>
              setFilters((p) => ({ ...p, month: v === "all" ? "all" : Number(v) }))
            }
          >
            <SelectTrigger className="h-9 text-xs">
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

          <Select
            value={String(filters.year)}
            onValueChange={(v) =>
              setFilters((p) => ({ ...p, year: v === "all" ? "all" : Number(v) }))
            }
          >
            <SelectTrigger className="h-9 text-xs">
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

          <Select
            value={filters.satellite_church_id ?? "all"}
            disabled={Boolean(lockedCrossZone)}
            onValueChange={(v) =>
              setFilters((p) => ({
                ...p,
                satellite_church_id: v,
                cross_zone: "all",
              }))
            }
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="Church" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Churches</SelectItem>
              {churches.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={filters.cross_zone}
            disabled={Boolean(lockedCrossZone)}
            onValueChange={(v) =>
              setFilters((p) => ({ ...p, cross_zone: v as CrossZone | "all" }))
            }
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="Cross Zone" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Cross Zones</SelectItem>
              {availableZones.map((z) => (
                <SelectItem key={z} value={z}>
                  {z}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={filters.level}
            disabled={Boolean(lockedLevel)}
            onValueChange={(v) =>
              setFilters((p) => ({ ...p, level: v as Level | "all" }))
            }
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="Level" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Levels</SelectItem>
              {LEVELS.map((l) => (
                <SelectItem key={l} value={l}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={filters.action_step}
            onValueChange={(v) =>
              setFilters((p) => ({ ...p, action_step: v as ActionStep | "all" }))
            }
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="Action Step" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Action Steps</SelectItem>
              {ACTION_STEPS.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={filters.engagement_stage ?? "all"}
            onValueChange={(v) =>
              setFilters((p) => ({
                ...p,
                engagement_stage: v as EngagementStage | "all",
              }))
            }
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="Engagement Stage" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Stages</SelectItem>
              {ENGAGEMENT_STAGES.map((st) => (
                <SelectItem key={st} value={st}>
                  {st}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, church, cross zone, level, or action step..."
            className="pl-9"
          />
        </div>

        <div className="max-h-[480px] overflow-auto rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Cross Zone</TableHead>
                <TableHead>Church</TableHead>
                <TableHead>Level</TableHead>
                <TableHead>Engagement Stage</TableHead>
                <TableHead>Action Step</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && filteredRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                    <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
                    Loading records...
                  </TableCell>
                </TableRow>
              ) : filteredRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                    No matching records found.
                  </TableCell>
                </TableRow>
              ) : (
                filteredRows.slice(0, 200).map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium">{row.full_name}</TableCell>
                    <TableCell>{row.cross_zone}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {churchByZone[row.cross_zone] ?? "—"}
                    </TableCell>
                    <TableCell>{row.level}</TableCell>
                    <TableCell>{row.engagement_stage ?? "—"}</TableCell>
                    <TableCell>{row.current_action_step ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{row.status}</Badge>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
