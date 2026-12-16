-- Migration 039: Separated Promotion Models (Leadership Role & Special Roles on People)
-- Supports assigning leadership_role and special_roles (Worship Team, Music Team, etc.)
-- independently of System Account creation.

ALTER TABLE public.people
  ADD COLUMN IF NOT EXISTS leadership_role TEXT,
  ADD COLUMN IF NOT EXISTS special_roles TEXT[] NOT NULL DEFAULT '{}'::TEXT[];

CREATE INDEX IF NOT EXISTS idx_people_leadership_role
  ON public.people (leadership_role)
  WHERE leadership_role IS NOT NULL AND deleted_at IS NULL;
