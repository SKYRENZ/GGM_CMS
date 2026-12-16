"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  AlertCircle,
  Check,
  Edit3,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { saveMonthlySummaryAction } from "@/app/(dashboard)/cross-zones/actions";
import { useSyncStatus } from "@/components/providers/query-provider";
import { useTutorial } from "@/components/tutorials/tutorial-provider";
import { emitTutorialAction } from "@/lib/tutorials/tutorial-registry";
import type { CrossZone, CrossZoneMonthlySummary } from "@/types/people";

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export const SUMMARY_QUESTIONS = [
  {
    key: "previous_update" as const,
    number: 1,
    title:
      "Update sa mga plano, challenges, at prayer requests mula sa nakaraang buwan",
    placeholder:
      "Share updates on last month's plans, challenges, and prayers...",
  },
  {
    key: "challenges" as const,
    number: 2,
    title: "Ano-ano ang naging challenges?",
    placeholder: "List the challenges encountered in this Cross Zone...",
  },
  {
    key: "next_plan" as const,
    number: 3,
    title: "Next Plan: Ano ang ninanais na mangyari sa Cross Zone",
    placeholder: "Describe your goals and vision for next month...",
  },
  {
    key: "action_steps" as const,
    number: 4,
    title: "Action Steps upang mapangyari ang Plan sa Cross Zone",
    placeholder: "List concrete action steps to achieve the plan...",
  },
  {
    key: "prayer_requests" as const,
    number: 5,
    title: "Prayer Requests",
    placeholder: "Share prayer requests for the Cross Zone...",
  },
] as const;

export type SummaryFieldKey = (typeof SUMMARY_QUESTIONS)[number]["key"];

export type SummaryFields = Record<SummaryFieldKey, string>;

export function formatPeriodLabel(year: number, month: number): string {
  const monthName = MONTH_NAMES[month - 1] ?? `Month ${month}`;
  return `${monthName} ${year}`;
}

export function countSummaryItems(text: string): number {
  if (!text) return 0;
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean).length;
}

type SaveStatus = "idle" | "dirty" | "saving" | "saved" | "error";

export interface MonthlySummaryPanelProps {
  open: boolean;
  mode: "view" | "edit" | "create";
  selectedZone: CrossZone;
  canModify: boolean;
  summaries: CrossZoneMonthlySummary[];
  initialYear: number;
  initialMonth: number;
  onOpenChange: (open: boolean) => void;
  onModeChange: (mode: "view" | "edit" | "create") => void;
  onSummarySaved: (saved: CrossZoneMonthlySummary) => void;
}

function emptyFields(): SummaryFields {
  return {
    previous_update: "",
    challenges: "",
    next_plan: "",
    action_steps: "",
    prayer_requests: "",
  };
}

function fieldsFromSummary(
  summary: CrossZoneMonthlySummary | undefined
): SummaryFields {
  if (!summary) return emptyFields();
  return {
    previous_update: summary.previous_update ?? "",
    challenges: summary.challenges ?? "",
    next_plan: summary.next_plan ?? "",
    action_steps: summary.action_steps ?? "",
    prayer_requests: summary.prayer_requests ?? "",
  };
}

function areFieldsEqual(a: SummaryFields, b: SummaryFields): boolean {
  return (
    a.previous_update === b.previous_update &&
    a.challenges === b.challenges &&
    a.next_plan === b.next_plan &&
    a.action_steps === b.action_steps &&
    a.prayer_requests === b.prayer_requests
  );
}

function hasAnyContent(fields: SummaryFields): boolean {
  return Object.values(fields).some((v) => v.trim().length > 0);
}

