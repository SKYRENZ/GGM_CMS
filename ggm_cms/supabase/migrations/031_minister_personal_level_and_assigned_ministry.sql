-- GGM CMS - Differentiate Personal Level from Assigned Ministry on profiles
-- Migration: 031_minister_personal_level_and_assigned_ministry.sql

-- 1. Add personal_level (who they are: life-stage level)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS personal_level TEXT
    REFERENCES public.ministry_levels (name)
    ON UPDATE CASCADE
    ON DELETE SET NULL;

-- 2. Add assigned_ministry (where they serve, lead, or oversee)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS assigned_ministry TEXT;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_assigned_ministry_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_assigned_ministry_check
    CHECK (
      assigned_ministry IS NULL
      OR assigned_ministry IN (
        'Adult & Young Adult',
        'Singles',
        'Youth',
        'Bridging',
        'Kids'
      )
    );

-- 3. Backfill assigned_ministry from legacy assigned_level where applicable
UPDATE public.profiles
SET assigned_ministry = CASE
  WHEN assigned_level IN ('Adult', 'Young Adult') THEN 'Adult & Young Adult'
  WHEN assigned_level IN ('Singles', 'Youth', 'Bridging', 'Kids') THEN assigned_level
  ELSE NULL
END
WHERE assigned_ministry IS NULL
  AND assigned_level IS NOT NULL;

-- 4. Indexes for filtering
CREATE INDEX IF NOT EXISTS idx_profiles_personal_level
  ON public.profiles (personal_level);

CREATE INDEX IF NOT EXISTS idx_profiles_assigned_ministry
  ON public.profiles (assigned_ministry);
