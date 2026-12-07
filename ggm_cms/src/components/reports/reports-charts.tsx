"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ReportsDashboardData } from "@/types/reports";

const LEVEL_COLORS = [
  "#2563eb",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
];

const ACTIVITY_TREND_SERIES = [
  {
    key: "kidstory" as const,
    title: "Kidstory Trend",
    color: "#2563eb",
  },
  {
    key: "nuggets_of_truth" as const,
    title: "Nuggets of Truth Trend",
    color: "#0ea5e9",
  },
  {
    key: "share_the_gospel" as const,
    title: "Share the Gospel Trend",
    color: "#10b981",
  },
  {
    key: "seed_group" as const,
    title: "Seed Group Trend",
    color: "#f59e0b",
  },
];

interface ReportsChartsProps {
  charts: ReportsDashboardData["charts"];
}

export const ReportsCharts = React.memo(function ReportsCharts({
  charts,
}: ReportsChartsProps) {
  const activityTrends = charts.activityTrends ?? [];
  const hasActivityTrends = activityTrends.length > 0;
  const hasChurches = (charts.byChurch ?? []).length > 0;
  const hasZones = charts.byCrossZone.some((d) => d.count > 0);
  const levelData = charts.byLevel.filter((d) => d.count > 0);
  const hasLevels = levelData.length > 0;

  if (!hasActivityTrends && !hasChurches && !hasZones && !hasLevels) {
    return null;
  }

  return (
    <div className="space-y-6">
      {/* Section 5: Growth Trends (Ministry Movement) */}
      {hasActivityTrends && (
        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Growth Trends
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {ACTIVITY_TREND_SERIES.map((series) => (
              <Card key={series.key} className="min-w-0">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold">
                    {series.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-2">
                  <div className="h-[190px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={activityTrends}
                        margin={{ top: 8, right: 12, left: -16, bottom: 8 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                        <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip
                          contentStyle={{
                            borderRadius: "0.5rem",
                            fontSize: "12px",
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey={series.key}
                          name={series.title.replace(" Trend", "")}
                          stroke={series.color}
                          strokeWidth={2.5}
                          dot={{ r: 3 }}
                          activeDot={{ r: 5 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Breakdown Charts: Cross Zone & Level */}
      {(hasZones || hasLevels) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {hasZones && (
            <Card className="hidden min-w-0 md:block">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">
                  Activity by Cross Zone
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-2">
                <div className="h-[240px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={charts.byCrossZone}
                      margin={{ top: 8, right: 12, left: -16, bottom: 28 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                      <XAxis
                        dataKey="cross_zone"
                        tick={{ fontSize: 11 }}
                        interval={0}
                        angle={-30}
                        textAnchor="end"
                        height={56}
                      />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: "0.5rem",
                          fontSize: "12px",
                        }}
                      />
                      <Bar
                        dataKey="count"
                        name="People"
                        fill="#2563eb"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          )}

          {hasLevels && (
            <Card className="min-w-0">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">
                  Activity by Level
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-2">
                <div className="h-[210px] w-full sm:h-[240px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={levelData}
                        dataKey="count"
                        nameKey="level"
                        cx="50%"
                        cy="45%"
                        innerRadius={48}
                        outerRadius={76}
                        paddingAngle={2}
                      >
                        {levelData.map((entry, idx) => (
                          <Cell
                            key={entry.level}
                            fill={LEVEL_COLORS[idx % LEVEL_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          borderRadius: "0.5rem",
                          fontSize: "12px",
                        }}
                      />
                      <Legend
                        verticalAlign="bottom"
                        wrapperStyle={{ fontSize: "11px" }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
});
