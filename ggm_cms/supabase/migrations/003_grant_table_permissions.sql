-- GGM CMS - Grant table permissions to Supabase API roles (anon & authenticated)
-- Migration: 003_grant_table_permissions.sql

GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.people TO anon, authenticated;
GRANT SELECT ON TABLE public.cross_zones TO anon, authenticated;
GRANT SELECT ON TABLE public.ministry_levels TO anon, authenticated;
