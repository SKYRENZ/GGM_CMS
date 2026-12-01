import type { UserRole } from "@/types/auth";
import type { CrossZone, Gender, Level } from "@/types/people";

export const MINISTER_STATUSES = ["Active", "Inactive"] as const;
export type MinisterStatus = (typeof MINISTER_STATUSES)[number];

export interface Minister {
  id: string;
  full_name: string;
  age: number;
  gender: Gender;
  mobile_number: string | null;
  social_media: string | null;
  cross_zone: CrossZone;
  level: Level;
  role: UserRole;
  status: MinisterStatus;
  position_title: string | null;
  notes: string | null;
  date_joined_ministry: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateMinisterInput {
  full_name: string;
  age: number;
  gender: Gender;
  mobile_number?: string | null;
  social_media?: string | null;
  cross_zone: CrossZone;
  level: Level;
  role: UserRole;
  status: MinisterStatus;
  position_title?: string | null;
  notes?: string | null;
  date_joined_ministry?: string | null;
}

export type UpdateMinisterInput = Partial<CreateMinisterInput>;

export interface MinisterFilterParams {
  search?: string;
  cross_zone?: CrossZone | "all";
  level?: Level | "all";
  role?: UserRole | "all";
}

export interface MinisterSummaryStats {
  total: number;
  active: number;
  inactive: number;
}
