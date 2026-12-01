-- GGM CMS - Unified Accounts (Ministers = Users), 6-Role RBAC, First Login Security & Audit Logs
-- Migration: 007_unified_accounts_must_change_password_audit_logs.sql

-- 1. Update roles table with the 6 roles
INSERT INTO public.roles (name, description)
VALUES
  ('admin', 'Full system access; can create all account types'),
  ('pastor', 'Full ministry access; can create Level Pastor, Level Head, Leader, and Member'),
  ('level_pastor', 'Manage assigned ministry levels; can create Leader and Member'),
  ('level_head', 'Same permissions as Level Pastor; can create Leader and Member'),
  ('leader', 'Manage assigned Cross Zone records; can create Member'),
  ('member', 'Read-only access')
ON CONFLICT (name) DO UPDATE
  SET description = EXCLUDED.description;

-- 2. Extend public.profiles to serve as the unified Minister + User account record
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
    CHECK (role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'leader', 'member'));

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS full_name TEXT,
  ADD COLUMN IF NOT EXISTS mobile_number TEXT,
  ADD COLUMN IF NOT EXISTS social_media TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  ADD COLUMN IF NOT EXISTS position_title TEXT,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS date_joined_ministry DATE,
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT TRUE;

-- Backfill existing profiles full_name from username if null
UPDATE public.profiles
SET full_name = username
WHERE full_name IS NULL;

-- Bootstrap admin should not be locked on first login
UPDATE public.profiles
SET must_change_password = FALSE,
    full_name = COALESCE(NULLIF(full_name, ''), 'System Administrator'),
    status = 'Active'
WHERE username = 'admin';

-- 3. Drop separate ministers table if it was created earlier (Ministers = User Accounts in profiles)
DROP TABLE IF EXISTS public.ministers CASCADE;

-- 4. Update handle_new_auth_user trigger to populate full_name and must_change_password
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_username TEXT;
  v_full_name TEXT;
  v_zone TEXT;
  v_role TEXT;
BEGIN
  v_username := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'username'), ''),
    split_part(NEW.email, '@', 1)
  );
  v_full_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    v_username
  );
  v_zone := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'assigned_cross_zone'), ''),
    'Bagong Silang'
  );
  v_role := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'role'), ''),
    'member'
  );

  INSERT INTO public.profiles (
    id,
    username,
    full_name,
    role,
    assigned_cross_zone,
    approval_status,
    status,
    must_change_password
  )
  VALUES (
    NEW.id,
    lower(v_username),
    v_full_name,
    v_role,
    v_zone,
    'pending',
    'Active',
    TRUE
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- 5. Audit Logs table
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action TEXT NOT NULL CHECK (
    action IN (
      'Account Created',
      'Account Updated',
      'Role Changed',
      'Password Reset',
      'Cross Zone Reassigned',
      'Level Reassigned',
      'Account Activated',
      'Account Deactivated'
    )
  ),
  performed_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  performed_by_username TEXT NOT NULL,
  target_user_id UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  target_username TEXT,
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs (action);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON TABLE public.audit_logs TO authenticated;

DROP POLICY IF EXISTS "Admins and Pastors can read audit logs" ON public.audit_logs;
CREATE POLICY "Admins and Pastors can read audit logs"
  ON public.audit_logs
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.role IN ('admin', 'pastor')
    )
  );

DROP POLICY IF EXISTS "Approved users can insert audit logs" ON public.audit_logs;
CREATE POLICY "Approved users can insert audit logs"
  ON public.audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_approved_user() AND performed_by = auth.uid());

-- 6. Update profiles RLS so all approved users can view Ministers/Profiles,
--    users can update their own must_change_password, and authorized roles can manage accounts
DROP POLICY IF EXISTS "Users can view own profile or admin can view all" ON public.profiles;
CREATE POLICY "Approved users can view profiles"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_approved_user());

DROP POLICY IF EXISTS "Users can update own password flag" ON public.profiles;
CREATE POLICY "Users can update own password flag"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- 7. Update people RLS for the 6-role RBAC (Admin, Pastor, Level Pastor, Level Head, Leader can edit; Member is read-only)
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
      AND (
        role IN ('admin', 'pastor')
        OR (
          role IN ('level_pastor', 'level_head')
          AND (assigned_level IS NULL OR assigned_level = target_level)
        )
        OR (
          role = 'leader'
          AND assigned_cross_zone = target_zone
        )
      )
  );
$$;

DROP POLICY IF EXISTS "Authorized roles can insert people" ON public.people;
DROP POLICY IF EXISTS "Authorized roles can update people" ON public.people;
DROP POLICY IF EXISTS "Authorized roles can delete people" ON public.people;

CREATE POLICY "Authorized roles can insert people"
  ON public.people
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_edit_people_record(cross_zone, level));

CREATE POLICY "Authorized roles can update people"
  ON public.people
  FOR UPDATE
  TO authenticated
  USING (public.can_edit_people_record(cross_zone, level))
  WITH CHECK (public.can_edit_people_record(cross_zone, level));

CREATE POLICY "Authorized roles can delete people"
  ON public.people
  FOR DELETE
  TO authenticated
  USING (public.can_edit_people_record(cross_zone, level));
