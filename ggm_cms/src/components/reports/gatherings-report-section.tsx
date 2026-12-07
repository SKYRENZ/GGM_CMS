"use client";

import * as React from "react";
import Link from "next/link";
import { ExternalLink, Sparkles } from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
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
      <section aria-label="Gathering Reports" className="space-y-3">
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
      aria-label="Gathering Reports"
      className="space-y-5 border-t border-border pt-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          Gathering Reports
        </h2>
        <Button size="sm" variant="ghost" className="h-7 text-xs" asChild>
          <Link href="/gatherings">
            Open Gatherings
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
                {item.gathering_name} Gathering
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

      {/* 2. Attendance Trends Chart */}
      {data.trends.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">
              Gathering Attendance Trends
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={data.trends}
                  margin={{ top: 8, right: 12, left: -16, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "0.5rem",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Line
                    type="monotone"
                    dataKey="attendance"
                    name="Total Attendance"
                    stroke="#2563eb"
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="new_attendees"
                    name="New Attendees"
                    stroke="#10b981"
                    strokeWidth={2}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
