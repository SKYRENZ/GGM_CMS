-- GGM CMS - Supabase pg_cron + pg_net Scheduler for Calendar Push Notifications
-- Migration: 058_calendar_push_pg_cron.sql
-- Replaces Vercel Hobby-incompatible 5-minute cron with Supabase scheduled HTTP job.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE OR REPLACE FUNCTION public.trigger_calendar_push_notifications()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault, net
AS $$
DECLARE
  v_url TEXT;
  v_secret TEXT;
BEGIN
  SELECT decrypted_secret INTO v_url
  FROM vault.decrypted_secrets
  WHERE name = 'calendar_push_url'
  LIMIT 1;

  SELECT decrypted_secret INTO v_secret
  FROM vault.decrypted_secrets
  WHERE name = 'calendar_cron_secret'
  LIMIT 1;

  IF v_url IS NULL OR v_secret IS NULL THEN
    RAISE LOG 'calendar_push_pg_cron: missing Vault secret calendar_push_url or calendar_cron_secret';
    RETURN;
  END IF;

  PERFORM net.http_get(
    url := v_url,
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || v_secret
    ),
    timeout_milliseconds := 10000
  );
END;
$$;

REVOKE ALL ON FUNCTION public.trigger_calendar_push_notifications() FROM PUBLIC;

-- Idempotently schedule every 5 minutes
DO $$
DECLARE
  v_job_id BIGINT;
BEGIN
  SELECT jobid INTO v_job_id
  FROM cron.job
  WHERE jobname = 'ggm-calendar-push-notifications'
  LIMIT 1;

  IF v_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(v_job_id);
  END IF;

  PERFORM cron.schedule(
    'ggm-calendar-push-notifications',
    '*/5 * * * *',
    'SELECT public.trigger_calendar_push_notifications();'
  );
END;
$$;
