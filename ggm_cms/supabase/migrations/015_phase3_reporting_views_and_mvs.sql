-- GGM CMS - Phase 3: Reporting Views, Materialized Views & Scoped Refresh
-- Migration: 015_phase3_reporting_views_and_mvs.sql

-- =========================================================
-- 1. REPORTING VIEWS
-- =========================================================

CREATE OR REPLACE VIEW public.v_people_summary AS
SELECT
  (
    (SELECT COUNT(*)::INT FROM public.people WHERE deleted_at IS NULL) +
    (SELECT COUNT(*)::INT FROM public.profiles WHERE approval_status = 'approved' AND status = 'Active')
  ) AS total_people,
  (SELECT COUNT(*)::INT FROM public.people WHERE deleted_at IS NULL AND status = 'Community') AS communities,
  (SELECT COUNT(*)::INT FROM public.people WHERE deleted_at IS NULL AND status = 'Person of Peace') AS persons_of_peace,
  (SELECT COUNT(*)::INT FROM public.profiles WHERE approval_status = 'approved' AND status = 'Active') AS members;

CREATE OR REPLACE VIEW public.v_milestone_summary AS
SELECT
  COUNT(*) FILTER (WHERE regular_attendee_date IS NOT NULL)::INT AS regular_attendees,
  COUNT(*) FILTER (WHERE salvation_shared_date IS NOT NULL)::INT AS salvation_shared,
  COUNT(*) FILTER (WHERE accepted_christ_date IS NOT NULL)::INT AS accepted_christ
FROM public.people
WHERE deleted_at IS NULL;

CREATE OR REPLACE VIEW public.v_action_step_summary AS
SELECT
  COUNT(*) FILTER (WHERE current_action_step = 'Share the Gospel')::INT AS share_the_gospel,
  COUNT(*) FILTER (WHERE current_action_step = 'Visitation (CARE)')::INT AS visitation_care,
  COUNT(*) FILTER (WHERE current_action_step = 'Nuggets of Truth')::INT AS nuggets_of_truth,
  COUNT(*) FILTER (WHERE current_action_step = 'Seed Group')::INT AS seed_group,
  COUNT(*) FILTER (WHERE current_action_step = 'Discipleship Group')::INT AS discipleship_group,
  COUNT(*) FILTER (WHERE current_action_step = 'Kidstory')::INT AS kidstory,
  COUNT(*) FILTER (WHERE current_action_step = 'Crossover')::INT AS crossover,
  COUNT(*) FILTER (WHERE current_action_step = 'Special Events')::INT AS special_events
FROM public.people
WHERE deleted_at IS NULL;

-- =========================================================
-- 2. MATERIALIZED VIEWS
-- =========================================================

DROP MATERIALIZED VIEW IF EXISTS public.mv_cross_zone_totals;
CREATE MATERIALIZED VIEW public.mv_cross_zone_totals AS
WITH zone_list AS (
  SELECT unnest(ARRAY[
    'Bagong Silang',
    'Jerusalem',
    'Jordan',
    'Bethel',
    'Mt. Moriah',
    'Ephraim',
    'Zion',
    'Emmaus',
    'Bethany',
    'Shiloh'
  ]) AS cross_zone
),
people_by_zone AS (
  SELECT
    cross_zone,
    COUNT(*) FILTER (WHERE status = 'Community')::INT AS communities,
    COUNT(*) FILTER (WHERE status = 'Person of Peace')::INT AS persons_of_peace
  FROM public.people
  WHERE deleted_at IS NULL
  GROUP BY cross_zone
),
members_by_zone AS (
  SELECT
    assigned_cross_zone AS cross_zone,
    COUNT(*)::INT AS members
  FROM public.profiles
  WHERE approval_status = 'approved'
    AND status = 'Active'
  GROUP BY assigned_cross_zone
)
SELECT
  z.cross_zone,
  (COALESCE(p.communities, 0) + COALESCE(p.persons_of_peace, 0) + COALESCE(m.members, 0))::INT AS total_people,
  COALESCE(p.communities, 0)::INT AS communities,
  COALESCE(p.persons_of_peace, 0)::INT AS persons_of_peace,
  COALESCE(m.members, 0)::INT AS members
