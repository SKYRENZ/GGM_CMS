-- GGM CMS - Attendance Visitor Workflow & Pending Profiles
-- Migration: 029_pending_profile_and_visitor_workflow.sql

-- 1. Allow age and gender to be nullable for Pending Profile visitors
ALTER TABLE public.people
  ALTER COLUMN age DROP NOT NULL;

ALTER TABLE public.people
  ALTER COLUMN gender DROP NOT NULL;

-- 2. Add is_pending_profile flag to public.people
ALTER TABLE public.people
  ADD COLUMN IF NOT EXISTS is_pending_profile BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_people_pending_profile
  ON public.people (is_pending_profile)
  WHERE is_pending_profile = TRUE AND deleted_at IS NULL;
