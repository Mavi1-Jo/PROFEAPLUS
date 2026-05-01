-- Fase D: Alert Engine determinístico
-- Tablas: system_events, alerts

-- 1) system_events
CREATE TABLE IF NOT EXISTS public.system_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id uuid REFERENCES public.courses(id) ON DELETE CASCADE,
  student_id uuid REFERENCES public.students(id) ON DELETE CASCADE,
  evaluation_id uuid REFERENCES public.evaluations(id) ON DELETE CASCADE,
  evaluation_student_id uuid REFERENCES public.evaluation_students(id) ON DELETE CASCADE,
  assessment_submission_id uuid REFERENCES public.assessment_submissions(id) ON DELETE SET NULL,
  gradebook_entry_id uuid REFERENCES public.gradebook_entries(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  severity text NOT NULL DEFAULT 'info',
  title text NOT NULL,
  description text,
  source text NOT NULL DEFAULT 'deterministic_rule',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT system_events_severity_check CHECK (severity IN ('info', 'warning', 'critical')),
  CONSTRAINT system_events_source_check CHECK (source IN ('deterministic_rule', 'manual', 'imported'))
);

CREATE INDEX IF NOT EXISTS idx_system_events_user_created ON public.system_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_system_events_user_type ON public.system_events(user_id, event_type);
CREATE INDEX IF NOT EXISTS idx_system_events_user_eval ON public.system_events(user_id, evaluation_id);
CREATE INDEX IF NOT EXISTS idx_system_events_user_student ON public.system_events(user_id, student_id);

-- 2) alerts
CREATE TABLE IF NOT EXISTS public.alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  system_event_id uuid REFERENCES public.system_events(id) ON DELETE SET NULL,
  course_id uuid REFERENCES public.courses(id) ON DELETE CASCADE,
  student_id uuid REFERENCES public.students(id) ON DELETE CASCADE,
  evaluation_id uuid REFERENCES public.evaluations(id) ON DELETE CASCADE,
  evaluation_student_id uuid REFERENCES public.evaluation_students(id) ON DELETE CASCADE,
  assessment_submission_id uuid REFERENCES public.assessment_submissions(id) ON DELETE SET NULL,
  gradebook_entry_id uuid REFERENCES public.gradebook_entries(id) ON DELETE SET NULL,
  alert_type text NOT NULL,
  severity text NOT NULL DEFAULT 'warning',
  status text NOT NULL DEFAULT 'open',
  title text NOT NULL,
  description text,
  recommended_action text,
  dedupe_key text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT alerts_alert_type_check CHECK (
    alert_type IN ('student_absent', 'missing_submission', 'pending_grade', 'pending_review', 'evaluation_incomplete')
  ),
  CONSTRAINT alerts_status_check CHECK (status IN ('open', 'in_progress', 'resolved', 'dismissed')),
  CONSTRAINT alerts_severity_check CHECK (severity IN ('info', 'warning', 'critical')),
  CONSTRAINT alerts_dedupe_unique UNIQUE (user_id, dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_alerts_user_status ON public.alerts(user_id, status);
CREATE INDEX IF NOT EXISTS idx_alerts_user_type ON public.alerts(user_id, alert_type);
CREATE INDEX IF NOT EXISTS idx_alerts_user_severity ON public.alerts(user_id, severity);
CREATE INDEX IF NOT EXISTS idx_alerts_user_created ON public.alerts(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_user_eval ON public.alerts(user_id, evaluation_id);
CREATE INDEX IF NOT EXISTS idx_alerts_user_student ON public.alerts(user_id, student_id);

-- RLS
ALTER TABLE public.system_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;

-- Policies for system_events
CREATE POLICY "Users can select own system_events"
ON public.system_events FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own system_events"
ON public.system_events FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own system_events"
ON public.system_events FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own system_events"
ON public.system_events FOR DELETE
USING (auth.uid() = user_id);

-- Policies for alerts
CREATE POLICY "Users can select own alerts"
ON public.alerts FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own alerts"
ON public.alerts FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own alerts"
ON public.alerts FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own alerts"
ON public.alerts FOR DELETE
USING (auth.uid() = user_id);
