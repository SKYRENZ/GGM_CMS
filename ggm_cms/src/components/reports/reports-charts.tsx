"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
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

interface ReportsChartsProps {
  charts: ReportsDashboardData["charts"];
}

export const ReportsCharts = React.memo(function ReportsCharts({
  charts,
}: ReportsChartsProps) {
  const hasZones = charts.byCrossZone.some((d) => d.count > 0);
  const levelData = charts.byLevel.filter((d) => d.count > 0);
  const hasLevels = levelData.length > 0;

  if (!hasZones && !hasLevels) {
    return null;
  }

  return (
    <div className="space-y-6">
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
