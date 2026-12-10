"use client";

import * as React from "react";
import Link from "next/link";
import { ExternalLink, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { GatheringReportsData } from "@/types/people";

interface GatheringsReportSectionProps {
  data: GatheringReportsData | null;
  isLoading?: boolean;
}

export function GatheringsReportSection({
  data,
  isLoading = false,
}: GatheringsReportSectionProps) {
  if (isLoading || !data) {
    return (
      <section aria-label="Church Level Reports" className="space-y-3">
        <Skeleton className="h-5 w-40" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      </section>
    );
  }

  if (data.summaries.length === 0) return null;

  return (
    <section
      aria-label="Church Level Reports"
      className="space-y-5 border-t border-border pt-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          Church Level Reports
        </h2>
        <Button size="sm" variant="ghost" className="h-7 text-xs" asChild>
          <Link href="/church-levels">
            Open Church Levels
            <ExternalLink className="h-3 w-3" />
          </Link>
        </Button>
      </div>

      {/* 1. Attendance Summaries (Attendance, New, Returning) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data.summaries.map((item) => (
          <Card key={item.gathering_id}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">
                {item.gathering_name}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 pt-0">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-muted-foreground">
                  Attendance
                </span>
                <span className="text-2xl font-bold tabular-nums">
                  {item.total_attendance.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-border pt-2 text-xs">
                <span className="text-muted-foreground">
                  New:{" "}
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {item.new_attendees}
                  </span>
                </span>
                <span className="text-muted-foreground">
                  Returning:{" "}
                  <span className="font-semibold text-foreground">
                    {item.returning_attendees}
                  </span>
                </span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

    </section>
  );
}
