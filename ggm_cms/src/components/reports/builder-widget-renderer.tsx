"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import type {
  BuilderWidgetConfig,
  BuilderWidgetResult,
} from "@/lib/reports/custom-builder-types";

const CHART_COLORS = [
  "#2563eb",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ef4444",
  "#06b6d4",
  "#ec4899",
  "#84cc16",
];

interface BuilderWidgetRendererProps {
  widget: BuilderWidgetConfig;
  result?: BuilderWidgetResult;
  isLoading?: boolean;
}

export function BuilderWidgetRenderer({
  widget,
  result,
  isLoading = false,
}: BuilderWidgetRendererProps) {
  if (isLoading && !result) {
    return (
      <div className="flex h-44 items-center justify-center text-xs text-muted-foreground">
        Loading widget data...
      </div>
    );
  }

  const total = result?.total ?? 0;
  const rows = result?.rows ?? [];

  if (widget.visualization === "Metric Card") {
    return (
      <div className="flex flex-col justify-between gap-2 py-2">
        <p className="text-4xl font-bold tracking-tight tabular-nums">
          {total.toLocaleString()}
        </p>
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <Badge variant="secondary" className="text-[10px]">
            {widget.dataSource}
          </Badge>
          {widget.groupBy !== "None" && rows[0] && (
            <span>
              Top: <strong className="text-foreground">{rows[0].label}</strong>{" "}
              ({rows[0].value.toLocaleString()})
            </span>
          )}
        </div>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
        No matching records for current filters.
      </div>
    );
  }

  if (widget.visualization === "Bar Chart") {
    return (
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows.slice(0, 12)}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11 }}
              interval={0}
              angle={rows.length > 5 ? -20 : 0}
              textAnchor={rows.length > 5 ? "end" : "middle"}
              height={rows.length > 5 ? 48 : 28}
            />
            <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
            <Tooltip />
            <Bar dataKey="value" fill="#2563eb" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (widget.visualization === "Line Chart") {
    return (
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
            <Tooltip />
            <Line
              type="monotone"
              dataKey="value"
              stroke="#10b981"
              strokeWidth={2.5}
              dot={{ r: 3 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (widget.visualization === "Pie Chart") {
    const sliceRows = rows.slice(0, 8);
    return (
      <div className="flex flex-col items-center gap-2 sm:flex-row">
        <div className="h-52 w-full sm:w-1/2">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={sliceRows}
                dataKey="value"
                nameKey="label"
                cx="50%"
                cy="50%"
                innerRadius={36}
                outerRadius={72}
                paddingAngle={2}
              >
                {sliceRows.map((entry, idx) => (
                  <Cell
                    key={entry.label}
                    fill={CHART_COLORS[idx % CHART_COLORS.length]}
                  />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="w-full space-y-1.5 sm:w-1/2">
          {sliceRows.map((entry, idx) => (
            <div
              key={entry.label}
              className="flex items-center justify-between text-xs"
            >
              <span className="flex items-center gap-2 truncate">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{
                    backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                  }}
                />
                <span className="truncate">{entry.label}</span>
              </span>
              <span className="font-semibold tabular-nums">
                {entry.value.toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (widget.visualization === "Leaderboard") {
    return (
      <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
        {rows.slice(0, 10).map((row, idx) => (
          <div
            key={row.label}
            className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2 text-xs"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <Badge
                variant={idx < 3 ? "default" : "outline"}
                className="h-5 w-6 justify-center px-0 text-[10px] tabular-nums"
              >
                #{idx + 1}
              </Badge>
              <span className="truncate font-medium">{row.label}</span>
            </div>
            <span className="font-bold tabular-nums">
              {row.value.toLocaleString()}
            </span>
          </div>
        ))}
      </div>
    );
  }

  if (widget.visualization === "Matrix Table") {
    return (
      <div className="max-h-60 overflow-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              <th className="py-1.5 pr-3 font-medium">
                {widget.groupBy === "None" ? "Metric" : widget.groupBy}
              </th>
              <th className="py-1.5 pr-3 text-right font-medium">Count</th>
              <th className="py-1.5 text-right font-medium">Share</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => {
              const pct =
                total > 0 ? Math.round((row.value / total) * 100) : 0;
              return (
                <tr key={row.label}>
                  <td className="py-1.5 pr-3 font-medium">{row.label}</td>
                  <td className="py-1.5 pr-3 text-right font-semibold tabular-nums">
                    {row.value.toLocaleString()}
                  </td>
                  <td className="py-1.5 text-right text-muted-foreground tabular-nums">
                    {pct}%
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  // Progress Bar
  const maxVal = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="max-h-60 space-y-2.5 overflow-y-auto pr-1">
      {rows.map((row) => {
        const pct = Math.round((row.value / maxVal) * 100);
        return (
          <div key={row.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="truncate font-medium">{row.label}</span>
              <span className="font-semibold tabular-nums">
                {row.value.toLocaleString()}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
