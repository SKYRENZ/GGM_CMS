-- GGM CMS - Church Structure Refactor: Satellite Churches -> Cross Zones -> People
-- Migration: 021_satellite_churches_and_cross_zones_refactor.sql

-- =========================================================
-- 1. CREATE SATELLITE CHURCHES TABLE
-- =========================================================
CREATE TABLE IF NOT EXISTS public.satellite_churches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE CHECK (char_length(trim(name)) > 0),
  location TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS set_satellite_churches_updated_at ON public.satellite_churches;
CREATE TRIGGER set_satellite_churches_updated_at
  BEFORE UPDATE ON public.satellite_churches
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- Seed Initial Satellite Churches
INSERT INTO public.satellite_churches (name, location, is_active)
VALUES
  ('GGM Bagong Silang', 'Bagong Silang, Caloocan', TRUE),
  ('GGM Towerville', 'Towerville, San Jose del Monte', TRUE),
  ('GGM Camarin', 'Camarin, Caloocan', TRUE),
  ('GGM Borland', 'Borland', TRUE),
  ('GGM Bicol', 'Bicol', TRUE)
ON CONFLICT (name) DO NOTHING;

-- =========================================================
-- 2. LINK CROSS ZONES TO SATELLITE CHURCHES
-- =========================================================
ALTER TABLE public.cross_zones
  ADD COLUMN IF NOT EXISTS satellite_church_id UUID REFERENCES public.satellite_churches (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_cross_zones_satellite_church_id
  ON public.cross_zones (satellite_church_id);

-- Map existing Cross Zones to their parent Satellite Churches
UPDATE public.cross_zones cz
SET satellite_church_id = sc.id
FROM public.satellite_churches sc
WHERE sc.name = 'GGM Bagong Silang'
  AND cz.name IN ('Bethel', 'Mt. Moriah', 'Ephraim', 'Zion', 'Bethany', 'Shiloh', 'Bagong Silang')
  AND cz.satellite_church_id IS NULL;

UPDATE public.cross_zones cz
SET satellite_church_id = sc.id
FROM public.satellite_churches sc
WHERE sc.name = 'GGM Towerville'
  AND cz.name = 'Jerusalem'
  AND cz.satellite_church_id IS NULL;

UPDATE public.cross_zones cz
SET satellite_church_id = sc.id
FROM public.satellite_churches sc
WHERE sc.name = 'GGM Camarin'
  AND cz.name = 'Emmaus'
  AND cz.satellite_church_id IS NULL;

UPDATE public.cross_zones cz
SET satellite_church_id = sc.id
FROM public.satellite_churches sc
WHERE sc.name = 'GGM Borland'
  AND cz.name = 'Jordan'
  AND cz.satellite_church_id IS NULL;

-- Fallback for any other existing cross zones
UPDATE public.cross_zones cz
SET satellite_church_id = (
  SELECT id FROM public.satellite_churches WHERE name = 'GGM Bagong Silang' LIMIT 1
)
WHERE cz.satellite_church_id IS NULL;

ALTER TABLE public.cross_zones
  ALTER COLUMN satellite_church_id SET NOT NULL;

-- =========================================================
-- 3. REMOVE HARDCODED CHECK CONSTRAINTS ON CROSS_ZONE
--    SO DYNAMIC CREATE / RENAME / TRANSFER WORK SEAMLESSLY
-- =========================================================
ALTER TABLE public.people
  DROP CONSTRAINT IF EXISTS people_cross_zone_check;

ALTER TABLE public.cross_zone_monthly_summaries
  DROP CONSTRAINT IF EXISTS cross_zone_monthly_summaries_cross_zone_check;

ALTER TABLE public.cross_zone_monthly_summaries
  DROP CONSTRAINT IF EXISTS fk_cz_monthly_summaries_cross_zone,
  ADD CONSTRAINT fk_cz_monthly_summaries_cross_zone
    FOREIGN KEY (cross_zone)
    REFERENCES public.cross_zones (name)
    ON UPDATE CASCADE
    ON DELETE RESTRICT;

-- =========================================================
-- 4. RLS POLICIES FOR SATELLITE CHURCHES & CROSS ZONES
--    Admin and Pastor only for management; read for all
-- =========================================================
ALTER TABLE public.satellite_churches ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON TABLE public.satellite_churches TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.satellite_churches TO authenticated, service_role;
GRANT INSERT, UPDATE, DELETE ON TABLE public.cross_zones TO authenticated, service_role;

DROP POLICY IF EXISTS "Allow read satellite_churches" ON public.satellite_churches;
CREATE POLICY "Allow read satellite_churches"
  ON public.satellite_churches
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admin and Pastor can insert satellite_churches" ON public.satellite_churches;
CREATE POLICY "Admin and Pastor can insert satellite_churches"
  ON public.satellite_churches
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor')
    )
  );

DROP POLICY IF EXISTS "Admin and Pastor can update satellite_churches" ON public.satellite_churches;
CREATE POLICY "Admin and Pastor can update satellite_churches"
  ON public.satellite_churches
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor')
    )
  );

DROP POLICY IF EXISTS "Admin and Pastor can insert cross_zones" ON public.cross_zones;
CREATE POLICY "Admin and Pastor can insert cross_zones"
  ON public.cross_zones
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor')
    )
  );

DROP POLICY IF EXISTS "Admin and Pastor can update cross_zones" ON public.cross_zones;
CREATE POLICY "Admin and Pastor can update cross_zones"
  ON public.cross_zones
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor')
    )
  );

DROP POLICY IF EXISTS "Admin and Pastor can delete cross_zones" ON public.cross_zones;
CREATE POLICY "Admin and Pastor can delete cross_zones"
  ON public.cross_zones
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor')
    )
  );

-- =========================================================
-- 5. UPDATE MATERIALIZED VIEW & REPORTS RPC FOR CHURCHES
-- =========================================================
DROP MATERIALIZED VIEW IF EXISTS public.mv_cross_zone_totals;
CREATE MATERIALIZED VIEW public.mv_cross_zone_totals AS
WITH zone_list AS (
  SELECT
    cz.name AS cross_zone,
    cz.satellite_church_id,
    sc.name AS satellite_church_name
  FROM public.cross_zones cz
  JOIN public.satellite_churches sc ON sc.id = cz.satellite_church_id
  WHERE cz.is_active = TRUE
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
  z.satellite_church_id,
  z.satellite_church_name,
  (COALESCE(p.communities, 0) + COALESCE(p.persons_of_peace, 0) + COALESCE(m.members, 0))::INT AS total_people,
  COALESCE(p.communities, 0)::INT AS communities,
  COALESCE(p.persons_of_peace, 0)::INT AS persons_of_peace,
  COALESCE(m.members, 0)::INT AS members
FROM zone_list z
LEFT JOIN people_by_zone p ON p.cross_zone = z.cross_zone
LEFT JOIN members_by_zone m ON m.cross_zone = z.cross_zone;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_cross_zone_totals_zone
  ON public.mv_cross_zone_totals (cross_zone);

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
