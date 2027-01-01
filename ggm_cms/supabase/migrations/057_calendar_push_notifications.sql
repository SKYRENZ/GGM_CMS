-- GGM CMS - Calendar Push Notifications & User Subscriptions
-- Migration: 057_calendar_push_notifications.sql

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS push_notifications_enabled BOOLEAN NOT NULL DEFAULT true;

-- 1. User Browser Push Subscriptions
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_profile
  ON public.push_subscriptions (profile_id, is_enabled);

-- 2. Calendar Event Reminders (Multiple per event)
CREATE TABLE IF NOT EXISTS public.calendar_event_reminders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.calendar_events (id) ON DELETE CASCADE,
  notify_scope TEXT NOT NULL DEFAULT 'all' CHECK (notify_scope IN ('all', 'assigned_church', 'cross_zone')),
  timing_type TEXT NOT NULL CHECK (timing_type IN ('at_time', '15m_before', '1h_before', '1d_before', '1w_before', 'custom')),
  custom_remind_at TIMESTAMPTZ NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  created_by UUID NULL REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_calendar_event_reminders_event
  ON public.calendar_event_reminders (event_id, is_enabled);

-- 3. Idempotent Delivery Log (Prevents duplicate sends on cron retries)
CREATE TABLE IF NOT EXISTS public.calendar_notification_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reminder_id UUID NOT NULL REFERENCES public.calendar_event_reminders (id) ON DELETE CASCADE,
  occurrence_date DATE NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  recipient_count INTEGER NOT NULL DEFAULT 0,
  UNIQUE (reminder_id, occurrence_date)
);

-- 4. RLS & Grants
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_event_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_notification_deliveries ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_subscriptions TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.calendar_event_reminders TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.calendar_notification_deliveries TO service_role;

DROP POLICY IF EXISTS "Users manage own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users manage own push subscriptions"
  ON public.push_subscriptions FOR ALL TO authenticated
  USING (profile_id = auth.uid())
  WITH CHECK (profile_id = auth.uid());

DROP POLICY IF EXISTS "Approved users view calendar reminders" ON public.calendar_event_reminders;
CREATE POLICY "Approved users view calendar reminders"
  ON public.calendar_event_reminders FOR SELECT TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Admins and Secretaries manage calendar reminders" ON public.calendar_event_reminders;
CREATE POLICY "Admins and Secretaries manage calendar reminders"
  ON public.calendar_event_reminders FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND (
          p.role IN ('admin', 'secretary')
          OR COALESCE(p.roles, ARRAY[]::TEXT[]) && ARRAY['admin', 'secretary']
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND (
          p.role IN ('admin', 'secretary')
          OR COALESCE(p.roles, ARRAY[]::TEXT[]) && ARRAY['admin', 'secretary']
        )
    )
  );
