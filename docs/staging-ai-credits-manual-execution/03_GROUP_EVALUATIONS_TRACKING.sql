-- ============================================================
-- GRUPO 3 — EVALUACIONES Y TRACKING
-- Proyecto STAGING: giasausvuiyuygmiriyn
-- PRODUCCIÓN PROHIBIDA: pajhtlpltxbaobkuxajm
-- Migraciones: 11–15 de 27
-- Prerequisito: Grupos 1 y 2 aplicados exitosamente
-- ============================================================

-- MIGRATION: 20260501180000_alert_engine.sql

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

ALTER TABLE public.system_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;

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

-- ============================================================
-- MIGRATION: 20260501210000_teacher_tasks.sql
-- ============================================================

CREATE TABLE IF NOT EXISTS public.teacher_tasks (
  id                    uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               uuid          NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  alert_id              uuid          REFERENCES public.alerts(id) ON DELETE SET NULL,
  system_event_id       uuid          REFERENCES public.system_events(id) ON DELETE SET NULL,
  course_id             uuid          REFERENCES public.courses(id) ON DELETE CASCADE,
  student_id            uuid          REFERENCES public.students(id) ON DELETE CASCADE,
  evaluation_id         uuid          REFERENCES public.evaluations(id) ON DELETE CASCADE,
  evaluation_student_id uuid          REFERENCES public.evaluation_students(id) ON DELETE CASCADE,
  task_type             text          NOT NULL,
  priority              text          NOT NULL DEFAULT 'medium',
  status                text          NOT NULL DEFAULT 'open',
  title                 text          NOT NULL,
  description           text,
  recommended_next_step text,
  due_date              date,
  dedupe_key            text          NOT NULL,
  metadata              jsonb         NOT NULL DEFAULT '{}'::jsonb,
  completed_at          timestamptz,
  dismissed_at          timestamptz,
  created_at            timestamptz   NOT NULL DEFAULT now(),
  updated_at            timestamptz   NOT NULL DEFAULT now(),

  CONSTRAINT teacher_tasks_task_type_check CHECK (task_type IN (
    'contact_guardian',
    'review_absence',
    'schedule_makeup',
    'grade_submission',
    'review_pending_feedback',
    'close_evaluation',
    'manual'
  )),
  CONSTRAINT teacher_tasks_priority_check CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  CONSTRAINT teacher_tasks_status_check   CHECK (status   IN ('open', 'in_progress', 'done', 'dismissed')),
  UNIQUE(user_id, dedupe_key)
);

