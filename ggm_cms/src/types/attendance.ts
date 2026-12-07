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
  "Kids Story",
] as const;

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
  event_date: string;
  description: string | null;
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
  source: "person" | "minister";
}

export interface AttendanceReportData {
  sundayTrends: Array<{ date: string; label: string; count: number }>;
  gatheringTotals: Array<{ title: string; count: number }>;
  specialEventTotals: Array<{ title: string; event_date: string; count: number }>;
  byLevel: Array<{ level: string; count: number }>;
  byChurch: Array<{ church: string; count: number }>;
  totalCheckIns: number;
}
