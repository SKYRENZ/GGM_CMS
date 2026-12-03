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

export type CrossZone = (typeof CROSS_ZONES)[number];

export const GENDERS = ["Male", "Female"] as const;
export type Gender = (typeof GENDERS)[number];

export const LEVELS = [
  "Kids",
  "Bridging",
  "Youth",
  "Young Adult",
  "Adult",
  "Singles",
] as const;
export type Level = (typeof LEVELS)[number];

export const STATUSES = ["Community", "Person of Peace", "Member"] as const;
export type PersonStatus = (typeof STATUSES)[number];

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

export interface Person {
  id: string;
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
  cross_zone: CrossZone;
  level: Level;
  status: PersonStatus;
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
}

export interface PersonActionStep {
  id: string;
  person_id: string;
  action_step: ActionStep;
  action_date: string;
  remarks: string | null;
  created_by: string | null;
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
