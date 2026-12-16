-- GGM CMS - Level Pastor & Level Head Satellite Church Report Scope
-- Migration: 040_level_pastor_satellite_church_report_scope.sql

-- 1. Add explicit assigned_church_id column on profiles (optional override, backfilled from assigned_cross_zone)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS assigned_church_id UUID
    REFERENCES public.satellite_churches (id)
    ON DELETE SET NULL;

UPDATE public.profiles p
SET assigned_church_id = cz.satellite_church_id
FROM public.cross_zones cz
WHERE cz.name = p.assigned_cross_zone
  AND p.assigned_church_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_assigned_church_id
  ON public.profiles (assigned_church_id);

-- 2. Helper to reliably resolve the current user's Satellite Church ID
CREATE OR REPLACE FUNCTION public.get_my_satellite_church_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(p.assigned_church_id, cz.satellite_church_id)
  FROM public.profiles p
  LEFT JOIN public.cross_zones cz ON cz.name = p.assigned_cross_zone
  WHERE p.id = auth.uid()
    AND p.approval_status = 'approved'
    AND p.status = 'Active'
  LIMIT 1;
$$;

-- 3. Update report scope helper:
--    - Admin / Pastor: All Satellite Churches
--    - Level Pastor / Level Head: All Cross Zones & Church Levels within assigned Satellite Church
--    - Cross Zone Leader / Leader: Assigned Cross Zone only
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
    LEFT JOIN public.cross_zones my_cz ON my_cz.name = p.assigned_cross_zone
    LEFT JOIN public.cross_zones target_cz ON target_cz.name = target_zone
    WHERE p.id = auth.uid()
      AND p.approval_status = 'approved'
      AND p.status = 'Active'
      AND (
        p.role IN ('admin', 'pastor')
        OR (
          p.role IN ('level_pastor', 'level_head')
          AND target_cz.satellite_church_id IS NOT NULL
          AND target_cz.satellite_church_id = COALESCE(p.assigned_church_id, my_cz.satellite_church_id)
        )
        OR (
          p.role IN ('cross_zone_leader', 'leader')
          AND p.assigned_cross_zone = target_zone
        )
      )
  );
$$;

-- 4. Enforce Satellite Church / Cross Zone scoping on Monthly Summaries reads
DROP POLICY IF EXISTS "Approved users can read monthly summaries" ON public.cross_zone_monthly_summaries;
CREATE POLICY "Approved users can read monthly summaries"
  ON public.cross_zone_monthly_summaries
  FOR SELECT
  TO authenticated
  USING (
    public.can_read_report_scope(cross_zone, NULL)
  );
