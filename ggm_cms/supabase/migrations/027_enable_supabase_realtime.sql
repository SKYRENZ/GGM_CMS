-- GGM CMS - Enable Supabase Realtime for Critical Ministry Tables
-- Migration: 027_enable_supabase_realtime.sql

DO $$
DECLARE
  tbl TEXT;
  target_tables TEXT[] := ARRAY[
    'people',
    'person_action_steps',
    'cross_zone_monthly_summaries',
    'cross_zones',
    'satellite_churches',
    'gathering_attendance',
    'gathering_members',
    'profiles'
  ];
BEGIN
  FOREACH tbl IN ARRAY target_tables
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    EXCEPTION
      WHEN duplicate_object THEN
        NULL;
      WHEN undefined_table THEN
        NULL;
    END;
  END LOOP;
END;
$$;
