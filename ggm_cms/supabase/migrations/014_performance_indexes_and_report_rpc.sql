-- GGM CMS - Phase 3 Performance Optimization: Indexes & Report Aggregation RPCs
-- Migration: 014_performance_indexes_and_report_rpc.sql

-- 1. High-priority indexes on public.people
CREATE INDEX IF NOT EXISTS idx_people_cross_zone
  ON public.people (cross_zone)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_people_level
  ON public.people (level)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_people_status
  ON public.people (status)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_people_current_action_step
  ON public.people (current_action_step)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_people_created_at
  ON public.people (created_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_people_zone_level
  ON public.people (cross_zone, level)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_people_level_status
  ON public.people (level, status)
  WHERE deleted_at IS NULL;

-- 2. High-priority indexes on public.person_action_steps
CREATE INDEX IF NOT EXISTS idx_person_action_steps_person_id
  ON public.person_action_steps (person_id);

CREATE INDEX IF NOT EXISTS idx_person_action_steps_action_step
  ON public.person_action_steps (action_step);

CREATE INDEX IF NOT EXISTS idx_person_action_steps_action_date
  ON public.person_action_steps (action_date DESC);

CREATE INDEX IF NOT EXISTS idx_person_action_steps_step_date
  ON public.person_action_steps (action_step, action_date DESC);

-- 3. High-priority indexes on public.profiles
CREATE INDEX IF NOT EXISTS idx_profiles_role
  ON public.profiles (role);

CREATE INDEX IF NOT EXISTS idx_profiles_assigned_cross_zone
  ON public.profiles (assigned_cross_zone);

CREATE INDEX IF NOT EXISTS idx_profiles_approval_status
  ON public.profiles (approval_status, status);

CREATE INDEX IF NOT EXISTS idx_profiles_zone_level
  ON public.profiles (assigned_cross_zone, assigned_level);

-- 4. Database-side aggregation RPC for Reports Summary & Charts
CREATE OR REPLACE FUNCTION public.get_reports_summary_and_charts(
  p_month INT DEFAULT NULL,
  p_year INT DEFAULT NULL,
  p_cross_zone TEXT DEFAULT NULL,
  p_level TEXT DEFAULT NULL,
  p_status TEXT DEFAULT NULL,
  p_action_step TEXT DEFAULT NULL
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
  WITH scoped_people AS (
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
          WHERE pas.action_step = step_name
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
    'by_level', COALESCE((SELECT jsonb_agg(jsonb_build_object('level', level, 'count', count)) FROM by_level), '[]'::jsonb),
    'monthly_growth', COALESCE((SELECT jsonb_agg(jsonb_build_object('sortKey', sort_key, 'month', month_label, 'communities', communities, 'persons_of_peace', persons_of_peace, 'members', members) ORDER BY sort_key ASC) FROM monthly_growth), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;
