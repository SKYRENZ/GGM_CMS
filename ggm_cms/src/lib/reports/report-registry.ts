import type { UserRole } from "@/types/auth";
import type {
  BuilderDataSource,
  BuilderGroupBy,
  BuilderVisualization,
  BuilderWidgetFilters,
} from "@/lib/reports/custom-builder-types";

export const REPORT_VISIBILITY_ROLES = [
  "Admin",
  "Pastor",
  "Head Leader",
  "Leader",
  "Member",
] as const;

export type ReportVisibilityRole = (typeof REPORT_VISIBILITY_ROLES)[number];

export const WIDGET_COLOR_THEMES = [
  { id: "default", label: "Default" },
  { id: "blue", label: "Blue" },
  { id: "emerald", label: "Emerald" },
  { id: "amber", label: "Amber" },
  { id: "violet", label: "Violet" },
  { id: "rose", label: "Rose" },
] as const;

export type WidgetColorTheme = (typeof WIDGET_COLOR_THEMES)[number]["id"];

export const WIDGET_CLICK_ACTIONS = [
  { id: "drilldown", label: "Open Drill-down" },
  { id: "navigate", label: "Navigate to Module" },
  { id: "none", label: "No Action" },
] as const;

export type WidgetClickAction = (typeof WIDGET_CLICK_ACTIONS)[number]["id"];

export interface ReportSectionConfig {
  id: string;
  title: string;
  columns: 1 | 2 | 3 | 4;
  visible: boolean;
  order: number;
  visibleToRoles: ReportVisibilityRole[];
  isSystem: boolean;
}

export interface UnifiedReportWidgetConfig {
  id: string;
  systemKey?: string; // Links to a built-in system widget renderer when isSystem === true
  reportId: string;
  sectionId: string;
  title: string;
  description: string;
  isSystem: boolean;
  visible: boolean;
  order: number;
  span: 1 | 2 | 3;
  colorTheme: WidgetColorTheme;
  chartType: BuilderVisualization;
  drillDownEnabled: boolean;
  clickAction: WidgetClickAction;
  dataSource: BuilderDataSource;
  groupBy: BuilderGroupBy;
  filters: BuilderWidgetFilters;
  visibleToRoles: ReportVisibilityRole[];
}

export interface ReportPageConfig {
  reportId: string;
  sections: ReportSectionConfig[];
  widgets: UnifiedReportWidgetConfig[];
}

export interface ReportEngineConfig {
  pages: Record<string, ReportPageConfig>;
  updatedAt: string;
}

export interface ReportRegistryEntry {
  id: string;
  label: string;
  href: string;
  description: string;
  defaultSections: Array<Omit<ReportSectionConfig, "order">>;
  defaultWidgets: Array<Omit<UnifiedReportWidgetConfig, "order">>;
}

const ALL_ROLES: ReportVisibilityRole[] = [
  "Admin",
  "Pastor",
  "Head Leader",
  "Leader",
];

/**
 * Maps internal UserRole values to Report Builder visibility role buckets.
 */
export function mapUserRoleToVisibilityRole(
  role: UserRole
): ReportVisibilityRole {
  if (role === "admin") return "Admin";
  if (role === "pastor") return "Pastor";
  if (
    role === "level_pastor" ||
    role === "level_head" ||
    role === "cross_zone_leader"
  ) {
    return "Head Leader";
  }
  if (role === "leader") return "Leader";
  return "Member";
}

export function isVisibleForUserRole(
  visibleToRoles: readonly ReportVisibilityRole[],
  role: UserRole
): boolean {
  if (role === "admin") return true;
  const mapped = mapUserRoleToVisibilityRole(role);
  return visibleToRoles.includes(mapped);
}

/**
 * Central Report Registry — single source of truth for all system reports.
 * Future reports (Gatherings, Sunday Service, Visitors, Ministries) can be
 * registered here without modifying the Report Builder architecture.
 */
