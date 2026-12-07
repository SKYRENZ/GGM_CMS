-- GGM CMS - Remove Kids Story from Gatherings (Kidstory is tracked per Cross Zone in Action Steps)
-- Migration: 025_remove_kids_story_gathering.sql

DELETE FROM public.gatherings
WHERE name = 'Kids Story';
