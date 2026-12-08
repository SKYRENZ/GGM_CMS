-- GGM CMS - Attendance Event Lifecycle Management & History
-- Migration: 034_attendance_event_lifecycle_and_history.sql

-- 1. Add archive columns to attendance_events
ALTER TABLE public.attendance_events
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS archived_by UUID NULL REFERENCES public.profiles (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_attendance_events_archived
  ON public.attendance_events (is_archived, event_date DESC);

-- 2. Attendance Event History table
CREATE TABLE IF NOT EXISTS public.attendance_event_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NULL REFERENCES public.attendance_events (id) ON DELETE SET NULL,
  event_title TEXT NOT NULL,
  action TEXT NOT NULL CHECK (
    action IN ('Created', 'Edited', 'Closed', 'Reopened', 'Archived', 'Restored', 'Deleted')
  ),
  performed_by UUID NULL REFERENCES public.profiles (id) ON DELETE SET NULL,
  performed_by_name TEXT NOT NULL,
  reason TEXT NULL,
  details JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attendance_event_history_event_id
  ON public.attendance_event_history (event_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_attendance_event_history_created_at
  ON public.attendance_event_history (created_at DESC);

ALTER TABLE public.attendance_event_history ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON TABLE public.attendance_event_history TO authenticated, service_role;

DROP POLICY IF EXISTS "Approved users can read attendance event history" ON public.attendance_event_history;
CREATE POLICY "Approved users can read attendance event history"
  ON public.attendance_event_history
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role <> 'member'
    )
  );

DROP POLICY IF EXISTS "Approved users can insert attendance event history" ON public.attendance_event_history;
CREATE POLICY "Approved users can insert attendance event history"
  ON public.attendance_event_history
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role <> 'member'
    )
  );
