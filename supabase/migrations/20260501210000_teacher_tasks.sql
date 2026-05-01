-- Fase E: teacher_tasks — tareas docentes generadas desde alertas
-- Motor determinístico, sin IA.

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

-- Índices
CREATE INDEX IF NOT EXISTS teacher_tasks_user_status_idx     ON public.teacher_tasks(user_id, status);
CREATE INDEX IF NOT EXISTS teacher_tasks_user_priority_idx   ON public.teacher_tasks(user_id, priority);
CREATE INDEX IF NOT EXISTS teacher_tasks_user_type_idx       ON public.teacher_tasks(user_id, task_type);
CREATE INDEX IF NOT EXISTS teacher_tasks_user_created_idx    ON public.teacher_tasks(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS teacher_tasks_user_due_date_idx   ON public.teacher_tasks(user_id, due_date);
CREATE INDEX IF NOT EXISTS teacher_tasks_user_alert_idx      ON public.teacher_tasks(user_id, alert_id);
CREATE INDEX IF NOT EXISTS teacher_tasks_user_evaluation_idx ON public.teacher_tasks(user_id, evaluation_id);
CREATE INDEX IF NOT EXISTS teacher_tasks_user_student_idx    ON public.teacher_tasks(user_id, student_id);

-- RLS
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
