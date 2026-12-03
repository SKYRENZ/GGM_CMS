import type { CrossZone, Level } from "@/types/people";

export const USER_ROLES = [
  "admin",
  "pastor",
  "level_pastor",
  "level_head",
  "leader",
  "member",
] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Admin",
  pastor: "Pastor",
  level_pastor: "Level Pastor",
  level_head: "Level Head",
  leader: "Leader",
  member: "Member",
};

export const ACCOUNT_STATUSES = ["Active", "Inactive"] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const APPROVAL_STATUSES = ["pending", "approved", "rejected"] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export interface UserProfile {
  id: string;
  username: string;
  full_name: string | null;
  mobile_number: string | null;
  social_media: string | null;
  role: UserRole;
  assigned_cross_zone: CrossZone;
  assigned_level: Level | null;
  status: AccountStatus;
  approval_status: ApprovalStatus;
  must_change_password: boolean;
  position_title: string | null;
  notes: string | null;
  date_joined_ministry: string | null;
  created_at: string;
  updated_at: string;
}

export const AUDIT_ACTIONS = [
  "Account Created",
  "Account Updated",
  "Role Changed",
  "Password Reset",
  "Cross Zone Reassigned",
  "Level Reassigned",
  "Account Activated",
  "Account Deactivated",
  "Person Created",
  "Person Updated",
  "Person Deleted",
  "Bulk Import",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export interface AuditLog {
  id: string;
  action: AuditAction;
  performed_by: string | null;
  performed_by_username: string;
  target_user_id: string | null;
  target_username: string | null;
  details: Record<string, unknown>;
  created_at: string;
}
