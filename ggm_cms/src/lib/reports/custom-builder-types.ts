import type { SpecialEventScope } from "@/types/attendance";

export const BUILDER_DATA_SOURCES = [
  "Attendance",
  "Action Steps",
  "Cross Zones",
  "Church Levels",
  "Members",
  "Communities",
  "Persons of Peace",
  "Special Events",
] as const;

export type BuilderDataSource = (typeof BUILDER_DATA_SOURCES)[number];

export const BUILDER_VISUALIZATIONS = [
  "Metric Card",
  "Bar Chart",
  "Line Chart",
  "Pie Chart",
  "Leaderboard",
  "Matrix Table",
  "Progress Bar",
] as const;

export type BuilderVisualization = (typeof BUILDER_VISUALIZATIONS)[number];

export const BUILDER_GROUP_BY_OPTIONS = [
  "None",
  "Cross Zone",
  "Church",
  "Level",
  "Event Type",
  "Month",
] as const;

export type BuilderGroupBy = (typeof BUILDER_GROUP_BY_OPTIONS)[number];

export interface BuilderWidgetFilters {
  dateFrom?: string;
  dateTo?: string;
  month?: string; // "all" | "1".."12"
  year?: string; // "all" | "2026"
  crossZone?: string; // "all" | zone name
  church?: string; // "all" | church name
  level?: string; // "all" | level
  eventType?: string; // "all" | event type / special event type
  eventScopes?: SpecialEventScope[]; // empty/undefined = All Scopes
  actionStepType?: string; // "all" | action step
}

export const REPORT_TARGET_PAGES = [
  { id: "cross-zones", label: "Cross Zone Reports", href: "/reports/cross-zones" },
  {
    id: "church-levels",
    label: "Church Level Reports",
    href: "/reports/church-levels",
  },
  { id: "attendance", label: "Attendance Reports", href: "/reports/attendance" },
] as const;

export type ReportTargetPage = (typeof REPORT_TARGET_PAGES)[number]["id"];

export const DEFAULT_REPORT_SECTIONS = [
  "December Activity",
  "Christmas Events",
  "Monthly Summary",
  "Overall Totals",
] as const;

export interface BuilderWidgetConfig {
  id: string;
  title: string;
  targetReport: ReportTargetPage;
  section: string;
  dataSource: BuilderDataSource;
  visualization: BuilderVisualization;
  groupBy: BuilderGroupBy;
  filters: BuilderWidgetFilters;
  span: 1 | 2 | 3;
}

export interface CustomReportDesignerConfig {
  sectionsByTarget: Record<ReportTargetPage, string[]>;
  widgets: BuilderWidgetConfig[];
  updatedAt: string;
}

export interface SavedReportDashboard {
  id: string;
  name: string;
  description: string;
  widgets: BuilderWidgetConfig[];
  updatedAt: string;
}

export interface BuilderWidgetResultRow {
  label: string;
  value: number;
}

export interface BuilderWidgetResult {
  total: number;
  rows: BuilderWidgetResultRow[];
}

export function getDefaultReportDesignerConfig(): CustomReportDesignerConfig {
  return {
    sectionsByTarget: {
      "cross-zones": [
        "Christmas Events",
        "December Activity",
        "Monthly Summary",
        "Overall Totals",
      ],
      "church-levels": [
        "Christmas Events",
        "Monthly Summary",
        "Overall Totals",
      ],
      attendance: ["Christmas Events", "December Activity", "Overall Totals"],
    },
    updatedAt: new Date().toISOString(),
    widgets: [
      {
        id: "cz-christmas-attendance",
        title: "Christmas Attendance",
        targetReport: "cross-zones",
        section: "Christmas Events",
        dataSource: "Attendance",
        visualization: "Metric Card",
        groupBy: "None",
        filters: { eventType: "Christmas Party" },
        span: 1,
      },
      {
        id: "cz-christmas-by-zone",
        title: "Christmas Attendance By Zone",
        targetReport: "cross-zones",
        section: "Christmas Events",
        dataSource: "Attendance",
        visualization: "Bar Chart",
        groupBy: "Cross Zone",
        filters: { eventType: "Christmas Party" },
        span: 2,
      },
      {
        id: "cl-youth-attendance",
        title: "Youth Attendance Summary",
        targetReport: "church-levels",
        section: "Overall Totals",
        dataSource: "Attendance",
        visualization: "Metric Card",
        groupBy: "None",
        filters: { level: "Youth" },
        span: 1,
      },
      {
        id: "att-christmas-by-level",
        title: "Christmas Attendance By Level",
        targetReport: "attendance",
        section: "Christmas Events",
        dataSource: "Attendance",
        visualization: "Progress Bar",
        groupBy: "Level",
        filters: { eventType: "Christmas Party" },
        span: 3,
      },
    ],
  };
}
