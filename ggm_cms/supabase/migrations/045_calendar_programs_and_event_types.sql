-- GGM CMS - Calendar Event Flow Restructure (Programs Lookup & Event Type Migration)
-- Migration: 045_calendar_programs_and_event_types.sql

-- 1. Create configurable calendar_programs lookup table
CREATE TABLE IF NOT EXISTS public.calendar_programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL CHECK (
    event_type IN ('Church Program', 'Level Program', 'Special Event')
  ),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 1),
  is_default BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_by UUID NULL REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_calendar_programs_unique_name
  ON public.calendar_programs (event_type, lower(trim(name)));

CREATE INDEX IF NOT EXISTS idx_calendar_programs_type_active
  ON public.calendar_programs (event_type, is_active, sort_order);

DROP TRIGGER IF EXISTS set_calendar_programs_updated_at ON public.calendar_programs;
CREATE TRIGGER set_calendar_programs_updated_at
  BEFORE UPDATE ON public.calendar_programs
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.calendar_programs ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON TABLE public.calendar_programs TO authenticated, service_role;

DROP POLICY IF EXISTS "Approved users can read calendar programs" ON public.calendar_programs;
CREATE POLICY "Approved users can read calendar programs"
  ON public.calendar_programs
  FOR SELECT
  TO authenticated
  USING (public.is_approved_user());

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
        AND p.role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'cross_zone_leader', 'leader')
    )
  );

DROP POLICY IF EXISTS "Admins and Pastors can update calendar programs" ON public.calendar_programs;
CREATE POLICY "Admins and Pastors can update calendar programs"
  ON public.calendar_programs
  FOR UPDATE
  TO authenticated
  USING (
    public.is_approved_user()
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('admin', 'pastor')
    )
  )
  WITH CHECK (
    public.is_approved_user()
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('admin', 'pastor')
    )
  );

-- 2. Seed default programs
INSERT INTO public.calendar_programs (event_type, name, is_default, is_active, sort_order)
VALUES
  ('Church Program', 'Sunday Service', true, true, 1),
  ('Church Program', 'Peniel Night', true, true, 2),
  ('Church Program', 'Peniel Moment', true, true, 3),
  ('Church Program', 'Peniel Conference', true, true, 4),
  ('Church Program', 'Small Group', true, true, 5),
  ('Church Program', 'Leadership Wired', true, true, 6),
  ('Church Program', 'Discipleship Training', true, true, 7),
  ('Level Program', 'Monthly Gathering', true, true, 1),
  ('Level Program', 'Fellowship', true, true, 2),
  ('Level Program', 'Evangelism Events', true, true, 3),
  ('Special Event', 'IBMF Bulacan Sector', true, true, 1)
ON CONFLICT DO NOTHING;

-- 3. Add program_id and program_name to calendar_events
ALTER TABLE public.calendar_events
  ADD COLUMN IF NOT EXISTS program_id UUID NULL REFERENCES public.calendar_programs (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS program_name TEXT NULL;

-- 4. Safely drop legacy event_type CHECK constraint before migrating values
DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  SELECT c.conname INTO constraint_name
  FROM pg_constraint c
  JOIN pg_class t ON c.conrelid = t.oid
  JOIN pg_namespace n ON t.relnamespace = n.oid
  WHERE n.nspname = 'public'
    AND t.relname = 'calendar_events'
    AND c.contype = 'c'
    AND pg_get_constraintdef(c.oid) ILIKE '%event_type%';

  IF constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.calendar_events DROP CONSTRAINT %I', constraint_name);
  END IF;
END $$;

-- 5. Migrate existing event_type values safely without deleting or duplicating rows
UPDATE public.calendar_events
SET
  program_name = COALESCE(
    program_name,
    CASE event_type
      WHEN 'Sunday Service' THEN 'Sunday Service'
      WHEN 'Church Level Gathering' THEN 'Monthly Gathering'
      WHEN 'Cross Zone Activity' THEN 'Cross Zone Activity'
      ELSE NULL
    END
  ),
  event_type = CASE event_type
    WHEN 'Sunday Service' THEN 'Church Program'
    WHEN 'Church Level Gathering' THEN 'Level Program'
    WHEN 'Cross Zone Activity' THEN 'Special Event'
    WHEN 'Other' THEN 'Special Event'
    WHEN 'Church Program' THEN 'Church Program'
    WHEN 'Level Program' THEN 'Level Program'
    ELSE 'Special Event'
  END;

-- Backfill program_id where program_name matches a seeded program
UPDATE public.calendar_events e
SET program_id = p.id
FROM public.calendar_programs p
WHERE e.program_id IS NULL
  AND e.program_name IS NOT NULL
  AND p.event_type = e.event_type
  AND lower(trim(p.name)) = lower(trim(e.program_name));

-- 6. Enforce new event_type constraint
ALTER TABLE public.calendar_events
  ADD CONSTRAINT calendar_events_event_type_check
  CHECK (event_type IN ('Church Program', 'Level Program', 'Special Event'));
