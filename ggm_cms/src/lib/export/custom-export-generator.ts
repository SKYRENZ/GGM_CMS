import type {
  CustomExportConfig,
  CustomExportResultRow,
  SelectedExportColumn,
} from "@/lib/export/custom-export-types";

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatCellValue(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "boolean") return val ? "Yes" : "No";
  return String(val);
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

function buildWorksheetMatrix(
  rows: CustomExportResultRow[],
  columns: SelectedExportColumn[]
): (string | number)[][] {
  const headers = columns.map((c) => c.label);
  const body = rows.map((row) =>
    columns.map((col) => {
      const raw = row[col.key];
      if (typeof raw === "number") return raw;
      return formatCellValue(raw);
    })
  );
  return [headers, ...body];
}

function sanitizeSheetName(raw: string, usedNames: Set<string>): string {
  const cleaned = raw.replace(/[\\/?*[\]:]/g, " ").trim() || "Sheet";
  let base = cleaned.slice(0, 31);
  let candidate = base;
  let suffix = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const tag = ` (${suffix})`;
    base = cleaned.slice(0, 31 - tag.length);
    candidate = `${base}${tag}`;
    suffix += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

export function exportCustomDataToCsv(
  rows: CustomExportResultRow[],
  config: CustomExportConfig
): void {
  const columns = config.selectedColumns;
  const headers = columns.map((c) => c.label);
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) =>
      columns
        .map((col) => escapeCsvCell(formatCellValue(row[col.key])))
        .join(",")
    ),
  ];

  const baseName = config.fileName.replace(/\.(csv|xlsx)$/i, "") || "GGM_Export";
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  triggerDownload(blob, `${baseName}.csv`);
}

export async function exportCustomDataToExcel(
  rows: CustomExportResultRow[],
  config: CustomExportConfig
): Promise<void> {
  const XLSX = await import("xlsx");
  const workbook = XLSX.utils.book_new();
  const columns = config.selectedColumns;
  const usedNames = new Set<string>();

  const appendStyledSheet = (sheetRows: CustomExportResultRow[], rawTitle: string) => {
    const matrix = buildWorksheetMatrix(sheetRows, columns);
    const worksheet = XLSX.utils.aoa_to_sheet(matrix);

    // Column widths based on header and sample cell lengths
    worksheet["!cols"] = columns.map((col, idx) => {
      let maxLen = col.label.length + 3;
      const sampleLimit = Math.min(sheetRows.length, 200);
      for (let i = 0; i < sampleLimit; i += 1) {
        const cellText = String(matrix[i + 1]?.[idx] ?? "");
        if (cellText.length + 2 > maxLen) {
          maxLen = cellText.length + 2;
        }
      }
      return { wch: Math.min(Math.max(maxLen, 12), 48) };
    });

    // Freeze top header row & enable Excel AutoFilter
    worksheet["!views"] = [{ state: "frozen", ySplit: 1 }];
    if (columns.length > 0 && matrix.length > 0) {
      const lastCol = XLSX.utils.encode_col(columns.length - 1);
      worksheet["!autofilter"] = { ref: `A1:${lastCol}${matrix.length}` };
    }

    const sheetName = sanitizeSheetName(rawTitle, usedNames);
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  };

  if (
    config.sheetSplit === "by_church" &&
    rows.some((r) => Boolean(r.satellite_church))
  ) {
    const grouped = new Map<string, CustomExportResultRow[]>();
    for (const r of rows) {
      const key = String(r.satellite_church || "Unassigned Church");
      const list = grouped.get(key) ?? [];
      list.push(r);
      grouped.set(key, list);
    }
    for (const [churchName, groupRows] of grouped.entries()) {
      appendStyledSheet(groupRows, churchName);
    }
  } else if (
    config.sheetSplit === "by_cross_zone" &&
    rows.some((r) => Boolean(r.cross_zone))
  ) {
    const grouped = new Map<string, CustomExportResultRow[]>();
    for (const r of rows) {
      const key = String(r.cross_zone || "No Cross Zone");
      const list = grouped.get(key) ?? [];
      list.push(r);
      grouped.set(key, list);
    }
    for (const [zoneName, groupRows] of grouped.entries()) {
      appendStyledSheet(groupRows, zoneName);
    }
  } else {
    appendStyledSheet(rows, "Export");
  }

  const baseName = config.fileName.replace(/\.(csv|xlsx)$/i, "") || "GGM_Export";
  const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  triggerDownload(blob, `${baseName}.xlsx`);
}
