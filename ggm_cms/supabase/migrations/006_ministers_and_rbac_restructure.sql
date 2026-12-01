-- GGM CMS - Restructure: Ministers Module & 5-Role RBAC
-- Migration: 006_ministers_and_rbac_restructure.sql

-- 1. Update roles lookup table with the 5 ministry roles
INSERT INTO public.roles (name, description)
VALUES
  ('admin', 'Full system access: Users, Cross Zones, Ministers, and Settings'),
  ('pastor', 'Full visibility: manage all Cross Zones and Ministers'),
  ('level_pastor', 'Manage specific ministry levels, view all Cross Zones, edit assigned level records'),
  ('level_head', 'Manage assigned ministry level and edit assigned level records'),
  ('member', 'Read-only access with no editing privileges')
ON CONFLICT (name) DO UPDATE
  SET description = EXCLUDED.description;

-- 2. Update profiles table to support 5 roles + optional assigned_level
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
    CHECK (role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'member'));

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS assigned_level TEXT
    REFERENCES public.ministry_levels (name)
    ON UPDATE CASCADE
    ON DELETE SET NULL;

-- 3. Create ministers table (separate from community people)
CREATE TABLE IF NOT EXISTS public.ministers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) > 0),
  age INTEGER NOT NULL CHECK (age >= 0 AND age <= 150),
  gender TEXT NOT NULL CHECK (gender IN ('Male', 'Female')),
  mobile_number TEXT,
  social_media TEXT,
  cross_zone TEXT NOT NULL REFERENCES public.cross_zones (name) ON UPDATE CASCADE ON DELETE RESTRICT,
  level TEXT NOT NULL REFERENCES public.ministry_levels (name) ON UPDATE CASCADE ON DELETE RESTRICT,
  role TEXT NOT NULL REFERENCES public.roles (name) ON UPDATE CASCADE ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  position_title TEXT,
  notes TEXT,
  date_joined_ministry DATE,
  deleted_at TIMESTAMPTZ DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ministers_cross_zone ON public.ministers (cross_zone) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_ministers_level ON public.ministers (level) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_ministers_role ON public.ministers (role) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_ministers_status ON public.ministers (status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_ministers_deleted_at ON public.ministers (deleted_at);

DROP TRIGGER IF EXISTS set_ministers_updated_at ON public.ministers;
CREATE TRIGGER set_ministers_updated_at
  BEFORE UPDATE ON public.ministers
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 4. Updated RBAC helper functions for RLS
CREATE OR REPLACE FUNCTION public.can_edit_record_by_level(target_level TEXT)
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
      AND (
        role IN ('admin', 'pastor')
        OR (
          role IN ('level_pastor', 'level_head')
          AND (assigned_level IS NULL OR assigned_level = target_level)
        )
      )
  );
$$;

-- 5. Update people RLS policies (Admin, Pastor, Level Pastor, Level Head can edit; Member is read-only)
DROP POLICY IF EXISTS "Admins or assigned zone members can insert people" ON public.people;
DROP POLICY IF EXISTS "Admins or assigned zone members can update people" ON public.people;
DROP POLICY IF EXISTS "Admins or assigned zone members can delete people" ON public.people;

CREATE POLICY "Authorized roles can insert people"
  ON public.people
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_edit_record_by_level(level));

CREATE POLICY "Authorized roles can update people"
  ON public.people
  FOR UPDATE
  TO authenticated
  USING (public.can_edit_record_by_level(level))
  WITH CHECK (public.can_edit_record_by_level(level));

CREATE POLICY "Authorized roles can delete people"
  ON public.people
  FOR DELETE
  TO authenticated
  USING (public.can_edit_record_by_level(level));

-- 6. Ministers RLS policies
ALTER TABLE public.ministers ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ministers TO authenticated;

DROP POLICY IF EXISTS "Approved users can read ministers" ON public.ministers;
CREATE POLICY "Approved users can read ministers"
  ON public.ministers
  FOR SELECT
  TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Authorized roles can insert ministers" ON public.ministers;
CREATE POLICY "Authorized roles can insert ministers"
  ON public.ministers
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_edit_record_by_level(level));

DROP POLICY IF EXISTS "Authorized roles can update ministers" ON public.ministers;
CREATE POLICY "Authorized roles can update ministers"
  ON public.ministers
  FOR UPDATE
  TO authenticated
  USING (public.can_edit_record_by_level(level))
  WITH CHECK (public.can_edit_record_by_level(level));

DROP POLICY IF EXISTS "Authorized roles can delete ministers" ON public.ministers;
CREATE POLICY "Authorized roles can delete ministers"
  ON public.ministers
  FOR DELETE
  TO authenticated
  USING (public.can_edit_record_by_level(level));
