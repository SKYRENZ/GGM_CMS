-- GGM CMS - Fix profiles_roles_check for Secretary Multi-Role Support
-- Migration: 048_profiles_roles_check_secretary.sql

-- 1. Update profiles_roles_check to allow 'secretary' inside the roles text[] array
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_roles_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_roles_check
  CHECK (
    array_length(roles, 1) >= 1
    AND roles <@ ARRAY[
      'admin',
      'pastor',
      'secretary',
      'level_pastor',
      'level_head',
      'cross_zone_leader',
      'leader',
      'usher',
      'member'
    ]::TEXT[]
  );

-- 2. Support multi-role accounts (e.g. Pastor + Secretary) in Calendar RLS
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
      AND (
        p.role IN ('admin', 'secretary')
        OR 'admin' = ANY(p.roles)
        OR 'secretary' = ANY(p.roles)
      )
  );
$$;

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
        AND (
          p.role IN ('admin', 'secretary')
          OR 'admin' = ANY(p.roles)
          OR 'secretary' = ANY(p.roles)
        )
    )
  );

DROP POLICY IF EXISTS "Admins and Secretaries can update calendar programs" ON public.calendar_programs;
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
        AND (
          p.role IN ('admin', 'secretary')
          OR 'admin' = ANY(p.roles)
          OR 'secretary' = ANY(p.roles)
        )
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
        AND (
          p.role IN ('admin', 'secretary')
          OR 'admin' = ANY(p.roles)
          OR 'secretary' = ANY(p.roles)
        )
    )
  );
