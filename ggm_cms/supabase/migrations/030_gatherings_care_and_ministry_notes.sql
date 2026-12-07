-- GGM CMS - Gatherings Module Restructure (Care & Follow-Ups + Ministry Notes)
-- Migration: 030_gatherings_care_and_ministry_notes.sql

-- 1. Add follow_up_flagged to gathering_members
ALTER TABLE public.gathering_members
  ADD COLUMN IF NOT EXISTS follow_up_flagged BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Create gathering_ministry_notes (separate from Cross Zone notes)
CREATE TABLE IF NOT EXISTS public.gathering_ministry_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gathering_id UUID NOT NULL REFERENCES public.gatherings (id) ON DELETE CASCADE,
  person_id UUID NULL REFERENCES public.people (id) ON DELETE SET NULL,
  note_type TEXT NOT NULL DEFAULT 'Observation'
    CHECK (note_type IN ('Observation', 'Ministry Conversation', 'Counseling Note', 'Follow-Up Reminder')),
  content TEXT NOT NULL CHECK (char_length(trim(content)) > 0),
  created_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_by_name TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gathering_ministry_notes_gathering_id
  ON public.gathering_ministry_notes (gathering_id, created_at DESC);

ALTER TABLE public.gathering_ministry_notes ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.gathering_ministry_notes TO authenticated, service_role;

DROP POLICY IF EXISTS "Approved users can read gathering ministry notes" ON public.gathering_ministry_notes;
CREATE POLICY "Approved users can read gathering ministry notes"
  ON public.gathering_ministry_notes
  FOR SELECT
  TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Level leadership can manage gathering ministry notes" ON public.gathering_ministry_notes;
CREATE POLICY "Level leadership can manage gathering ministry notes"
  ON public.gathering_ministry_notes
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor', 'level_pastor', 'level_head')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor', 'level_pastor', 'level_head')
    )
  );

-- 3. Enable Realtime for gathering_ministry_notes
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.gathering_ministry_notes;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_table THEN NULL;
END;
$$;
