"use client";

import * as React from "react";
import { BuilderWidgetRenderer } from "@/components/reports/builder-widget-renderer";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { BuilderWidgetResult } from "@/lib/reports/custom-builder-types";
import { toBuilderWidgetConfig } from "@/lib/reports/sample-preview-data";
import {
  isVisibleForUserRole,
  type ReportPageConfig,
  type UnifiedReportWidgetConfig,
  type WidgetColorTheme,
} from "@/lib/reports/report-registry";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types/auth";

export function getWidgetThemeBorderClass(theme: WidgetColorTheme): string {
  switch (theme) {
    case "blue":
      return "border-blue-500/30";
    case "emerald":
      return "border-emerald-500/30";
    case "amber":
      return "border-amber-500/30";
    case "violet":
      return "border-violet-500/30";
    case "rose":
      return "border-rose-500/30";
    default:
      return "";
  }
}

export function getSectionGridClass(columns: 1 | 2 | 3 | 4): string {
  if (columns === 1) return "grid grid-cols-1 gap-4";
  if (columns === 2) return "grid grid-cols-1 gap-4 lg:grid-cols-2";
  if (columns === 4) return "grid grid-cols-2 gap-3 lg:grid-cols-4";
  return "grid grid-cols-1 gap-4 lg:grid-cols-3";
}

interface DynamicReportSectionsProps {
  pageConfig: ReportPageConfig;
  userRole: UserRole;
  customResults: Record<string, BuilderWidgetResult>;
  renderSystemWidget: (widget: UnifiedReportWidgetConfig) => React.ReactNode;
}

export function DynamicReportSections({
  pageConfig,
  userRole,
  customResults,
  renderSystemWidget,
}: DynamicReportSectionsProps) {
  const visibleSections = React.useMemo(
    () =>
      [...pageConfig.sections]
        .sort((a, b) => a.order - b.order)
        .filter(
          (sec) =>
            sec.visible && isVisibleForUserRole(sec.visibleToRoles, userRole)
        ),
    [pageConfig.sections, userRole]
  );

  const visibleWidgets = React.useMemo(
    () =>
      [...pageConfig.widgets]
        .sort((a, b) => a.order - b.order)
        .filter(
          (w) => w.visible && isVisibleForUserRole(w.visibleToRoles, userRole)
        ),
    [pageConfig.widgets, userRole]
  );

  return (
    <div className="space-y-6">
      {visibleSections.map((section) => {
        const sectionWidgets = visibleWidgets.filter(
          (w) => w.sectionId === section.id
        );
        if (sectionWidgets.length === 0) return null;

        return (
          <section key={section.id} className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {section.title}
            </h2>

            <div className={getSectionGridClass(section.columns)}>
              {sectionWidgets.map((widget) => {
                if (widget.isSystem) {
                  return (
                    <React.Fragment key={widget.id}>
                      {renderSystemWidget(widget)}
                    </React.Fragment>
                  );
                }

                const spanClass =
                  section.columns === 1
                    ? ""
                    : widget.span >= 3
                      ? "lg:col-span-full"
                      : widget.span === 2 && section.columns >= 2
                        ? "lg:col-span-2"
                        : "";

                return (
                  <Card
                    key={widget.id}
                    className={cn(
                      spanClass,
                      getWidgetThemeBorderClass(widget.colorTheme)
                    )}
                  >
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-semibold">
                        {widget.title}
                      </CardTitle>
                      {widget.description && (
                        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
                          <span>{widget.description}</span>
                          {widget.filters.eventType &&
                            widget.filters.eventType !== "all" && (
                              <Badge
                                variant="outline"
                                className="px-1.5 py-0 text-[10px]"
                              >
                                {widget.filters.eventType}
                              </Badge>
                            )}
                        </div>
                      )}
                    </CardHeader>
                    <CardContent>
                      <BuilderWidgetRenderer
                        widget={toBuilderWidgetConfig(widget)}
                        result={customResults[widget.id]}
                      />
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
