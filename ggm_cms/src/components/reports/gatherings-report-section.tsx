"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  ExternalLink,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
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

      {/* 2. Conversion Tracking + 3. Attending Gatherings but No Cross Zone */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Conversion Tracking */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Users className="h-4 w-4 text-primary" />
              Cross Zone Conversion Pipeline
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 pt-0">
            {data.conversions.map((c) => (
              <div
                key={c.gathering_id}
                className="space-y-1.5 rounded-lg border border-border bg-muted/20 p-3"
              >
                <p className="text-xs font-semibold">{c.gathering_name}</p>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <Badge variant="secondary" className="tabular-nums">
                    Attendees: {c.total_attendees}
                  </Badge>
                  <ArrowRight className="h-3 w-3 text-muted-foreground" />
                  <Badge variant="outline" className="tabular-nums">
                    Cross Zones: {c.assigned_to_cross_zones}
                  </Badge>
                  <ArrowRight className="h-3 w-3 text-muted-foreground" />
                  <Badge variant="outline" className="tabular-nums">
                    Persons of Peace: {c.persons_of_peace}
                  </Badge>
                  <ArrowRight className="h-3 w-3 text-muted-foreground" />
                  <Badge variant="outline" className="tabular-nums">
                    Members: {c.members}
                  </Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Attending Gatherings but No Cross Zone */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-sm font-semibold">
              <span className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-amber-500" />
                Attending Gatherings but No Cross Zone
              </span>
              <Badge variant="secondary" className="tabular-nums">
                {data.no_cross_zone_follow_ups.length}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {data.no_cross_zone_follow_ups.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
                Everyone attending Gatherings is connected to a Cross Zone.
              </p>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {data.no_cross_zone_follow_ups.map((person) => (
                  <div
                    key={person.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {person.full_name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {person.level} &bull; Attendance:{" "}
                        <span className="font-semibold text-foreground">
                          {person.attendance_count}
                        </span>
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className="shrink-0 border-amber-500/40 text-[11px] text-amber-600 dark:text-amber-400"
                    >
                      Needs Follow-Up
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 4. Attendance Trends Chart */}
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
