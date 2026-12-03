-- GGM CMS - Cross Zones Table Optimization: Custom Level Sort Order & Pagination Indexes
-- Migration: 019_people_level_sort_and_pagination.sql

-- 1. Add generated level_sort_order column for database-level hierarchy sorting:
--    1 = Adult, 2 = Young Adult, 3 = Singles, 4 = Youth, 5 = Bridging, 6 = Kids
ALTER TABLE public.people
  ADD COLUMN IF NOT EXISTS level_sort_order SMALLINT
  GENERATED ALWAYS AS (
    CASE level
      WHEN 'Adult' THEN 1
      WHEN 'Young Adult' THEN 2
      WHEN 'Singles' THEN 3
      WHEN 'Youth' THEN 4
      WHEN 'Bridging' THEN 5
      WHEN 'Kids' THEN 6
      ELSE 99
    END
  ) STORED;

-- 2. Composite indexes for fast server-side pagination & level-grouped sorting
CREATE INDEX IF NOT EXISTS idx_people_zone_level_sort_name
  ON public.people (cross_zone, level_sort_order ASC, full_name ASC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_people_level_sort_name
  ON public.people (level_sort_order ASC, full_name ASC)
  WHERE deleted_at IS NULL;
