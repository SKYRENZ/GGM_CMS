-- GGM CMS - Phase 6 Server-Side Aggregation RPCs
-- Migration: 055_phase6_server_side_aggregation.sql

-- 1. Cross Zone People Counts (replaces fetching all people rows for JS counting)
-- SECURITY INVOKER preserves Supabase RLS on public.people.
CREATE OR REPLACE FUNCTION public.get_cross_zone_counts()
RETURNS TABLE (
  cross_zone TEXT,
  total BIGINT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    p.cross_zone,
    COUNT(*)::BIGINT AS total
  FROM public.people p
  WHERE p.deleted_at IS NULL
  GROUP BY p.cross_zone;
$$;

GRANT EXECUTE ON FUNCTION public.get_cross_zone_counts() TO authenticated, service_role;

-- 2. Attendance Report Aggregates (groups by event_id, cross_zone, and effective level in SQL)
-- SECURITY INVOKER preserves Supabase RLS on attendance_records and profiles.
CREATE OR REPLACE FUNCTION public.get_attendance_report_aggregates(
  p_event_ids UUID[],
  p_allowed_zones TEXT[] DEFAULT NULL
)
RETURNS TABLE (
  event_id UUID,
  cross_zone TEXT,
  effective_level TEXT,
  total BIGINT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    ar.event_id,
    ar.cross_zone,
    COALESCE(pr.personal_level, ar.level) AS effective_level,
    COUNT(*)::BIGINT AS total
  FROM public.attendance_records ar
  LEFT JOIN public.profiles pr ON pr.id = ar.profile_id
  WHERE ar.event_id = ANY(p_event_ids)
    AND (
      p_allowed_zones IS NULL
      OR (ar.cross_zone IS NOT NULL AND ar.cross_zone = ANY(p_allowed_zones))
    )
  GROUP BY ar.event_id, ar.cross_zone, COALESCE(pr.personal_level, ar.level);
$$;

GRANT EXECUTE ON FUNCTION public.get_attendance_report_aggregates(UUID[], TEXT[]) TO authenticated, service_role;
