-- GGM CMS - Seed Secretary in roles lookup & Add Normalized profile_roles Junction Table
-- Migration: 049_roles_seed_secretary_and_profile_roles.sql

-- 1. Ensure all system roles (including 'secretary') exist in public.roles
INSERT INTO public.roles (name, description)
VALUES
  ('admin', 'Full system and user administration'),
  ('pastor', 'Church-wide pastoral oversight'),
  ('secretary', 'Dedicated Calendar administrator (create/edit/delete events, programs, and legend)'),
  ('level_pastor', 'Pastoral oversight for an assigned Church Level'),
  ('level_head', 'Operational coordination for an assigned Church Level'),
  ('cross_zone_leader', 'Primary shepherd for an assigned Cross Zone'),
  ('leader', 'Frontline small-group leader scoped to a Cross Zone'),
  ('usher', 'Attendance check-in operator'),
  ('member', 'Church member record (no system login)')
ON CONFLICT (name) DO UPDATE
SET description = EXCLUDED.description;

-- 2. Normalized profile_roles junction table
CREATE TABLE IF NOT EXISTS public.profile_roles (
  profile_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES public.roles (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (profile_id, role_id)
);

CREATE INDEX IF NOT EXISTS idx_profile_roles_profile
  ON public.profile_roles (profile_id);

CREATE INDEX IF NOT EXISTS idx_profile_roles_role
  ON public.profile_roles (role_id);

ALTER TABLE public.profile_roles ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON TABLE public.profile_roles TO authenticated;
GRANT ALL ON TABLE public.profile_roles TO service_role;

DROP POLICY IF EXISTS "Approved users can read profile roles" ON public.profile_roles;
CREATE POLICY "Approved users can read profile roles"
  ON public.profile_roles
  FOR SELECT
  TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Admins can manage profile roles" ON public.profile_roles;
CREATE POLICY "Admins can manage profile roles"
  ON public.profile_roles
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND (p.role = 'admin' OR 'admin' = ANY(p.roles))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND (p.role = 'admin' OR 'admin' = ANY(p.roles))
    )
  );

-- 3. Backfill existing role assignments into profile_roles
INSERT INTO public.profile_roles (profile_id, role_id)
SELECT DISTINCT p.id, r.id
FROM public.profiles p
CROSS JOIN LATERAL unnest(
  CASE
    WHEN p.roles IS NOT NULL AND array_length(p.roles, 1) >= 1 THEN p.roles
    ELSE ARRAY[p.role]
  END
) AS role_name
JOIN public.roles r ON r.name = role_name
ON CONFLICT DO NOTHING;

-- 4. Atomic trigger to keep profile_roles synced with profiles.role / profiles.roles
CREATE OR REPLACE FUNCTION public.sync_profile_roles_from_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  effective_roles TEXT[];
BEGIN
  effective_roles := CASE
    WHEN NEW.roles IS NOT NULL AND array_length(NEW.roles, 1) >= 1 THEN NEW.roles
    ELSE ARRAY[NEW.role]
  END;

  DELETE FROM public.profile_roles
  WHERE profile_id = NEW.id;

  INSERT INTO public.profile_roles (profile_id, role_id)
  SELECT DISTINCT NEW.id, r.id
  FROM unnest(effective_roles) AS role_name
  JOIN public.roles r ON r.name = role_name
  ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_profile_roles ON public.profiles;
CREATE TRIGGER trg_sync_profile_roles
  AFTER INSERT OR UPDATE OF role, roles ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_profile_roles_from_profile();
