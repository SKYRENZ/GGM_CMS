-- GGM CMS - Ministers & Workers Search Performance Indexes
-- Migration: 047_ministers_search_indexes.sql

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_profiles_ministers_filter
  ON public.profiles (approval_status, status, assigned_cross_zone, assigned_ministry, created_at DESC)
  WHERE role <> 'member';

CREATE INDEX IF NOT EXISTS idx_profiles_roles_gin
  ON public.profiles USING gin (roles);

CREATE INDEX IF NOT EXISTS idx_profiles_full_name_trgm
  ON public.profiles USING gin (full_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_profiles_username_trgm
  ON public.profiles USING gin (username gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_profiles_mobile_trgm
  ON public.profiles USING gin (mobile_number gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_profiles_position_title_trgm
  ON public.profiles USING gin (position_title gin_trgm_ops);
