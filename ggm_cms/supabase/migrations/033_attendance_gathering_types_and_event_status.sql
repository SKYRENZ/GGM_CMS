-- GGM CMS - Attendance Gathering Types & Event Completion Status
-- Migration: 033_attendance_gathering_types_and_event_status.sql

-- 1. Add gathering_type (stored separately from level)
ALTER TABLE public.attendance_events
  ADD COLUMN IF NOT EXISTS gathering_type TEXT NULL;

-- 2. Add event completion status (Open / Closed) + audit metadata
ALTER TABLE public.attendance_events
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'Open';

ALTER TABLE public.attendance_events
  DROP CONSTRAINT IF EXISTS attendance_events_status_check;

ALTER TABLE public.attendance_events
  ADD CONSTRAINT attendance_events_status_check
    CHECK (status IN ('Open', 'Closed'));

ALTER TABLE public.attendance_events
  ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS closed_by UUID NULL REFERENCES public.profiles (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_attendance_events_level_gathering_type
  ON public.attendance_events (level, gathering_type)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_attendance_events_status
  ON public.attendance_events (status);
