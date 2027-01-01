import type { SpecialEventScope } from "@/types/attendance";
import type { CalendarScope } from "@/types/calendar";
import { getUserRoles, type UserProfile, type UserRole } from "@/types/auth";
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
    "secretary",
    "level_pastor",
    "level_head",
    "cross_zone_leader",
    "leader",
    "usher",
  ],
  pastor: [
    "level_pastor",
    "level_head",
    "cross_zone_leader",
    "leader",
    "usher",
  ],
  secretary: [],
  level_pastor: ["leader"],
  level_head: ["leader"],
  cross_zone_leader: ["leader"],
  leader: [],
  usher: [],
  member: [],
};

export function canPromotePersonToAccount(role: UserRole): boolean {
  return role === "admin" || role === "pastor";
}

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

function resolveRolesInput(
  roleOrProfile: UserRole | Pick<UserProfile, "role" | "roles">
): UserRole[] {
  if (typeof roleOrProfile === "string") {
    return [roleOrProfile];
  }
  return getUserRoles(roleOrProfile);
}

/**
 * Only Admin, Pastor, Level Pastor, Level Head, Cross Zone Leader, and Leader
 * can create/edit/delete Cross Zone people.
 * Member, Usher, and Secretary-only accounts cannot modify people records.
 */
export function canModifyRecords(
  roleOrProfile: UserRole | Pick<UserProfile, "role" | "roles">
): boolean {
  const roles = resolveRolesInput(roleOrProfile);
  return roles.some(
    (r) => r !== "member" && r !== "usher" && r !== "secretary"
  );
}

export function isFullAccessRole(role: UserRole): boolean {
  return role === "admin" || role === "pastor";
}

export function canEditPeopleRecord(
  profile: Pick<
    UserProfile,
    "role" | "roles" | "assigned_cross_zone" | "assigned_level"
  >,
  _targetZone: CrossZone | null | undefined,
  _targetLevel: Level
): boolean {
  void _targetZone;
  void _targetLevel;
  return canModifyRecords(profile);
}

