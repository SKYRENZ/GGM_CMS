-- GGM CMS - Special Event Ownership (Scope, Owner Type, Owner ID)
-- Migration: 037_special_event_ownership.sql

ALTER TABLE public.attendance_events
  ADD COLUMN IF NOT EXISTS owner_type TEXT NULL,
  ADD COLUMN IF NOT EXISTS owner_id TEXT NULL;

ALTER TABLE public.attendance_events
  DROP CONSTRAINT IF EXISTS attendance_events_owner_type_check;

ALTER TABLE public.attendance_events
  ADD CONSTRAINT attendance_events_owner_type_check
    CHECK (
      owner_type IS NULL
      OR owner_type IN ('church_wide', 'church', 'cross_zone', 'church_level')
    );

CREATE INDEX IF NOT EXISTS idx_attendance_events_owner_type_id
  ON public.attendance_events (owner_type, owner_id)
  WHERE event_type = 'special_event';

-- Backfill owner_type and owner_id from existing event_scope / event_owner
UPDATE public.attendance_events
SET
  owner_type = CASE event_scope
    WHEN 'Church-wide' THEN 'church_wide'
    WHEN 'Church' THEN 'church'
    WHEN 'Cross Zone' THEN 'cross_zone'
    WHEN 'Church Level' THEN 'church_level'
    ELSE NULL
  END,
  owner_id = COALESCE(event_owner, CASE WHEN event_scope = 'Church-wide' THEN 'All Churches' ELSE NULL END)
WHERE event_type = 'special_event'
  AND owner_type IS NULL
  AND event_scope IS NOT NULL;
