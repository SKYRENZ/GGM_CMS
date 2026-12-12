"use client";

import * as React from "react";
import { BuilderWidgetRenderer } from "@/components/reports/builder-widget-renderer";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type {
  BuilderWidgetConfig,
  BuilderWidgetResult,
} from "@/lib/reports/custom-builder-types";
import { cn } from "@/lib/utils";

interface CustomReportSectionsProps {
  sections: string[];
  widgets: BuilderWidgetConfig[];
  results: Record<string, BuilderWidgetResult>;
}

export function CustomReportSections({
  sections,
  widgets,
  results,
}: CustomReportSectionsProps) {
  if (widgets.length === 0) {
    return null;
  }

  // Preserve configured section order, plus any widget sections not yet in the list
  const orderedSections = Array.from(
    new Set([...sections, ...widgets.map((w) => w.section)])
  );

  const grouped = orderedSections
    .map((sec) => ({
      section: sec,
      items: widgets.filter((w) => w.section === sec),
    }))
    .filter((g) => g.items.length > 0);

  if (grouped.length === 0) {
    return null;
  }

  return (
    <div className="space-y-6">
      {grouped.map((group) => (
        <section key={group.section} className="space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              {group.section}
            </h2>
            <Badge variant="outline" className="text-[10px] tabular-nums">
              {group.items.length}{" "}
              {group.items.length === 1 ? "widget" : "widgets"}
            </Badge>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {group.items.map((widget) => {
              const spanClass =
                widget.span === 3
                  ? "lg:col-span-3"
                  : widget.span === 2
                    ? "lg:col-span-2"
                    : "lg:col-span-1";

              const filterBadges: string[] = [];
              if (widget.filters.eventType && widget.filters.eventType !== "all") {
                filterBadges.push(widget.filters.eventType);
              }
              if (widget.filters.crossZone && widget.filters.crossZone !== "all") {
                filterBadges.push(widget.filters.crossZone);
              }
              if (widget.filters.church && widget.filters.church !== "all") {
                filterBadges.push(widget.filters.church);
              }
              if (widget.filters.level && widget.filters.level !== "all") {
                filterBadges.push(widget.filters.level);
              }

              return (
                <Card key={widget.id} className={cn(spanClass)}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-semibold">
                      {widget.title}
                    </CardTitle>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
                      <span>{widget.dataSource}</span>
                      {widget.groupBy !== "None" && (
                        <span>&bull; By {widget.groupBy}</span>
                      )}
                      {filterBadges.map((b) => (
                        <Badge
                          key={b}
                          variant="outline"
                          className="px-1.5 py-0 text-[10px]"
                        >
                          {b}
                        </Badge>
                      ))}
                    </div>
                  </CardHeader>
                  <CardContent>
                    <BuilderWidgetRenderer
                      widget={widget}
                      result={results[widget.id]}
                    />
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