export function canManageAccount(
  actor: Pick<
    UserProfile,
    "role" | "assigned_cross_zone" | "assigned_level"
  > & { assigned_ministry?: UserProfile["assigned_ministry"] },
  target: Pick<
    UserProfile,
    "role" | "assigned_cross_zone" | "assigned_level"
  > & { assigned_ministry?: UserProfile["assigned_ministry"] }
): boolean {
  if (actor.role === "admin") return true;
  if (!canCreateAccountWithRole(actor.role, target.role)) return false;

  if (actor.role === "pastor") return true;
  if (actor.role === "level_pastor" || actor.role === "level_head") {
    const actorMinistry = actor.assigned_ministry ?? actor.assigned_level;
    const targetMinistry = target.assigned_ministry ?? target.assigned_level;
    return !actorMinistry || !targetMinistry || actorMinistry === targetMinistry;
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

export function canSetMainChurch(role: UserRole): boolean {
  return role === "admin";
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
  return (
    role === "admin" ||
    role === "pastor" ||
    role === "level_pastor" ||
    role === "level_head" ||
    role === "cross_zone_leader"
  );
}

export function getAllowedSpecialEventScopes(
  role: UserRole
): SpecialEventScope[] {
  if (role === "admin" || role === "pastor") {
    return ["Church-wide", "Church", "Cross Zone", "Church Level"];
  }
  if (role === "level_pastor" || role === "level_head") {
    return ["Church Level"];
  }
  if (role === "cross_zone_leader") {
    return ["Cross Zone"];
  }
  return [];
}

export function canManageSpecialEventScopeAndOwner(
  profile: Pick<
    UserProfile,
    "role" | "assigned_cross_zone" | "assigned_level"
  > & { assigned_ministry?: UserProfile["assigned_ministry"] },
  eventScope: SpecialEventScope | null | undefined,
  eventOwner: string | null | undefined
): boolean {
  if (profile.role === "admin" || profile.role === "pastor") return true;
  if (!eventScope) return false;

  if (profile.role === "level_pastor" || profile.role === "level_head") {
    if (eventScope !== "Church Level") return false;
    const assigned = profile.assigned_ministry ?? profile.assigned_level;
    if (!assigned || !eventOwner) return false;
    if (assigned === "Adult & Young Adult") {
      return (
        eventOwner === "Adult & Young Adult" ||
        eventOwner === "Adult" ||
        eventOwner === "Young Adult"
      );
    }
    return eventOwner === assigned;
  }

  if (profile.role === "cross_zone_leader") {
    if (eventScope !== "Cross Zone") return false;
    return Boolean(
      profile.assigned_cross_zone && eventOwner === profile.assigned_cross_zone
    );
  }

  return false;
}

export function canReopenAttendanceEvent(role: UserRole): boolean {
  return role === "admin" || role === "pastor";
}

export function canManageClosedAttendanceEvent(role: UserRole): boolean {
  return role === "admin" || role === "pastor";
}

export function canManageGathering(
  profile: Pick<UserProfile, "role" | "assigned_level"> & {
    assigned_ministry?: UserProfile["assigned_ministry"];
  },
  gatheringLevels: readonly Level[]
): boolean {
  if (profile.role === "admin" || profile.role === "pastor") return true;
  if (profile.role === "level_pastor" || profile.role === "level_head") {
    if (profile.assigned_ministry) {
      if (profile.assigned_ministry === "Adult & Young Adult") {
        return (
          gatheringLevels.includes("Adult") ||
          gatheringLevels.includes("Young Adult")
        );
      }
      return gatheringLevels.includes(profile.assigned_ministry as Level);
    }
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

export function canViewReports(
  roleOrProfile: UserRole | Pick<UserProfile, "role" | "roles">
): boolean {
  const roles = resolveRolesInput(roleOrProfile);
  return roles.some(
    (r) => r !== "member" && r !== "usher" && r !== "secretary"
  );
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

/**
 * Only Admin, Pastor, Level Pastor, and Level Head can access Custom Export Builder.
 */
export function canCustomExport(role: UserRole): boolean {
  return (
    role === "admin" ||
    role === "pastor" ||
    role === "level_pastor" ||
    role === "level_head"
  );
}

export function canViewCalendar(
  roleOrProfile: UserRole | Pick<UserProfile, "role" | "roles">
): boolean {
  const roles = resolveRolesInput(roleOrProfile);
  return roles.some((r) => r !== "member");
}

export function canCreateCalendarEvent(
  roleOrProfile: UserRole | Pick<UserProfile, "role" | "roles">
): boolean {
  const roles = resolveRolesInput(roleOrProfile);
  return roles.some((r) => r === "admin" || r === "secretary");
}

export function getAllowedCalendarScopes(
  roleOrProfile: UserRole | Pick<UserProfile, "role" | "roles">
): CalendarScope[] {
  if (canCreateCalendarEvent(roleOrProfile)) {
    return ["Church-wide", "Satellite Church", "Cross Zone", "Church Level"];
  }
  return [];
}

export function canManageCalendarEvent(
  profile: Pick<
    UserProfile,
    "role" | "roles" | "assigned_cross_zone" | "assigned_level"
  > & { assigned_ministry?: UserProfile["assigned_ministry"] },
  _scope: CalendarScope,
  _ownerValue: string | null | undefined
): boolean {
  void _scope;
  void _ownerValue;
  return canCreateCalendarEvent(profile);
}

export function canManageCalendarPrograms(
  roleOrProfile: UserRole | Pick<UserProfile, "role" | "roles">
): boolean {
  return canCreateCalendarEvent(roleOrProfile);
}

export function getReportScope(
  profile: Pick<UserProfile, "role" | "assigned_cross_zone" | "assigned_level"> & {
    assigned_ministry?: UserProfile["assigned_ministry"];
    assigned_church_id?: string | null;
    assigned_church_name?: string | null;
  }
): {
  lockedChurchId: string | null;
  lockedChurchName: string | null;
  lockedCrossZone: CrossZone | null;
  lockedLevel: Level | null;
  scopeLabel: string;
} {
  if (profile.role === "admin" || profile.role === "pastor") {
    return {
      lockedChurchId: null,
      lockedChurchName: null,
      lockedCrossZone: null,
      lockedLevel: null,
      scopeLabel: "All Church Data",
    };
  }
  if (profile.role === "level_pastor" || profile.role === "level_head") {
    const churchName = profile.assigned_church_name ?? null;
    return {
      lockedChurchId: profile.assigned_church_id ?? null,
      lockedChurchName: churchName,
      lockedCrossZone: null,
      lockedLevel: null,
      scopeLabel: churchName
        ? `${churchName} (All Levels & Cross Zones)`
        : "Assigned Satellite Church",
    };
  }
  if (profile.role === "cross_zone_leader" || profile.role === "leader") {
    return {
      lockedChurchId: null,
      lockedChurchName: null,
      lockedCrossZone: profile.assigned_cross_zone,
      lockedLevel: null,
      scopeLabel: `${profile.assigned_cross_zone} Cross Zone`,
    };
  }
  return {
    lockedChurchId: profile.assigned_church_id ?? null,
    lockedChurchName: profile.assigned_church_name ?? null,
    lockedCrossZone: profile.assigned_cross_zone,
    lockedLevel: profile.assigned_level ?? null,
    scopeLabel: "Restricted",
  };
}

export function canCustomizeCalendarColors(
  roleOrProfile: UserRole | Pick<UserProfile, "role" | "roles">
): boolean {
  return canCreateCalendarEvent(roleOrProfile);
}

export function canViewUtilities(
  roleOrProfile: UserRole | Pick<UserProfile, "role" | "roles">
): boolean {
  const roles = resolveRolesInput(roleOrProfile);
  return roles.some((role) =>
    [
      "admin",
      "pastor",
      "secretary",
      "level_pastor",
      "level_head",
      "cross_zone_leader",
      "leader",
      "usher",
    ].includes(role)
  );
}

export function canManageUtilitiesInventory(
  roleOrProfile: UserRole | Pick<UserProfile, "role" | "roles">
): boolean {
  const roles = resolveRolesInput(roleOrProfile);
  return roles.some((role) => ["admin", "pastor"].includes(role));
}

export function canManageUtilitiesLogs(
  roleOrProfile: UserRole | Pick<UserProfile, "role" | "roles">
): boolean {
  const roles = resolveRolesInput(roleOrProfile);
  return roles.some((role) => ["admin", "pastor", "secretary"].includes(role));
}

export function canManageUtilitiesVehicles(
  roleOrProfile: UserRole | Pick<UserProfile, "role" | "roles">
): boolean {
  const roles = resolveRolesInput(roleOrProfile);
  return roles.some((role) => ["admin", "pastor"].includes(role));
}

export function canApproveVehicleReservations(
  roleOrProfile: UserRole | Pick<UserProfile, "role" | "roles">
): boolean {
  const roles = resolveRolesInput(roleOrProfile);
  return roles.some((role) => ["admin", "pastor", "secretary"].includes(role));
}

export function canSubmitUtilitiesRequest(
  roleOrProfile: UserRole | Pick<UserProfile, "role" | "roles">
): boolean {
  return canViewUtilities(roleOrProfile);
}
