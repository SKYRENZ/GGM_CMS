"use client";

import * as React from "react";
import {
  Calendar,
  Edit3,
  Eye,
  HeartHandshake,
  ListChecks,
  Mountain,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchMonthlySummariesAction } from "@/app/(dashboard)/cross-zones/actions";
import {
  countSummaryItems,
  formatPeriodLabel,
  MonthlySummaryPanel,
} from "@/components/cross-zones/monthly-summary-panel";
import type { CrossZone, CrossZoneMonthlySummary } from "@/types/people";

interface MonthlySummaryTabProps {
  selectedZone: CrossZone;
  canModify: boolean;
}

export function MonthlySummaryTab({
  selectedZone,
  canModify,
}: MonthlySummaryTabProps) {
  const now = React.useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const [summaries, setSummaries] = React.useState<CrossZoneMonthlySummary[]>(
    []
  );
  const [loadedZone, setLoadedZone] = React.useState<CrossZone | null>(null);
  const isLoading = loadedZone !== selectedZone;

  // Floating panel state
  const [panelOpen, setPanelOpen] = React.useState(false);
  const [panelSessionKey, setPanelSessionKey] = React.useState(0);
  const [panelMode, setPanelMode] = React.useState<"view" | "edit" | "create">(
    "view"
  );
  const [panelYear, setPanelYear] = React.useState<number>(currentYear);
  const [panelMonth, setPanelMonth] = React.useState<number>(currentMonth);

  React.useEffect(() => {
    let cancelled = false;

    async function run() {
      const res = await fetchMonthlySummariesAction(selectedZone);
      if (cancelled) return;
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to load monthly summaries.");
        setLoadedZone(selectedZone);
        return;
      }
      setSummaries(res.data);
      setLoadedZone(selectedZone);
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [selectedZone]);

  function openNewPanel() {
    const existingCurrent = summaries.find(
      (s) => s.year === currentYear && s.month === currentMonth
    );
    if (existingCurrent) {
      setPanelYear(existingCurrent.year);
      setPanelMonth(existingCurrent.month);
      setPanelMode("edit");
      setPanelSessionKey((k) => k + 1);
      setPanelOpen(true);
      return;
    }
    setPanelYear(currentYear);
    setPanelMonth(currentMonth);
    setPanelMode("create");
    setPanelSessionKey((k) => k + 1);
    setPanelOpen(true);
  }

  function openViewPanel(summary: CrossZoneMonthlySummary) {
    setPanelYear(summary.year);
    setPanelMonth(summary.month);
    setPanelMode("view");
    setPanelSessionKey((k) => k + 1);
    setPanelOpen(true);
  }

  function openEditPanel(summary: CrossZoneMonthlySummary) {
    setPanelYear(summary.year);
    setPanelMonth(summary.month);
    setPanelMode("edit");
    setPanelSessionKey((k) => k + 1);
    setPanelOpen(true);
  }

  const handleSummarySaved = React.useCallback(
    (saved: CrossZoneMonthlySummary) => {
      setSummaries((prev) => {
        const filtered = prev.filter(
          (item) =>
            item.id !== saved.id &&
            !(item.year === saved.year && item.month === saved.month)
        );
        return [saved, ...filtered].sort(
          (a, b) => b.year * 12 + b.month - (a.year * 12 + a.month)
        );
      });
    },
    []
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-36 w-full rounded-xl" />
        <Skeleton className="h-36 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-semibold">
            {selectedZone} Monthly Summary
          </h3>
          <p className="text-xs text-muted-foreground">
            Ministry review timeline — browse past reflections or record a new
            monthly summary.
          </p>
        </div>

        {canModify && (
          <Button type="button" onClick={openNewPanel}>
            <Plus className="h-4 w-4" />
            New Monthly Summary
          </Button>
        )}
      </div>

      {/* Timeline-First Primary View */}
      {summaries.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
              <Calendar className="h-6 w-6 text-muted-foreground" />
            </div>
            <p className="mt-4 text-sm font-semibold">
              No monthly summaries yet
            </p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              Start a ministry journal for {selectedZone} to track challenges,
              plans, action steps, and prayer requests each month.
            </p>
            {canModify && (
              <Button type="button" className="mt-5" onClick={openNewPanel}>
                <Plus className="h-4 w-4" />
                New Monthly Summary
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="relative space-y-4 pl-0 sm:pl-6">
          {/* Subtle vertical timeline line on sm+ */}
          <div
            aria-hidden="true"
            className="absolute bottom-4 left-2 top-4 hidden w-px bg-border sm:block"
          />

          {summaries.map((item) => {
            const challengesCount = countSummaryItems(item.challenges);
            const plansCount = countSummaryItems(item.next_plan);
            const prayersCount = countSummaryItems(item.prayer_requests);
            const isCurrentPeriod =
              item.year === currentYear && item.month === currentMonth;

            return (
              <div key={item.id} className="relative">
                {/* Timeline node dot on sm+ */}
                <div
                  aria-hidden="true"
                  className={`absolute -left-6 top-6 hidden h-4 w-4 -translate-x-1/2 items-center justify-center rounded-full border-2 sm:flex ${
                    isCurrentPeriod
                      ? "border-primary bg-primary/20"
                      : "border-border bg-card"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isCurrentPeriod ? "bg-primary" : "bg-muted-foreground/50"
                    }`}
                  />
                </div>

                <Card className="transition-colors hover:border-border/80 hover:bg-card/90">
                  <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-semibold tracking-tight">
                          {formatPeriodLabel(item.year, item.month)}
                        </h4>
                        {isCurrentPeriod && (
                          <Badge variant="secondary" className="text-[11px]">
                            Current Month
                          </Badge>
                        )}
                        <span className="text-xs text-muted-foreground">
                          Updated{" "}
                          {new Date(item.updated_at).toLocaleDateString()}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                        <div className="inline-flex items-center gap-1.5 text-muted-foreground">
                          <Mountain className="h-3.5 w-3.5 text-amber-500" />
                          <span>Challenges:</span>
                          <span className="font-semibold text-foreground">
                            {challengesCount}
                          </span>
                        </div>

                        <div className="inline-flex items-center gap-1.5 text-muted-foreground">
                          <ListChecks className="h-3.5 w-3.5 text-sky-500" />
                          <span>Plans:</span>
                          <span className="font-semibold text-foreground">
                            {plansCount}
                          </span>
                        </div>

                        <div className="inline-flex items-center gap-1.5 text-muted-foreground">
                          <HeartHandshake className="h-3.5 w-3.5 text-rose-500" />
                          <span>Prayer Requests:</span>
                          <span className="font-semibold text-foreground">
                            {prayersCount}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openViewPanel(item)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </Button>

                      {canModify && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditPanel(item)}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating Slide-Over / Bottom Sheet Panel */}
      <MonthlySummaryPanel
        key={`${selectedZone}-${panelSessionKey}`}
        open={panelOpen}
        mode={panelMode}
        selectedZone={selectedZone}
        canModify={canModify}
        summaries={summaries}
        initialYear={panelYear}
        initialMonth={panelMonth}
        onOpenChange={setPanelOpen}
        onModeChange={setPanelMode}
        onSummarySaved={handleSummarySaved}
      />
    </div>
  );
}
