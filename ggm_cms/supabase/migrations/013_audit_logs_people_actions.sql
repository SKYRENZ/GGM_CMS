-- GGM CMS - Add People Creation, Update & Delete actions to audit_logs
-- Migration: 013_audit_logs_people_actions.sql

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
        'Person Deleted'
      )
    );
