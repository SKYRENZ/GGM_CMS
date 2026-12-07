"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  UserCheck,
} from "lucide-react";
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

interface FollowUpSectionProps {
  data: FollowUpReportData | null;
  isLoading?: boolean;
}

export function FollowUpSection({
  data,
  isLoading = false,
}: FollowUpSectionProps) {
  const [selectedZone, setSelectedZone] =
    React.useState<ZoneFollowUpItem | null>(null);

  if (isLoading || !data) {
    return (
      <section aria-label="Monthly Summary Submission" className="space-y-3">
        <Skeleton className="h-4 w-52" />
        <Skeleton className="h-28 w-full rounded-xl" />
      </section>
    );
  }

  const totalCount = data.zones.length;
  const missingList = data.missing_monthly_summary;
  const missingCount = missingList.length;
  const submittedCount = Math.max(0, totalCount - missingCount);
  const progressPercent =
    totalCount > 0 ? Math.round((submittedCount / totalCount) * 100) : 0;

  return (
    <section aria-label="Monthly Summary Submission" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Monthly Summary Submission
        </h2>
        <span className="text-xs text-muted-foreground">
          {data.expected_period_label}
        </span>
      </div>

      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          {/* Compact Progress Summary */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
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
                Missing: {missingCount}
              </span>
            </div>

            <div
              className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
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

          {/* Missing Updates List */}
          {missingCount === 0 ? (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              All Cross Zones have submitted their {data.expected_period_label}{" "}
              Monthly Summary.
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Missing Updates
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {missingList.map((item) => (
                  <button
                    key={item.cross_zone}
                    type="button"
                    onClick={() => setSelectedZone(item)}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 px-3 py-2.5 text-left transition-colors hover:border-amber-500/50 hover:bg-accent/40"
                  >
                    <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                      <span className="truncate">{item.cross_zone}</span>
                    </span>
                    <span className="shrink-0 text-right text-xs text-muted-foreground">
                      {item.last_monthly_summary_label
                        ? `Last: ${item.last_monthly_summary_label}`
                        : "Never Submitted"}
                    </span>
                  </button>
                ))}
              </div>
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
                <DialogTitle>{selectedZone.cross_zone}</DialogTitle>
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
                    Assigned Leader
                  </span>
                  <span className="text-right font-medium">
                    {selectedZone.assigned_leaders.length > 0
                      ? selectedZone.assigned_leaders.join(", ")
                      : "Unassigned"}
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
