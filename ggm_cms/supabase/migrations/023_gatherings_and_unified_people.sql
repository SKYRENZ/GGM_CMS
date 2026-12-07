-- GGM CMS - Gatherings Module & Unified People Architecture
-- Migration: 023_gatherings_and_unified_people.sql

-- =========================================================
-- 1. UNIFIED PEOPLE ARCHITECTURE:
--    OPTIONAL CROSS ZONE + ENGAGEMENT STAGE
-- =========================================================
ALTER TABLE public.people
  ALTER COLUMN cross_zone DROP NOT NULL;

ALTER TABLE public.people
  ADD COLUMN IF NOT EXISTS engagement_stage TEXT NOT NULL DEFAULT 'Community';

ALTER TABLE public.people
  DROP CONSTRAINT IF EXISTS people_engagement_stage_check;

ALTER TABLE public.people
  ADD CONSTRAINT people_engagement_stage_check
    CHECK (
      engagement_stage IN (
        'Gathering Attendee',
        'Cross Zone Contact',
        'Community',
        'Person of Peace',
        'Member'
      )
    );

-- Backfill existing records
UPDATE public.people
SET engagement_stage = CASE
  WHEN status = 'Member' THEN 'Member'
  WHEN status = 'Person of Peace' THEN 'Person of Peace'
  WHEN cross_zone IS NULL THEN 'Gathering Attendee'
  ELSE 'Community'
END
WHERE engagement_stage = 'Community'
  AND (status IN ('Member', 'Person of Peace') OR cross_zone IS NULL);

CREATE INDEX IF NOT EXISTS idx_people_engagement_stage
  ON public.people (engagement_stage)
  WHERE deleted_at IS NULL;

-- =========================================================
-- 2. GATHERINGS TABLE
-- =========================================================
CREATE TABLE IF NOT EXISTS public.gatherings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE CHECK (char_length(trim(name)) > 0),
  levels TEXT[] NOT NULL DEFAULT '{}',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS set_gatherings_updated_at ON public.gatherings;
CREATE TRIGGER set_gatherings_updated_at
  BEFORE UPDATE ON public.gatherings
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

INSERT INTO public.gatherings (name, levels, sort_order, is_active)
VALUES
  ('Adult & Young Adult', ARRAY['Adult', 'Young Adult'], 1, TRUE),
  ('Singles', ARRAY['Singles'], 2, TRUE),
  ('Youth', ARRAY['Youth'], 3, TRUE),
  ('Bridging', ARRAY['Bridging'], 4, TRUE)
ON CONFLICT (name) DO UPDATE
  SET levels = EXCLUDED.levels,
      sort_order = EXCLUDED.sort_order;

-- =========================================================
-- 3. GATHERING ATTENDANCE TABLE
-- =========================================================
CREATE TABLE IF NOT EXISTS public.gathering_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gathering_id UUID NOT NULL REFERENCES public.gatherings (id) ON DELETE CASCADE,
  person_id UUID NOT NULL REFERENCES public.people (id) ON DELETE CASCADE,
  gathering_date DATE NOT NULL,
  is_first_time BOOLEAN NOT NULL DEFAULT FALSE,
  recorded_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (gathering_id, person_id, gathering_date)
);

CREATE INDEX IF NOT EXISTS idx_gathering_attendance_gathering_date
  ON public.gathering_attendance (gathering_id, gathering_date DESC);

CREATE INDEX IF NOT EXISTS idx_gathering_attendance_person
  ON public.gathering_attendance (person_id);

-- =========================================================
-- 4. RLS POLICIES
-- =========================================================
ALTER TABLE public.gatherings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gathering_attendance ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON TABLE public.gatherings TO authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.gatherings TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.gathering_attendance TO authenticated, service_role;

DROP POLICY IF EXISTS "Approved users can read gatherings" ON public.gatherings;
CREATE POLICY "Approved users can read gatherings"
  ON public.gatherings
  FOR SELECT
  TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Admin and Pastor can manage gatherings" ON public.gatherings;
CREATE POLICY "Admin and Pastor can manage gatherings"
  ON public.gatherings
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor')
    )
  );

DROP POLICY IF EXISTS "Approved users can read gathering attendance" ON public.gathering_attendance;
CREATE POLICY "Approved users can read gathering attendance"
  ON public.gathering_attendance
  FOR SELECT
  TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Authorized roles can manage gathering attendance" ON public.gathering_attendance;
CREATE POLICY "Authorized roles can manage gathering attendance"
  ON public.gathering_attendance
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
