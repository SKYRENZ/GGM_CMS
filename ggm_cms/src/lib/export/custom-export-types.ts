import type { Level } from "@/types/people";

export type ExportDataSourceId =
  | "people"
  | "action_steps"
  | "monthly_summaries"
  | "attendance_records"
  | "church_level_memberships";

export type ExportScopeMode = "all" | "churches" | "zones" | "levels";

export type ExportFilterOperator =
  | "is"
  | "is_not"
  | "contains"
  | "does_not_contain"
  | "is_empty"
  | "is_not_empty"
  | "date_before"
  | "date_after"
  | "date_between";

export type ExportColumnDataType = "text" | "number" | "date" | "boolean";

export interface ExportColumnDef {
  key: string;
  defaultLabel: string;
  category: string;
  dataType: ExportColumnDataType;
  defaultSelected?: boolean;
}

export interface SelectedExportColumn {
  key: string;
  label: string;
}

export interface ExportFilterCondition {
  id: string;
  field: string;
  operator: ExportFilterOperator;
  value: string;
  valueEnd?: string;
}

export interface ExportSortConfig {
  field: string;
  direction: "asc" | "desc";
}

export type ExportFormat = "xlsx" | "csv";
export type ExcelSheetSplit = "single" | "by_church" | "by_cross_zone";

export interface CustomExportConfig {
  dataSource: ExportDataSourceId;
  scopeMode: ExportScopeMode;
  selectedChurchIds: string[];
  selectedCrossZones: string[];
  selectedLevels: Level[];
  selectedColumns: SelectedExportColumn[];
  filters: ExportFilterCondition[];
  groupBy: string[];
  sort: ExportSortConfig;
  deduplicateBy?: string;
  format: ExportFormat;
  sheetSplit: ExcelSheetSplit;
  fileName: string;
}

export interface ExportPreset {
  id: string;
  name: string;
  config: CustomExportConfig;
  updatedAt: string;
}

export interface CustomExportResultRow {
  [key: string]: string | number | boolean | null | undefined;
}

export interface CustomExportQueryResponse {
  totalCount: number;
  rows: CustomExportResultRow[];
  appliedChurchNames: string[];
  appliedCrossZones: string[];
}

export interface ExportDataSourceMeta {
  id: ExportDataSourceId;
  label: string;
  description: string;
  columns: ExportColumnDef[];
  groupableFields: string[];
  sortableFields: string[];
  defaultSortField: string;
}

export const EXPORT_FILTER_OPERATOR_LABELS: Record<
  ExportFilterOperator,
  string
> = {
  is: "Is",
  is_not: "Is Not",
  contains: "Contains",
  does_not_contain: "Does Not Contain",
  is_empty: "Is Empty",
  is_not_empty: "Is Not Empty",
  date_before: "Date Before",
  date_after: "Date After",
  date_between: "Date Between",
};

export const EXPORT_DATA_SOURCES: Record<
  ExportDataSourceId,
  ExportDataSourceMeta
