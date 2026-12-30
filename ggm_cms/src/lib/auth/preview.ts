import type { AssignedMinistry, UserRole } from "@/types/auth";
import type { Level } from "@/types/people";

export const GGM_ROLE_PREVIEW_COOKIE = "ggm_role_preview";

export const PREVIEWABLE_ROLES = [
  "pastor",
  "secretary",
  "level_pastor",
  "level_head",
  "cross_zone_leader",
  "leader",
  "usher",
] as const;

export type PreviewableRole = (typeof PREVIEWABLE_ROLES)[number];

export interface RolePreviewState {
  mode: "role" | "user";
  role: PreviewableRole;
  userId?: string;
  username?: string;
  fullName?: string | null;
  assignedCrossZone: string;
  assignedChurchId?: string | null;
  assignedChurchName?: string | null;
  assignedMinistry: AssignedMinistry | null;
  assignedLevel: Level | null;
}

export interface PreviewableUserOption {
  id: string;
  username: string;
  full_name: string | null;
  role: PreviewableRole;
  assigned_cross_zone: string;
  assigned_church_id?: string | null;
  assigned_ministry: AssignedMinistry | null;
  assigned_level: Level | null;
}

export const ROLE_PREVIEW_DESCRIPTIONS: Record<PreviewableRole, string> = {
  pastor:
    "Church-wide pastoral oversight across all Cross Zones, Church Levels, Attendance, and Reports—with view/print Calendar access and without Admin-only account management.",
  secretary:
    "Calendar administrator with full access to create, edit, and delete Calendar events, manage Calendar programs, customize Calendar legend colors, and print calendars—without Admin-only permissions.",
  level_pastor:
    "Pastoral oversight scoped to an assigned Church Level ministry for management, with full read-only reporting visibility across their assigned Satellite Church.",
  level_head:
    "Operational coordination for an assigned Church Level for management, with full read-only reporting visibility across their assigned Satellite Church.",
  cross_zone_leader:
    "Primary shepherd for an assigned Cross Zone, managing people, Action Steps, Monthly Summaries, and zone-scoped Special Events.",
  leader:
    "Frontline small-group worker scoped to an assigned Cross Zone for people care, Action Steps, and attendance check-in.",
  usher:
    "Focused attendance check-in operator for services and gatherings—restricted from Reports, Church Levels, and Cross Zone editing.",
};

export function getDemoScopeForRole(role: PreviewableRole): {
  assignedCrossZone: string;
  assignedMinistry: AssignedMinistry | null;
  assignedLevel: Level | null;
  scopeSummary: string;
} {
  if (role === "pastor") {
    return {
      assignedCrossZone: "Bethel",
      assignedMinistry: null,
      assignedLevel: null,
      scopeSummary: "Demo Scope: All Churches & Cross Zones",
    };
  }
  if (role === "secretary") {
    return {
      assignedCrossZone: "Bethel",
      assignedMinistry: null,
      assignedLevel: null,
      scopeSummary: "Demo Scope: Full Calendar Management & Printing",
    };
  }
  if (role === "level_pastor" || role === "level_head") {
    return {
      assignedCrossZone: "Bethel",
      assignedMinistry: "Youth",
      assignedLevel: "Youth",
      scopeSummary:
        "Demo Scope: Youth Ministry (Management) · GGM Bagong Silang (Reports)",
    };
  }
  if (role === "cross_zone_leader" || role === "leader") {
    return {
      assignedCrossZone: "Bethel",
      assignedMinistry: null,
      assignedLevel: null,
      scopeSummary: "Demo Scope: Bethel Cross Zone",
    };
  }
  return {
    assignedCrossZone: "Bethel",
    assignedMinistry: null,
    assignedLevel: null,
    scopeSummary: "Demo Scope: Attendance Check-In Only",
  };
}

export function isPreviewableRole(role: string): role is PreviewableRole {
  return (PREVIEWABLE_ROLES as readonly string[]).includes(role);
}

export function parseRolePreviewCookie(
  raw: string | undefined | null
): RolePreviewState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<RolePreviewState>;
    if (!parsed || !parsed.role || !isPreviewableRole(parsed.role)) {
      return null;
    }
    const demo = getDemoScopeForRole(parsed.role);
    return {
      mode: parsed.mode === "user" ? "user" : "role",
      role: parsed.role,
      userId: typeof parsed.userId === "string" ? parsed.userId : undefined,
      username:
        typeof parsed.username === "string" ? parsed.username : undefined,
      fullName:
        typeof parsed.fullName === "string" || parsed.fullName === null
          ? parsed.fullName
          : undefined,
      assignedCrossZone:
        typeof parsed.assignedCrossZone === "string" &&
        parsed.assignedCrossZone.trim().length > 0
          ? parsed.assignedCrossZone
          : demo.assignedCrossZone,
      assignedMinistry: parsed.assignedMinistry ?? demo.assignedMinistry,
      assignedLevel: parsed.assignedLevel ?? demo.assignedLevel,
      assignedChurchId:
        typeof parsed.assignedChurchId === "string" ||
        parsed.assignedChurchId === null
          ? parsed.assignedChurchId
          : undefined,
      assignedChurchName:
        typeof parsed.assignedChurchName === "string" ||
        parsed.assignedChurchName === null
          ? parsed.assignedChurchName
          : undefined,
    };
  } catch {
    return null;
  }
}

export function assertPreviewRoleLabel(role: UserRole): string {
  return role;
}
