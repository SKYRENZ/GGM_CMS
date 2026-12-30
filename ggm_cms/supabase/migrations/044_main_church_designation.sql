-- ============================================================================
-- Migration 044: Main Church Designation on satellite_churches
-- Adds is_main boolean (default false), designates GGM Bagong Silang as MAIN,
-- and enforces at most one main church at a time via a partial unique index.
-- ============================================================================

ALTER TABLE public.satellite_churches
  ADD COLUMN IF NOT EXISTS is_main boolean NOT NULL DEFAULT false;

-- Ensure only GGM Bagong Silang is marked as main initially
UPDATE public.satellite_churches
SET is_main = (lower(trim(name)) = 'ggm bagong silang');

-- Enforce only one main church at a time at the database level
CREATE UNIQUE INDEX IF NOT EXISTS idx_satellite_churches_single_main
  ON public.satellite_churches ((true))
  WHERE is_main = true;
