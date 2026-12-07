import type { UserProfile, UserRole } from "@/types/auth";
import {
  isActionStepWithinEditWindow,
  type CrossZone,
  type Level,
  type PersonActionStep,
} from "@/types/people";

export const DEFAULT_TEMP_PASSWORD = "ILOVEJESUS";

const CREATABLE_ROLES_MAP: Record<UserRole, readonly UserRole[]> = {
  admin: [
    "admin",
    "pastor",
    "level_pastor",
    "level_head",
    "cross_zone_leader",
    "leader",
    "usher",
    "member",
  ],
  pastor: [
    "level_pastor",
    "level_head",
    "cross_zone_leader",
    "leader",
    "usher",
    "member",
  ],
  level_pastor: ["leader", "member"],
  level_head: ["leader", "member"],
  cross_zone_leader: ["leader", "member"],
  leader: ["member"],
  usher: [],
  member: [],
};

/**
 * Returns the roles the given actor role is allowed to create or assign.
 */
export function getCreatableRoles(actorRole: UserRole): UserRole[] {
  return [...CREATABLE_ROLES_MAP[actorRole]];
}

export function canCreateAccountWithRole(
  actorRole: UserRole,
  targetRole: UserRole
): boolean {
  return CREATABLE_ROLES_MAP[actorRole].includes(targetRole);
}

/**
 * Only Admin, Pastor, Level Pastor, Level Head, and Leader can create/edit/delete Cross Zone people.
 * Member has read-only access.
 */
export function canModifyRecords(role: UserRole): boolean {
  return role !== "member" && role !== "usher";
}

export function isFullAccessRole(role: UserRole): boolean {
  return role === "admin" || role === "pastor";
}

export function canEditPeopleRecord(
  profile: Pick<UserProfile, "role" | "assigned_cross_zone" | "assigned_level">,
  _targetZone: CrossZone | null | undefined,
  _targetLevel: Level
): boolean {
  void _targetZone;
  void _targetLevel;
  return profile.role !== "member" && profile.role !== "usher";
}

export function canManageAccount(
  actor: Pick<UserProfile, "role" | "assigned_cross_zone" | "assigned_level">,
  target: Pick<UserProfile, "role" | "assigned_cross_zone" | "assigned_level">
): boolean {
  if (actor.role === "admin") return true;
  if (!canCreateAccountWithRole(actor.role, target.role)) return false;

  if (actor.role === "pastor") return true;
  if (actor.role === "level_pastor" || actor.role === "level_head") {
    return (
      !actor.assigned_level ||
      !target.assigned_level ||
      actor.assigned_level === target.assigned_level
    );
  }
  if (actor.role === "cross_zone_leader" || actor.role === "leader") {
    return actor.assigned_cross_zone === target.assigned_cross_zone;
  }
  return false;
}

export function canManageUsers(role: UserRole): boolean {
  return role === "admin";
}

export function canViewAuditLogs(role: UserRole): boolean {
  return role === "admin" || role === "pastor";
}

export function canManageChurches(role: UserRole): boolean {
  return role === "admin" || role === "pastor";
}

export function canAssignCrossZoneLeader(role: UserRole): boolean {
  return role === "admin" || role === "pastor";
}

export function canAccessAdministration(role: UserRole): boolean {
  return role === "admin" || role === "pastor";
}

export function canViewGatherings(role: UserRole): boolean {
  return role !== "member" && role !== "usher";
}

export function canViewAttendance(role: UserRole): boolean {
  return role !== "member";
}

export function canMarkAttendance(role: UserRole): boolean {
  return role !== "member";
}

export function canCreateSpecialEvent(role: UserRole): boolean {
  return role === "admin" || role === "pastor";
}

export function canManageGathering(
  profile: Pick<UserProfile, "role" | "assigned_level">,
  gatheringLevels: readonly Level[]
): boolean {
  if (profile.role === "admin" || profile.role === "pastor") return true;
  if (profile.role === "level_pastor" || profile.role === "level_head") {
    return Boolean(
      profile.assigned_level && gatheringLevels.includes(profile.assigned_level)
    );
  }
  return false;
}

export function canBypassActionStepLock(role: UserRole): boolean {
  return role === "admin" || role === "pastor";
}

export function canModifyActionStep(
  role: UserRole,
  step: Pick<PersonActionStep, "created_at" | "unlocked_at">
): boolean {
  if (role === "member") return false;
  if (canBypassActionStepLock(role)) return true;
  if (step.unlocked_at) return true;
  return isActionStepWithinEditWindow(step.created_at);
}

export function canViewReports(role: UserRole): boolean {
  return role !== "member" && role !== "usher";
}

/**
 * Only Admin, Pastor, Level Pastor, and Level Head can bulk import people records.
 * Leader and Member cannot import.
 */
export function canBulkImport(role: UserRole): boolean {
  return (
    role === "admin" ||
    role === "pastor" ||
    role === "level_pastor" ||
    role === "level_head"
  );
}

export function getReportScope(
  profile: Pick<UserProfile, "role" | "assigned_cross_zone" | "assigned_level">
): {
  lockedCrossZone: CrossZone | null;
  lockedLevel: Level | null;
  scopeLabel: string;
} {
  if (profile.role === "admin" || profile.role === "pastor") {
    return {
      lockedCrossZone: null,
      lockedLevel: null,
      scopeLabel: "All Church Data",
    };
  }
  if (profile.role === "level_pastor" || profile.role === "level_head") {
    return {
      lockedCrossZone: null,
      lockedLevel: profile.assigned_level ?? null,
      scopeLabel: profile.assigned_level
        ? `${profile.assigned_level} Level (All Churches)`
        : "All Church Data",
    };
  }
  if (profile.role === "cross_zone_leader" || profile.role === "leader") {
    return {
      lockedCrossZone: profile.assigned_cross_zone,
      lockedLevel: null,
      scopeLabel: `${profile.assigned_cross_zone} Cross Zone`,
    };
  }
  return {
    lockedCrossZone: profile.assigned_cross_zone,
    lockedLevel: profile.assigned_level ?? null,
    scopeLabel: "Restricted",
  };
}
