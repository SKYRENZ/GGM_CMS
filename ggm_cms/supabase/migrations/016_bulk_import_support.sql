-- GGM CMS - Bulk Import Module Support
-- Migration: 016_bulk_import_support.sql

-- 1. Allow 'Member' status in people.status alongside 'Community' and 'Person of Peace'
ALTER TABLE public.people
  DROP CONSTRAINT IF EXISTS people_status_check;

ALTER TABLE public.people
  ADD CONSTRAINT people_status_check
    CHECK (status IN ('Community', 'Person of Peace', 'Member'));

-- 2. Add 'Bulk Import' to audit_logs_action_check
ALTER TABLE public.audit_logs
  DROP CONSTRAINT IF EXISTS audit_logs_action_check;

ALTER TABLE public.audit_logs
  ADD CONSTRAINT audit_logs_action_check
    CHECK (
      action IN (
        'Account Created',
        'Account Updated',
        'Role Changed',
        'Password Reset',
        'Cross Zone Reassigned',
        'Level Reassigned',
        'Account Activated',
        'Account Deactivated',
        'Person Created',
        'Person Updated',
        'Person Deleted',
        'Bulk Import'
      )
    );
