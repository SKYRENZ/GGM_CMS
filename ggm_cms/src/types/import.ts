import type {
  ActionStep,
  CrossZone,
  Gender,
  Level,
  PersonStatus,
} from "@/types/people";

export type DuplicateStrategy =
  | "skip"
  | "update"
  | "import_as_new";

export type ImportField =
  | "full_name"
  | "cross_zone"
  | "level"
  | "status"
  | "regular_attendee_date"
  | "salvation_shared_date"
  | "accepted_christ_date"
  | "current_action_step"
  | "action_date"
  | "age"
  | "gender";

export interface ValidationIssue {
  field: ImportField;
  label: string;
  rawValue: string;
  message: string;
  suggestion: string | null;
}

export interface ParsedImportRow {
  id: string; // client-side unique row key (e.g. `${sheetName}:${rowNumber}`)
  rowNumber: number; // 1-based Excel row number
  sheetName: string;
  full_name: string;
  level_raw: string;
  status_raw: string;
  cross_zone_raw: string;
  regular_attendee_date_raw: string;
  salvation_shared_date_raw: string;
  accepted_christ_date_raw: string;
  current_action_step_raw: string;
  action_date_raw: string;
  age_raw: string;
  gender_raw: string;
  mobile_number: string | null;
  social_media: string | null;
  remarks: string | null;
  // Canonicalized values (null when invalid or empty)
  cross_zone: CrossZone | null;
  level: Level | null;
  status: PersonStatus | null;
  regular_attendee_date: string | null;
  salvation_shared_date: string | null;
  accepted_christ_date: string | null;
  current_action_step: ActionStep | null;
  action_date: string | null;
  age: number;
  gender: Gender;
  // Validation & duplicate state
  errors: ValidationIssue[];
  isValid: boolean;
  duplicateOfId: string | null;
  duplicateSource: "database" | "file" | null;
}

export interface ParsedWorkbookInfo {
  fileName: string;
  sheetNames: string[];
  rowsBySheet: Record<string, ParsedImportRow[]>;
}

export interface DuplicateCheckMatch {
  rowId: string;
  existingPersonId: string;
}

export interface BulkImportRowPayload {
  rowId: string;
  rowNumber: number;
  sheetName: string;
  full_name: string;
  age: number;
  gender: Gender;
  mobile_number: string | null;
  social_media: string | null;
  cross_zone: CrossZone;
  level: Level;
  status: PersonStatus;
  regular_attendee_date: string | null;
  salvation_shared_date: string | null;
  accepted_christ_date: string | null;
  current_action_step: ActionStep | null;
  action_date: string | null;
  remarks: string | null;
  duplicateOfId: string | null;
}

export interface BulkImportResult {
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  actionStepsCreatedCount: number;
  failedRows: Array<{
    rowNumber: number;
    sheetName: string;
    fullName: string;
    error: string;
  }>;
}
