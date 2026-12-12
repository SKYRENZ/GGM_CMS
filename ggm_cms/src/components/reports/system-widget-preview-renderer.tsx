"use client";

import * as React from "react";
import { ChevronRight } from "lucide-react";
import { BuilderWidgetRenderer } from "@/components/reports/builder-widget-renderer";
import { getWidgetThemeBorderClass } from "@/components/reports/dynamic-report-sections";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { BuilderWidgetResult } from "@/lib/reports/custom-builder-types";
import type { UnifiedReportWidgetConfig } from "@/lib/reports/report-registry";
import {
  resolveWidgetPreviewResult,
  toBuilderWidgetConfig,
} from "@/lib/reports/sample-preview-data";
import { cn } from "@/lib/utils";

/**
 * Renders a System Widget in Report Builder previews (Widget Preview Modal,
 * Section Preview Modal, and Split-Screen Layout Preview) using real data when
 * available or realistic sample fallback.
 */
export function SystemWidgetPreviewCard({
  widget,
  realResults,
  compact = false,
}: {
  widget: UnifiedReportWidgetConfig;
  realResults: Record<string, BuilderWidgetResult>;
  compact?: boolean;
}) {
  const { result, isSample } = resolveWidgetPreviewResult(widget, realResults);
  const themeClass = getWidgetThemeBorderClass(widget.colorTheme);

  // Multi-card system sections (Spiritual Progress, Overall Totals, Level Analytics)
  if (
    widget.systemKey === "spiritual_progress" ||
    widget.systemKey === "overall_totals" ||
    widget.systemKey === "level_analytics"
  ) {
    const colsClass =
      widget.systemKey === "level_analytics"
        ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
        : "grid-cols-2 lg:grid-cols-4";

    if (compact) {
      return (
        <div className="grid grid-cols-2 gap-1.5">
          {result.rows.slice(0, 4).map((r) => (
            <div
              key={r.label}
              className="rounded-md border border-border bg-muted/20 px-2 py-1.5"
            >
              <p className="truncate text-[10px] text-muted-foreground">
                {r.label}
              </p>
              <p className="text-sm font-bold tabular-nums">
                {r.value.toLocaleString()}
              </p>
            </div>
          ))}
        </div>
      );
    }

    return (
      <div className={cn("lg:col-span-full grid gap-3", colsClass)}>
        {result.rows.map((r) => (
          <div
            key={r.label}
            className={cn(
              "flex items-center justify-between rounded-xl border border-border bg-card p-4 shadow-xs",
              themeClass
            )}
          >
            <div className="min-w-0">
              <p className="text-2xl font-bold tracking-tight tabular-nums">
                {r.value.toLocaleString()}
              </p>
              <p className="mt-0.5 truncate text-xs font-medium text-muted-foreground">
                {r.label}
              </p>
            </div>
            {widget.drillDownEnabled && (
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            )}
          </div>
        ))}
      </div>
    );
  }

  // Monthly Summary Submission Progress Bar
  if (widget.systemKey === "monthly_summary_submission") {
    const submitted = result.rows[0]?.value ?? 8;
    const total = result.rows[1]?.value ?? 10;
    const pct = total > 0 ? Math.round((submitted / total) * 100) : 0;

    if (compact) {
      return (
        <div className="space-y-1.5 py-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Submitted</span>
            <span className="font-semibold tabular-nums">
              {submitted} / {total} ({pct}%)
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-emerald-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      );
    }

    return (
      <Card className={themeClass}>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold">
              {widget.title}
            </CardTitle>
            {isSample && (
              <Badge variant="outline" className="text-[10px]">
                Sample Preview
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              Cross Zones Submitted
            </span>
            <span className="font-bold tabular-nums">
              {submitted} / {total} ({pct}%)
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-emerald-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (compact) {
    if (widget.chartType === "Metric Card") {
      return (
        <div className="flex items-baseline justify-between py-1">
          <span className="text-2xl font-bold tracking-tight tabular-nums">
            {result.total.toLocaleString()}
          </span>
          <span className="text-[11px] text-muted-foreground">
            {isSample ? "Sample" : "Live"}
          </span>
        </div>
      );
    }
    return (
      <div className="max-h-40 overflow-hidden">
        <BuilderWidgetRenderer
          widget={toBuilderWidgetConfig(widget)}
          result={result}
        />
      </div>
    );
  }

  const spanClass =
    widget.span >= 3
      ? "lg:col-span-full"
      : widget.span === 2
        ? "lg:col-span-2"
        : "";

  return (
    <Card className={cn(spanClass, themeClass)}>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm font-semibold">
            {widget.title}
          </CardTitle>
          {isSample && (
            <Badge variant="outline" className="text-[10px]">
              Sample Preview
            </Badge>
          )}
        </div>
        {widget.description && (
          <p className="text-[11px] text-muted-foreground">
            {widget.description}
          </p>
        )}
      </CardHeader>
      <CardContent>
        <BuilderWidgetRenderer
          widget={toBuilderWidgetConfig(widget)}
          result={result}
        />
      </CardContent>
    </Card>
  );
}
