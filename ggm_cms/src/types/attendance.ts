export type AttendanceEventType =
  | "sunday_service"
  | "gathering"
  | "special_event";

export type CheckInMethod = "manual" | "qr";

export const ATTENDANCE_GATHERING_LEVELS = [
  "Adult & Young Adult",
  "Singles",
  "Youth",
  "Bridging",
  "Kids",
] as const;

export type AttendanceLevelBucket =
  (typeof ATTENDANCE_GATHERING_LEVELS)[number];

export const GATHERING_TYPES_BY_LEVEL: Partial<
  Record<AttendanceLevelBucket, readonly string[]>
> = {
  Youth: ["JGEN Proof Service", "Katruepa Gathering"],
};

export type AttendanceEventStatus = "Open" | "Closed";

export const SPECIAL_EVENT_SCOPES = [
  "Church-wide",
  "Church",
  "Cross Zone",
  "Church Level",
] as const;

export type SpecialEventScope = (typeof SPECIAL_EVENT_SCOPES)[number];

export const SPECIAL_EVENT_TYPES = [
  "Christmas Party",
  "Anniversary",
  "Retreat",
  "Seminar",
  "Conference",
  "Outreach",
  "Camp",
  "Leadership Meeting",
  "Water Baptism",
  "Evangelistic Campaign",
  "Other",
] as const;

export type SpecialEventTypeOption = (typeof SPECIAL_EVENT_TYPES)[number];

export const SPECIAL_EVENT_STATUSES = ["Open", "Closed", "Archived"] as const;

export type SpecialEventStatus = (typeof SPECIAL_EVENT_STATUSES)[number];

export function getEffectiveEventStatus(
  ev: Pick<AttendanceEvent, "status" | "is_archived">
): SpecialEventStatus {
  return ev.is_archived ? "Archived" : ev.status;
}

/**
 * Maps a person's Personal Level (e.g. "Adult", "Young Adult", "Kids")
 * to its Attendance Visualizer bucket (e.g. "Adult & Young Adult", "Kids").
 */
export function personalLevelToAttendanceBucket(
  level: string | null | undefined
): AttendanceLevelBucket | null {
  if (!level) return null;
  if (
    level === "Adult" ||
    level === "Young Adult" ||
    level === "Adult & Young Adult"
  ) {
    return "Adult & Young Adult";
  }
  if (
    level === "Singles" ||
    level === "Youth" ||
    level === "Bridging" ||
    level === "Kids"
  ) {
    return level;
  }
  return null;
}

export const SPECIAL_EVENT_PRESETS = [
  "Youth Camp",
  "Leadership Summit",
  "Christmas Party",
  "Evangelistic Campaign",
  "Water Baptism",
] as const;

export interface AttendanceEvent {
  id: string;
  event_type: AttendanceEventType;
  title: string;
  level: string | null;
  gathering_type: string | null;
  event_scope: SpecialEventScope | null;
  special_event_type: string | null;
  event_owner: string | null;
  owner_type?: "church_wide" | "church" | "cross_zone" | "church_level" | null;
  owner_id?: string | null;
  event_date: string;
  description: string | null;
  status: AttendanceEventStatus;
  closed_at: string | null;
  closed_by: string | null;
  is_archived: boolean;
  archived_at: string | null;
  archived_by: string | null;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AttendanceRecord {
  id: string;
  event_id: string;
  person_id: string | null;
  profile_id: string | null;
  person_name: string;
  level: string | null;
  cross_zone: string | null;
  engagement_stage: string | null;
  check_in_method: CheckInMethod;
  qr_token: string | null;
  checked_in_by: string | null;
  checked_in_at: string;
}

export interface UnifiedAttendanceSubject {
  subject_key: string;
  person_id: string | null;
  profile_id: string | null;
  name: string;
  level: string | null;
  cross_zone: string | null;
  engagement_stage: string | null;
  person_status?: string | null;
  role?: string | null;
  source: "person" | "minister";
}

export type AttendanceEventHistoryAction =
  | "Created"
  | "Edited"
  | "Closed"
  | "Reopened"
  | "Archived"
  | "Restored"
  | "Deleted";

export interface AttendanceEventHistory {
  id: string;
  event_id: string | null;
  event_title: string;
  action: AttendanceEventHistoryAction;
  performed_by: string | null;
  performed_by_name: string;
  reason: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface FinishedAttendanceEventItem {
  id: string;
  title: string;
  event_type: AttendanceEventType;
  level: string | null;
  gathering_type: string | null;
  event_scope: SpecialEventScope | null;
  special_event_type: string | null;
  event_owner: string | null;
  owner_type?: "church_wide" | "church" | "cross_zone" | "church_level" | null;
  owner_id?: string | null;
  event_date: string;
  status: AttendanceEventStatus;
  count: number;
}

export interface GatheringAttendanceDateItem {
  eventId: string;
  title: string;
  event_date: string;
  label: string;
  count: number;
}

export interface GatheringAttendanceGroup {
  level: string;
  gathering_type: string | null;
  totalCount: number;
  dates: GatheringAttendanceDateItem[];
}

export interface SpecialEventReportItem {
  id: string;
  title: string;
  event_date: string;
  special_event_type: string | null;
  event_scope: SpecialEventScope | null;
  event_owner: string | null;
  status: AttendanceEventStatus;
  count: number;
  churches: string[];
  crossZones: string[];
}

export interface LevelAttendeeItem {
  recordId: string;
  eventId: string;
  eventTitle: string;
  eventDate: string;
  eventType: AttendanceEventType;
  personName: string;
  level: string | null;
  crossZone: string | null;
  checkInMethod: CheckInMethod;
  checkedInAt: string;
}

export interface AttendanceReportData {
  sundayTrends: Array<{ date: string; label: string; count: number }>;
  finishedEvents: FinishedAttendanceEventItem[];
  gatheringTotals: Array<{
    title: string;
    level: string | null;
    gathering_type: string | null;
    count: number;
  }>;
  gatheringGroups: GatheringAttendanceGroup[];
  specialEventTotals: SpecialEventReportItem[];
  byLevel: Array<{ level: string; count: number }>;
  byChurch: Array<{ church: string; count: number }>;
  totalCheckIns: number;
}
