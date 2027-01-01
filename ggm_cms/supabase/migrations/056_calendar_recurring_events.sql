-- GGM CMS - Calendar Recurring Events Support
-- Migration: 056_calendar_recurring_events.sql

ALTER TABLE public.calendar_events
  ADD COLUMN IF NOT EXISTS is_recurring BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS recurrence_parent_id UUID NULL REFERENCES public.calendar_events (id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS recurrence_instance_date DATE NULL,
  ADD COLUMN IF NOT EXISTS recurrence_exceptions JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_calendar_events_recurring_active
  ON public.calendar_events (is_recurring, start_at)
  WHERE is_recurring = true;

CREATE INDEX IF NOT EXISTS idx_calendar_events_recurrence_parent
  ON public.calendar_events (recurrence_parent_id, recurrence_instance_date)
  WHERE recurrence_parent_id IS NOT NULL;
