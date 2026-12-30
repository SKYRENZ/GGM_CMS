-- GGM CMS - Calendar Module Schema & RLS Policies
-- Migration: 042_calendar_events.sql

CREATE TABLE IF NOT EXISTS public.calendar_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 1),
  description TEXT NULL,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'Sunday Service',
      'Church Level Gathering',
      'Cross Zone Activity',
      'Special Event',
      'Other'
    )
  ),
  scope TEXT NOT NULL CHECK (
    scope IN (
      'Church-wide',
      'Satellite Church',
      'Cross Zone',
      'Church Level'
    )
  ),
  owner_type TEXT NOT NULL CHECK (
    owner_type IN ('church_wide', 'church', 'cross_zone', 'church_level')
  ),
  owner_id TEXT NULL,
  satellite_church_id UUID NULL REFERENCES public.satellite_churches (id) ON DELETE SET NULL,
  cross_zone_name TEXT NULL REFERENCES public.cross_zones (name) ON UPDATE CASCADE ON DELETE SET NULL,
  ministry_level TEXT NULL,
  -- Future compatibility fields (recurring events, reminders, push notifications, attendance link)
  recurrence_rule TEXT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID NULL REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_at >= start_at)
);

CREATE INDEX IF NOT EXISTS idx_calendar_events_start_at
  ON public.calendar_events (start_at);

CREATE INDEX IF NOT EXISTS idx_calendar_events_range
  ON public.calendar_events (start_at, end_at);

CREATE INDEX IF NOT EXISTS idx_calendar_events_scope_owner
  ON public.calendar_events (scope, owner_id);

DROP TRIGGER IF EXISTS set_calendar_events_updated_at ON public.calendar_events;
CREATE TRIGGER set_calendar_events_updated_at
  BEFORE UPDATE ON public.calendar_events
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.calendar_events TO authenticated, service_role;

-- Helper to enforce role-based Calendar event management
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
        p.role IN ('admin', 'pastor')
        OR (
          p.role IN ('level_pastor', 'level_head')
          AND target_scope = 'Church Level'
          AND (
            COALESCE(p.assigned_ministry, p.assigned_level) = COALESCE(target_ministry_level, target_owner_id)
            OR (
              COALESCE(p.assigned_ministry, p.assigned_level) = 'Adult & Young Adult'
              AND COALESCE(target_ministry_level, target_owner_id) IN ('Adult & Young Adult', 'Adult', 'Young Adult')
            )
          )
        )
        OR (
          p.role = 'cross_zone_leader'
          AND target_scope = 'Cross Zone'
          AND p.assigned_cross_zone = COALESCE(target_cross_zone, target_owner_id)
        )
      )
  );
$$;

DROP POLICY IF EXISTS "Approved users can read calendar events" ON public.calendar_events;
CREATE POLICY "Approved users can read calendar events"
  ON public.calendar_events
  FOR SELECT
  TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Authorized roles can insert calendar events" ON public.calendar_events;
CREATE POLICY "Authorized roles can insert calendar events"
  ON public.calendar_events
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.can_manage_calendar_event(scope, owner_id, ministry_level, cross_zone_name)
  );

DROP POLICY IF EXISTS "Authorized roles can update calendar events" ON public.calendar_events;
CREATE POLICY "Authorized roles can update calendar events"
  ON public.calendar_events
  FOR UPDATE
  TO authenticated
  USING (
    public.can_manage_calendar_event(scope, owner_id, ministry_level, cross_zone_name)
  )
  WITH CHECK (
    public.can_manage_calendar_event(scope, owner_id, ministry_level, cross_zone_name)
  );

DROP POLICY IF EXISTS "Authorized roles can delete calendar events" ON public.calendar_events;
CREATE POLICY "Authorized roles can delete calendar events"
  ON public.calendar_events
  FOR DELETE
  TO authenticated
  USING (
    public.can_manage_calendar_event(scope, owner_id, ministry_level, cross_zone_name)
  );
