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
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  CoreActivityType,
  FollowUpReportData,
  ZoneFollowUpItem,
} from "@/types/reports";

const ACTIVITY_COMPLIANCE_LIST: Array<{
  key: CoreActivityType;
  heading: string;
}> = [
  { key: "Kidstory", heading: "No Kidstory Activity" },
  { key: "Nuggets of Truth", heading: "No Nuggets of Truth Activity" },
  { key: "Share the Gospel", heading: "No Share the Gospel Activity" },
  { key: "Seed Group", heading: "No Seed Group Activity" },
];

function formatDateDisplay(iso: string | null | undefined): string {
  if (!iso) return "No activity recorded yet";
  const datePart = iso.slice(0, 10);
  const parsed = new Date(`${datePart}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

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
      <section aria-label="Follow-Up Needed" className="space-y-3">
        <Skeleton className="h-5 w-40" />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      </section>
    );
  }

  const completeZones = data.zones.filter((z) => z.health === "complete");
  const attentionZones = data.zones.filter((z) => z.health === "attention");
  const criticalZones = data.zones.filter((z) => z.health === "critical");

  return (
    <section aria-label="Follow-Up Needed" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Follow-Up Needed ({data.expected_period_label})
        </h2>
        <span className="text-xs text-muted-foreground">
          Click any zone for details
        </span>
      </div>

      {/* 1. Reporting Health */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {/* Complete */}
        <Card className="border-emerald-500/30 bg-emerald-500/5">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                Complete
              </span>
              <Badge variant="secondary" className="tabular-nums">
                {completeZones.length}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-1.5 pt-0">
            {completeZones.length === 0 ? (
              <span className="text-xs text-muted-foreground">
                No zones complete yet
              </span>
            ) : (
              completeZones.map((z) => (
                <button
                  key={z.cross_zone}
                  type="button"
                  onClick={() => setSelectedZone(z)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-emerald-500/30 bg-background px-2 py-1 text-xs font-medium hover:border-emerald-500"
                >
                  <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                  {z.cross_zone}
                </button>
              ))
            )}
          </CardContent>
        </Card>

        {/* Attention Needed */}
        <Card className="border-amber-500/30 bg-amber-500/5">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4" />
                Attention Needed
              </span>
              <Badge variant="secondary" className="tabular-nums">
                {attentionZones.length}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-1.5 pt-0">
            {attentionZones.length === 0 ? (
              <span className="text-xs text-muted-foreground">None</span>
            ) : (
              attentionZones.map((z) => (
                <button
                  key={z.cross_zone}
                  type="button"
                  onClick={() => setSelectedZone(z)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-amber-500/30 bg-background px-2 py-1 text-xs font-medium hover:border-amber-500"
                >
                  <AlertTriangle className="h-3 w-3 text-amber-500" />
                  {z.cross_zone}
                </button>
              ))
            )}
          </CardContent>
        </Card>

        {/* Critical */}
        <Card className="border-destructive/30 bg-destructive/5">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-destructive">
              <span className="flex items-center gap-1.5">
                <XCircle className="h-4 w-4" />
                Critical
              </span>
              <Badge variant="secondary" className="tabular-nums">
                {criticalZones.length}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-1.5 pt-0">
            {criticalZones.length === 0 ? (
              <span className="text-xs text-muted-foreground">None</span>
            ) : (
              criticalZones.map((z) => (
                <button
                  key={z.cross_zone}
                  type="button"
                  onClick={() => setSelectedZone(z)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-destructive/30 bg-background px-2 py-1 text-xs font-medium hover:border-destructive"
                >
                  <XCircle className="h-3 w-3 text-destructive" />
                  {z.cross_zone}
                </button>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* 2. Monthly Summary Compliance + 3. Action Step Compliance */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Monthly Summary Compliance */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">
              Cross Zones Missing Monthly Summary
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 pt-0">
            {data.missing_monthly_summary.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
                All Cross Zones have submitted their {data.expected_period_label}{" "}
                Monthly Summary.
              </p>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {data.missing_monthly_summary.map((item) => (
                  <button
                    key={item.cross_zone}
                    type="button"
                    onClick={() => setSelectedZone(item)}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 px-3 py-2.5 text-left transition-colors hover:border-amber-500/50 hover:bg-accent/40"
                  >
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-sm font-semibold">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                        <span className="truncate">{item.cross_zone}</span>
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Expected: {item.expected_period_label}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[11px] text-muted-foreground">
                        Last Submission
                      </p>
                      <p className="text-xs font-medium">
                        {item.last_monthly_summary_label ?? "Never"}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Action Step Compliance */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">
              Action Step Compliance ({data.expected_period_label})
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 pt-0 sm:grid-cols-2">
            {ACTIVITY_COMPLIANCE_LIST.map((activity) => {
              const missingList = data.missing_by_activity[activity.key] ?? [];
              return (
                <div
                  key={activity.key}
                  className="space-y-1.5 rounded-lg border border-border bg-muted/20 p-3"
                >
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-xs font-semibold">{activity.heading}</p>
                    <Badge variant="outline" className="text-[10px] tabular-nums">
                      {missingList.length}
                    </Badge>
                  </div>
                  {missingList.length === 0 ? (
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                      All zones active
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {missingList.map((z) => (
                        <button
                          key={z.cross_zone}
                          type="button"
                          onClick={() => setSelectedZone(z)}
                          className="cursor-pointer rounded bg-background px-1.5 py-0.5 text-[11px] font-medium text-foreground ring-1 ring-border hover:ring-primary"
                        >
                          {z.cross_zone}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Zone Follow-Up Drilldown Dialog */}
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
                      selectedZone.health === "complete"
                        ? "secondary"
                        : selectedZone.health === "critical"
                          ? "destructive"
                          : "outline"
                    }
                    className="capitalize"
                  >
                    {selectedZone.health === "attention"
                      ? "Attention Needed"
                      : selectedZone.health}
                  </Badge>
                </div>
                <DialogDescription>
                  Follow-up status for {selectedZone.expected_period_label}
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
                    Last Monthly Summary
                  </span>
                  <span className="font-medium">
                    {selectedZone.last_monthly_summary_label ??
                      "No summary submitted yet"}
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2.5">
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    <CalendarClock className="h-4 w-4" />
                    Last Action Step Date
                  </span>
                  <span className="font-medium">
                    {formatDateDisplay(selectedZone.last_action_step_date)}
                  </span>
                </div>

                <div className="space-y-1.5 rounded-lg border border-border bg-muted/20 p-3">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Missing Activity Types ({selectedZone.expected_period_label})
                  </p>
                  {selectedZone.missing_activities.length === 0 ? (
                    <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      All core activities recorded for this month.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedZone.missing_activities.map((act) => (
                        <Badge key={act} variant="outline" className="text-xs">
                          {act}
                        </Badge>
                      ))}
                    </div>
                  )}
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
