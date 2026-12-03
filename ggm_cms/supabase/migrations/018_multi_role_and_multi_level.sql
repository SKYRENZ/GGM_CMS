-- GGM CMS - Multi-Role Support
-- Migration: 018_multi_role_and_multi_level.sql

-- 1. Add roles[] column to public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS roles TEXT[] NOT NULL DEFAULT ARRAY['member']::TEXT[];

-- 2. Backfill from existing single role column
UPDATE public.profiles
SET roles = ARRAY[role]::TEXT[]
WHERE role IS NOT NULL;

-- 3. Add validation check constraint
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_roles_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_roles_check
    CHECK (
      array_length(roles, 1) >= 1
      AND roles <@ ARRAY['admin', 'pastor', 'level_pastor', 'level_head', 'leader', 'member']::TEXT[]
    );

-- 4. Index for array filtering
CREATE INDEX IF NOT EXISTS idx_profiles_roles_gin
  ON public.profiles USING GIN (roles);