FROM zone_list z
LEFT JOIN people_by_zone p ON p.cross_zone = z.cross_zone
LEFT JOIN members_by_zone m ON m.cross_zone = z.cross_zone;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_cross_zone_totals_pk
  ON public.mv_cross_zone_totals (cross_zone);

DROP MATERIALIZED VIEW IF EXISTS public.mv_level_totals;
CREATE MATERIALIZED VIEW public.mv_level_totals AS
WITH level_list AS (
  SELECT unnest(ARRAY[
    'Kids',
    'Bridging',
    'Youth',
    'Young Adult',
    'Adult',
    'Singles'
  ]) AS level
),
people_by_level AS (
  SELECT level, COUNT(*)::INT AS cnt
  FROM public.people
  WHERE deleted_at IS NULL
  GROUP BY level
),
members_by_level AS (
  SELECT assigned_level AS level, COUNT(*)::INT AS cnt
  FROM public.profiles
  WHERE approval_status = 'approved'
    AND status = 'Active'
    AND assigned_level IS NOT NULL
  GROUP BY assigned_level
)
SELECT
  l.level,
  (COALESCE(p.cnt, 0) + COALESCE(m.cnt, 0))::INT AS total_people
FROM level_list l
LEFT JOIN people_by_level p ON p.level = l.level
LEFT JOIN members_by_level m ON m.level = l.level;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_level_totals_pk
  ON public.mv_level_totals (level);

DROP MATERIALIZED VIEW IF EXISTS public.mv_monthly_growth;
CREATE MATERIALIZED VIEW public.mv_monthly_growth AS
WITH base_events AS (
  SELECT
    EXTRACT(YEAR FROM created_at)::INT AS year,
    EXTRACT(MONTH FROM created_at)::INT AS month,
    COUNT(*) FILTER (WHERE status = 'Community')::INT AS communities,
    COUNT(*) FILTER (WHERE status = 'Person of Peace')::INT AS persons_of_peace,
    0::INT AS members
  FROM public.people
  WHERE deleted_at IS NULL
  GROUP BY 1, 2
  UNION ALL
  SELECT
    EXTRACT(YEAR FROM COALESCE(date_joined_ministry::timestamptz, created_at))::INT AS year,
    EXTRACT(MONTH FROM COALESCE(date_joined_ministry::timestamptz, created_at))::INT AS month,
    0::INT AS communities,
    0::INT AS persons_of_peace,
    COUNT(*)::INT AS members
  FROM public.profiles
  WHERE approval_status = 'approved'
    AND status = 'Active'
  GROUP BY 1, 2
),
milestone_events AS (
  SELECT
    EXTRACT(YEAR FROM regular_attendee_date)::INT AS year,
    EXTRACT(MONTH FROM regular_attendee_date)::INT AS month,
    COUNT(*)::INT AS regular_attendees,
    0::INT AS salvation_shared,
    0::INT AS accepted_christ
  FROM public.people
  WHERE deleted_at IS NULL AND regular_attendee_date IS NOT NULL
  GROUP BY 1, 2
  UNION ALL
  SELECT
    EXTRACT(YEAR FROM salvation_shared_date)::INT AS year,
    EXTRACT(MONTH FROM salvation_shared_date)::INT AS month,
    0::INT,
    COUNT(*)::INT,
    0::INT
  FROM public.people
  WHERE deleted_at IS NULL AND salvation_shared_date IS NOT NULL
  GROUP BY 1, 2
  UNION ALL
  SELECT
    EXTRACT(YEAR FROM accepted_christ_date)::INT AS year,
    EXTRACT(MONTH FROM accepted_christ_date)::INT AS month,
    0::INT,
    0::INT,
    COUNT(*)::INT
  FROM public.people
  WHERE deleted_at IS NULL AND accepted_christ_date IS NOT NULL
  GROUP BY 1, 2
),
all_months AS (
  SELECT year, month FROM base_events
  UNION
  SELECT year, month FROM milestone_events
)
SELECT
  am.month,
  am.year,
  (am.year || '-' || LPAD(am.month::TEXT, 2, '0')) AS sort_key,
  to_char(make_date(am.year, am.month, 1), 'Mon YYYY') AS month_label,
  COALESCE((SELECT SUM(b.communities) FROM base_events b WHERE b.year = am.year AND b.month = am.month), 0)::INT AS communities,
  COALESCE((SELECT SUM(b.persons_of_peace) FROM base_events b WHERE b.year = am.year AND b.month = am.month), 0)::INT AS persons_of_peace,
  COALESCE((SELECT SUM(b.members) FROM base_events b WHERE b.year = am.year AND b.month = am.month), 0)::INT AS members,
  COALESCE((SELECT SUM(m.regular_attendees) FROM milestone_events m WHERE m.year = am.year AND m.month = am.month), 0)::INT AS regular_attendees,
  COALESCE((SELECT SUM(m.salvation_shared) FROM milestone_events m WHERE m.year = am.year AND m.month = am.month), 0)::INT AS salvation_shared,
  COALESCE((SELECT SUM(m.accepted_christ) FROM milestone_events m WHERE m.year = am.year AND m.month = am.month), 0)::INT AS accepted_christ
