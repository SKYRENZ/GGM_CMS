import * as XLSX from "xlsx";
import {
  ACTION_STEPS,
  CROSS_ZONES,
  GENDERS,
  LEVELS,
  STATUSES,
  type ActionStep,
  type Gender,
} from "@/types/people";
import type {
  ParsedImportRow,
  ParsedWorkbookInfo,
  ValidationIssue,
} from "@/types/import";

export const SUPPORTED_IMPORT_EXTENSIONS = [".xlsx", ".xls", ".csv"] as const;

type CanonicalColumnKey =
  | "full_name"
  | "level"
  | "status"
  | "cross_zone"
  | "regular_attendee_date"
  | "salvation_shared_date"
  | "accepted_christ_date"
  | "current_action_step"
  | "action_date"
  | "age"
  | "gender"
  | "mobile_number"
  | "social_media"
  | "remarks";

const HEADER_ALIASES: Record<CanonicalColumnKey, string[]> = {
  full_name: [
    "name",
    "full name",
    "fullname",
    "full_name",
    "person",
    "person name",
    "member name",
  ],
  level: ["level", "ministry level", "age group", "group"],
  status: ["status", "ministry status", "classification"],
  cross_zone: ["cross zone", "cross_zone", "crosszone", "zone", "cz"],
  regular_attendee_date: [
    "regular attendee date",
    "regular_attendee_date",
    "regular attendee",
    "reg attendee date",
    "regular date",
  ],
  salvation_shared_date: [
    "gospel shared date",
    "gospel shared",
    "salvation shared date",
    "salvation_shared_date",
    "salvation shared",
    "shared date",
  ],
  accepted_christ_date: [
    "accepted christ date",
    "accepted_christ_date",
    "accepted christ",
    "decision date",
    "salvation date",
  ],
  current_action_step: [
    "current action step",
    "current_action_step",
    "action step",
    "action_step",
    "next step",
  ],
  action_date: [
    "action date",
    "action_date",
    "action step date",
    "step date",
  ],
  age: ["age"],
  gender: ["gender", "sex"],
  mobile_number: [
    "mobile number",
    "mobile_number",
    "mobile",
    "phone",
    "phone number",
    "contact",
    "contact number",
  ],
  social_media: ["social media", "social_media", "facebook", "fb"],
  remarks: ["remarks", "notes", "comment", "comments"],
};

function normalizeToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

function normalizeForMatch(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Computes Levenshtein edit distance between two strings.
 */
function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);

  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }

  return dp[n];
}

/**
 * Finds the best fuzzy match from an allowed list of canonical values.
 * Returns null if no reasonable match exists.
 */
export function findBestSuggestion<T extends string>(
  rawValue: string,
  allowed: readonly T[]
): T | null {
  const cleaned = normalizeToken(rawValue);
  if (!cleaned) return null;

  const strippedInput = normalizeForMatch(rawValue);
  let bestCandidate: T | null = null;
  let bestScore = -1;

  for (const candidate of allowed) {
    const candToken = normalizeToken(candidate);
    const candStripped = normalizeForMatch(candidate);

    if (candToken === cleaned || candStripped === strippedInput) {
      return candidate;
    }

    // Substring containment boost (e.g. "Visitation" -> "Visitation (CARE)")
    if (
      candToken.includes(cleaned) ||
      cleaned.includes(candToken) ||
      candStripped.includes(strippedInput)
    ) {
      const lengthRatio =
        Math.min(strippedInput.length, candStripped.length) /
        Math.max(strippedInput.length, candStripped.length, 1);
      const score = 0.7 + 0.3 * lengthRatio;
      if (score > bestScore) {
        bestScore = score;
        bestCandidate = candidate;
      }
      continue;
    }

    const maxLen = Math.max(strippedInput.length, candStripped.length, 1);
    const dist = levenshteinDistance(strippedInput, candStripped);
    const similarity = 1 - dist / maxLen;

    if (similarity > bestScore) {
      bestScore = similarity;
      bestCandidate = candidate;
    }
  }

  return bestScore >= 0.45 ? bestCandidate : null;
}

