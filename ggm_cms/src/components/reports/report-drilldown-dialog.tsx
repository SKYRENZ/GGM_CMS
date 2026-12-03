"use client";

import * as React from "react";
import {
  Download,
  FileSpreadsheet,
  Loader2,
  Printer,
  Search,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { exportReportToCsv, exportReportToExcel } from "@/lib/reports/export";
import type { ReportPersonRow } from "@/types/reports";

export interface DrilldownConfig {
  metricKey: string;
  title: string;
  dateLabel: string;
  getDateValue: (row: ReportPersonRow) => string | null;
}

interface ReportDrilldownDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: DrilldownConfig | null;
  rows: ReportPersonRow[];
  isLoading?: boolean;
  filterSummary: string;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const datePart = iso.slice(0, 10);
  const parsed = new Date(`${datePart}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function printReportRows(
  title: string,
  filterSummary: string,
  rows: ReportPersonRow[],
  dateLabel: string,
  getDateValue: (row: ReportPersonRow) => string | null
) {
  const printWindow = window.open("", "_blank", "width=960,height=720");
  if (!printWindow) return;

  const tableRows = rows
    .map(
      (r) => `
      <tr>
        <td>${escapeHtml(r.full_name)}</td>
        <td>${escapeHtml(r.cross_zone)}</td>
        <td>${escapeHtml(r.level)}</td>
        <td>${escapeHtml(r.status)}</td>
        <td>${escapeHtml(formatDate(getDateValue(r)))}</td>
        <td>${escapeHtml(r.current_action_step ?? "—")}</td>
      </tr>`
    )
    .join("");

  printWindow.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>${escapeHtml(title)} - GGM CMS Report</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; padding: 24px; color: #0f172a; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    p { font-size: 12px; color: #475569; margin: 0 0 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; font-weight: 600; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)} (${rows.length})</h1>
  <p>GGM CMS Ministry Report &bull; ${escapeHtml(filterSummary)}</p>
  <table>
    <thead>
      <tr>
        <th>Name</th>
        <th>Cross Zone</th>
        <th>Level</th>
        <th>Status</th>
        <th>${escapeHtml(dateLabel)}</th>
        <th>Current Action Step</th>
      </tr>
    </thead>
    <tbody>
      ${tableRows || `<tr><td colspan="6">No matching records.</td></tr>`}
    </tbody>
  </table>
</body>
</html>`);
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
}

export function ReportDrilldownDialog({
  open,
  onOpenChange,
  config,
  rows,
  isLoading = false,
  filterSummary,
}: ReportDrilldownDialogProps) {
  const [search, setSearch] = React.useState("");

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) setSearch("");
      onOpenChange(nextOpen);
    },
    [onOpenChange]
  );

  const filteredRows = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.full_name.toLowerCase().includes(q) ||
        r.cross_zone.toLowerCase().includes(q) ||
        r.level.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q) ||
        (r.current_action_step ?? "").toLowerCase().includes(q)
    );
  }, [rows, search]);

  if (!config) return null;

  const safeSlug = config.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100vw-1.5rem)] max-w-4xl flex-col gap-4 p-4 sm:p-6">
        <DialogHeader className="space-y-1 pr-6">
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle className="text-lg sm:text-xl">
              {config.title}
            </DialogTitle>
            <Badge variant="secondary" className="tabular-nums">
              {filteredRows.length}
            </Badge>
          </div>
          <DialogDescription className="text-xs">
            {filterSummary}
          </DialogDescription>
        </DialogHeader>

        {/* Search & Export/Print Toolbar */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search name, cross zone, level..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
              aria-label="Search report records"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                exportReportToCsv(filteredRows, `ggm-report-${safeSlug}`, {
                  dateLabel: config.dateLabel,
                  getDateValue: config.getDateValue,
                })
              }
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                exportReportToExcel(
                  filteredRows,
                  `ggm-report-${safeSlug}`,
                  config.title,
                  {
                    dateLabel: config.dateLabel,
                    getDateValue: config.getDateValue,
                  }
                )
              }
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Excel
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                printReportRows(
                  config.title,
                  filterSummary,
                  filteredRows,
                  config.dateLabel,
                  config.getDateValue
                )
              }
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </Button>
          </div>
        </div>

        {/* Scrollable Detail View: Mobile Cards + Desktop Table */}
        <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-border">
          {isLoading ? (
            <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading matching records...
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No matching records found.
            </div>
          ) : (
            <>
              {/* Mobile Card List (no horizontal scrolling) */}
              <div className="divide-y divide-border md:hidden">
                {filteredRows.map((row) => (
                  <div key={row.id} className="space-y-1.5 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-sm">{row.full_name}</p>
                      <Badge variant="outline" className="shrink-0 text-[11px]">
                        {row.status}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span>{row.cross_zone}</span>
                      <span>&bull;</span>
                      <span>{row.level}</span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      <span className="text-muted-foreground">
                        {config.dateLabel}:{" "}
                        <span className="font-medium text-foreground">
                          {formatDate(config.getDateValue(row))}
                        </span>
                      </span>
                      {row.current_action_step && (
                        <Badge variant="secondary" className="text-[11px]">
                          {row.current_action_step}
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Cross Zone</TableHead>
                      <TableHead>Level</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>{config.dateLabel}</TableHead>
                      <TableHead>Current Action Step</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRows.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="font-medium">
                          {row.full_name}
                        </TableCell>
                        <TableCell>{row.cross_zone}</TableCell>
                        <TableCell>{row.level}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-xs">
                            {row.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {formatDate(config.getDateValue(row))}
                        </TableCell>
                        <TableCell>
                          {row.current_action_step ? (
                            <Badge variant="secondary" className="text-xs">
                              {row.current_action_step}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
