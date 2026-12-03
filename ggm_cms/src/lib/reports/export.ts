import { compareLevels } from "@/types/people";
import type { ReportPersonRow } from "@/types/reports";

export interface ExportColumnOptions {
  dateLabel?: string;
  getDateValue?: (row: ReportPersonRow) => string | null;
}

function formatDateDisplay(iso: string | null | undefined): string {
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

function buildExportRows(
  rows: ReportPersonRow[],
  options: ExportColumnOptions = {}
) {
  const dateHeader = options.dateLabel ?? "Date";
  const getDate =
    options.getDateValue ??
    ((r: ReportPersonRow) =>
      r.accepted_christ_date ??
      r.salvation_shared_date ??
      r.regular_attendee_date ??
      r.action_date ??
      r.created_at);

  const sortedRows = [...rows].sort(
    (a, b) =>
      compareLevels(a.level, b.level) ||
      a.full_name.localeCompare(b.full_name)
  );

  return sortedRows.map((row) => ({
    Name: row.full_name,
    "Cross Zone": row.cross_zone,
    Level: row.level,
    Status: row.status,
    [dateHeader]: formatDateDisplay(getDate(row)),
    "Current Action Step": row.current_action_step ?? "—",
  }));
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportReportToCsv(
  rows: ReportPersonRow[],
  filename: string,
  options: ExportColumnOptions = {}
): void {
  const formatted = buildExportRows(rows, options);
  const headers =
    formatted.length > 0
      ? Object.keys(formatted[0])
      : ["Name", "Cross Zone", "Level", "Status", options.dateLabel ?? "Date", "Current Action Step"];

  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...formatted.map((r) =>
      headers
        .map((h) => escapeCsvCell(String(r[h as keyof typeof r] ?? "")))
        .join(",")
    ),
  ];

  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  triggerDownload(blob, `${filename}.csv`);
}

export async function exportReportToExcel(
  rows: ReportPersonRow[],
  filename: string,
  sheetName = "Report",
  options: ExportColumnOptions = {}
): Promise<void> {
  const XLSX = await import("xlsx");
  const formatted = buildExportRows(rows, options);
  const worksheet = XLSX.utils.json_to_sheet(formatted);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  triggerDownload(blob, `${filename}.xlsx`);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