export const REPORT_REGISTRY: Record<string, ReportRegistryEntry> = {
  "cross-zones": {
    id: "cross-zones",
    label: "Cross Zone Reports",
    href: "/reports/cross-zones",
    description:
      "Action steps, Monthly Summary compliance, Spiritual Progress, and Cross Zone growth.",
    defaultSections: [
      {
        id: "cz-sec-current-activity",
        title: "Current Month Activity",
        columns: 4,
        visible: true,
        visibleToRoles: [...ALL_ROLES],
        isSystem: true,
      },
      {
        id: "cz-sec-other-steps",
        title: "Other Action Steps",
        columns: 3,
        visible: true,
        visibleToRoles: [...ALL_ROLES],
        isSystem: true,
      },
      {
        id: "cz-sec-compliance",
        title: "Compliance & Missing Summary",
        columns: 2,
        visible: true,
        visibleToRoles: [...ALL_ROLES],
        isSystem: true,
      },
      {
        id: "cz-sec-milestones",
        title: "Spiritual Progress",
        columns: 4,
        visible: true,
        visibleToRoles: [...ALL_ROLES],
        isSystem: true,
      },
      {
        id: "cz-sec-growth-charts",
        title: "Growth & Charts",
        columns: 2,
        visible: true,
        visibleToRoles: [...ALL_ROLES],
        isSystem: true,
      },
      {
        id: "cz-sec-overall-totals",
        title: "Overall Totals",
        columns: 4,
        visible: true,
        visibleToRoles: [...ALL_ROLES],
        isSystem: true,
      },
      {
        id: "cz-sec-level-analytics",
        title: "Level Analytics",
        columns: 3,
        visible: true,
        visibleToRoles: [...ALL_ROLES],
        isSystem: true,
      },
    ],
    defaultWidgets: [
      {
        id: "kidstory",
        systemKey: "kidstory",
        reportId: "cross-zones",
        sectionId: "cz-sec-current-activity",
        title: "Kidstory",
        description: "Monthly Kidstory count with drill-down list.",
        isSystem: true,
        visible: true,
        span: 1,
        colorTheme: "amber",
        chartType: "Metric Card",
        drillDownEnabled: true,
        clickAction: "drilldown",
        dataSource: "Action Steps",
        groupBy: "None",
        filters: { actionStepType: "Kidstory" },
        visibleToRoles: [...ALL_ROLES],
      },
      {
        id: "nuggets_of_truth",
        systemKey: "nuggets_of_truth",
        reportId: "cross-zones",
        sectionId: "cz-sec-current-activity",
        title: "Nuggets of Truth",
        description: "Monthly Nuggets of Truth count with drill-down list.",
        isSystem: true,
        visible: true,
        span: 1,
        colorTheme: "blue",
        chartType: "Metric Card",
        drillDownEnabled: true,
        clickAction: "drilldown",
        dataSource: "Action Steps",
        groupBy: "None",
        filters: { actionStepType: "Nuggets of Truth" },
        visibleToRoles: [...ALL_ROLES],
      },
      {
        id: "share_the_gospel",
        systemKey: "share_the_gospel",
        reportId: "cross-zones",
        sectionId: "cz-sec-current-activity",
        title: "Share the Gospel",
        description: "Monthly Share the Gospel count with drill-down list.",
        isSystem: true,
        visible: true,
        span: 1,
        colorTheme: "emerald",
        chartType: "Metric Card",
        drillDownEnabled: true,
        clickAction: "drilldown",
        dataSource: "Action Steps",
        groupBy: "None",
        filters: { actionStepType: "Share the Gospel" },
        visibleToRoles: [...ALL_ROLES],
      },
      {
        id: "seed_group",
        systemKey: "seed_group",
        reportId: "cross-zones",
        sectionId: "cz-sec-current-activity",
        title: "Seed Group",
        description: "Monthly Seed Group count with drill-down list.",
        isSystem: true,
        visible: true,
        span: 1,
        colorTheme: "violet",
        chartType: "Metric Card",
        drillDownEnabled: true,
        clickAction: "drilldown",
        dataSource: "Action Steps",
        groupBy: "None",
        filters: { actionStepType: "Seed Group" },
        visibleToRoles: [...ALL_ROLES],
      },
      {
        id: "visitation",
        systemKey: "visitation",
        reportId: "cross-zones",
        sectionId: "cz-sec-other-steps",
        title: "Visitation",
        description: "Monthly Visitation (CARE) count with drill-down list.",
        isSystem: true,
        visible: true,
        span: 1,
        colorTheme: "blue",
        chartType: "Metric Card",
        drillDownEnabled: true,
        clickAction: "drilldown",
        dataSource: "Action Steps",
        groupBy: "None",
        filters: { actionStepType: "Visitation (CARE)" },
        visibleToRoles: [...ALL_ROLES],
      },
      {
        id: "discipleship",
        systemKey: "discipleship",
        reportId: "cross-zones",
        sectionId: "cz-sec-other-steps",
        title: "Discipleship",
        description: "Monthly Discipleship Group count with drill-down list.",
        isSystem: true,
        visible: true,
        span: 1,
        colorTheme: "emerald",
        chartType: "Metric Card",
        drillDownEnabled: true,
        clickAction: "drilldown",
        dataSource: "Action Steps",
        groupBy: "None",
        filters: { actionStepType: "Discipleship Group" },
        visibleToRoles: [...ALL_ROLES],
      },
      {
        id: "special_events",
        systemKey: "special_events",
        reportId: "cross-zones",
        sectionId: "cz-sec-other-steps",
        title: "Special Events",
        description: "Monthly Special Events count with drill-down list.",
        isSystem: true,
        visible: true,
        span: 1,
        colorTheme: "amber",
        chartType: "Metric Card",
        drillDownEnabled: true,
        clickAction: "drilldown",
        dataSource: "Special Events",
        groupBy: "None",
        filters: {},
        visibleToRoles: [...ALL_ROLES],
      },
      {
        id: "monthly_summary_submission",
        systemKey: "monthly_summary_submission",
        reportId: "cross-zones",
        sectionId: "cz-sec-compliance",
        title: "Monthly Summary Submission",
        description: "Submission progress bar across all Cross Zones.",
        isSystem: true,
        visible: true,
        span: 1,
        colorTheme: "emerald",
        chartType: "Progress Bar",
        drillDownEnabled: false,
        clickAction: "none",
        dataSource: "Cross Zones",
        groupBy: "Cross Zone",
        filters: {},
        visibleToRoles: [...ALL_ROLES],
      },
      {
        id: "cross_zones_missing_summary",
        systemKey: "cross_zones_missing_summary",
        reportId: "cross-zones",
        sectionId: "cz-sec-compliance",
        title: "Cross Zones Missing Summary",
        description: "Expandable list of Cross Zones and leader accountability.",
        isSystem: true,
        visible: true,
        span: 1,
        colorTheme: "rose",
        chartType: "Matrix Table",
        drillDownEnabled: false,
        clickAction: "none",
        dataSource: "Cross Zones",
        groupBy: "Cross Zone",
        filters: {},
        visibleToRoles: [...ALL_ROLES],
      },
      {
        id: "spiritual_progress",
        systemKey: "spiritual_progress",
        reportId: "cross-zones",
        sectionId: "cz-sec-milestones",
        title: "Spiritual Progress",
        description:
          "Regular Attendees, Gospel Shared, Accepted Christ, and New Members.",
        isSystem: true,
        visible: true,
        span: 3,
        colorTheme: "default",
        chartType: "Metric Card",
        drillDownEnabled: true,
        clickAction: "drilldown",
        dataSource: "Members",
        groupBy: "None",
        filters: {},
        visibleToRoles: [...ALL_ROLES],
      },
      {
        id: "top_performing_zones",
        systemKey: "top_performing_zones",
        reportId: "cross-zones",
        sectionId: "cz-sec-growth-charts",
        title: "Top Performing Zones & Charts",
        description:
          "Church performance cards, Cross Zone bar chart, and Level breakdown.",
        isSystem: true,
        visible: true,
        span: 3,
        colorTheme: "blue",
        chartType: "Bar Chart",
        drillDownEnabled: true,
        clickAction: "drilldown",
        dataSource: "Cross Zones",
        groupBy: "Cross Zone",
        filters: {},
        visibleToRoles: [...ALL_ROLES],
      },
      {
        id: "overall_totals",
        systemKey: "overall_totals",
        reportId: "cross-zones",
        sectionId: "cz-sec-overall-totals",
        title: "Overall Totals",
        description:
          "All-time Regular Attendees, Gospel Shared, Accepted Christ, and New Members.",
        isSystem: true,
        visible: true,
        span: 3,
        colorTheme: "default",
        chartType: "Metric Card",
        drillDownEnabled: true,
        clickAction: "drilldown",
        dataSource: "Members",
        groupBy: "None",
        filters: {},
        visibleToRoles: [...ALL_ROLES],
      },
      {
        id: "level_analytics",
        systemKey: "level_analytics",
        reportId: "cross-zones",
        sectionId: "cz-sec-level-analytics",
        title: "Level Analytics",
        description:
          "Clickable breakdown of people across Adult, Young Adult, Singles, Youth, Bridging, and Kids.",
        isSystem: true,
        visible: true,
        span: 3,
        colorTheme: "violet",
        chartType: "Bar Chart",
        drillDownEnabled: true,
        clickAction: "drilldown",
        dataSource: "Church Levels",
        groupBy: "Level",
        filters: {},
        visibleToRoles: [...ALL_ROLES],
      },
    ],
  },
  "church-levels": {
    id: "church-levels",
    label: "Church Level Reports",
    href: "/reports/church-levels",
    description:
      "Church level ministry metrics, conversion trends, and Cross Zone follow-ups.",
    defaultSections: [
      {
        id: "cl-sec-growth-summary",
        title: "Growth Summary",
        columns: 3,
        visible: true,
        visibleToRoles: [...ALL_ROLES],
        isSystem: true,
      },
      {
        id: "cl-sec-trends",
        title: "Trends & Analytics",
        columns: 1,
        visible: true,
        visibleToRoles: [...ALL_ROLES],
        isSystem: true,
      },
    ],
    defaultWidgets: [
      {
        id: "attendance",
        systemKey: "attendance",
        reportId: "church-levels",
        sectionId: "cl-sec-growth-summary",
        title: "Attendance",
        description: "Total Gathering attendance and breakdown cards.",
        isSystem: true,
        visible: true,
        span: 1,
        colorTheme: "blue",
        chartType: "Metric Card",
        drillDownEnabled: false,
        clickAction: "none",
        dataSource: "Church Levels",
        groupBy: "Level",
        filters: {},
        visibleToRoles: [...ALL_ROLES],
      },
      {
        id: "first_time_visitors",
        systemKey: "first_time_visitors",
        reportId: "church-levels",
        sectionId: "cl-sec-growth-summary",
        title: "First Time Visitors",
        description: "First-time Gathering attendees for the selected period.",
        isSystem: true,
        visible: true,
        span: 1,
        colorTheme: "emerald",
        chartType: "Metric Card",
        drillDownEnabled: false,
        clickAction: "none",
        dataSource: "Church Levels",
        groupBy: "Level",
        filters: {},
        visibleToRoles: [...ALL_ROLES],
      },
      {
        id: "returning_visitors",
        systemKey: "returning_visitors",
        reportId: "church-levels",
        sectionId: "cl-sec-growth-summary",
        title: "Returning Visitors",
        description: "Returning Gathering attendees for the selected period.",
        isSystem: true,
        visible: true,
        span: 1,
        colorTheme: "violet",
        chartType: "Metric Card",
        drillDownEnabled: false,
        clickAction: "none",
        dataSource: "Church Levels",
        groupBy: "Level",
        filters: {},
        visibleToRoles: [...ALL_ROLES],
      },
      {
        id: "attendance_trends",
        systemKey: "attendance_trends",
        reportId: "church-levels",
        sectionId: "cl-sec-trends",
        title: "Attendance Trends",
        description: "Line chart of total and first-time attendance over time.",
        isSystem: true,
        visible: true,
        span: 3,
        colorTheme: "blue",
        chartType: "Line Chart",
        drillDownEnabled: false,
        clickAction: "none",
        dataSource: "Church Levels",
        groupBy: "Month",
        filters: {},
        visibleToRoles: [...ALL_ROLES],
      },
    ],
  },
  attendance: {
    id: "attendance",
    label: "Attendance Reports",
    href: "/reports/attendance",
    description:
      "Sunday Service trends, Gathering attendance, Special Events, and attendance by Level & Church.",
    defaultSections: [
      {
        id: "att-sec-finished",
        title: "Finished Attendance",
        columns: 1,
        visible: true,
        visibleToRoles: [...ALL_ROLES],
        isSystem: true,
      },
      {
        id: "att-sec-sunday",
        title: "Sunday Service Trends",
        columns: 1,
        visible: true,
        visibleToRoles: [...ALL_ROLES],
        isSystem: true,
      },
      {
        id: "att-sec-events",
        title: "Gatherings & Special Events",
        columns: 2,
        visible: true,
        visibleToRoles: [...ALL_ROLES],
        isSystem: true,
      },
      {
        id: "att-sec-demographics",
        title: "Attendance by Level & Church",
        columns: 2,
        visible: true,
        visibleToRoles: [...ALL_ROLES],
        isSystem: true,
      },
    ],
    defaultWidgets: [
      {
        id: "finished_attendance",
        systemKey: "finished_attendance",
        reportId: "attendance",
        sectionId: "att-sec-finished",
        title: "Finished Attendance",
        description:
          "Recently completed attendance events with drill-down to attendee names.",
        isSystem: true,
        visible: true,
        span: 3,
        colorTheme: "blue",
        chartType: "Matrix Table",
        drillDownEnabled: true,
        clickAction: "drilldown",
        dataSource: "Attendance",
        groupBy: "Month",
        filters: {},
        visibleToRoles: [...ALL_ROLES],
      },
      {
        id: "sunday_service_trends",
        systemKey: "sunday_service_trends",
        reportId: "attendance",
        sectionId: "att-sec-sunday",
        title: "Sunday Service Attendance Trend",
        description: "Weekly Sunday Service check-in trend chart.",
        isSystem: true,
        visible: true,
        span: 3,
        colorTheme: "blue",
        chartType: "Bar Chart",
        drillDownEnabled: false,
        clickAction: "none",
        dataSource: "Attendance",
        groupBy: "Month",
        filters: { eventType: "Sunday Service" },
        visibleToRoles: [...ALL_ROLES],
      },
      {
        id: "gathering_attendance",
        systemKey: "gathering_attendance",
        reportId: "attendance",
        sectionId: "att-sec-events",
        title: "Gathering Attendance",
        description: "Check-in totals grouped by Church Level gathering.",
        isSystem: true,
        visible: true,
        span: 1,
        colorTheme: "emerald",
        chartType: "Matrix Table",
        drillDownEnabled: false,
        clickAction: "none",
        dataSource: "Attendance",
        groupBy: "Level",
        filters: { eventType: "Gathering" },
        visibleToRoles: [...ALL_ROLES],
      },
      {
        id: "special_event_attendance",
        systemKey: "special_event_attendance",
        reportId: "attendance",
        sectionId: "att-sec-events",
        title: "Recent Special Events",
        description: "Latest Special Events with directory and attendee drill-down.",
        isSystem: true,
        visible: true,
        span: 1,
        colorTheme: "amber",
        chartType: "Matrix Table",
        drillDownEnabled: true,
        clickAction: "drilldown",
        dataSource: "Special Events",
        groupBy: "Event Type",
        filters: {},
        visibleToRoles: [...ALL_ROLES],
      },
      {
        id: "attendance_by_level",
        systemKey: "attendance_by_level",
        reportId: "attendance",
        sectionId: "att-sec-demographics",
        title: "Attendance By Level",
        description: "Total attendance check-ins grouped by Personal Level.",
        isSystem: true,
        visible: true,
        span: 1,
        colorTheme: "violet",
        chartType: "Progress Bar",
        drillDownEnabled: true,
        clickAction: "drilldown",
        dataSource: "Attendance",
        groupBy: "Level",
        filters: {},
        visibleToRoles: [...ALL_ROLES],
      },
      {
        id: "attendance_by_church",
        systemKey: "attendance_by_church",
        reportId: "attendance",
        sectionId: "att-sec-demographics",
        title: "Attendance By Church",
        description: "Total attendance check-ins grouped by Satellite Church.",
        isSystem: true,
        visible: true,
        span: 1,
        colorTheme: "blue",
        chartType: "Matrix Table",
        drillDownEnabled: false,
        clickAction: "none",
        dataSource: "Attendance",
        groupBy: "Church",
        filters: {},
        visibleToRoles: [...ALL_ROLES],
      },
    ],
  },
};

