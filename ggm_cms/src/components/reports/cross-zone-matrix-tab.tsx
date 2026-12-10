"use client";

import * as React from "react";
import { Loader2, Table2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchCrossZoneMatrixAction } from "@/app/(dashboard)/reports/actions";
import { idbGetCache, idbSetCache } from "@/lib/offline/idb";
import {
  recordCacheAccess,
  recordReportDiagnostics,
  trackClientQuery,
} from "@/lib/perf/logger";
import { cn } from "@/lib/utils";
import type { ActionStep, CrossZone } from "@/types/people";
import type { CrossZoneMatrixData, ReportFilters } from "@/types/reports";

interface CrossZoneMatrixTabProps {
  filters: ReportFilters;
  onCellDrilldown: (
    actionStep: ActionStep,
    label: string,
    crossZone: CrossZone | "all"
  ) => void;
}

export function CrossZoneMatrixTab({
  filters,
  onCellDrilldown,
}: CrossZoneMatrixTabProps) {
  const [matrix, setMatrix] = React.useState<CrossZoneMatrixData | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
    const cacheKey = `reports:matrix:${JSON.stringify(filters)}`;

    async function load() {
      const cached = await idbGetCache<CrossZoneMatrixData>(cacheKey);
      if (cancelled) return;
      if (cached?.data) {
        recordCacheAccess(true, "reports:matrix");
        setMatrix(cached.data);
        setIsLoading(false);
      } else {
        recordCacheAccess(false, "reports:matrix");
        setIsLoading(true);
      }

      const start = performance.now();
      const res = await trackClientQuery(
        "reports:crossZoneMatrix",
        () => fetchCrossZoneMatrixAction(filters),
        { supabaseCalls: 3 }
      );
      if (cancelled) return;
      setIsLoading(false);
      if (!res.success || !res.data) {
        if (!cached?.data) {
          toast.error(res.error ?? "Failed to load Cross Zone Matrix.");
        }
        return;
      }
      setMatrix(res.data);
      void idbSetCache(cacheKey, res.data);
      const totalRows = res.data.rows.reduce((sum, r) => sum + r.total, 0);
      recordReportDiagnostics({
        name: "Reports: Cross Zone Matrix",
        queryCount: 3,
        queryDurationMs: performance.now() - start,
        totalRowsProcessed: totalRows,
        cacheHitStatus: cached?.data ? "hit" : "miss",
      });
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [filters]);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Table2 className="h-4 w-4 text-primary" />
            Cross Zone Activity Matrix
          </CardTitle>
          <CardDescription>
            Spreadsheet breakdown by ministry activity and Cross Zone. Click any
            count to inspect names, dates, and status.
          </CardDescription>
        </div>
        {isLoading && (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
        )}
      </CardHeader>
      <CardContent>
        {!matrix ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            Loading matrix...
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="sticky left-0 z-10 min-w-[165px] bg-muted/95 px-3 py-2.5 text-left font-semibold">
                    Activity
                  </th>
                  <th className="min-w-[76px] bg-primary/5 px-3 py-2.5 text-right font-semibold text-primary">
                    Total
                  </th>
                  {matrix.zones.map((zone) => (
                    <th
                      key={zone}
                      className="min-w-[92px] whitespace-nowrap px-3 py-2.5 text-right font-semibold"
                    >
                      {zone}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {matrix.rows.map((row) => (
                  <tr key={row.action_step} className="hover:bg-muted/30">
                    <td className="sticky left-0 z-10 bg-card px-3 py-2.5 font-medium">
                      {row.label}
                    </td>
                    <td className="bg-primary/5 px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onCellDrilldown(row.action_step, row.label, "all")
                        }
                        className={cn(
                          "inline-flex min-w-[2.25rem] cursor-pointer items-center justify-end rounded px-1.5 py-0.5 font-bold tabular-nums transition-colors hover:bg-primary/15",
                          row.total > 0 ? "text-primary" : "text-muted-foreground"
                        )}
                      >
                        {row.total}
                      </button>
                    </td>
                    {matrix.zones.map((zone) => {
                      const count = row.byZone[zone] ?? 0;
                      return (
                        <td key={zone} className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              onCellDrilldown(row.action_step, row.label, zone)
                            }
                            className={cn(
                              "inline-flex min-w-[2rem] cursor-pointer items-center justify-end rounded px-1.5 py-0.5 tabular-nums transition-colors hover:bg-accent",
                              count > 0
                                ? "font-semibold text-foreground"
                                : "text-muted-foreground/60"
                            )}
                          >
                            {count}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
