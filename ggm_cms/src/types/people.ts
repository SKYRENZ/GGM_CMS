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

export const STATUSES = [
  "Community",
  "Person of Peace",
] as const;
export type PersonStatus = (typeof STATUSES)[number];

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
}

export type UpdatePersonInput = Partial<CreatePersonInput>;

export interface PeopleFilterParams {
  cross_zone?: CrossZone;
  search?: string;
  level?: Level | "all";
  status?: PersonStatus | "all";
}
