-- GGM CMS - Auth Profiles, Approvals & Role/Zone RLS
-- Migration: 004_auth_profiles_and_rls.sql

-- 1. Profiles table linked to auth.users
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE CHECK (char_length(trim(username)) >= 3),
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  assigned_cross_zone TEXT NOT NULL REFERENCES public.cross_zones (name) ON UPDATE CASCADE,
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_approval_status ON public.profiles (approval_status);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles (role);

DROP TRIGGER IF EXISTS set_profiles_updated_at ON public.profiles;
CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 2. Helper functions for RLS (SECURITY DEFINER avoids recursive RLS checks)
CREATE OR REPLACE FUNCTION public.is_approved_user()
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
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin_user()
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
      AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.can_edit_cross_zone(target_zone TEXT)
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
      AND (role = 'admin' OR assigned_cross_zone = target_zone)
  );
$$;

-- 3. Auto-create profile when a user signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_username TEXT;
  v_zone TEXT;
BEGIN
  v_username := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'username'), ''),
    split_part(NEW.email, '@', 1)
  );
  v_zone := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'assigned_cross_zone'), ''),
    'Bagong Silang'
  );

  INSERT INTO public.profiles (id, username, role, assigned_cross_zone, approval_status)
  VALUES (NEW.id, lower(v_username), 'member', v_zone, 'pending')
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

-- 4. Profiles RLS policies
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;

DROP POLICY IF EXISTS "Users can view own profile or admin can view all" ON public.profiles;
CREATE POLICY "Users can view own profile or admin can view all"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_admin_user());

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "Admins can update any profile" ON public.profiles;
CREATE POLICY "Admins can update any profile"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());

-- 5. Tighten people table RLS to require approved user + zone/admin edit permissions
DROP POLICY IF EXISTS "Allow read active people" ON public.people;
DROP POLICY IF EXISTS "Allow insert people" ON public.people;
DROP POLICY IF EXISTS "Allow update people" ON public.people;
DROP POLICY IF EXISTS "Allow delete people" ON public.people;

REVOKE ALL ON TABLE public.people FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.people TO authenticated;

CREATE POLICY "Approved users can read people"
  ON public.people
  FOR SELECT
  TO authenticated
  USING (public.is_approved_user());

CREATE POLICY "Admins or assigned zone members can insert people"
  ON public.people
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_edit_cross_zone(cross_zone));

CREATE POLICY "Admins or assigned zone members can update people"
  ON public.people
  FOR UPDATE
  TO authenticated
  USING (public.can_edit_cross_zone(cross_zone))
  WITH CHECK (public.can_edit_cross_zone(cross_zone));

CREATE POLICY "Admins or assigned zone members can delete people"
  ON public.people
  FOR DELETE
  TO authenticated
  USING (public.can_edit_cross_zone(cross_zone));
