import type { UserRole } from "@/types/auth";

export type ReportBuilderType = "cross-zones" | "gatherings";

export const REPORT_BUILDER_ROLES = [
  "admin",
  "pastor",
  "level_pastor",
  "level_head",
  "cross_zone_leader",
  "leader",
] as const;

export type ReportBuilderRole = (typeof REPORT_BUILDER_ROLES)[number];

export interface ReportWidgetDefinition {
  id: string;
  reportType: ReportBuilderType;
  defaultTitle: string;
  category: string;
  description: string;
  previewKind: "metric" | "progress" | "list" | "chart";
}

export interface ReportWidgetConfig {
  id: string;
  title: string;
  visible: boolean;
  order: number;
  visibleToRoles: ReportBuilderRole[];
}

export interface ReportBuilderConfig {
  "cross-zones": ReportWidgetConfig[];
  gatherings: ReportWidgetConfig[];
}

export const CROSS_ZONE_WIDGET_CATALOG: readonly ReportWidgetDefinition[] = [
  {
    id: "kidstory",
    reportType: "cross-zones",
    defaultTitle: "Kidstory",
    category: "Current Month Activity",
    description: "Monthly Kidstory count with drill-down list.",
    previewKind: "metric",
  },
  {
    id: "nuggets_of_truth",
    reportType: "cross-zones",
    defaultTitle: "Nuggets of Truth",
    category: "Current Month Activity",
    description: "Monthly Nuggets of Truth count with drill-down list.",
    previewKind: "metric",
  },
  {
    id: "share_the_gospel",
    reportType: "cross-zones",
    defaultTitle: "Share the Gospel",
    category: "Current Month Activity",
    description: "Monthly Share the Gospel count with drill-down list.",
    previewKind: "metric",
  },
  {
    id: "seed_group",
    reportType: "cross-zones",
    defaultTitle: "Seed Group",
    category: "Current Month Activity",
    description: "Monthly Seed Group count with drill-down list.",
    previewKind: "metric",
  },
  {
    id: "visitation",
    reportType: "cross-zones",
    defaultTitle: "Visitation",
    category: "Other Action Steps",
    description: "Monthly Visitation count with drill-down list.",
    previewKind: "metric",
  },
  {
    id: "discipleship",
    reportType: "cross-zones",
    defaultTitle: "Discipleship",
    category: "Other Action Steps",
    description: "Monthly Discipleship count with drill-down list.",
    previewKind: "metric",
  },
  {
    id: "special_events",
    reportType: "cross-zones",
    defaultTitle: "Special Events",
    category: "Other Action Steps",
    description: "Monthly Special Events count with drill-down list.",
    previewKind: "metric",
  },
  {
    id: "monthly_summary_submission",
    reportType: "cross-zones",
    defaultTitle: "Monthly Summary Submission",
    category: "Compliance",
    description: "Submission progress bar across all Cross Zones.",
    previewKind: "progress",
  },
  {
    id: "cross_zones_missing_summary",
    reportType: "cross-zones",
    defaultTitle: "Cross Zones Missing Summary",
    category: "Compliance",
    description: "Expandable list of Cross Zones and leader accountability.",
    previewKind: "list",
  },
  {
    id: "spiritual_progress",
    reportType: "cross-zones",
    defaultTitle: "Spiritual Progress",
    category: "Milestones",
    description: "Regular Attendees, Gospel Shared, Accepted Christ, New Members.",
    previewKind: "metric",
  },
  {
    id: "top_performing_zones",
    reportType: "cross-zones",
    defaultTitle: "Top Performing Zones",
    category: "Growth & Charts",
    description: "Church performance cards, Cross Zone bar chart, and Level breakdown.",
    previewKind: "chart",
  },
];

