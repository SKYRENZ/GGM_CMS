"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  UserCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import type { FollowUpReportData, ZoneFollowUpItem } from "@/types/reports";

function formatUpdatedDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

interface FollowUpSectionProps {
  data: FollowUpReportData | null;
  isLoading?: boolean;
  title?: string;
  showMissingList?: boolean;
}

export function FollowUpSection({
  data,
  isLoading = false,
  title = "Monthly Summary Submission",
  showMissingList = true,
}: FollowUpSectionProps) {
  const [isExpanded, setIsExpanded] = React.useState(false);
  const [selectedZone, setSelectedZone] =
    React.useState<ZoneFollowUpItem | null>(null);

  if (isLoading || !data) {
    return (
      <section aria-label="Monthly Summary Submission" className="space-y-3">
        <Skeleton className="h-4 w-52" />
        <Skeleton className="h-20 w-full rounded-xl" />
      </section>
    );
  }

  const zones = data.zones;
  const totalCount = zones.length;
  const submittedCount = zones.filter((z) => z.has_monthly_summary).length;
  const missingCount = Math.max(0, totalCount - submittedCount);
  const progressPercent =
    totalCount > 0 ? Math.round((submittedCount / totalCount) * 100) : 0;

  return (
    <section aria-label="Monthly Summary Submission" className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </h2>
        <span className="text-xs text-muted-foreground">
          {data.expected_period_label}
        </span>
      </div>

      <Card>
        <CardContent className="space-y-3 p-3.5 sm:p-4">
          {/* Compact Progress Header + Collapse Toggle */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-baseline gap-2.5">
                <p className="text-sm font-semibold tabular-nums">
                  {submittedCount} / {totalCount} Cross Zones Submitted
                </p>
                <span
                  className={`text-xs font-semibold tabular-nums ${
                    missingCount === 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-amber-600 dark:text-amber-400"
                  }`}
                >
                  {missingCount === 0
                    ? "All Submitted"
                    : `Missing: ${missingCount}`}
                </span>
              </div>

              {showMissingList && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => setIsExpanded((prev) => !prev)}
                  aria-expanded={isExpanded}
                >
                  {isExpanded ? (
                    <>
                      Hide Zones
                      <ChevronUp className="h-3.5 w-3.5" />
                    </>
                  ) : (
                    <>
                      Show Zones ({totalCount})
                      <ChevronDown className="h-3.5 w-3.5" />
                    </>
                  )}
                </Button>
              )}
            </div>

            <div
              className="h-2 w-full overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Monthly Summary Submission Progress"
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  missingCount === 0 ? "bg-emerald-500" : "bg-primary"
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          {/* Collapsible Cross Zone Status List */}
          {showMissingList && isExpanded && (
            <div className="grid grid-cols-1 gap-2 border-t border-border pt-3 sm:grid-cols-2 lg:grid-cols-3">
              {zones.map((item) => {
                const updatedDate = formatUpdatedDate(
                  item.last_monthly_summary_updated_at
                );
                const isSubmitted = item.has_monthly_summary;

                return (
                  <button
                    key={item.cross_zone}
                    type="button"
                    onClick={() => setSelectedZone(item)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors ${
                      isSubmitted
                        ? "border-emerald-500/40 bg-emerald-500/10 hover:border-emerald-500/70 hover:bg-emerald-500/15"
                        : "border-border bg-muted/20 hover:border-amber-500/50 hover:bg-accent/40"
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
                        {isSubmitted ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                        )}
                        <span className="truncate">{item.cross_zone}</span>
                      </span>
                      <p className="mt-0.5 truncate pl-5 text-[11px] text-muted-foreground">
                        {item.cross_zone_leader
                          ? `Leader: ${item.cross_zone_leader}`
                          : "Leader: Unassigned"}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-right text-xs ${
                        isSubmitted
                          ? "font-medium text-emerald-700 dark:text-emerald-300"
                          : "text-muted-foreground"
                      }`}
                    >
                      {isSubmitted
                        ? updatedDate ?? "Updated"
                        : item.last_monthly_summary_label
                          ? `Last: ${item.last_monthly_summary_label}`
                          : "Never Submitted"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Compact Zone Details Dialog */}
      <Dialog
        open={Boolean(selectedZone)}
        onOpenChange={(open) => {
          if (!open) setSelectedZone(null);
        }}
      >
        <DialogContent className="max-w-md">
          {selectedZone && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <DialogTitle>{selectedZone.cross_zone}</DialogTitle>
                  <Badge
                    variant={
                      selectedZone.has_monthly_summary ? "secondary" : "outline"
                    }
                    className={
                      selectedZone.has_monthly_summary
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-amber-500/40 text-amber-600 dark:text-amber-400"
                    }
                  >
                    {selectedZone.has_monthly_summary
                      ? "Submitted"
                      : `Missing ${selectedZone.expected_period_label} Summary`}
                  </Badge>
                </div>
                <DialogDescription>
                  Monthly Summary status for{" "}
                  {selectedZone.expected_period_label}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2.5">
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Building2 className="h-4 w-4" />
                    Assigned Church
                  </span>
                  <span className="font-medium">{selectedZone.church_name}</span>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2.5">
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    <UserCheck className="h-4 w-4" />
                    Cross Zone Leader
                  </span>
                  <span className="text-right font-medium">
                    {selectedZone.cross_zone_leader ?? "Unassigned"}
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2.5">
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    <CalendarClock className="h-4 w-4" />
                    Last Submission
                  </span>
                  <span className="font-medium">
                    {selectedZone.last_monthly_summary_label ??
                      "Never Submitted"}
                  </span>
                </div>

                {selectedZone.last_monthly_summary_updated_at && (
                  <div className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2.5">
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      <CalendarClock className="h-4 w-4" />
                      Last Updated
                    </span>
                    <span className="font-medium">
                      {formatUpdatedDate(
                        selectedZone.last_monthly_summary_updated_at
                      ) ?? selectedZone.last_monthly_summary_updated_at}
                    </span>
                  </div>
                )}

                <div className="flex justify-end pt-1">
                  <Button size="sm" variant="outline" asChild>
                    <Link
                      href={`/cross-zones?zone=${encodeURIComponent(
                        selectedZone.cross_zone
                      )}`}
                    >
                      Open {selectedZone.cross_zone}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
