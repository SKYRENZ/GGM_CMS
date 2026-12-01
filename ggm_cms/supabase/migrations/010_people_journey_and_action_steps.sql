-- GGM CMS - Phase 2: People Journey, Milestones & Action Steps
-- Migration: 010_people_journey_and_action_steps.sql

-- 1. Enhance people table with milestone dates & current_action_step
ALTER TABLE public.people
  ADD COLUMN IF NOT EXISTS regular_attendee_date DATE,
  ADD COLUMN IF NOT EXISTS salvation_shared_date DATE,
  ADD COLUMN IF NOT EXISTS accepted_christ_date DATE,
  ADD COLUMN IF NOT EXISTS current_action_step TEXT;

ALTER TABLE public.people
  DROP CONSTRAINT IF EXISTS people_current_action_step_check;

ALTER TABLE public.people
  ADD CONSTRAINT people_current_action_step_check
    CHECK (
      current_action_step IS NULL OR current_action_step IN (
        'Share the Gospel',
        'Visitation (CARE)',
        'Nuggets of Truth',
        'Seed Group',
        'Discipleship Group',
        'Kidstory',
        'Crossover',
        'Special Events'
      )
    );

CREATE INDEX IF NOT EXISTS idx_people_current_action_step
  ON public.people (current_action_step)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_people_salvation_shared_date
  ON public.people (salvation_shared_date)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_people_accepted_christ_date
  ON public.people (accepted_christ_date)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_people_regular_attendee_date
  ON public.people (regular_attendee_date)
  WHERE deleted_at IS NULL;

-- 2. Create person_action_steps table
CREATE TABLE IF NOT EXISTS public.person_action_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id UUID NOT NULL REFERENCES public.people (id) ON DELETE CASCADE,
  action_step TEXT NOT NULL CHECK (
    action_step IN (
      'Share the Gospel',
      'Visitation (CARE)',
      'Nuggets of Truth',
      'Seed Group',
      'Discipleship Group',
      'Kidstory',
      'Crossover',
      'Special Events'
    )
  ),
  action_date DATE NOT NULL,
  remarks TEXT,
  created_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_person_action_steps_person_date
  ON public.person_action_steps (person_id, action_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_person_action_steps_step_date
  ON public.person_action_steps (action_step, action_date);

DROP TRIGGER IF EXISTS set_person_action_steps_updated_at ON public.person_action_steps;
CREATE TRIGGER set_person_action_steps_updated_at
  BEFORE UPDATE ON public.person_action_steps
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 3. Permissions & RLS for person_action_steps
ALTER TABLE public.person_action_steps ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.person_action_steps TO authenticated, service_role;

DROP POLICY IF EXISTS "Approved users can read action steps" ON public.person_action_steps;
CREATE POLICY "Approved users can read action steps"
  ON public.person_action_steps
  FOR SELECT
  TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Authorized roles can insert action steps" ON public.person_action_steps;
CREATE POLICY "Authorized roles can insert action steps"
  ON public.person_action_steps
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'leader')
    )
  );

DROP POLICY IF EXISTS "Authorized roles can update action steps" ON public.person_action_steps;
CREATE POLICY "Authorized roles can update action steps"
  ON public.person_action_steps
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'leader')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'leader')
    )
  );

DROP POLICY IF EXISTS "Authorized roles can delete action steps" ON public.person_action_steps;
CREATE POLICY "Authorized roles can delete action steps"
  ON public.person_action_steps
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'leader')
    )
  );