export function matchAllowedValue<T extends string>(
  rawValue: string,
  allowed: readonly T[]
): { match: T | null; suggestion: T | null } {
  const cleaned = normalizeToken(rawValue);
  if (!cleaned) return { match: null, suggestion: null };

  for (const candidate of allowed) {
    if (normalizeToken(candidate) === cleaned) {
      return { match: candidate, suggestion: null };
    }
    if (normalizeForMatch(candidate) === normalizeForMatch(rawValue)) {
      return { match: candidate, suggestion: null };
    }
  }

  return {
    match: null,
    suggestion: findBestSuggestion(rawValue, allowed),
  };
}

function cellToString(cell: unknown): string {
  if (cell === null || cell === undefined) return "";
  if (cell instanceof Date) {
    if (Number.isNaN(cell.getTime())) return "";
    return formatIsoDate(cell);
  }
  return String(cell).trim();
}

function formatIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Parses a date cell (JS Date, Excel serial number, or date string) into YYYY-MM-DD.
 * Returns { iso: string | null, valid: boolean }.
 */
export function parseExcelDate(cell: unknown): {
  iso: string | null;
  raw: string;
  valid: boolean;
} {
  if (cell === null || cell === undefined || cell === "") {
    return { iso: null, raw: "", valid: true };
  }

  if (cell instanceof Date) {
    if (Number.isNaN(cell.getTime())) {
      return { iso: null, raw: String(cell), valid: false };
    }
    const iso = formatIsoDate(cell);
    return { iso, raw: iso, valid: true };
  }

  if (typeof cell === "number" && Number.isFinite(cell)) {
    const parsed = XLSX.SSF.parse_date_code(cell);
    if (parsed && parsed.y >= 1900 && parsed.y <= 2100) {
      const iso = `${String(parsed.y).padStart(4, "0")}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
      return { iso, raw: iso, valid: true };
    }
    return { iso: null, raw: String(cell), valid: false };
  }

  const raw = String(cell).trim();
  if (!raw || raw === "-" || raw === "—" || raw.toLowerCase() === "n/a") {
    return { iso: null, raw: "", valid: true };
  }

  // ISO YYYY-MM-DD
  const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const d = new Date(year, month - 1, day);
    if (
      d.getFullYear() === year &&
      d.getMonth() === month - 1 &&
      d.getDate() === day
    ) {
      return { iso: formatIsoDate(d), raw, valid: true };
    }
    return { iso: null, raw, valid: false };
  }

  // MM/DD/YYYY or DD/MM/YYYY
  const slashMatch = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    let year = Number(slashMatch[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;

    // Default to MM/DD/YYYY unless first > 12 (then DD/MM/YYYY)
    const month = first > 12 ? second : first;
    const day = first > 12 ? first : second;
    const d = new Date(year, month - 1, day);
    if (
      month >= 1 &&
      month <= 12 &&
      day >= 1 &&
      day <= 31 &&
      d.getFullYear() === year &&
      d.getMonth() === month - 1 &&
      d.getDate() === day
    ) {
      return { iso: formatIsoDate(d), raw, valid: true };
    }
    return { iso: null, raw, valid: false };
  }

  // Natural date strings (e.g. "March 15, 2025", "15-Mar-2025")
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() >= 1900) {
    return { iso: formatIsoDate(parsed), raw, valid: true };
  }

  return { iso: null, raw, valid: false };
}

function matchHeaderColumn(headerText: string): CanonicalColumnKey | null {
  const norm = normalizeToken(headerText);
  if (!norm) return null;

  for (const [key, aliases] of Object.entries(HEADER_ALIASES) as Array<
    [CanonicalColumnKey, string[]]
  >) {
    if (aliases.includes(norm)) {
      return key;
    }
  }
  return null;
}

function detectHeaderRow(
  rows: unknown[][]
): { headerRowIndex: number; colMap: Partial<Record<CanonicalColumnKey, number>> } {
  let bestRowIndex = 0;
  let bestColMap: Partial<Record<CanonicalColumnKey, number>> = {};
  let bestScore = 0;

  const limit = Math.min(rows.length, 15);
  for (let r = 0; r < limit; r++) {
    const row = rows[r] ?? [];
    const colMap: Partial<Record<CanonicalColumnKey, number>> = {};
    let score = 0;

    for (let c = 0; c < row.length; c++) {
      const text = cellToString(row[c]);
      const matched = matchHeaderColumn(text);
      if (matched && colMap[matched] === undefined) {
        colMap[matched] = c;
        score += 1;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestRowIndex = r;
      bestColMap = colMap;
    }
  }

  return { headerRowIndex: bestRowIndex, colMap: bestColMap };
}

function parseGenderCell(raw: string): {
  gender: Gender;
  valid: boolean;
} {
  const norm = normalizeToken(raw);
  if (!norm) return { gender: "Male", valid: true };
  if (norm === "m" || norm === "male") return { gender: "Male", valid: true };
  if (norm === "f" || norm === "female") return { gender: "Female", valid: true };
  return { gender: "Male", valid: false };
}

function parseAgeCell(raw: string): { age: number; valid: boolean } {
  const trimmed = raw.trim();
  if (!trimmed) return { age: 0, valid: true };
  const num = Number(trimmed);
  if (!Number.isInteger(num) || num < 0 || num > 150) {
    return { age: 0, valid: false };
  }
  return { age: num, valid: true };
}

export function validateImportRow(row: ParsedImportRow): ParsedImportRow {
  const errors: ValidationIssue[] = [];

  const fullName = row.full_name.trim().replace(/\s+/g, " ");
  if (fullName.length < 2) {
    errors.push({
      field: "full_name",
      label: "Name",
      rawValue: row.full_name,
      message:
        fullName.length === 0
          ? "Name is required."
          : "Name must be at least 2 characters.",
      suggestion: null,
    });
  } else if (fullName.length > 120) {
    errors.push({
      field: "full_name",
      label: "Name",
      rawValue: row.full_name,
      message: "Name must be 120 characters or less.",
      suggestion: null,
    });
  }

  // Cross Zone
  const czResult = matchAllowedValue(row.cross_zone_raw, CROSS_ZONES);
  if (!row.cross_zone_raw.trim()) {
    errors.push({
      field: "cross_zone",
      label: "Cross Zone",
      rawValue: "",
      message: "Cross Zone is required.",
      suggestion: null,
    });
  } else if (!czResult.match) {
    errors.push({
      field: "cross_zone",
      label: "Cross Zone",
      rawValue: row.cross_zone_raw,
      message: `Invalid Cross Zone: ${row.cross_zone_raw}`,
      suggestion: czResult.suggestion,
    });
  }

  // Level
  const levelResult = matchAllowedValue(row.level_raw, LEVELS);
  if (!row.level_raw.trim()) {
    errors.push({
      field: "level",
      label: "Level",
      rawValue: "",
      message: "Level is required.",
      suggestion: null,
    });
  } else if (!levelResult.match) {
    errors.push({
      field: "level",
      label: "Level",
      rawValue: row.level_raw,
      message: `Invalid Level: ${row.level_raw}`,
      suggestion: levelResult.suggestion,
    });
  }

  // Status
  const statusResult = matchAllowedValue(row.status_raw, STATUSES);
  if (!row.status_raw.trim()) {
    errors.push({
      field: "status",
      label: "Status",
      rawValue: "",
      message: "Status is required.",
      suggestion: null,
    });
  } else if (!statusResult.match) {
    errors.push({
      field: "status",
      label: "Status",
      rawValue: row.status_raw,
      message: `Invalid Status: ${row.status_raw}`,
      suggestion: statusResult.suggestion,
    });
  }

  // Action Step (optional)
  let matchedActionStep: ActionStep | null = null;
  if (row.current_action_step_raw.trim()) {
    const stepResult = matchAllowedValue(
      row.current_action_step_raw,
      ACTION_STEPS
    );
    if (!stepResult.match) {
      errors.push({
        field: "current_action_step",
        label: "Action Step",
        rawValue: row.current_action_step_raw,
        message: `Invalid Action Step: ${row.current_action_step_raw}`,
        suggestion: stepResult.suggestion,
      });
    } else {
      matchedActionStep = stepResult.match;
    }
  }

  // Dates
  const regDate = parseExcelDate(row.regular_attendee_date_raw);
  if (!regDate.valid) {
    errors.push({
      field: "regular_attendee_date",
      label: "Regular Attendee Date",
      rawValue: row.regular_attendee_date_raw,
      message: `Invalid date format: ${row.regular_attendee_date_raw}`,
      suggestion: null,
    });
  }

  const salvDate = parseExcelDate(row.salvation_shared_date_raw);
  if (!salvDate.valid) {
    errors.push({
      field: "salvation_shared_date",
      label: "Gospel Shared Date",
      rawValue: row.salvation_shared_date_raw,
      message: `Invalid date format: ${row.salvation_shared_date_raw}`,
      suggestion: null,
    });
  }

  const accDate = parseExcelDate(row.accepted_christ_date_raw);
  if (!accDate.valid) {
    errors.push({
      field: "accepted_christ_date",
      label: "Accepted Christ Date",
      rawValue: row.accepted_christ_date_raw,
      message: `Invalid date format: ${row.accepted_christ_date_raw}`,
      suggestion: null,
    });
  }

  const actDate = parseExcelDate(row.action_date_raw);
  if (!actDate.valid) {
    errors.push({
      field: "action_date",
      label: "Action Date",
      rawValue: row.action_date_raw,
      message: `Invalid date format: ${row.action_date_raw}`,
      suggestion: null,
    });
  }

  const ageParsed = parseAgeCell(row.age_raw);
  if (!ageParsed.valid) {
    errors.push({
      field: "age",
      label: "Age",
      rawValue: row.age_raw,
      message: `Invalid Age: ${row.age_raw} (must be 0-150)`,
      suggestion: null,
    });
  }

  const genderParsed = parseGenderCell(row.gender_raw);
  if (!genderParsed.valid) {
    errors.push({
      field: "gender",
      label: "Gender",
      rawValue: row.gender_raw,
      message: `Invalid Gender: ${row.gender_raw}`,
      suggestion: findBestSuggestion(row.gender_raw, GENDERS),
    });
  }

  return {
    ...row,
    full_name: fullName,
    cross_zone: czResult.match,
    level: levelResult.match,
    status: statusResult.match,
    regular_attendee_date: regDate.iso,
    salvation_shared_date: salvDate.iso,
    accepted_christ_date: accDate.iso,
    current_action_step: matchedActionStep,
    action_date: actDate.iso,
    age: ageParsed.age,
    gender: genderParsed.gender,
    errors,
    isValid: errors.length === 0,
  };
}

/**
 * Parses an XLSX, XLS, or CSV buffer into sheets and validated rows.
 */
export function parseWorkbookBuffer(
  buffer: ArrayBuffer,
  fileName: string
): ParsedWorkbookInfo {
  const workbook = XLSX.read(buffer, {
    type: "array",
    cellDates: true,
    raw: false,
  });

  const rowsBySheet: Record<string, ParsedImportRow[]> = {};

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: "",
      blankrows: false,
    });

    if (matrix.length === 0) {
      rowsBySheet[sheetName] = [];
      continue;
    }

    const { headerRowIndex, colMap } = detectHeaderRow(matrix);
    // Check if the sheet name itself corresponds to a Cross Zone (for CROSS ZONES workbooks)
    const sheetZoneMatch = matchAllowedValue(sheetName, CROSS_ZONES).match;

    const parsedRows: ParsedImportRow[] = [];

    for (let r = headerRowIndex + 1; r < matrix.length; r++) {
      const rawRow = matrix[r] ?? [];
      const excelRowNumber = r + 1;

      const getCell = (key: CanonicalColumnKey): unknown => {
        const idx = colMap[key];
        return idx !== undefined ? rawRow[idx] : "";
      };

      const fullName = cellToString(getCell("full_name"));
      const levelRaw = cellToString(getCell("level"));
      const statusRaw = cellToString(getCell("status"));
      const crossZoneCell = cellToString(getCell("cross_zone"));
      const crossZoneRaw = crossZoneCell || sheetZoneMatch || "";
      const regDateInfo = parseExcelDate(getCell("regular_attendee_date"));
      const salvDateInfo = parseExcelDate(getCell("salvation_shared_date"));
      const accDateInfo = parseExcelDate(getCell("accepted_christ_date"));
      const actionStepRaw = cellToString(getCell("current_action_step"));
      const actionDateInfo = parseExcelDate(getCell("action_date"));
      const ageRaw = cellToString(getCell("age"));
      const genderRaw = cellToString(getCell("gender"));
      const mobileRaw = cellToString(getCell("mobile_number"));
      const socialRaw = cellToString(getCell("social_media"));
      const remarksRaw = cellToString(getCell("remarks"));

      // Skip completely empty rows
      const hasAnyValue =
        fullName ||
        levelRaw ||
        statusRaw ||
        crossZoneCell ||
        regDateInfo.raw ||
        salvDateInfo.raw ||
        accDateInfo.raw ||
        actionStepRaw;

      if (!hasAnyValue) continue;

      const baseRow: ParsedImportRow = {
        id: `${sheetName}:${excelRowNumber}`,
        rowNumber: excelRowNumber,
        sheetName,
        full_name: fullName,
        level_raw: levelRaw,
        status_raw: statusRaw,
        cross_zone_raw: crossZoneRaw,
        regular_attendee_date_raw: regDateInfo.raw,
        salvation_shared_date_raw: salvDateInfo.raw,
        accepted_christ_date_raw: accDateInfo.raw,
        current_action_step_raw: actionStepRaw,
        action_date_raw: actionDateInfo.raw,
        age_raw: ageRaw,
        gender_raw: genderRaw,
        mobile_number: mobileRaw || null,
        social_media: socialRaw || null,
        remarks: remarksRaw || null,
        cross_zone: null,
        level: null,
        status: null,
        regular_attendee_date: null,
        salvation_shared_date: null,
        accepted_christ_date: null,
        current_action_step: null,
        action_date: null,
        age: 0,
        gender: "Male",
        errors: [],
        isValid: false,
        duplicateOfId: null,
        duplicateSource: null,
      };

      parsedRows.push(validateImportRow(baseRow));
    }

    rowsBySheet[sheetName] = parsedRows;
  }

  return {
    fileName,
    sheetNames: workbook.SheetNames,
    rowsBySheet,
  };
}

export function buildDuplicateKey(
  fullName: string,
  crossZone: string,
  level: string
): string {
  const normalizedName = fullName.trim().replace(/\s+/g, " ").toLowerCase();
  return `${normalizedName}|${crossZone.trim().toLowerCase()}|${level.trim().toLowerCase()}`;
}

export function downloadImportTemplate(): void {
  const sampleRows = [
    {
      Name: "Juan Dela Cruz",
      Level: "Young Adult",
      Status: "Person of Peace",
      "Cross Zone": "Bethel",
      "Regular Attendee Date": "2026-01-15",
      "Gospel Shared Date": "2026-01-22",
      "Accepted Christ Date": "2026-02-01",
      "Current Action Step": "Seed Group",
      "Action Date": "2026-02-10",
    },
    {
      Name: "Maria Santos",
      Level: "Youth",
      Status: "Community",
      "Cross Zone": "Bagong Silang",
      "Regular Attendee Date": "",
      "Gospel Shared Date": "2026-02-05",
      "Accepted Christ Date": "",
      "Current Action Step": "Share the Gospel",
      "Action Date": "2026-02-05",
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Bethel");
  const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "GGM_Cross_Zones_Import_Template.xlsx";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