export function MonthlySummaryPanel({
  open,
  mode,
  selectedZone,
  canModify,
  summaries,
  initialYear,
  initialMonth,
  onOpenChange,
  onModeChange,
  onSummarySaved,
}: MonthlySummaryPanelProps) {
  const now = React.useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();

  const initialExisting = React.useMemo(
    () =>
      summaries.find(
        (s) => s.year === initialYear && s.month === initialMonth
      ),
    [summaries, initialYear, initialMonth]
  );

  const [formYear, setFormYear] = React.useState<number>(initialYear);
  const [formMonth, setFormMonth] = React.useState<number>(initialMonth);
  const [fields, setFields] = React.useState<SummaryFields>(() =>
    fieldsFromSummary(initialExisting)
  );
  const [saveStatus, setSaveStatus] = React.useState<SaveStatus>("idle");
  const { runWithBackgroundSync } = useSyncStatus();
  const { isSandboxMode, saveSandboxMonthlySummary } = useTutorial();
  const [isClosingSave, setIsClosingSave] = React.useState(false);

  const autosaveTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const isDirtyRef = React.useRef(false);
  const latestStateRef = React.useRef({
    year: initialYear,
    month: initialMonth,
    fields: fieldsFromSummary(initialExisting),
    hasExisting: Boolean(initialExisting),
  });

  const activeSummary = React.useMemo(
    () => summaries.find((s) => s.year === formYear && s.month === formMonth),
    [summaries, formYear, formMonth]
  );

  // Keep latestStateRef synced with current period & fields
  React.useEffect(() => {
    latestStateRef.current = {
      year: formYear,
      month: formMonth,
      fields,
      hasExisting: Boolean(activeSummary),
    };
  }, [formYear, formMonth, fields, activeSummary]);

  // Cleanup timer on unmount
  React.useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
    };
  }, []);

  const previousMonthSummary = React.useMemo(() => {
    const targetPeriod = formYear * 12 + formMonth;
    const prior = summaries
      .filter((s) => s.year * 12 + s.month < targetPeriod)
      .sort((a, b) => b.year * 12 + b.month - (a.year * 12 + a.month));
    return prior[0] ?? null;
  }, [summaries, formYear, formMonth]);

  const yearOptions = React.useMemo(() => {
    const years = new Set<number>([
      currentYear - 1,
      currentYear,
      currentYear + 1,
      formYear,
    ]);
    for (const s of summaries) years.add(s.year);
    return Array.from(years).sort((a, b) => b - a);
  }, [currentYear, formYear, summaries]);

  const performSave = React.useCallback(
    async (snapshot?: {
      year: number;
      month: number;
      fields: SummaryFields;
      hasExisting: boolean;
    }): Promise<boolean> => {
      if (!canModify) return true;
      const target = snapshot ?? latestStateRef.current;

      if (!target.hasExisting && !hasAnyContent(target.fields)) {
        isDirtyRef.current = false;
        setSaveStatus("idle");
        return true;
      }

      setSaveStatus("saving");
      const payload = {
        cross_zone: selectedZone,
        year: target.year,
        month: target.month,
        previous_update: target.fields.previous_update,
        challenges: target.fields.challenges,
        next_plan: target.fields.next_plan,
        action_steps: target.fields.action_steps,
        prayer_requests: target.fields.prayer_requests,
      };

      if (isSandboxMode) {
        const saved = saveSandboxMonthlySummary(payload);
        onSummarySaved(saved);
        emitTutorialAction("cz:summary_saved");
        isDirtyRef.current = false;
        setSaveStatus("saved");
        toast.success("Tutorial Sandbox: Monthly Summary saved (not in production).");
        return true;
      }

      const res = await runWithBackgroundSync({
        action: () => saveMonthlySummaryAction(payload),
        offlineKind: "monthly_summary_submit",
        offlinePayload: payload as unknown as Record<string, unknown>,
        onSynced: (saved) => {
          emitTutorialAction("cz:summary_saved");
          onSummarySaved(saved);
        },
        onQueuedOffline: () => {
          toast.info("Monthly summary saved offline — will sync when online.");
        },
        onError: (msg) => {
          setSaveStatus("error");
          toast.error(msg);
        },
      });

      if (!res.success) {
        return false;
      }

      const current = latestStateRef.current;
      const stillSame =
        current.year === target.year &&
        current.month === target.month &&
        areFieldsEqual(current.fields, target.fields);

      if (stillSame) {
        isDirtyRef.current = false;
        setSaveStatus("saved");
      } else {
        setSaveStatus("dirty");
      }
      return true;
    },
    [canModify, onSummarySaved, selectedZone]
  );

  // Debounced autosave while editing/creating
  React.useEffect(() => {
    if (!open || mode === "view" || !canModify || !isDirtyRef.current) return;

    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
    }

    const snapshot = {
      year: formYear,
      month: formMonth,
      fields,
      hasExisting: Boolean(activeSummary),
    };

    autosaveTimerRef.current = setTimeout(() => {
      void performSave(snapshot);
    }, 1800);

    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
    };
  }, [open, mode, canModify, formYear, formMonth, fields, activeSummary, performSave]);

  function handleFieldChange(key: SummaryFieldKey, value: string) {
    isDirtyRef.current = true;
    setSaveStatus("dirty");
    setFields((prev) => ({ ...prev, [key]: value }));
  }

  async function handlePeriodChange(nextYear: number, nextMonth: number) {
    if (nextYear === formYear && nextMonth === formMonth) return;

    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }

    if (isDirtyRef.current && canModify) {
      await performSave();
    }

    const match = summaries.find(
      (s) => s.year === nextYear && s.month === nextMonth
    );
    const nextFields = fieldsFromSummary(match);
    setFormYear(nextYear);
    setFormMonth(nextMonth);
    setFields(nextFields);
    isDirtyRef.current = false;
    setSaveStatus("idle");
  }

  async function handleClose() {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }

    if (mode !== "view" && isDirtyRef.current && canModify) {
      setIsClosingSave(true);
      const ok = await performSave();
      setIsClosingSave(false);
      if (!ok) return;
    }

    onOpenChange(false);
  }

  const isEditing = mode === "edit" || mode === "create";

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          void handleClose();
        } else {
          onOpenChange(true);
        }
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs data-[state=open]:animate-in data-[state=closed]:animate-out" />
        <DialogPrimitive.Content
          className={
            "fixed inset-x-0 bottom-0 z-50 flex h-[86dvh] max-h-[90dvh] flex-col rounded-t-2xl border-t border-border bg-card text-card-foreground shadow-2xl focus:outline-none " +
            "md:inset-y-0 md:right-0 md:left-auto md:top-0 md:h-full md:max-h-none md:w-[46vw] md:min-w-[440px] md:max-w-[720px] md:rounded-none md:rounded-l-2xl md:border-l md:border-t-0"
          }
        >
          {/* Mobile Bottom Sheet Handle */}
          <div className="flex justify-center pt-2.5 pb-1 md:hidden">
            <div className="h-1.5 w-10 rounded-full bg-muted-foreground/30" />
          </div>

          {/* Sticky Panel Header */}
          <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={isEditing ? "default" : "secondary"}>
                  {mode === "create"
                    ? "New Summary"
                    : mode === "edit"
                      ? "Editing"
                      : "Journal View"}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {selectedZone} Cross Zone
                </span>
              </div>
              <DialogPrimitive.Title className="truncate text-lg font-semibold leading-tight">
                {formatPeriodLabel(formYear, formMonth)}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="sr-only">
                Monthly ministry summary panel for {selectedZone}
              </DialogPrimitive.Description>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {isEditing && canModify && (
                <AutosaveIndicator
                  status={saveStatus}
                  onRetry={() => void performSave()}
                />
              )}

              {mode === "view" && canModify && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onModeChange("edit")}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </Button>
              )}

              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => void handleClose()}
                disabled={isClosingSave}
                aria-label="Close panel"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Period Selector Bar (Edit / Create mode) */}
          {isEditing && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/30 px-5 py-3">
              <span className="text-xs font-medium text-muted-foreground">
                Summary Period
              </span>
              <div className="flex items-center gap-2">
                <Select
                  value={String(formMonth)}
                  onValueChange={(val) =>
                    void handlePeriodChange(formYear, Number(val))
                  }
                >
                  <SelectTrigger className="h-8 w-36 text-xs" aria-label="Select month">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MONTH_NAMES.map((name, idx) => (
                      <SelectItem key={name} value={String(idx + 1)}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={String(formYear)}
                  onValueChange={(val) =>
                    void handlePeriodChange(Number(val), formMonth)
                  }
                >
                  <SelectTrigger className="h-8 w-24 text-xs" aria-label="Select year">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {yearOptions.map((y) => (
                      <SelectItem key={y} value={String(y)}>
                        {y}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {/* Scrollable Panel Body */}
          <div className="flex-1 overflow-y-auto px-5 py-5">
            {mode === "view" ? (
              <div className="space-y-4">
                {SUMMARY_QUESTIONS.map((q) => {
                  const text = activeSummary?.[q.key] ?? "";
                  return (
                    <div
                      key={q.key}
                      className="rounded-xl border border-border bg-muted/20 p-4"
                    >
                      <p className="text-xs font-semibold text-muted-foreground">
                        {q.number}. {q.title}
                      </p>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">
                        {text || (
                          <span className="italic text-muted-foreground">
                            No response recorded.
                          </span>
                        )}
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-6">
                {SUMMARY_QUESTIONS.map((q) => {
                  const prevText = previousMonthSummary?.[q.key] ?? "";
                  return (
                    <div key={q.key} className="space-y-2">
                      <Label
                        htmlFor={`panel-summary-${q.key}`}
                        className="block text-sm font-semibold leading-snug"
                      >
                        {q.number}. {q.title}
                      </Label>

                      <div className="space-y-1.5">
                        <span className="block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                          Current Month ({formatPeriodLabel(formYear, formMonth)})
                        </span>
                        <textarea
                          id={`panel-summary-${q.key}`}
                          rows={3}
                          value={fields[q.key]}
                          onChange={(e) =>
                            handleFieldChange(q.key, e.target.value)
                          }
                          disabled={!canModify}
                          placeholder={q.placeholder}
                          className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                        />
                      </div>

                      {/* Previous Month Comparison beneath each field */}
                      <div className="rounded-lg border border-border/70 bg-muted/35 px-3 py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                            <Sparkles className="h-3 w-3 text-amber-500" />
                            Previous Month
                            {previousMonthSummary
                              ? ` (${formatPeriodLabel(
                                  previousMonthSummary.year,
                                  previousMonthSummary.month
                                )})`
                              : ""}
                          </span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
                          {previousMonthSummary ? (
                            prevText || (
                              <span className="italic">
                                No response recorded.
                              </span>
                            )
                          ) : (
                            <span className="italic">
                              No earlier monthly summary for {selectedZone}.
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Sticky Panel Footer */}
          <div className="flex items-center justify-between gap-3 border-t border-border bg-card px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] md:pb-3.5">
            <div className="text-xs text-muted-foreground">
              {mode === "view" ? (
                activeSummary ? (
                  <>
                    Updated{" "}
                    {new Date(activeSummary.updated_at).toLocaleDateString()}
                  </>
                ) : null
              ) : (
                <span>Drafts save automatically every few seconds</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {mode === "view" && canModify && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onModeChange("edit")}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit Summary
                </Button>
              )}
              <Button
                type="button"
                variant={isEditing ? "default" : "outline"}
                size="sm"
                onClick={() => void handleClose()}
                disabled={isClosingSave}
              >
                {isClosingSave ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Saving...
                  </>
                ) : isEditing ? (
                  "Done"
                ) : (
                  "Close"
                )}
              </Button>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function AutosaveIndicator({
  status,
  onRetry,
}: {
  status: SaveStatus;
  onRetry: () => void;
}) {
  if (status === "saving") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
        <Loader2 className="h-3 w-3 animate-spin" />
        Saving...
      </span>
    );
  }

  if (status === "saved") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
        <Check className="h-3 w-3" />
        Saved
      </span>
    );
  }

  if (status === "dirty") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        Saving...
      </span>
    );
  }

  if (status === "error") {
    return (
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-medium text-destructive hover:bg-destructive/20"
      >
        <AlertCircle className="h-3 w-3" />
        Retry save
      </button>
    );
  }

  return null;
}
