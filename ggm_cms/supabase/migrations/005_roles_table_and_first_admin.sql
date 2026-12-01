-- GGM CMS - Roles Lookup Table & First Admin Bootstrap
-- Migration: 005_roles_table_and_first_admin.sql

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Roles lookup table
CREATE TABLE IF NOT EXISTS public.roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE CHECK (char_length(trim(name)) > 0),
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS set_roles_updated_at ON public.roles;
CREATE TRIGGER set_roles_updated_at
  BEFORE UPDATE ON public.roles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

INSERT INTO public.roles (name, description)
VALUES
  ('admin', 'Full access to all Cross Zones and user approval management'),
  ('member', 'View all Cross Zones and edit only the assigned Cross Zone')
ON CONFLICT (name) DO UPDATE
  SET description = EXCLUDED.description;

-- Link profiles.role -> roles(name)
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS fk_profiles_role,
  ADD CONSTRAINT fk_profiles_role
    FOREIGN KEY (role)
    REFERENCES public.roles (name)
    ON UPDATE CASCADE
    ON DELETE RESTRICT;

ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.roles TO authenticated;

DROP POLICY IF EXISTS "Allow read roles" ON public.roles;
CREATE POLICY "Allow read roles"
  ON public.roles
  FOR SELECT
  TO authenticated
  USING (true);

-- 2. Create first admin user for testing (username: admin / password: Admin@123456)
DO $$
DECLARE
  v_user_id UUID;
BEGIN
  SELECT id INTO v_user_id
  FROM auth.users
  WHERE email = 'admin@ggm-cms.local'
  LIMIT 1;

  IF v_user_id IS NULL THEN
    v_user_id := gen_random_uuid();

    INSERT INTO auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      confirmation_token,
      email_change,
      email_change_token_new,
      recovery_token
    )
    VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_user_id,
      'authenticated',
      'authenticated',
      'admin@ggm-cms.local',
      crypt('Admin@123456', gen_salt('bf')),
      NOW(),
      '{"provider":"email","providers":["email"]}',
      '{"username":"admin","assigned_cross_zone":"Bagong Silang"}',
      NOW(),
      NOW(),
      '',
      '',
      '',
      ''
    );

    INSERT INTO auth.identities (
      id,
      user_id,
      identity_data,
      provider,
      provider_id,
      last_sign_in_at,
      created_at,
      updated_at
    )
    VALUES (
      gen_random_uuid(),
      v_user_id,
      jsonb_build_object('sub', v_user_id::text, 'email', 'admin@ggm-cms.local'),
      'email',
      v_user_id::text,
      NOW(),
      NOW(),
      NOW()
    );
  END IF;

  INSERT INTO public.profiles (id, username, role, assigned_cross_zone, approval_status)
  VALUES (v_user_id, 'admin', 'admin', 'Bagong Silang', 'approved')
  ON CONFLICT (id) DO UPDATE
    SET role = 'admin',
        approval_status = 'approved';
END $$;
