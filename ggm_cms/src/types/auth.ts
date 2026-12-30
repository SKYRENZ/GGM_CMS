import type { CrossZone, Level } from "@/types/people";

export const USER_ROLES = [
  "admin",
  "pastor",
  "secretary",
  "level_pastor",
  "level_head",
  "cross_zone_leader",
  "leader",
  "usher",
  "member",
] as const;
export type UserRole = (typeof USER_ROLES)[number];

/**
 * System account roles eligible for login access.
 * Members belong to the People database and should not receive accounts by default.
 */
export const ACCOUNT_ROLES = [
  "admin",
  "pastor",
  "secretary",
  "level_pastor",
  "level_head",
  "cross_zone_leader",
  "leader",
  "usher",
] as const;
export type AccountRole = (typeof ACCOUNT_ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Admin",
  pastor: "Pastor",
  secretary: "Secretary",
  level_pastor: "Level Pastor",
  level_head: "Level Head",
  cross_zone_leader: "Cross Zone Leader",
  leader: "Leader",
  usher: "Usher",
  member: "Member",
};

export const ASSIGNED_MINISTRIES = [
  "Adult & Young Adult",
  "Singles",
  "Youth",
  "Bridging",
  "Kids",
] as const;
export type AssignedMinistry = (typeof ASSIGNED_MINISTRIES)[number];

export function assignedMinistryToLevel(
  ministry: AssignedMinistry | string | null | undefined
): Level | null {
  if (!ministry) return null;
  if (ministry === "Adult & Young Adult") return "Adult";
  if (
    ministry === "Singles" ||
    ministry === "Youth" ||
    ministry === "Bridging" ||
    ministry === "Adult" ||
    ministry === "Young Adult" ||
    ministry === "Kids"
  ) {
    return ministry;
  }
  return null;
}

export function assignedMinistryToLevels(
  ministry: AssignedMinistry | string | null | undefined
): Level[] {
  if (!ministry) return [];
  if (ministry === "Adult & Young Adult") return ["Adult", "Young Adult"];
  const single = assignedMinistryToLevel(ministry);
  return single ? [single] : [];
}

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
  roles?: UserRole[];
  assigned_cross_zone: CrossZone;
  assigned_church_id?: string | null;
  assigned_church_name?: string | null;
  personal_level: Level | null;
  assigned_ministry: AssignedMinistry | null;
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

const ROLE_PRIORITY: readonly UserRole[] = [
  "admin",
  "pastor",
  "secretary",
  "level_pastor",
  "level_head",
  "cross_zone_leader",
  "leader",
  "usher",
  "member",
];

export function getPrimaryRole(roles: readonly UserRole[]): UserRole {
  for (const r of ROLE_PRIORITY) {
    if (roles.includes(r)) return r;
  }
  return roles[0] ?? "member";
}

export function getUserRoles(
  profile: Pick<UserProfile, "role" | "roles">
): UserRole[] {
  if (profile.roles && profile.roles.length > 0) {
    return profile.roles;
  }
  return [profile.role];
}

export const AUDIT_ACTIONS = [
  "Account Created",
  "Account Updated",
  "Account Deleted",
  "Role Changed",
  "Password Reset",
  "Cross Zone Reassigned",
  "Level Reassigned",
  "Account Activated",
  "Account Deactivated",
  "Person Created",
  "Person Updated",
  "Person Deleted",
  "Person Promoted",
  "Bulk Import",
  "Church Created",
  "Church Updated",
  "Church Archived",
  "Church Restored",
  "Zone Created",
  "Zone Edited",
  "Zone Archived",
  "Zone Restored",
  "Zone Transferred",
  "Zone Deleted",
  "Cross Zone Leader Assigned",
  "Cross Zone Leader Removed",
  "Action Step Created",
  "Action Step Edited",
  "Action Step Deleted",
  "Action Step Restored",
  "Action Step Unlocked",
  "QR Bulk Print",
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