export function getDefaultPageConfig(reportId: string): ReportPageConfig {
  const entry = REPORT_REGISTRY[reportId];
  if (!entry) {
    return { reportId, sections: [], widgets: [] };
  }
  return {
    reportId,
    sections: entry.defaultSections.map((s, idx) => ({ ...s, order: idx })),
    widgets: entry.defaultWidgets.map((w, idx) => ({ ...w, order: idx })),
  };
}

export function getDefaultReportEngineConfig(): ReportEngineConfig {
  const pages: Record<string, ReportPageConfig> = {};
  for (const key of Object.keys(REPORT_REGISTRY)) {
    pages[key] = getDefaultPageConfig(key);
  }
  return {
    pages,
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeReportEngineConfig(raw: unknown): ReportEngineConfig {
  const defaults = getDefaultReportEngineConfig();
  if (!raw || typeof raw !== "object") return defaults;

  const obj = raw as Partial<ReportEngineConfig>;
  const rawPages = obj.pages ?? {};
  const pages: Record<string, ReportPageConfig> = {};

  for (const reportId of Object.keys(REPORT_REGISTRY)) {
    const defPage = defaults.pages[reportId]!;
    const savedPage = rawPages[reportId];
    if (!savedPage || typeof savedPage !== "object") {
      pages[reportId] = defPage;
      continue;
    }

    // Merge system sections (guaranteeing none are lost) + preserve custom sections
    const savedSections = Array.isArray(savedPage.sections)
      ? savedPage.sections
      : [];
    const savedSecById = new Map(savedSections.map((s) => [s.id, s]));
    const mergedSections: ReportSectionConfig[] = [];

    for (const defSec of defPage.sections) {
      const saved = savedSecById.get(defSec.id);
      mergedSections.push(
        saved ? { ...defSec, ...saved, isSystem: true } : defSec
      );
    }
    for (const sec of savedSections) {
      if (!sec.isSystem && !mergedSections.some((s) => s.id === sec.id)) {
        mergedSections.push(sec);
      }
    }
    mergedSections.sort((a, b) => a.order - b.order);
    const normalizedSections = mergedSections.map((s, idx) => ({
      ...s,
      order: idx,
    }));

    // Merge system widgets (guaranteeing none are deleted) + preserve custom widgets
    const savedWidgets = Array.isArray(savedPage.widgets)
      ? savedPage.widgets
      : [];
    const savedWById = new Map(savedWidgets.map((w) => [w.id, w]));
    const mergedWidgets: UnifiedReportWidgetConfig[] = [];

    for (const defW of defPage.widgets) {
      const saved = savedWById.get(defW.id);
      mergedWidgets.push(
        saved ? { ...defW, ...saved, isSystem: true } : defW
      );
    }
    for (const w of savedWidgets) {
      if (!w.isSystem && !mergedWidgets.some((existing) => existing.id === w.id)) {
        mergedWidgets.push(w);
      }
    }
    mergedWidgets.sort((a, b) => a.order - b.order);
    const normalizedWidgets = mergedWidgets.map((w, idx) => ({
      ...w,
      order: idx,
    }));

    pages[reportId] = {
      reportId,
      sections: normalizedSections,
      widgets: normalizedWidgets,
    };
  }

  return {
    pages,
    updatedAt: obj.updatedAt ?? defaults.updatedAt,
  };
}

export function getWidgetThemeBorderClass(theme: WidgetColorTheme): string {
  switch (theme) {
    case "blue":
      return "border-blue-500/30";
    case "emerald":
      return "border-emerald-500/30";
    case "amber":
      return "border-amber-500/30";
    case "violet":
      return "border-violet-500/30";
    case "rose":
      return "border-rose-500/30";
    default:
      return "";
  }
}
