-- GGM CMS - Action Step Correction Policy (30-Day Lock, Soft Delete, Admin Unlock)
-- Migration: 022_action_step_correction_policy.sql

-- 1. Add soft-delete and unlock columns to person_action_steps
ALTER TABLE public.person_action_steps
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deletion_reason TEXT,
  ADD COLUMN IF NOT EXISTS unlocked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS unlocked_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS unlock_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_person_action_steps_active
  ON public.person_action_steps (person_id, action_date DESC, created_at DESC)
  WHERE deleted_at IS NULL;

-- 2. Update get_reports_summary_and_charts RPC to exclude soft-deleted action steps
CREATE OR REPLACE FUNCTION public.get_reports_summary_and_charts(
  p_month INT DEFAULT NULL,
  p_year INT DEFAULT NULL,
  p_cross_zone TEXT DEFAULT NULL,
  p_level TEXT DEFAULT NULL,
  p_status TEXT DEFAULT NULL,
  p_action_step TEXT DEFAULT NULL,
  p_satellite_church_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_all_time BOOLEAN := (p_month IS NULL AND p_year IS NULL);
  v_result JSONB;
BEGIN
  WITH allowed_zones AS (
    SELECT cz.name, cz.satellite_church_id, sc.name AS church_name
    FROM public.cross_zones cz
    JOIN public.satellite_churches sc ON sc.id = cz.satellite_church_id
    WHERE (p_satellite_church_id IS NULL OR cz.satellite_church_id = p_satellite_church_id)
  ),
  scoped_people AS (
    SELECT
      p.id,
      p.cross_zone,
      p.level,
      p.status,
      p.current_action_step,
      p.regular_attendee_date,
      p.salvation_shared_date,
      p.accepted_christ_date,
      p.created_at
    FROM public.people p
    JOIN allowed_zones az ON az.name = p.cross_zone
    WHERE p.deleted_at IS NULL
      AND (p_cross_zone IS NULL OR p.cross_zone = p_cross_zone)
      AND (p_level IS NULL OR p.level = p_level)
      AND (p_status IS NULL OR p.status = p_status)
      AND (p_action_step IS NULL OR p.current_action_step = p_action_step)
  ),
  scoped_members AS (
    SELECT
      pr.id,
      pr.assigned_cross_zone AS cross_zone,
      COALESCE(pr.assigned_level, 'Unassigned') AS level,
      'Member'::TEXT AS status,
      NULL::TEXT AS current_action_step,
      COALESCE(pr.date_joined_ministry::timestamptz, pr.created_at) AS created_at
    FROM public.profiles pr
    JOIN allowed_zones az ON az.name = pr.assigned_cross_zone
    WHERE pr.approval_status = 'approved'
      AND pr.status = 'Active'
      AND (p_cross_zone IS NULL OR pr.assigned_cross_zone = p_cross_zone)
      AND (p_level IS NULL OR pr.assigned_level = p_level)
      AND (p_status IS NULL OR p_status = 'Member')
      AND p_action_step IS NULL
  ),
  combined_base AS (
    SELECT cross_zone, level, status, created_at FROM scoped_people
    UNION ALL
    SELECT cross_zone, level, status, created_at FROM scoped_members
  ),
  combined_period AS (
    SELECT *
    FROM combined_base cb
    WHERE v_is_all_time
       OR (
         (p_year IS NULL OR EXTRACT(YEAR FROM cb.created_at)::INT = p_year)
         AND (p_month IS NULL OR EXTRACT(MONTH FROM cb.created_at)::INT = p_month)
       )
  ),
  summary_counts AS (
    SELECT
      (SELECT COUNT(*)::INT FROM combined_period) AS total_people,
      (SELECT COUNT(*)::INT FROM combined_period WHERE status = 'Community') AS communities,
      (SELECT COUNT(*)::INT FROM combined_period WHERE status = 'Person of Peace') AS persons_of_peace,
      (SELECT COUNT(*)::INT FROM combined_period WHERE status = 'Member') AS members,
      (SELECT COUNT(*)::INT FROM scoped_people WHERE regular_attendee_date IS NOT NULL
        AND (p_year IS NULL OR EXTRACT(YEAR FROM regular_attendee_date)::INT = p_year)
        AND (p_month IS NULL OR EXTRACT(MONTH FROM regular_attendee_date)::INT = p_month)
      ) AS regular_attendees,
      (SELECT COUNT(*)::INT FROM scoped_people WHERE salvation_shared_date IS NOT NULL
        AND (p_year IS NULL OR EXTRACT(YEAR FROM salvation_shared_date)::INT = p_year)
        AND (p_month IS NULL OR EXTRACT(MONTH FROM salvation_shared_date)::INT = p_month)
      ) AS salvation_shared,
      (SELECT COUNT(*)::INT FROM scoped_people WHERE accepted_christ_date IS NOT NULL
        AND (p_year IS NULL OR EXTRACT(YEAR FROM accepted_christ_date)::INT = p_year)
        AND (p_month IS NULL OR EXTRACT(MONTH FROM accepted_christ_date)::INT = p_month)
      ) AS accepted_christ
  ),
  action_step_counts AS (
    SELECT
      step_name,
      CASE
        WHEN v_is_all_time THEN (
          SELECT COUNT(*)::INT
          FROM scoped_people sp
          WHERE sp.current_action_step = step_name
            AND (p_action_step IS NULL OR p_action_step = step_name)
        )
        ELSE (
          SELECT COUNT(DISTINCT pas.person_id)::INT
          FROM public.person_action_steps pas
          JOIN scoped_people sp ON sp.id = pas.person_id
          WHERE pas.deleted_at IS NULL
            AND pas.action_step = step_name
            AND (p_action_step IS NULL OR p_action_step = step_name)
            AND (p_year IS NULL OR EXTRACT(YEAR FROM pas.action_date)::INT = p_year)
            AND (p_month IS NULL OR EXTRACT(MONTH FROM pas.action_date)::INT = p_month)
        )
      END AS cnt
    FROM unnest(ARRAY[
      'Share the Gospel',
      'Visitation (CARE)',
      'Nuggets of Truth',
      'Seed Group',
      'Discipleship Group',
      'Kidstory',
      'Crossover',
      'Special Events'
    ]) AS step_name
  ),
  by_zone AS (
    SELECT cross_zone, COUNT(*)::INT AS count
    FROM combined_period
    GROUP BY cross_zone
  ),
  by_church AS (
    SELECT
      sc.id AS satellite_church_id,
      sc.name AS satellite_church_name,
      COUNT(cp.cross_zone)::INT AS count
    FROM public.satellite_churches sc
    LEFT JOIN public.cross_zones cz ON cz.satellite_church_id = sc.id
    LEFT JOIN combined_period cp ON cp.cross_zone = cz.name
    WHERE sc.is_active = TRUE
      AND (p_satellite_church_id IS NULL OR sc.id = p_satellite_church_id)
    GROUP BY sc.id, sc.name
    ORDER BY sc.name ASC
  ),
  by_level AS (
    SELECT level, COUNT(*)::INT AS count
    FROM combined_period
    WHERE level <> 'Unassigned'
    GROUP BY level
  ),
  monthly_growth AS (
    SELECT
      to_char(date_trunc('month', cb.created_at), 'YYYY-MM') AS sort_key,
      to_char(date_trunc('month', cb.created_at), 'Mon YYYY') AS month_label,
      COUNT(*) FILTER (WHERE cb.status = 'Community')::INT AS communities,
      COUNT(*) FILTER (WHERE cb.status = 'Person of Peace')::INT AS persons_of_peace,
      COUNT(*) FILTER (WHERE cb.status = 'Member')::INT AS members
    FROM combined_base cb
    WHERE p_year IS NULL OR EXTRACT(YEAR FROM cb.created_at)::INT = p_year
    GROUP BY 1, 2
    ORDER BY 1 DESC
    LIMIT 12
  )
  SELECT jsonb_build_object(
    'summary', (
      SELECT jsonb_build_object(
        'total_people', sc.total_people,
        'communities', sc.communities,
        'persons_of_peace', sc.persons_of_peace,
        'members', sc.members,
        'regular_attendees', sc.regular_attendees,
        'salvation_shared', sc.salvation_shared,
        'accepted_christ', sc.accepted_christ,
        'action_steps', (SELECT jsonb_object_agg(step_name, cnt) FROM action_step_counts)
      )
      FROM summary_counts sc
    ),
    'by_cross_zone', COALESCE((SELECT jsonb_agg(jsonb_build_object('cross_zone', cross_zone, 'count', count)) FROM by_zone), '[]'::jsonb),
    'by_church', COALESCE((SELECT jsonb_agg(jsonb_build_object('satellite_church_id', satellite_church_id, 'satellite_church_name', satellite_church_name, 'count', count)) FROM by_church), '[]'::jsonb),
    'by_level', COALESCE((SELECT jsonb_agg(jsonb_build_object('level', level, 'count', count)) FROM by_level), '[]'::jsonb),
    'monthly_growth', COALESCE((SELECT jsonb_agg(jsonb_build_object('sortKey', sort_key, 'month', month_label, 'communities', communities, 'persons_of_peace', persons_of_peace, 'members', members) ORDER BY sort_key ASC) FROM monthly_growth), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;
