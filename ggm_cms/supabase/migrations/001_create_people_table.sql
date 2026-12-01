-- GGM CMS - Phase 1: Cross Zones People Management
-- Migration: 001_create_people_table.sql

-- Enable pgcrypto if not already enabled
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Create people table
CREATE TABLE IF NOT EXISTS public.people (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) > 0),
  age INTEGER NOT NULL CHECK (age >= 0 AND age <= 150),
  gender TEXT NOT NULL CHECK (gender IN ('Male', 'Female')),
  mobile_number TEXT,
  social_media TEXT,
  cross_zone TEXT NOT NULL CHECK (
    cross_zone IN (
      'Bagong Silang',
      'Jerusalem',
      'Jordan',
      'Bethel',
      'Mt. Moriah',
      'Ephraim',
      'Zion',
      'Emmaus',
      'Bethany',
      'Shiloh'
    )
  ),
  level TEXT NOT NULL CHECK (
    level IN (
      'Kids',
      'Bridging',
      'Youth',
      'Young Adult',
      'Adult',
      'Singles'
    )
  ),
  status TEXT NOT NULL CHECK (
    status IN (
      'Community',
      'Person of Peace',
      'Member'
    )
  ),
  deleted_at TIMESTAMPTZ DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast filtering & search
CREATE INDEX IF NOT EXISTS idx_people_cross_zone ON public.people (cross_zone) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_people_level ON public.people (level) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_people_status ON public.people (status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_people_deleted_at ON public.people (deleted_at);
CREATE INDEX IF NOT EXISTS idx_people_full_name ON public.people (full_name) WHERE deleted_at IS NULL;

-- Trigger function to automatically update updated_at
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_people_updated_at ON public.people;
CREATE TRIGGER set_people_updated_at
  BEFORE UPDATE ON public.people
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- Row Level Security (RLS)
ALTER TABLE public.people ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.people TO anon, authenticated;

-- Phase 1 policy: allow full access for authenticated and anon roles.
-- Tighten these policies in Phase 2 when role-based authentication is enforced.
DROP POLICY IF EXISTS "Allow read active people" ON public.people;
CREATE POLICY "Allow read active people"
  ON public.people
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Allow insert people" ON public.people;
CREATE POLICY "Allow insert people"
  ON public.people
  FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update people" ON public.people;
CREATE POLICY "Allow update people"
  ON public.people
  FOR UPDATE
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Allow delete people" ON public.people;
CREATE POLICY "Allow delete people"
  ON public.people
  FOR DELETE
  USING (true);
