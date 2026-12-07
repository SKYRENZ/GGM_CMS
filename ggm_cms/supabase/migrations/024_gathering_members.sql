-- GGM CMS - Intentional Gathering Database Membership
-- Migration: 024_gathering_members.sql

CREATE TABLE IF NOT EXISTS public.gathering_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gathering_id UUID NOT NULL REFERENCES public.gatherings (id) ON DELETE CASCADE,
  person_id UUID NOT NULL REFERENCES public.people (id) ON DELETE CASCADE,
  added_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (gathering_id, person_id)
);

CREATE INDEX IF NOT EXISTS idx_gathering_members_gathering
  ON public.gathering_members (gathering_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_gathering_members_person
  ON public.gathering_members (person_id);

-- Backfill any existing attendance records into gathering_members
INSERT INTO public.gathering_members (gathering_id, person_id, added_by, created_at)
SELECT DISTINCT ON (ga.gathering_id, ga.person_id)
  ga.gathering_id,
  ga.person_id,
  ga.recorded_by,
  ga.created_at
FROM public.gathering_attendance ga
ORDER BY ga.gathering_id, ga.person_id, ga.created_at ASC
ON CONFLICT (gathering_id, person_id) DO NOTHING;

-- RLS
ALTER TABLE public.gathering_members ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.gathering_members TO authenticated, service_role;

DROP POLICY IF EXISTS "Approved users can read gathering members" ON public.gathering_members;
CREATE POLICY "Approved users can read gathering members"
  ON public.gathering_members
  FOR SELECT
  TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Authorized roles can manage gathering members" ON public.gathering_members;
CREATE POLICY "Authorized roles can manage gathering members"
  ON public.gathering_members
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
