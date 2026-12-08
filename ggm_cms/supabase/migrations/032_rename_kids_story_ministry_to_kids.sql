-- GGM CMS - Rename 'Kids Story' to 'Kids' in profiles.assigned_ministry
-- Migration: 032_rename_kids_story_ministry_to_kids.sql

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_assigned_ministry_check;

UPDATE public.profiles
SET assigned_ministry = 'Kids'
WHERE assigned_ministry = 'Kids Story';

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
