import type {
  BuilderWidgetConfig,
  BuilderWidgetResult,
} from "@/lib/reports/custom-builder-types";
import type { UnifiedReportWidgetConfig } from "@/lib/reports/report-registry";

const SAMPLE_BY_SYSTEM_KEY: Record<string, BuilderWidgetResult> = {
  kidstory: { total: 48, rows: [{ label: "Kidstory", value: 48 }] },
  nuggets_of_truth: {
    total: 124,
    rows: [{ label: "Nuggets of Truth", value: 124 }],
  },
  share_the_gospel: {
    total: 86,
    rows: [{ label: "Share the Gospel", value: 86 }],
  },
  seed_group: { total: 63, rows: [{ label: "Seed Group", value: 63 }] },
  visitation: { total: 39, rows: [{ label: "Visitation", value: 39 }] },
  discipleship: { total: 52, rows: [{ label: "Discipleship", value: 52 }] },
  special_events: {
    total: 19,
    rows: [{ label: "Special Events", value: 19 }],
  },
  monthly_summary_submission: {
    total: 8,
    rows: [
      { label: "Submitted", value: 8 },
      { label: "Target", value: 10 },
    ],
  },
  cross_zones_missing_summary: {
    total: 2,
    rows: [
      { label: "Emmaus", value: 1 },
      { label: "Shiloh", value: 1 },
    ],
  },
  spiritual_progress: {
    total: 312,
    rows: [
      { label: "Regular Attendees", value: 142 },
      { label: "Gospel Shared", value: 86 },
      { label: "Accepted Christ", value: 54 },
      { label: "New Members", value: 30 },
    ],
  },
  top_performing_zones: {
    total: 245,
    rows: [
      { label: "Bethel", value: 64 },
      { label: "Jerusalem", value: 52 },
      { label: "Jordan", value: 47 },
      { label: "Mt. Moriah", value: 43 },
      { label: "Zion", value: 39 },
    ],
  },
  overall_totals: {
    total: 1240,
    rows: [
      { label: "Regular Attendees", value: 510 },
      { label: "Gospel Shared", value: 340 },
      { label: "Accepted Christ", value: 225 },
      { label: "New Members", value: 165 },
    ],
  },
  level_analytics: {
    total: 320,
    rows: [
      { label: "Adult", value: 92 },
      { label: "Young Adult", value: 64 },
      { label: "Singles", value: 48 },
      { label: "Youth", value: 58 },
      { label: "Bridging", value: 24 },
      { label: "Kids", value: 34 },
    ],
  },
  attendance: { total: 215, rows: [{ label: "Attendance", value: 215 }] },
  first_time_visitors: {
    total: 28,
    rows: [{ label: "First-Time Visitors", value: 28 }],
  },
  returning_visitors: {
    total: 42,
    rows: [{ label: "Returning Visitors", value: 42 }],
  },
  attendance_trends: {
    total: 680,
    rows: [
      { label: "Week 1", value: 155 },
      { label: "Week 2", value: 168 },
      { label: "Week 3", value: 174 },
      { label: "Week 4", value: 183 },
    ],
  },
  finished_attendance: {
    total: 342,
    rows: [
      { label: "Sunday Service (Dec 14)", value: 195 },
      { label: "JGEN Proof Service (Dec 13)", value: 68 },
      { label: "Christmas Party (Dec 10)", value: 79 },
    ],
  },
  sunday_service_trends: {
    total: 840,
    rows: [
      { label: "Dec 1", value: 195 },
      { label: "Dec 8", value: 210 },
      { label: "Dec 15", value: 218 },
      { label: "Dec 22", value: 217 },
    ],
  },
  gathering_attendance: {
    total: 190,
    rows: [
      { label: "Youth — JGEN Proof", value: 68 },
      { label: "Singles", value: 45 },
      { label: "Kids", value: 42 },
      { label: "Bridging", value: 35 },
    ],
  },
  special_event_attendance: {
    total: 340,
    rows: [
      { label: "Christmas Party 2026", value: 210 },
      { label: "Bethel Christmas Party", value: 78 },
      { label: "Youth Camp", value: 52 },
    ],
  },
  attendance_by_level: {
    total: 260,
    rows: [
      { label: "Adult & Young Adult", value: 98 },
      { label: "Youth", value: 64 },
      { label: "Singles", value: 42 },
      { label: "Kids", value: 34 },
      { label: "Bridging", value: 22 },
    ],
  },
  attendance_by_church: {
    total: 260,
    rows: [
      { label: "GGM Bagong Silang", value: 165 },
      { label: "GGM Towerville", value: 95 },
    ],
  },
};

export function getSamplePreviewResult(
  widget: Pick<
    UnifiedReportWidgetConfig,
    "systemKey" | "chartType" | "groupBy" | "title"
  >
): BuilderWidgetResult {
  if (widget.systemKey && SAMPLE_BY_SYSTEM_KEY[widget.systemKey]) {
    return SAMPLE_BY_SYSTEM_KEY[widget.systemKey]!;
  }

  if (widget.chartType === "Metric Card" && widget.groupBy === "None") {
    return {
      total: 128,
      rows: [{ label: widget.title || "Total", value: 128 }],
    };
  }

  return {
    total: 185,
    rows: [
      { label: "Bethel", value: 62 },
      { label: "Jerusalem", value: 48 },
      { label: "Jordan", value: 41 },
      { label: "Zion", value: 34 },
    ],
  };
}

export function resolveWidgetPreviewResult(
  widget: UnifiedReportWidgetConfig,
  realResults: Record<string, BuilderWidgetResult>
): { result: BuilderWidgetResult; isSample: boolean } {
  const real = realResults[widget.id];
  if (real && (real.total > 0 || real.rows.length > 0)) {
    return { result: real, isSample: false };
  }
  return {
    result: getSamplePreviewResult(widget),
    isSample: true,
  };
}

export function toBuilderWidgetConfig(
  widget: UnifiedReportWidgetConfig
): BuilderWidgetConfig {
  return {
    id: widget.id,
    title: widget.title,
    targetReport: widget.reportId as BuilderWidgetConfig["targetReport"],
    section: widget.sectionId,
    dataSource: widget.dataSource,
    visualization: widget.chartType,
    groupBy: widget.groupBy,
    filters: widget.filters,
    span: widget.span,
  };
}