> = {
  people: {
    id: "people",
    label: "People Database",
    description:
      "Community contacts, Persons of Peace, and Members with ministry, journey, and Cross Zone details.",
    defaultSortField: "full_name",
    groupableFields: [
      "satellite_church",
      "cross_zone",
      "level",
      "status",
      "engagement_stage",
      "assigned_leader",
    ],
    sortableFields: [
      "full_name",
      "satellite_church",
      "cross_zone",
      "level",
      "created_at",
      "status",
    ],
    columns: [
      {
        key: "full_name",
        defaultLabel: "Full Name",
        category: "Personal Information",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "first_name",
        defaultLabel: "First Name",
        category: "Personal Information",
        dataType: "text",
      },
      {
        key: "middle_name",
        defaultLabel: "Middle Name",
        category: "Personal Information",
        dataType: "text",
      },
      {
        key: "last_name",
        defaultLabel: "Last Name",
        category: "Personal Information",
        dataType: "text",
      },
      {
        key: "mobile_number",
        defaultLabel: "Mobile Number",
        category: "Personal Information",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "social_media",
        defaultLabel: "Social Media / Address",
        category: "Personal Information",
        dataType: "text",
      },
      {
        key: "age",
        defaultLabel: "Age",
        category: "Personal Information",
        dataType: "number",
      },
      {
        key: "gender",
        defaultLabel: "Gender",
        category: "Personal Information",
        dataType: "text",
      },
      {
        key: "satellite_church",
        defaultLabel: "Satellite Church",
        category: "Ministry Information",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "cross_zone",
        defaultLabel: "Cross Zone",
        category: "Ministry Information",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "level",
        defaultLabel: "Personal Level",
        category: "Ministry Information",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "status",
        defaultLabel: "Membership Status",
        category: "Ministry Information",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "engagement_stage",
        defaultLabel: "Engagement Stage",
        category: "Ministry Information",
        dataType: "text",
      },
      {
        key: "assigned_leader",
        defaultLabel: "Assigned Leader",
        category: "Ministry Information",
        dataType: "text",
      },
      {
        key: "leadership_role",
        defaultLabel: "Leadership Role",
        category: "Ministry Information",
        dataType: "text",
      },
      {
        key: "special_roles",
        defaultLabel: "Special Ministry Roles",
        category: "Ministry Information",
        dataType: "text",
      },
      {
        key: "current_action_step",
        defaultLabel: "Journey Progress",
        category: "Spiritual Journey",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "salvation_shared_date",
        defaultLabel: "Salvation Shared",
        category: "Spiritual Journey",
        dataType: "date",
      },
      {
        key: "accepted_christ_date",
        defaultLabel: "Accepted Christ",
        category: "Spiritual Journey",
        dataType: "date",
      },
      {
        key: "regular_attendee_date",
        defaultLabel: "Regular Attendee Date",
        category: "Spiritual Journey",
        dataType: "date",
      },
      {
        key: "is_person_of_peace",
        defaultLabel: "Person of Peace Status",
        category: "Spiritual Journey",
        dataType: "boolean",
      },
      {
        key: "is_member",
        defaultLabel: "Member Status",
        category: "Spiritual Journey",
        dataType: "boolean",
      },
      {
        key: "is_pending_profile",
        defaultLabel: "Pending Profile",
        category: "Additional Information",
        dataType: "boolean",
      },
      {
        key: "created_at",
        defaultLabel: "Date Added",
        category: "Additional Information",
        dataType: "date",
      },
      {
        key: "updated_at",
        defaultLabel: "Last Updated",
        category: "Additional Information",
        dataType: "date",
      },
    ],
  },
  action_steps: {
    id: "action_steps",
    label: "Action Steps",
    description:
      "Recorded ministry follow-up activities (Share the Gospel, Visitation, Nuggets of Truth, etc.).",
    defaultSortField: "action_date",
    groupableFields: [
      "satellite_church",
      "cross_zone",
      "level",
      "action_step",
      "assigned_leader",
    ],
    sortableFields: [
      "action_date",
      "full_name",
      "satellite_church",
      "cross_zone",
      "level",
      "action_step",
    ],
    columns: [
      {
        key: "full_name",
        defaultLabel: "Full Name",
        category: "Person",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "satellite_church",
        defaultLabel: "Satellite Church",
        category: "Ministry Information",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "cross_zone",
        defaultLabel: "Cross Zone",
        category: "Ministry Information",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "level",
        defaultLabel: "Personal Level",
        category: "Ministry Information",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "status",
        defaultLabel: "Status",
        category: "Ministry Information",
        dataType: "text",
      },
      {
        key: "assigned_leader",
        defaultLabel: "Assigned Leader",
        category: "Ministry Information",
        dataType: "text",
      },
      {
        key: "action_step",
        defaultLabel: "Action Step",
        category: "Activity Details",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "action_date",
        defaultLabel: "Action Date",
        category: "Activity Details",
        dataType: "date",
        defaultSelected: true,
      },
      {
        key: "notes",
        defaultLabel: "Remarks / Notes",
        category: "Activity Details",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "created_at",
        defaultLabel: "Date Recorded",
        category: "Additional Information",
        dataType: "date",
      },
    ],
  },
  monthly_summaries: {
    id: "monthly_summaries",
    label: "Monthly Summaries",
    description:
      "Monthly Cross Zone leader narrative reports, challenges, next plans, and prayer requests.",
    defaultSortField: "period",
    groupableFields: ["satellite_church", "cross_zone", "year"],
    sortableFields: [
      "period",
      "satellite_church",
      "cross_zone",
      "year",
      "month",
      "updated_at",
    ],
    columns: [
      {
        key: "satellite_church",
        defaultLabel: "Satellite Church",
        category: "Location",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "cross_zone",
        defaultLabel: "Cross Zone",
        category: "Location",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "assigned_leader",
        defaultLabel: "Assigned Leader",
        category: "Location",
        dataType: "text",
      },
      {
        key: "period",
        defaultLabel: "Reporting Period",
        category: "Period",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "year",
        defaultLabel: "Year",
        category: "Period",
        dataType: "number",
      },
      {
        key: "month",
        defaultLabel: "Month",
        category: "Period",
        dataType: "number",
      },
      {
        key: "previous_update",
        defaultLabel: "Previous Plan Updates",
        category: "Summary Content",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "challenges",
        defaultLabel: "Challenges",
        category: "Summary Content",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "next_plan",
        defaultLabel: "Next Plan",
        category: "Summary Content",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "action_steps",
        defaultLabel: "Action Steps",
        category: "Summary Content",
        dataType: "text",
      },
      {
        key: "prayer_requests",
        defaultLabel: "Prayer Requests",
        category: "Summary Content",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "updated_at",
        defaultLabel: "Last Updated",
        category: "Additional Information",
        dataType: "date",
      },
    ],
  },
  attendance_records: {
    id: "attendance_records",
    label: "Attendance Records",
    description:
      "Individual check-ins for Sunday Services, Gatherings, and Special Events.",
    defaultSortField: "event_date",
    groupableFields: [
      "satellite_church",
      "cross_zone",
      "level",
      "event_type",
      "event_title",
    ],
    sortableFields: [
      "event_date",
      "person_name",
      "event_title",
      "satellite_church",
      "cross_zone",
      "level",
    ],
    columns: [
      {
        key: "person_name",
        defaultLabel: "Attendee Name",
        category: "Attendee",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "satellite_church",
        defaultLabel: "Satellite Church",
        category: "Ministry Information",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "cross_zone",
        defaultLabel: "Cross Zone",
        category: "Ministry Information",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "level",
        defaultLabel: "Personal Level",
        category: "Ministry Information",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "event_title",
        defaultLabel: "Event Name",
        category: "Event Details",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "event_type",
        defaultLabel: "Event Type",
        category: "Event Details",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "event_date",
        defaultLabel: "Event Date",
        category: "Event Details",
        dataType: "date",
        defaultSelected: true,
      },
      {
        key: "event_scope",
        defaultLabel: "Event Scope",
        category: "Event Details",
        dataType: "text",
      },
      {
        key: "check_in_method",
        defaultLabel: "Check-In Method",
        category: "Check-In",
        dataType: "text",
      },
      {
        key: "checked_in_at",
        defaultLabel: "Checked In At",
        category: "Check-In",
        dataType: "date",
      },
    ],
  },
  church_level_memberships: {
    id: "church_level_memberships",
    label: "Church Level Memberships",
    description:
      "People enrolled in Church Level ministries (Adult & Young Adult, Singles, Youth, Bridging).",
    defaultSortField: "full_name",
    groupableFields: [
      "gathering_name",
      "satellite_church",
      "cross_zone",
      "level",
      "status",
    ],
    sortableFields: [
      "full_name",
      "gathering_name",
      "satellite_church",
      "cross_zone",
      "level",
      "joined_at",
    ],
    columns: [
      {
        key: "full_name",
        defaultLabel: "Full Name",
        category: "Person",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "gathering_name",
        defaultLabel: "Church Level Ministry",
        category: "Membership",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "satellite_church",
        defaultLabel: "Satellite Church",
        category: "Ministry Information",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "cross_zone",
        defaultLabel: "Cross Zone",
        category: "Ministry Information",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "level",
        defaultLabel: "Personal Level",
        category: "Ministry Information",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "status",
        defaultLabel: "Status",
        category: "Ministry Information",
        dataType: "text",
        defaultSelected: true,
      },
      {
        key: "engagement_stage",
        defaultLabel: "Engagement Stage",
        category: "Ministry Information",
        dataType: "text",
      },
      {
        key: "mobile_number",
        defaultLabel: "Mobile Number",
        category: "Person",
        dataType: "text",
      },
      {
        key: "follow_up_flagged",
        defaultLabel: "Follow-Up Flagged",
        category: "Membership",
        dataType: "boolean",
      },
      {
        key: "joined_at",
        defaultLabel: "Date Joined Ministry",
        category: "Membership",
        dataType: "date",
      },
    ],
  },
};

