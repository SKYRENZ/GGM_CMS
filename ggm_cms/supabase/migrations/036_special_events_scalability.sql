-- GGM CMS - Special Events Scalability Refactor
-- Migration: 036_special_events_scalability.sql
-- Adds Event Scope, Event Type, and Owner to attendance_events for scalable organization.

ALTER TABLE public.attendance_events
  ADD COLUMN IF NOT EXISTS event_scope TEXT NULL,
  ADD COLUMN IF NOT EXISTS special_event_type TEXT NULL,
  ADD COLUMN IF NOT EXISTS event_owner TEXT NULL;

ALTER TABLE public.attendance_events
  DROP CONSTRAINT IF EXISTS attendance_events_event_scope_check;

ALTER TABLE public.attendance_events
  ADD CONSTRAINT attendance_events_event_scope_check
    CHECK (
      event_scope IS NULL
      OR event_scope IN ('Church-wide', 'Church', 'Cross Zone', 'Church Level')
    );

CREATE INDEX IF NOT EXISTS idx_attendance_events_special_scope_type
  ON public.attendance_events (event_type, event_scope, special_event_type, event_date DESC)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_attendance_events_special_owner
  ON public.attendance_events (event_owner)
  WHERE event_type = 'special_event' AND is_active = TRUE;
