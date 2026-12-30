-- GGM CMS - Secretary Role & Calendar Permissions
-- Migration: 046_secretary_role_and_calendar_permissions.sql

-- 1. Add 'secretary' to profiles.role CHECK constraint
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (
    role IN (
      'admin',
      'pastor',
      'secretary',
      'level_pastor',
      'level_head',
      'cross_zone_leader',
      'leader',
      'usher',
      'member'
    )
  );

-- 2. Restrict Calendar Event management (INSERT/UPDATE/DELETE) to Admin and Secretary only
CREATE OR REPLACE FUNCTION public.can_manage_calendar_event(
  target_scope TEXT,
  target_owner_id TEXT,
  target_ministry_level TEXT,
  target_cross_zone TEXT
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
      AND p.role IN ('admin', 'secretary')
  );
$$;

-- 3. Restrict Calendar Programs management (INSERT/UPDATE) to Admin and Secretary only
--    (All approved users can still SELECT calendar_programs)
DROP POLICY IF EXISTS "Authorized users can create calendar programs" ON public.calendar_programs;
CREATE POLICY "Authorized users can create calendar programs"
  ON public.calendar_programs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_approved_user()
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'secretary')
    )
  );

DROP POLICY IF EXISTS "Admins and Pastors can update calendar programs" ON public.calendar_programs;
CREATE POLICY "Admins and Secretaries can update calendar programs"
  ON public.calendar_programs
  FOR UPDATE
  TO authenticated
  USING (
    public.is_approved_user()
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'secretary')
    )
  )
  WITH CHECK (
    public.is_approved_user()
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'secretary')
    )
  );
