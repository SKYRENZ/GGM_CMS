-- GGM CMS - Relational Multi-Church, Multi-Level & Venue Support for Calendar Events
-- Migration: 043_calendar_event_assignments.sql

-- 1. Optional Venue column on calendar_events
ALTER TABLE public.calendar_events
  ADD COLUMN IF NOT EXISTS venue TEXT NULL;

-- 2. Relational Satellite Church assignments
CREATE TABLE IF NOT EXISTS public.calendar_event_churches (
  event_id UUID NOT NULL REFERENCES public.calendar_events (id) ON DELETE CASCADE,
  satellite_church_id UUID NOT NULL REFERENCES public.satellite_churches (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (event_id, satellite_church_id)
);

CREATE INDEX IF NOT EXISTS idx_calendar_event_churches_church
  ON public.calendar_event_churches (satellite_church_id);

-- 3. Relational Church Level assignments
CREATE TABLE IF NOT EXISTS public.calendar_event_levels (
  event_id UUID NOT NULL REFERENCES public.calendar_events (id) ON DELETE CASCADE,
  ministry_level TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (event_id, ministry_level)
);

CREATE INDEX IF NOT EXISTS idx_calendar_event_levels_level
  ON public.calendar_event_levels (ministry_level);

-- 4. Backfill existing single-value assignments into join tables
INSERT INTO public.calendar_event_churches (event_id, satellite_church_id)
SELECT id, satellite_church_id
FROM public.calendar_events
WHERE satellite_church_id IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO public.calendar_event_levels (event_id, ministry_level)
SELECT id, ministry_level
FROM public.calendar_events
WHERE ministry_level IS NOT NULL AND trim(ministry_level) <> ''
ON CONFLICT DO NOTHING;

-- 5. RLS for relational join tables
ALTER TABLE public.calendar_event_churches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_event_levels ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON TABLE public.calendar_event_churches TO authenticated, service_role;
GRANT SELECT, INSERT, DELETE ON TABLE public.calendar_event_levels TO authenticated, service_role;

DROP POLICY IF EXISTS "Approved users can read calendar event churches" ON public.calendar_event_churches;
CREATE POLICY "Approved users can read calendar event churches"
  ON public.calendar_event_churches
  FOR SELECT
  TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Authorized users can manage calendar event churches" ON public.calendar_event_churches;
CREATE POLICY "Authorized users can manage calendar event churches"
  ON public.calendar_event_churches
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.calendar_events e
      WHERE e.id = event_id
        AND public.can_manage_calendar_event(e.scope, e.owner_id, e.ministry_level, e.cross_zone_name)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.calendar_events e
      WHERE e.id = event_id
        AND public.can_manage_calendar_event(e.scope, e.owner_id, e.ministry_level, e.cross_zone_name)
    )
  );

DROP POLICY IF EXISTS "Approved users can read calendar event levels" ON public.calendar_event_levels;
CREATE POLICY "Approved users can read calendar event levels"
  ON public.calendar_event_levels
  FOR SELECT
  TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Authorized users can manage calendar event levels" ON public.calendar_event_levels;
CREATE POLICY "Authorized users can manage calendar event levels"
  ON public.calendar_event_levels
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.calendar_events e
      WHERE e.id = event_id
        AND public.can_manage_calendar_event(e.scope, e.owner_id, e.ministry_level, e.cross_zone_name)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.calendar_events e
      WHERE e.id = event_id
        AND public.can_manage_calendar_event(e.scope, e.owner_id, e.ministry_level, e.cross_zone_name)
    )
  );
