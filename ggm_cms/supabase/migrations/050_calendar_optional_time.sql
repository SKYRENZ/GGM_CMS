-- GGM CMS - Optional Calendar Event Time (All-Day / Time Not Specified)
-- Migration: 050_calendar_optional_time.sql

ALTER TABLE public.calendar_events
  ADD COLUMN IF NOT EXISTS is_all_day BOOLEAN NOT NULL DEFAULT false;

-- Allow start_at/end_at to remain valid day-range timestamps for untimed events
-- while preserving all existing timed events as is_all_day = false.
