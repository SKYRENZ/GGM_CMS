-- GGM CMS - Cross Zone Leader Role & Designated Zone Leader
-- Migration: 026_cross_zone_leader_role.sql

-- 1. Register 'cross_zone_leader' in public.roles
INSERT INTO public.roles (name, description)
VALUES (
  'cross_zone_leader',
  'Accountable primary leader for an assigned Cross Zone; oversees reporting and Monthly Summary submission'
)
ON CONFLICT (name) DO UPDATE
  SET description = EXCLUDED.description;

-- 2. Update profiles role check constraints to include 'cross_zone_leader'
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
    CHECK (role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'cross_zone_leader', 'leader', 'member'));

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_roles_valid_check;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_roles_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_roles_check
    CHECK (
      array_length(roles, 1) >= 1
      AND roles <@ ARRAY['admin', 'pastor', 'level_pastor', 'level_head', 'cross_zone_leader', 'leader', 'member']::TEXT[]
    );

-- 3. Add designated primary Cross Zone Leader to public.cross_zones
ALTER TABLE public.cross_zones
  ADD COLUMN IF NOT EXISTS leader_id UUID REFERENCES public.profiles (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_cross_zones_leader_id
  ON public.cross_zones (leader_id);

-- 4. Update RLS helper functions to recognize 'cross_zone_leader'
CREATE OR REPLACE FUNCTION public.can_edit_people_record(target_zone TEXT, target_level TEXT)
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
      AND role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'cross_zone_leader', 'leader')
  );
$$;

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
      AND role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'cross_zone_leader', 'leader')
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
        p.role IN ('admin', 'pastor', 'level_pastor', 'level_head')
        OR (p.role IN ('cross_zone_leader', 'leader') AND p.assigned_cross_zone = target_zone)
      )
  );
$$;

-- 5. Update Monthly Summaries RLS policies to include 'cross_zone_leader'
DROP POLICY IF EXISTS "Authorized roles can insert monthly summaries" ON public.cross_zone_monthly_summaries;
CREATE POLICY "Authorized roles can insert monthly summaries"
  ON public.cross_zone_monthly_summaries
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'cross_zone_leader', 'leader')
    )
  );

DROP POLICY IF EXISTS "Authorized roles can update monthly summaries" ON public.cross_zone_monthly_summaries;
CREATE POLICY "Authorized roles can update monthly summaries"
  ON public.cross_zone_monthly_summaries
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'cross_zone_leader', 'leader')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'cross_zone_leader', 'leader')
    )
  );

DROP POLICY IF EXISTS "Authorized roles can delete monthly summaries" ON public.cross_zone_monthly_summaries;
CREATE POLICY "Authorized roles can delete monthly summaries"
  ON public.cross_zone_monthly_summaries
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'cross_zone_leader', 'leader')
    )
  );
