"use client";

import * as React from "react";
import { BarChart3, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ACTION_STEPS,
  CROSS_ZONES,
  type CrossZone,
  type MonthlyJourneyReport,
} from "@/types/people";
import { fetchMonthlyJourneyReportAction } from "@/app/(dashboard)/cross-zones/actions";

interface MonthlyReportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultCrossZone: CrossZone;
}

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

export function MonthlyReportModal({
  open,
  onOpenChange,
  defaultCrossZone,
}: MonthlyReportModalProps) {
  const now = new Date();
  const [year, setYear] = React.useState(now.getFullYear());
  const [month, setMonth] = React.useState(now.getMonth() + 1);
  const [zone, setZone] = React.useState<CrossZone | "all">(defaultCrossZone);
  const [report, setReport] = React.useState<MonthlyJourneyReport | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;

    async function load() {
      setIsLoading(true);
      const res = await fetchMonthlyJourneyReportAction(year, month, zone);
      if (cancelled) return;
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to generate report.");
      } else {
        setReport(res.data);
      }
      setIsLoading(false);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [open, year, month, zone]);

  const years = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <BarChart3 className="h-5 w-5 text-primary" />
            <DialogTitle>Dynamic Monthly Ministry Report</DialogTitle>
          </div>
          <DialogDescription>
            Calculated dynamically from milestone dates and recorded action
            steps.
          </DialogDescription>
        </DialogHeader>

        {/* Period & Scope Selectors */}
        <div className="grid grid-cols-3 gap-2">
          <Select
            value={String(month)}
            onValueChange={(v) => setMonth(Number(v))}
          >
            <SelectTrigger className="h-8 px-2.5 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MONTHS.map((m) => (
                <SelectItem key={m.value} value={String(m.value)}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={String(year)}
            onValueChange={(v) => setYear(Number(v))}
          >
            <SelectTrigger className="h-8 px-2.5 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {years.map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={zone}
            onValueChange={(v) => setZone(v as CrossZone | "all")}
          >
            <SelectTrigger className="h-8 px-2.5 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Zones</SelectItem>
              {CROSS_ZONES.map((z) => (
                <SelectItem key={z} value={z}>
                  {z}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isLoading || !report ? (
          <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Generating report...
          </div>
        ) : (
          <div className="space-y-4 max-h-[60dvh] overflow-y-auto pr-1">
            {/* Milestones */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Ministry Milestones
              </h4>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg border border-border bg-muted/30 p-2.5">
                  <p className="text-[11px] leading-tight text-muted-foreground">
                    Nabahagian ng Salvation
                  </p>
                  <p className="mt-1 text-xl font-bold tabular-nums sm:text-2xl">
                    {report.salvation_shared_count}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-muted/30 p-2.5">
                  <p className="text-[11px] leading-tight text-muted-foreground">
                    Nag Accept kay Christ
                  </p>
                  <p className="mt-1 text-xl font-bold tabular-nums sm:text-2xl">
                    {report.accepted_christ_count}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-muted/30 p-2.5">
                  <p className="text-[11px] leading-tight text-muted-foreground">
                    Regular Attendee
                  </p>
                  <p className="mt-1 text-xl font-bold tabular-nums sm:text-2xl">
                    {report.regular_attendee_count}
                  </p>
                </div>
              </div>
            </div>

            {/* Action Steps */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Action Steps Recorded
              </h4>
              <div className="divide-y divide-border rounded-lg border border-border">
                {ACTION_STEPS.map((step) => (
                  <div
                    key={step}
                    className="flex items-center justify-between px-3.5 py-2.5 text-sm"
                  >
                    <span>{step}</span>
                    <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary tabular-nums">
                      {report.action_step_counts[step] ?? 0}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
