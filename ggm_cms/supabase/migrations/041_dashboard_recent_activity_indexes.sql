-- GGM CMS - Partial DESC Indexes for Dashboard Recent Activity
-- Migration: 041_dashboard_recent_activity_indexes.sql

CREATE INDEX IF NOT EXISTS idx_person_action_steps_recent_active
  ON public.person_action_steps (created_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_people_recent_updated_active
  ON public.people (updated_at DESC)
  WHERE deleted_at IS NULL;
