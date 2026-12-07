-- GGM CMS - Centralized Attendance Module & Usher Role
-- Migration: 028_attendance_module_and_usher_role.sql

-- 1. Register 'usher' role
INSERT INTO public.roles (name, description)
VALUES (
  'usher',
  'Event usher; can search people, mark event attendance, and view event attendance'
)
ON CONFLICT (name) DO UPDATE
  SET description = EXCLUDED.description;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
    CHECK (role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'cross_zone_leader', 'leader', 'usher', 'member'));

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_roles_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_roles_check
    CHECK (
      array_length(roles, 1) >= 1
      AND roles <@ ARRAY['admin', 'pastor', 'level_pastor', 'level_head', 'cross_zone_leader', 'leader', 'usher', 'member']::TEXT[]
    );

-- 2. Attendance Events table (Sunday Service, Gatherings, Special Events)
CREATE TABLE IF NOT EXISTS public.attendance_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL CHECK (event_type IN ('sunday_service', 'gathering', 'special_event')),
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  level TEXT NULL,
  event_date DATE NOT NULL DEFAULT CURRENT_DATE,
  description TEXT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attendance_events_type_date
  ON public.attendance_events (event_type, event_date DESC);

DROP TRIGGER IF EXISTS set_attendance_events_updated_at ON public.attendance_events;
CREATE TRIGGER set_attendance_events_updated_at
  BEFORE UPDATE ON public.attendance_events
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 3. Attendance Records table (Unified People + Ministers, QR-ready)
CREATE TABLE IF NOT EXISTS public.attendance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.attendance_events (id) ON DELETE CASCADE,
  person_id UUID NULL REFERENCES public.people (id) ON DELETE CASCADE,
  profile_id UUID NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  person_name TEXT NOT NULL,
  level TEXT NULL,
  cross_zone TEXT NULL,
  engagement_stage TEXT NULL,
  check_in_method TEXT NOT NULL DEFAULT 'manual' CHECK (check_in_method IN ('manual', 'qr')),
  qr_token TEXT NULL,
  checked_in_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  checked_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attendance_records_event_id
  ON public.attendance_records (event_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_attendance_records_event_person
  ON public.attendance_records (event_id, person_id)
  WHERE person_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_attendance_records_event_profile
  ON public.attendance_records (event_id, profile_id)
  WHERE profile_id IS NOT NULL;

-- 4. RLS & Grants
ALTER TABLE public.attendance_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.attendance_events TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.attendance_records TO authenticated, service_role;

DROP POLICY IF EXISTS "Approved users can read attendance events" ON public.attendance_events;
CREATE POLICY "Approved users can read attendance events"
  ON public.attendance_events
  FOR SELECT
  TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Authorized roles can manage attendance events" ON public.attendance_events;
CREATE POLICY "Authorized roles can manage attendance events"
  ON public.attendance_events
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'cross_zone_leader', 'leader', 'usher')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'cross_zone_leader', 'leader', 'usher')
    )
  );

DROP POLICY IF EXISTS "Approved users can read attendance records" ON public.attendance_records;
CREATE POLICY "Approved users can read attendance records"
  ON public.attendance_records
  FOR SELECT
  TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Authorized roles can manage attendance records" ON public.attendance_records;
CREATE POLICY "Authorized roles can manage attendance records"
  ON public.attendance_records
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'cross_zone_leader', 'leader', 'usher')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'cross_zone_leader', 'leader', 'usher')
    )
  );

-- 5. Enable Supabase Realtime for Attendance tables
DO $$
DECLARE
  tbl TEXT;
  target_tables TEXT[] := ARRAY['attendance_events', 'attendance_records'];
BEGIN
  FOREACH tbl IN ARRAY target_tables
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    EXCEPTION
      WHEN duplicate_object THEN NULL;
      WHEN undefined_table THEN NULL;
    END;
  END LOOP;
END;
$$;
