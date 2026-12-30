export const CROSS_ZONES = [
  "Bagong Silang",
  "Jerusalem",
  "Jordan",
  "Bethel",
  "Mt. Moriah",
  "Ephraim",
  "Zion",
  "Emmaus",
  "Bethany",
  "Shiloh",
] as const;

export type CrossZone = string;

export interface SatelliteChurch {
  id: string;
  name: string;
  location: string;
  map_x?: number | null;
  map_y?: number | null;
  map_lat?: number | null;
  map_lng?: number | null;
  theme_color?: string | null;
  is_main?: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CrossZoneRecord {
  id: string;
  name: string;
  satellite_church_id: string;
  leader_id?: string | null;
  leader_name?: string | null;
  leader_names?: string[];
  map_x?: number | null;
  map_y?: number | null;
  map_lat?: number | null;
  map_lng?: number | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SatelliteChurchWithZones extends SatelliteChurch {
  cross_zones: CrossZoneRecord[];
}

export interface CrossZoneImpactSummary {
  cross_zone_id: string;
  cross_zone_name: string;
  people_count: number;
  action_steps_count: number;
  monthly_summaries_count: number;
  profiles_count: number;
  can_hard_delete: boolean;
}

export const GENDERS = ["Male", "Female"] as const;
export type Gender = (typeof GENDERS)[number];

export const LEVELS = [
  "Adult",
  "Young Adult",
  "Singles",
  "Youth",
  "Bridging",
  "Kids",
] as const;
export type Level = (typeof LEVELS)[number];

export const LEVEL_SORT_ORDER: Record<Level, number> = {
  Adult: 1,
  "Young Adult": 2,
  Singles: 3,
  Youth: 4,
  Bridging: 5,
  Kids: 6,
};

export function getLevelSortOrder(level: string): number {
  return LEVEL_SORT_ORDER[level as Level] ?? 99;
}

export function compareLevels(a: string, b: string): number {
  return getLevelSortOrder(a) - getLevelSortOrder(b);
}

export const STATUSES = ["Community", "Person of Peace", "Member"] as const;
export type PersonStatus = (typeof STATUSES)[number];

export const ENGAGEMENT_STAGES = [
  "Gathering Attendee",
  "Cross Zone Contact",
  "Community",
  "Person of Peace",
  "Member",
] as const;
export type EngagementStage = (typeof ENGAGEMENT_STAGES)[number];

export const ACTION_STEPS = [
  "Share the Gospel",
  "Visitation (CARE)",
  "Nuggets of Truth",
  "Seed Group",
  "Discipleship Group",
  "Kidstory",
  "Crossover",
  "Special Events",
] as const;
export type ActionStep = (typeof ACTION_STEPS)[number];

export const SPECIAL_MINISTRY_ROLES = [
  "Worship Team",
  "Music Team",
  "Media Team",
  "Prayer Team",
  "Follow-up Team",
  "Discipleship Team",
  "Ushering Team",
] as const;
export type SpecialMinistryRole = (typeof SPECIAL_MINISTRY_ROLES)[number];

export interface Person {
  id: string;
  full_name: string;
  age: number | null;
  gender: Gender | null;
  mobile_number: string | null;
  social_media: string | null;
  cross_zone: CrossZone | null;
  level: Level;
  status: PersonStatus;
  engagement_stage?: EngagementStage;
  leadership_role?: string | null;
  special_roles?: string[];
  is_pending_profile?: boolean;
  regular_attendee_date: string | null;
  salvation_shared_date: string | null;
  accepted_christ_date: string | null;
  current_action_step: ActionStep | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreatePersonInput {
  full_name: string;
  age: number;
  gender: Gender;
  mobile_number?: string | null;
  social_media?: string | null;
  cross_zone?: CrossZone | null;
  level: Level;
  status: PersonStatus;
  engagement_stage?: EngagementStage;
  leadership_role?: string | null;
  special_roles?: string[];
  regular_attendee_date?: string | null;
  salvation_shared_date?: string | null;
  accepted_christ_date?: string | null;
  current_action_step?: ActionStep | null;
}

export type UpdatePersonInput = Partial<CreatePersonInput>;

export interface PeopleFilterParams {
  cross_zone?: CrossZone;
  search?: string;
  level?: Level | "all";
  status?: PersonStatus | "all";
  action_step?: ActionStep | "all";
  limit?: number;
  offset?: number;
}

export interface PaginatedPeopleResult {
  people: Person[];
  totalCount: number;
  limit: number;
  offset: number;
}

export const ACTION_STEP_DELETE_REASONS = [
  "Duplicate Entry",
  "Wrong Person",
  "Wrong Date",
  "Wrong Action Step",
  "Other",
] as const;
export type ActionStepDeleteReason =
  (typeof ACTION_STEP_DELETE_REASONS)[number];

export const ACTION_STEP_EDIT_WINDOW_DAYS = 30;

export function isActionStepWithinEditWindow(
  createdAt: string,
  now: Date = new Date()
): boolean {
  const createdMs = new Date(createdAt).getTime();
  if (Number.isNaN(createdMs)) return false;
  const diffMs = now.getTime() - createdMs;
  return diffMs <= ACTION_STEP_EDIT_WINDOW_DAYS * 24 * 60 * 60 * 1000;
}

export interface PersonActionStep {
  id: string;
  person_id: string;
  action_step: ActionStep;
  action_date: string;
  remarks: string | null;
  created_by: string | null;
  deleted_at?: string | null;
  deleted_by?: string | null;
  deletion_reason?: string | null;
  unlocked_at?: string | null;
  unlocked_by?: string | null;
  unlock_reason?: string | null;
  created_at: string;
  updated_at: string;
}

export interface MonthlyJourneyReport {
  year: number;
  month: number; // 1 - 12
  cross_zone: CrossZone | "all";
  salvation_shared_count: number;
  accepted_christ_count: number;
  regular_attendee_count: number;
  action_step_counts: Record<ActionStep, number>;
}

export interface CrossZoneMonthlySummary {
  id: string;
  cross_zone: CrossZone;
  year: number;
  month: number; // 1 - 12
  previous_update: string;
  challenges: string;
  next_plan: string;
  action_steps: string;
  prayer_requests: string;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface SaveMonthlySummaryInput {
  cross_zone: CrossZone;
  year: number;
  month: number;
  previous_update: string;
  challenges: string;
  next_plan: string;
  action_steps: string;
  prayer_requests: string;
}

export interface Gathering {
  id: string;
  name: string;
  levels: Level[];
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export const GATHERING_MINISTRY_NOTE_TYPES = [
  "Observation",
  "Ministry Conversation",
  "Counseling Note",
  "Follow-Up Reminder",
] as const;
export type GatheringMinistryNoteType =
  (typeof GATHERING_MINISTRY_NOTE_TYPES)[number];

export interface GatheringMinistryNote {
  id: string;
  gathering_id: string;
  person_id: string | null;
  person_name?: string | null;
  note_type: GatheringMinistryNoteType;
  content: string;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
}

export interface GatheringPersonRow extends Person {
  attendance_count: number;
  follow_up_flagged?: boolean;
}

export interface GatheringSummaryMetric {
  gathering_id: string;
  gathering_name: string;
  total_attendance: number;
  new_attendees: number;
  returning_attendees: number;
}

export interface GatheringConversionMetric {
  gathering_id: string;
  gathering_name: string;
  total_attendees: number;
  assigned_to_cross_zones: number;
  persons_of_peace: number;
  members: number;
}

export interface GatheringFollowUpPerson {
  id: string;
  full_name: string;
  level: Level;
  engagement_stage: EngagementStage;
  attendance_count: number;
  mobile_number: string | null;
}

export interface GatheringTrendPoint {
  date: string;
  label: string;
  attendance: number;
  new_attendees: number;
}

export interface GatheringReportsData {
  summaries: GatheringSummaryMetric[];
  conversions: GatheringConversionMetric[];
  no_cross_zone_follow_ups: GatheringFollowUpPerson[];
  trends: GatheringTrendPoint[];
}

export interface PersonGatheringAttendanceItem {
  id: string;
  gathering_id: string;
  gathering_name: string;
  gathering_date: string;
  is_first_time: boolean;
}

export interface PersonGatheringMembershipItem {
  id: string;
  gathering_id: string;
  gathering_name: string;
  added_at: string;
}