export function getDefaultExportConfig(
  dataSource: ExportDataSourceId = "people"
): CustomExportConfig {
  const meta = EXPORT_DATA_SOURCES[dataSource];
  const defaultCols = meta.columns
    .filter((c) => c.defaultSelected)
    .map((c) => ({ key: c.key, label: c.defaultLabel }));

  const now = new Date();
  const monthName = now.toLocaleDateString("en-US", { month: "long" });
  const year = now.getFullYear();
  const sourceSlug = meta.label.replace(/\s+/g, "_");

  return {
    dataSource,
    scopeMode: "all",
    selectedChurchIds: [],
    selectedCrossZones: [],
    selectedLevels: [],
    selectedColumns:
      defaultCols.length > 0
        ? defaultCols
        : meta.columns
            .slice(0, 5)
            .map((c) => ({ key: c.key, label: c.defaultLabel })),
    filters: [],
    groupBy: [],
    sort: {
      field: meta.defaultSortField,
      direction: dataSource === "action_steps" || dataSource === "attendance_records" || dataSource === "monthly_summaries" ? "desc" : "asc",
    },
    deduplicateBy: "none",
    format: "xlsx",
    sheetSplit: "single",
    fileName: `GGM_${sourceSlug}_Export_${monthName}_${year}`,
  };
}
