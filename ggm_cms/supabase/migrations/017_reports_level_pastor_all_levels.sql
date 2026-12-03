-- GGM CMS - Allow Level Pastor & Level Head to view all levels in Reports
-- Migration: 017_reports_level_pastor_all_levels.sql

CREATE OR REPLACE FUNCTION public.can_read_report_scope(
  target_zone TEXT,
  target_level TEXT
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.approval_status = 'approved'
      AND p.status = 'Active'
      AND (
        p.role IN ('admin', 'pastor', 'level_pastor', 'level_head')
        OR (p.role = 'leader' AND p.assigned_cross_zone = target_zone)
      )
  );
$$;
