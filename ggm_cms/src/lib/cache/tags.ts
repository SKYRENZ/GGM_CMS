import { updateTag } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CrossZone, Level } from "@/types/people";

export const CACHE_TAGS = {
  dashboardActivity: "dashboard:activity",
  crossZoneCounts: "cross-zones:counts",
  userProfile: (userId: string) => `profile:${userId}`,
  pendingUsersCount: "profiles:pending-count",
  ministersList: "profiles:ministers",
  reportsAll: "reports:all",
  reportsSummary: "reports:summary",
  reportsCharts: "reports:charts",
  reportsZone: (zone: CrossZone) => `reports:zone:${zone}`,
  reportsLevel: (level: Level) => `reports:level:${level}`,
} as const;

export type AnalyticsRefreshScope =
  | "all"
  | "people"
  | "action_steps"
  | "milestones"
  | "profiles";

/**
 * Triggers a non-blocking PostgreSQL materialized view refresh for only the affected scope.
 */
export function queueMaterializedViewRefresh(
  supabase: SupabaseClient,
  scope: AnalyticsRefreshScope
): void {
  void Promise.resolve(
    supabase.rpc("refresh_reporting_analytics", { p_scope: scope })
  ).catch(() => {
    // Migration 015 may not be applied yet; ignore gracefully.
  });
}

/**
 * Invalidate only the cache scopes affected by a person/action-step mutation.
 */
export function invalidatePeopleCaches(scope: {
  crossZone?: CrossZone | null;
  level?: Level | null;
}): void {
  updateTag(CACHE_TAGS.dashboardActivity);
  updateTag(CACHE_TAGS.crossZoneCounts);
  updateTag(CACHE_TAGS.reportsAll);
  updateTag(CACHE_TAGS.reportsSummary);
  updateTag(CACHE_TAGS.reportsCharts);
  if (scope.crossZone) {
    updateTag(CACHE_TAGS.reportsZone(scope.crossZone));
  }
  if (scope.level) {
    updateTag(CACHE_TAGS.reportsLevel(scope.level));
  }
}

/**
 * Invalidate only the cache scopes affected by a profile/minister mutation.
 */
export function invalidateProfileCaches(scope: {
  userId?: string | null;
  crossZone?: CrossZone | null;
  level?: Level | null;
}): void {
  if (scope.userId) {
    updateTag(CACHE_TAGS.userProfile(scope.userId));
  }
  updateTag(CACHE_TAGS.pendingUsersCount);
  updateTag(CACHE_TAGS.ministersList);
  updateTag(CACHE_TAGS.reportsAll);
  updateTag(CACHE_TAGS.reportsSummary);
  updateTag(CACHE_TAGS.reportsCharts);
  if (scope.crossZone) {
    updateTag(CACHE_TAGS.reportsZone(scope.crossZone));
  }
  if (scope.level) {
    updateTag(CACHE_TAGS.reportsLevel(scope.level));
  }
}