CREATE INDEX IF NOT EXISTS teacher_tasks_user_status_idx     ON public.teacher_tasks(user_id, status);
CREATE INDEX IF NOT EXISTS teacher_tasks_user_priority_idx   ON public.teacher_tasks(user_id, priority);
CREATE INDEX IF NOT EXISTS teacher_tasks_user_type_idx       ON public.teacher_tasks(user_id, task_type);
CREATE INDEX IF NOT EXISTS teacher_tasks_user_created_idx    ON public.teacher_tasks(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS teacher_tasks_user_due_date_idx   ON public.teacher_tasks(user_id, due_date);
CREATE INDEX IF NOT EXISTS teacher_tasks_user_alert_idx      ON public.teacher_tasks(user_id, alert_id);
CREATE INDEX IF NOT EXISTS teacher_tasks_user_evaluation_idx ON public.teacher_tasks(user_id, evaluation_id);
CREATE INDEX IF NOT EXISTS teacher_tasks_user_student_idx    ON public.teacher_tasks(user_id, student_id);

ALTER TABLE public.teacher_tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "teacher_tasks_select_owner"
  ON public.teacher_tasks FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "teacher_tasks_insert_owner"
  ON public.teacher_tasks FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "teacher_tasks_update_owner"
  ON public.teacher_tasks FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "teacher_tasks_delete_owner"
  ON public.teacher_tasks FOR DELETE
  USING (auth.uid() = user_id);

-- ============================================================
-- MIGRATION: 20260501220000_messages_links.sql
-- ============================================================

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS alert_id          uuid        REFERENCES public.alerts(id)         ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS teacher_task_id   uuid        REFERENCES public.teacher_tasks(id)  ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_type       text        NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS draft_status      text        NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS edited_text       text,
  ADD COLUMN IF NOT EXISTS approved_at       timestamptz,
  ADD COLUMN IF NOT EXISTS updated_at        timestamptz DEFAULT now();

ALTER TABLE public.messages
  ADD CONSTRAINT messages_source_type_check  CHECK (source_type  IN ('manual', 'alert', 'task')),
  ADD CONSTRAINT messages_draft_status_check CHECK (draft_status IN ('draft', 'edited', 'approved', 'copied', 'discarded'));

CREATE INDEX IF NOT EXISTS idx_messages_user_alert        ON public.messages(user_id, alert_id);
CREATE INDEX IF NOT EXISTS idx_messages_user_task         ON public.messages(user_id, teacher_task_id);
CREATE INDEX IF NOT EXISTS idx_messages_user_source       ON public.messages(user_id, source_type);
CREATE INDEX IF NOT EXISTS idx_messages_user_draft_status ON public.messages(user_id, draft_status);

-- ============================================================
-- MIGRATION: 20260501230000_weekly_summaries.sql
-- ============================================================

CREATE TABLE IF NOT EXISTS public.weekly_summaries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  week_start date NOT NULL,
  week_end date NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'reviewed', 'archived')),

  alerts_open integer NOT NULL DEFAULT 0,
  alerts_resolved integer NOT NULL DEFAULT 0,
  alerts_dismissed integer NOT NULL DEFAULT 0,
  tasks_open integer NOT NULL DEFAULT 0,
  tasks_done integer NOT NULL DEFAULT 0,
  tasks_dismissed integer NOT NULL DEFAULT 0,
  evaluations_active integer NOT NULL DEFAULT 0,
  evaluations_closed integer NOT NULL DEFAULT 0,
  messages_sent integer NOT NULL DEFAULT 0,

  narrative_text text,
  narrative_generated_at timestamptz,

  top_open_alerts jsonb DEFAULT '[]',
  top_open_tasks jsonb DEFAULT '[]',

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT weekly_summaries_unique_week UNIQUE (user_id, week_start, week_end)
);

CREATE INDEX IF NOT EXISTS idx_weekly_summaries_user_week
  ON public.weekly_summaries (user_id, week_start DESC);

CREATE INDEX IF NOT EXISTS idx_weekly_summaries_user_status
  ON public.weekly_summaries (user_id, status);

CREATE INDEX IF NOT EXISTS idx_weekly_summaries_user_created
  ON public.weekly_summaries (user_id, created_at DESC);

ALTER TABLE public.weekly_summaries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "weekly_summaries_select_own"
  ON public.weekly_summaries FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "weekly_summaries_insert_own"
  ON public.weekly_summaries FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "weekly_summaries_update_own"
  ON public.weekly_summaries FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "weekly_summaries_delete_own"
  ON public.weekly_summaries FOR DELETE
  USING (auth.uid() = user_id);

-- ============================================================
-- MIGRATION: 20260501231000_weekly_summaries_alignment.sql
-- ============================================================

ALTER TABLE public.weekly_summaries
  ADD COLUMN IF NOT EXISTS summary_text         text,
  ADD COLUMN IF NOT EXISTS counts               jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS highlights           jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS risks                jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS recommended_actions  jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS source_snapshot      jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS reviewed_at          timestamptz,
  ADD COLUMN IF NOT EXISTS archived_at          timestamptz;

-- ============================================================
-- FIN GRUPO 3 — Reportar resultado antes de continuar con Grupo 4
-- ============================================================