export const GATHERING_WIDGET_CATALOG: readonly ReportWidgetDefinition[] = [
  {
    id: "attendance",
    reportType: "gatherings",
    defaultTitle: "Attendance",
    category: "Growth Summary",
    description: "Total Gathering attendance and breakdown cards.",
    previewKind: "metric",
  },
  {
    id: "first_time_visitors",
    reportType: "gatherings",
    defaultTitle: "First Time Visitors",
    category: "Growth Summary",
    description: "First-time Gathering attendees for the selected period.",
    previewKind: "metric",
  },
  {
    id: "returning_visitors",
    reportType: "gatherings",
    defaultTitle: "Returning Visitors",
    category: "Growth Summary",
    description: "Returning Gathering attendees for the selected period.",
    previewKind: "metric",
  },
  {
    id: "attendance_trends",
    reportType: "gatherings",
    defaultTitle: "Attendance Trends",
    category: "Trends",
    description: "Line chart of total and first-time attendance over time.",
    previewKind: "chart",
  },
  {
    id: "no_cross_zone_yet",
    reportType: "gatherings",
    defaultTitle: "No Cross Zone Yet",
    category: "Follow-Up",
    description: "Gathering attendees not yet connected to a Cross Zone.",
    previewKind: "list",
  },
  {
    id: "conversion_to_cross_zone",
    reportType: "gatherings",
    defaultTitle: "Conversion To Cross Zone",
    category: "Pipeline",
    description: "Conversion funnel from Gatherings to Cross Zones and Members.",
    previewKind: "progress",
  },
];

export function getWidgetCatalog(
  reportType: ReportBuilderType
): readonly ReportWidgetDefinition[] {
  return reportType === "cross-zones"
    ? CROSS_ZONE_WIDGET_CATALOG
    : GATHERING_WIDGET_CATALOG;
}

export function getDefaultReportBuilderConfig(): ReportBuilderConfig {
  return {
    "cross-zones": CROSS_ZONE_WIDGET_CATALOG.map((w, idx) => ({
      id: w.id,
      title: w.defaultTitle,
      visible: true,
      order: idx,
      visibleToRoles: [...REPORT_BUILDER_ROLES],
    })),
    gatherings: GATHERING_WIDGET_CATALOG.map((w, idx) => ({
      id: w.id,
      title: w.defaultTitle,
      visible: true,
      order: idx,
      visibleToRoles: [...REPORT_BUILDER_ROLES],
    })),
  };
}

function mergeWidgetList(
  saved: unknown,
  catalog: readonly ReportWidgetDefinition[]
): ReportWidgetConfig[] {
  const defaults = catalog.map((w, idx) => ({
    id: w.id,
    title: w.defaultTitle,
    visible: true,
    order: idx,
    visibleToRoles: [...REPORT_BUILDER_ROLES] as ReportBuilderRole[],
  }));

  if (!Array.isArray(saved)) return defaults;

  const savedById = new Map<string, ReportWidgetConfig>();
  for (const item of saved) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Partial<ReportWidgetConfig>;
    if (typeof raw.id !== "string") continue;
    const cat = catalog.find((c) => c.id === raw.id);
    if (!cat) continue;
    const validRoles = Array.isArray(raw.visibleToRoles)
      ? raw.visibleToRoles.filter((r): r is ReportBuilderRole =>
          (REPORT_BUILDER_ROLES as readonly string[]).includes(r)
        )
      : [...REPORT_BUILDER_ROLES];
    savedById.set(raw.id, {
      id: raw.id,
      title:
        typeof raw.title === "string" && raw.title.trim()
          ? raw.title.trim()
          : cat.defaultTitle,
      visible: typeof raw.visible === "boolean" ? raw.visible : true,
      order: typeof raw.order === "number" ? raw.order : 999,
      visibleToRoles: validRoles,
    });
  }

  return defaults
    .map((def) => savedById.get(def.id) ?? def)
    .sort((a, b) => a.order - b.order)
    .map((w, idx) => ({ ...w, order: idx }));
}

export function normalizeReportBuilderConfig(raw: unknown): ReportBuilderConfig {
  const obj =
    raw && typeof raw === "object"
      ? (raw as Record<string, unknown>)
      : {};
  return {
    "cross-zones": mergeWidgetList(
      obj["cross-zones"],
      CROSS_ZONE_WIDGET_CATALOG
    ),
    gatherings: mergeWidgetList(obj.gatherings, GATHERING_WIDGET_CATALOG),
  };
}

export function isWidgetVisibleForRole(
  widgets: readonly ReportWidgetConfig[],
  widgetId: string,
  role: UserRole
): boolean {
  const match = widgets.find((w) => w.id === widgetId);
  if (!match) return true;
  if (!match.visible) return false;
  if (role === "admin") return true;
  return match.visibleToRoles.includes(role as ReportBuilderRole);
}

export function getWidgetTitle(
  widgets: readonly ReportWidgetConfig[],
  widgetId: string,
  fallback: string
): string {
  const match = widgets.find((w) => w.id === widgetId);
  return match?.title?.trim() || fallback;
}
