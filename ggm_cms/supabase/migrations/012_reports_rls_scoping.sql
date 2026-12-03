-- GGM CMS - Reports Role Scoping Helper
-- Migration: 012_reports_rls_scoping.sql

CREATE OR REPLACE FUNCTION public.can_access_reports()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND approval_status = 'approved'
      AND status = 'Active'
      AND role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'leader')
  );
$$;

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
        p.role IN ('admin', 'pastor')
        OR (p.role IN ('level_pastor', 'level_head') AND (p.assigned_level IS NULL OR p.assigned_level = target_level))
        OR (p.role = 'leader' AND p.assigned_cross_zone = target_zone)
      )
  );
$$;
