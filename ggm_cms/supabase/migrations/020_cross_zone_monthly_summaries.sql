-- GGM CMS - Cross Zones Module Restructure: Monthly Summaries Table
-- Migration: 020_cross_zone_monthly_summaries.sql

CREATE TABLE IF NOT EXISTS public.cross_zone_monthly_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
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
  year INTEGER NOT NULL CHECK (year >= 2000 AND year <= 2100),
  month INTEGER NOT NULL CHECK (month >= 1 AND month <= 12),
  previous_update TEXT NOT NULL DEFAULT '',
  challenges TEXT NOT NULL DEFAULT '',
  next_plan TEXT NOT NULL DEFAULT '',
  action_steps TEXT NOT NULL DEFAULT '',
  prayer_requests TEXT NOT NULL DEFAULT '',
  created_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (cross_zone, year, month)
);

CREATE INDEX IF NOT EXISTS idx_cz_monthly_summaries_zone_period
  ON public.cross_zone_monthly_summaries (cross_zone, year DESC, month DESC);

DROP TRIGGER IF EXISTS set_cz_monthly_summaries_updated_at ON public.cross_zone_monthly_summaries;
CREATE TRIGGER set_cz_monthly_summaries_updated_at
  BEFORE UPDATE ON public.cross_zone_monthly_summaries
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.cross_zone_monthly_summaries ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cross_zone_monthly_summaries TO authenticated, service_role;

DROP POLICY IF EXISTS "Approved users can read monthly summaries" ON public.cross_zone_monthly_summaries;
CREATE POLICY "Approved users can read monthly summaries"
  ON public.cross_zone_monthly_summaries
  FOR SELECT
  TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Authorized roles can insert monthly summaries" ON public.cross_zone_monthly_summaries;
CREATE POLICY "Authorized roles can insert monthly summaries"
  ON public.cross_zone_monthly_summaries
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'leader')
    )
  );

DROP POLICY IF EXISTS "Authorized roles can update monthly summaries" ON public.cross_zone_monthly_summaries;
CREATE POLICY "Authorized roles can update monthly summaries"
  ON public.cross_zone_monthly_summaries
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'leader')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'leader')
    )
  );

DROP POLICY IF EXISTS "Authorized roles can delete monthly summaries" ON public.cross_zone_monthly_summaries;
CREATE POLICY "Authorized roles can delete monthly summaries"
  ON public.cross_zone_monthly_summaries
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.approval_status = 'approved'
        AND p.status = 'Active'
        AND p.role IN ('admin', 'pastor', 'level_pastor', 'level_head', 'leader')
    )
  );