FROM all_months am;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_monthly_growth_pk
  ON public.mv_monthly_growth (year, month);

DROP MATERIALIZED VIEW IF EXISTS public.mv_action_step_totals;
CREATE MATERIALIZED VIEW public.mv_action_step_totals AS
WITH step_list AS (
  SELECT unnest(ARRAY[
    'Share the Gospel',
    'Visitation (CARE)',
    'Nuggets of Truth',
    'Seed Group',
    'Discipleship Group',
    'Kidstory',
    'Crossover',
    'Special Events'
  ]) AS action_step
),
counts AS (
  SELECT current_action_step AS action_step, COUNT(*)::INT AS total_people
  FROM public.people
  WHERE deleted_at IS NULL AND current_action_step IS NOT NULL
  GROUP BY current_action_step
)
SELECT
  s.action_step,
  COALESCE(c.total_people, 0)::INT AS total_people
FROM step_list s
LEFT JOIN counts c ON c.action_step = s.action_step;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_action_step_totals_pk
  ON public.mv_action_step_totals (action_step);

-- =========================================================
-- 3. PERMISSIONS & SCOPED REFRESH FUNCTION
-- =========================================================

REVOKE ALL ON public.v_people_summary FROM anon;
REVOKE ALL ON public.v_milestone_summary FROM anon;
REVOKE ALL ON public.v_action_step_summary FROM anon;
REVOKE ALL ON public.mv_cross_zone_totals FROM anon;
REVOKE ALL ON public.mv_level_totals FROM anon;
REVOKE ALL ON public.mv_monthly_growth FROM anon;
REVOKE ALL ON public.mv_action_step_totals FROM anon;

GRANT SELECT ON public.v_people_summary TO authenticated, service_role;
GRANT SELECT ON public.v_milestone_summary TO authenticated, service_role;
GRANT SELECT ON public.v_action_step_summary TO authenticated, service_role;
GRANT SELECT ON public.mv_cross_zone_totals TO authenticated, service_role;
GRANT SELECT ON public.mv_level_totals TO authenticated, service_role;
GRANT SELECT ON public.mv_monthly_growth TO authenticated, service_role;
GRANT SELECT ON public.mv_action_step_totals TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.refresh_reporting_analytics(
  p_scope TEXT DEFAULT 'all'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_scope IN ('all', 'people', 'profiles') THEN
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_cross_zone_totals;
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_level_totals;
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_monthly_growth;
  END IF;

  IF p_scope IN ('all', 'people', 'action_steps') THEN
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_action_step_totals;
  END IF;

  IF p_scope = 'milestones' THEN
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_monthly_growth;
  END IF;
END;
$$;
