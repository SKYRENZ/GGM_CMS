"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Loader2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type QaCheckCategory =
  | "overlapping_ui"
  | "off_screen"
  | "hidden_control"
  | "blocked_action"
  | "modal_conflict"
  | "mobile_layout"
  | "restricted_buttons"
  | "navigation_locked"
  | "scroll_locked";

export interface TutorialQaStepResult {
  tourId: string;
  tourTitle: string;
  stepId: string;
  stepTitle: string;
  route: string;
  targetId?: string;
  status: "pass" | "warn" | "fail";
  issues: Array<{
    category: QaCheckCategory;
    severity: "warn" | "fail";
    message: string;
  }>;
}

export interface TutorialQaReport {
  ranAt: string;
  viewport: { width: number; height: number; isMobile: boolean };
  totalSteps: number;
  passed: number;
  warnings: number;
  failed: number;
  results: TutorialQaStepResult[];
}

interface TutorialQaModalProps {
  open: boolean;
  isRunning: boolean;
  progressLabel: string;
  report: TutorialQaReport | null;
  onOpenChange: (open: boolean) => void;
  onRerun: () => void;
}

export function TutorialQaModal({
  open,
  isRunning,
  progressLabel,
  report,
  onOpenChange,
  onRerun,
}: TutorialQaModalProps) {
  function handleCopyMarkdown() {
    if (!report) return;
    const lines: string[] = [
      `# Tutorial QA Validation Report (${report.ranAt})`,
      `Viewport: ${report.viewport.width}x${report.viewport.height} (${report.viewport.isMobile ? "Mobile" : "Desktop"})`,
      `Summary: ${report.passed} Passed | ${report.warnings} Warnings | ${report.failed} Failed (Total ${report.totalSteps})`,
      "",
    ];
    for (const r of report.results) {
      lines.push(
        `- [${r.status.toUpperCase()}] ${r.tourTitle} → ${r.stepTitle} (${r.route})`
      );
      for (const issue of r.issues) {
        lines.push(`  - (${issue.category}) ${issue.message}`);
      }
    }
    void navigator.clipboard?.writeText(lines.join("\n"));
    toast.success("Copied QA report to clipboard.");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-primary" />
            Tutorial QA Mode — Validation Report
          </DialogTitle>
          <DialogDescription>
            Automated checks for overlapping UI, off-screen content, hidden
            controls, blocked actions, modal conflicts, mobile layout bugs, and
            restricted buttons per module.
          </DialogDescription>
        </DialogHeader>

        {isRunning ? (
          <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-primary" />
            <p className="text-sm font-semibold">Running Tutorial QA Audit...</p>
            <p className="text-xs text-muted-foreground">{progressLabel}</p>
          </div>
        ) : report ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 p-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant="success" className="gap-1">
                  <CheckCircle2 className="h-3 w-3" />
                  {report.passed} Passed
                </Badge>
                <Badge variant="warning" className="gap-1">
                  <AlertTriangle className="h-3 w-3" />
                  {report.warnings} Warnings
                </Badge>
                <Badge variant="destructive" className="gap-1">
                  <XCircle className="h-3 w-3" />
                  {report.failed} Failed
                </Badge>
                <span className="text-muted-foreground tabular-nums">
                  {report.viewport.width}×{report.viewport.height}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1 text-xs"
                  onClick={handleCopyMarkdown}
                >
                  <Copy className="h-3 w-3" />
                  Copy
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={onRerun}
                >
                  Re-run QA
                </Button>
              </div>
            </div>

            <div className="max-h-[45vh] space-y-2 overflow-y-auto pr-1">
              {report.results.map((item) => (
                <div
                  key={`${item.tourId}-${item.stepId}`}
                  className="rounded-lg border border-border bg-card p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">
                        {item.tourTitle} · {item.stepTitle}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {item.route}
                        {item.targetId ? ` · [data-tour="${item.targetId}"]` : ""}
                      </p>
                    </div>
                    <Badge
                      variant={
                        item.status === "pass"
                          ? "success"
                          : item.status === "warn"
                            ? "warning"
                            : "destructive"
                      }
                      className="shrink-0 uppercase text-[10px]"
                    >
                      {item.status}
                    </Badge>
                  </div>
                  {item.issues.length > 0 && (
                    <ul className="mt-2 space-y-1 border-t border-border pt-1.5">
                      {item.issues.map((issue, idx) => (
                        <li
                          key={idx}
                          className={
                            issue.severity === "fail"
                              ? "text-[11px] text-rose-600 dark:text-rose-400"
                              : "text-[11px] text-amber-600 dark:text-amber-400"
                          }
                        >
                          [{issue.category}] {issue.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="py-6 text-center text-xs text-muted-foreground">
            Click Run QA to inspect all tutorials.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
