-- GGM CMS - Gatherings Add Person Search Indexes
-- Migration: 035_gatherings_search_indexes.sql

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Trigram GIN indexes for fast ILIKE '%term%' searches on public.people
CREATE INDEX IF NOT EXISTS idx_people_full_name_trgm
  ON public.people USING GIN (full_name gin_trgm_ops)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_people_mobile_number_trgm
  ON public.people USING GIN (mobile_number gin_trgm_ops)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_people_cross_zone_trgm
  ON public.people USING GIN (cross_zone gin_trgm_ops)
  WHERE deleted_at IS NULL;

-- Standard B-tree indexes for sorting and exact/prefix lookups
CREATE INDEX IF NOT EXISTS idx_people_full_name
  ON public.people (full_name)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_people_mobile_number
  ON public.people (mobile_number)
  WHERE deleted_at IS NULL;
