-- GGM CMS - Phase 1 Database Query Optimization Indexes
-- Migration: 054_phase1_query_optimization_indexes.sql

-- 1. Composite partial index for paginated Cross Zone People queries
-- Supports: WHERE deleted_at IS NULL AND cross_zone = ? ORDER BY level_sort_order, full_name
CREATE INDEX IF NOT EXISTS idx_people_active_zone_sort
  ON public.people (cross_zone, level_sort_order, full_name)
  WHERE deleted_at IS NULL;

-- 2. Composite index for event attendance record listing ordered by latest check-in
-- Supports: WHERE event_id = ? ORDER BY checked_in_at DESC
CREATE INDEX IF NOT EXISTS idx_attendance_records_event_checked_in
  ON public.attendance_records (event_id, checked_in_at DESC);

-- 3. Partial composite index for active action step trend & report queries
-- Supports: WHERE deleted_at IS NULL AND action_step IN (...) AND action_date BETWEEN ...
CREATE INDEX IF NOT EXISTS idx_person_action_steps_active_step_date
  ON public.person_action_steps (action_step, action_date)
  WHERE deleted_at IS NULL;
