-- GGM CMS - Cross Zones Community Status & RLS Update
-- Migration: 009_cross_zones_community_status_and_rls.sql

-- 1. Remove 'Member' from people.status (Cross Zones only tracks 'Community' and 'Person of Peace')
UPDATE public.people
SET status = 'Person of Peace'
WHERE status = 'Member';

ALTER TABLE public.people
  DROP CONSTRAINT IF EXISTS people_status_check;

ALTER TABLE public.people
  ADD CONSTRAINT people_status_check
    CHECK (status IN ('Community', 'Person of Peace'));

-- 2. Allow all roles except 'member' to manage people in Cross Zones
CREATE OR REPLACE FUNCTION public.can_edit_people_record(target_zone TEXT, target_level TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND approval_status = 'approved'
      AND status = 'Active'
      AND role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'leader')
  );
$$;
