-- GGM CMS - Ensure PostgreSQL GRANT permissions for authenticated & service_role
-- Migration: 008_grant_all_role_permissions.sql

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT ON TABLE public.cross_zones TO anon, authenticated, service_role;
GRANT SELECT ON TABLE public.ministry_levels TO anon, authenticated, service_role;
GRANT SELECT ON TABLE public.roles TO authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profiles TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.people TO authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.audit_logs TO authenticated, service_role;
