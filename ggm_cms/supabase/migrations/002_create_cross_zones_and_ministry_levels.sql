-- GGM CMS - Phase 1: Lookup Tables for Cross Zones & Ministry Levels
-- Migration: 002_create_cross_zones_and_ministry_levels.sql

-- 1. Cross Zones table
CREATE TABLE IF NOT EXISTS public.cross_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE CHECK (char_length(trim(name)) > 0),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Ministry Levels table
CREATE TABLE IF NOT EXISTS public.ministry_levels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE CHECK (char_length(trim(name)) > 0),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Auto-update updated_at triggers
DROP TRIGGER IF EXISTS set_cross_zones_updated_at ON public.cross_zones;
CREATE TRIGGER set_cross_zones_updated_at
  BEFORE UPDATE ON public.cross_zones
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_ministry_levels_updated_at ON public.ministry_levels;
CREATE TRIGGER set_ministry_levels_updated_at
  BEFORE UPDATE ON public.ministry_levels
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 3. Seed Cross Zones
INSERT INTO public.cross_zones (name, sort_order)
VALUES
  ('Bagong Silang', 1),
  ('Jerusalem', 2),
  ('Jordan', 3),
  ('Bethel', 4),
  ('Mt. Moriah', 5),
  ('Ephraim', 6),
  ('Zion', 7),
  ('Emmaus', 8),
  ('Bethany', 9),
  ('Shiloh', 10)
ON CONFLICT (name) DO UPDATE
  SET sort_order = EXCLUDED.sort_order;

-- 4. Seed Ministry Levels
INSERT INTO public.ministry_levels (name, sort_order)
VALUES
  ('Kids', 1),
  ('Bridging', 2),
  ('Youth', 3),
  ('Young Adult', 4),
  ('Adult', 5),
  ('Singles', 6)
ON CONFLICT (name) DO UPDATE
  SET sort_order = EXCLUDED.sort_order;

-- 5. Link people.cross_zone and people.level to the lookup tables
ALTER TABLE public.people
  DROP CONSTRAINT IF EXISTS fk_people_cross_zone,
  ADD CONSTRAINT fk_people_cross_zone
    FOREIGN KEY (cross_zone)
    REFERENCES public.cross_zones (name)
    ON UPDATE CASCADE
    ON DELETE RESTRICT;

ALTER TABLE public.people
  DROP CONSTRAINT IF EXISTS fk_people_ministry_level,
  ADD CONSTRAINT fk_people_ministry_level
    FOREIGN KEY (level)
    REFERENCES public.ministry_levels (name)
    ON UPDATE CASCADE
    ON DELETE RESTRICT;

-- 6. Row Level Security (RLS)
ALTER TABLE public.cross_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ministry_levels ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON TABLE public.cross_zones TO anon, authenticated;
GRANT SELECT ON TABLE public.ministry_levels TO anon, authenticated;

DROP POLICY IF EXISTS "Allow read cross_zones" ON public.cross_zones;
CREATE POLICY "Allow read cross_zones"
  ON public.cross_zones
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Allow read ministry_levels" ON public.ministry_levels;
CREATE POLICY "Allow read ministry_levels"
  ON public.ministry_levels
  FOR SELECT
  USING (true);
