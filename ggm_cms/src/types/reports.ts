import type {
  ActionStep,
  CrossZone,
  EngagementStage,
  Level,
  PersonStatus,
} from "@/types/people";

export type ReportStatusFilter = PersonStatus | "Member" | "all";

export interface ReportFilters {
  month: number | "all"; // 1-12 or "all"
  year: number | "all"; // e.g. 2026 or "all"
  satellite_church_id?: string | "all";
  cross_zone: CrossZone | "all";
  level: Level | "all";
  status: ReportStatusFilter;
  action_step: ActionStep | "all";
  engagement_stage?: EngagementStage | "all";
}

export type ReportMetricKey =
  | "total_people"
  | "communities"
  | "persons_of_peace"
  | "members"
  | "regular_attendees"
  | "salvation_shared"
  | "accepted_christ"
  | `action_step:${ActionStep}`
  | `level:${Level}`;

export interface ReportPersonRow {
  id: string;
  full_name: string;
  cross_zone: CrossZone;
  level: Level | "Unassigned";
  status: PersonStatus | "Member";
  engagement_stage?: EngagementStage | null;
  current_action_step: ActionStep | null;
  regular_attendee_date: string | null;
  salvation_shared_date: string | null;
  accepted_christ_date: string | null;
  action_date: string | null;
  created_at: string;
}

export interface ReportSummaryTotals {
  total_people: number;
  communities: number;
  persons_of_peace: number;
  members: number;
  regular_attendees: number;
  salvation_shared: number;
  accepted_christ: number;
  action_steps: Record<ActionStep, number>;
}

export interface CrossZoneChartPoint {
  cross_zone: CrossZone;
  count: number;
}

export interface SatelliteChurchChartPoint {
  satellite_church_id: string;
  satellite_church_name: string;
  count: number;
}

export interface LevelChartPoint {
  level: string;
  count: number;
}

export interface StatusChartPoint {
  status: "Community" | "Person of Peace" | "Member";
  count: number;
}

export interface MonthlyGrowthPoint {
  month: string; // e.g. "Jan 2026"
  sortKey: string; // e.g. "2026-01"
  communities: number;
  persons_of_peace: number;
  members: number;
}

export interface ActivityTrendPoint {
  month: string;
  sortKey: string;
  kidstory: number;
  nuggets_of_truth: number;
  share_the_gospel: number;
  seed_group: number;
}

export interface ActionStepChartPoint {
  action_step: ActionStep;
  shortLabel: string;
  count: number;
}

export interface ReportsSummaryStageData {
  summary: ReportSummaryTotals;
  appliedScope: {
    lockedChurchId?: string | null;
    lockedChurchName?: string | null;
    lockedCrossZone: CrossZone | null;
    lockedLevel: Level | null;
    scopeLabel: string;
  };
}

export interface ReportsChartsStageData {
  byChurch: SatelliteChurchChartPoint[];
  byCrossZone: CrossZoneChartPoint[];
  byLevel: LevelChartPoint[];
  monthlyGrowth: MonthlyGrowthPoint[];
  activityTrends?: ActivityTrendPoint[];
}

export interface CrossZoneMatrixRow {
  action_step: ActionStep;
  label: string;
  total: number;
  byZone: Record<string, number>;
}

export interface CrossZoneMatrixData {
  zones: string[];
  rows: CrossZoneMatrixRow[];
}

export interface ReportsDashboardData {
  summary: ReportSummaryTotals;
  charts: ReportsChartsStageData;
  appliedScope: {
    lockedChurchId?: string | null;
    lockedChurchName?: string | null;
    lockedCrossZone: CrossZone | null;
    lockedLevel: Level | null;
    scopeLabel: string;
  };
}

export type ZoneHealthStatus = "complete" | "attention" | "critical";

export type CoreActivityType =
  | "Kidstory"
  | "Nuggets of Truth"
  | "Share the Gospel"
  | "Seed Group";

export interface ZoneFollowUpItem {
  cross_zone: CrossZone;
  church_id: string;
  church_name: string;
  cross_zone_leader: string | null;
  assigned_leaders: string[];
  expected_period_label: string;
  has_monthly_summary: boolean;
  last_monthly_summary_label: string | null;
  last_monthly_summary_updated_at: string | null;
  last_action_step_date: string | null;
  missing_activities: CoreActivityType[];
  health: ZoneHealthStatus;
}

export interface FollowUpReportData {
  expected_period_label: string;
  zones: ZoneFollowUpItem[];
  missing_monthly_summary: ZoneFollowUpItem[];
  missing_by_activity: Record<CoreActivityType, ZoneFollowUpItem[]>;
}
