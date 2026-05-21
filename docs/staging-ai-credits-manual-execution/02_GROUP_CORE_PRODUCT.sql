-- ============================================================
-- GRUPO 2 — CORE PRODUCT
-- Proyecto STAGING: giasausvuiyuygmiriyn
-- PRODUCCIÓN PROHIBIDA: pajhtlpltxbaobkuxajm
-- Migraciones: 6–10 de 27
-- Prerequisito: Grupo 1 aplicado exitosamente
-- ============================================================
-- Nota: Los archivos remote_only (20260307000005 y 20260426020946)
-- son marcadores vacíos y se omiten — NO contienen SQL ejecutable.
-- ============================================================

-- MIGRATION: 20260307000006_messages.sql
-- Nota: renombrada desde 20260307000004_messages.sql (timestamp duplicado con memories).
-- El schema fue aplicado en remoto antes del registro. Migración marcada idempotente.

CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id uuid REFERENCES public.courses(id) ON DELETE SET NULL,
  student_id uuid REFERENCES public.students(id) ON DELETE SET NULL,
  message_type text NOT NULL DEFAULT 'aviso',
  tone text NOT NULL DEFAULT 'neutral',
  prompt_version text NOT NULL DEFAULT 'v1',
  input_context text,
  output_text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_messages_user_created ON public.messages(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_user_type ON public.messages(user_id, message_type, created_at DESC);

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own messages" ON public.messages;
CREATE POLICY "Users can manage own messages"
ON public.messages FOR ALL
USING (auth.uid() = user_id);

-- ============================================================
-- MIGRATION: 20260314000000_fix_usage_insert_and_search_path.sql
-- ============================================================

-- Bug #1: Agregar policy INSERT a usage_events (sin esto los endpoints IA no pueden registrar uso)
CREATE POLICY "Users can insert own usage"
ON public.usage_events FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Security Warning: Fijar search_path en handle_new_user
ALTER FUNCTION public.handle_new_user() SET search_path = public;

-- ============================================================
-- MIGRATION: 20260428000000_pseudonymize_students.sql
-- ============================================================

-- Seudonimización de Apellidos - Ley 21.719
ALTER TABLE public.students ALTER COLUMN last_name DROP NOT NULL;

UPDATE public.students
SET last_name = LEFT(last_name, 1) || '.'
WHERE last_name IS NOT NULL AND LENGTH(last_name) > 2;

-- ============================================================
-- MIGRATION: 20260501000000_evaluations_roster.sql
-- ============================================================

-- 1) evaluations
CREATE TABLE IF NOT EXISTS public.evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title text NOT NULL,
  subject text,
  assessment_number text,
  assessment_type text NOT NULL DEFAULT 'test',
  scheduled_date date,
  status text NOT NULL DEFAULT 'draft',
  oa_codes jsonb NOT NULL DEFAULT '[]'::jsonb,
  rubric_id uuid REFERENCES public.rubrics(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT evaluations_status_check CHECK (
    status IN ('draft', 'scheduled', 'in_progress', 'grading', 'incomplete', 'closed', 'archived')
  )
);

CREATE INDEX IF NOT EXISTS idx_evaluations_user_course ON public.evaluations(user_id, course_id);
CREATE INDEX IF NOT EXISTS idx_evaluations_user_status ON public.evaluations(user_id, status);

-- 2) evaluation_students
CREATE TABLE IF NOT EXISTS public.evaluation_students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  evaluation_id uuid NOT NULL REFERENCES public.evaluations(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  expected boolean NOT NULL DEFAULT true,
  attendance_status text NOT NULL DEFAULT 'expected',
  submission_status text NOT NULL DEFAULT 'pending',
  grading_status text NOT NULL DEFAULT 'not_started',
  due_date date,
  makeup_date date,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT evaluation_students_unique UNIQUE (evaluation_id, student_id),
  CONSTRAINT evaluation_students_attendance_check CHECK (
    attendance_status IN ('expected', 'present', 'absent', 'justified', 'exempted', 'late')
  ),
  CONSTRAINT evaluation_students_submission_check CHECK (
    submission_status IN ('pending', 'submitted', 'missing', 'excused')
  ),
  CONSTRAINT evaluation_students_grading_check CHECK (
    grading_status IN ('not_started', 'in_review', 'needs_teacher_approval', 'graded')
  )
);

CREATE INDEX IF NOT EXISTS idx_eval_students_user_eval ON public.evaluation_students(user_id, evaluation_id);
CREATE INDEX IF NOT EXISTS idx_eval_students_user_student ON public.evaluation_students(user_id, student_id);
CREATE INDEX IF NOT EXISTS idx_eval_students_user_attendance ON public.evaluation_students(user_id, attendance_status);
CREATE INDEX IF NOT EXISTS idx_eval_students_user_submission ON public.evaluation_students(user_id, submission_status);

ALTER TABLE public.evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluation_students ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can select own evaluations"
ON public.evaluations FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own evaluations"
ON public.evaluations FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own evaluations"
ON public.evaluations FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own evaluations"
ON public.evaluations FOR DELETE
USING (auth.uid() = user_id);

CREATE POLICY "Users can select own evaluation_students"
ON public.evaluation_students FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own evaluation_students"
ON public.evaluation_students FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own evaluation_students"
ON public.evaluation_students FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own evaluation_students"
ON public.evaluation_students FOR DELETE
USING (auth.uid() = user_id);

-- ============================================================
-- MIGRATION: 20260501120000_submissions_gradebook.sql
-- ============================================================

-- 1) assessment_submissions
CREATE TABLE IF NOT EXISTS public.assessment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  evaluation_id uuid NOT NULL REFERENCES public.evaluations(id) ON DELETE CASCADE,
  evaluation_student_id uuid NOT NULL REFERENCES public.evaluation_students(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  submission_status text NOT NULL DEFAULT 'pending',
  submitted_at timestamptz,
  evidence_text text,
  teacher_feedback text,
  raw_score numeric,
  max_score numeric,
  grade_numeric numeric(4,2),
  grade_text text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT assessment_submissions_eval_student_unique UNIQUE (evaluation_student_id),
  CONSTRAINT assessment_submissions_eval_student_pair UNIQUE (evaluation_id, student_id),
  CONSTRAINT assessment_submissions_status_check CHECK (
    submission_status IN ('pending', 'submitted', 'missing', 'excused', 'late')
  )
);

CREATE INDEX IF NOT EXISTS idx_submissions_user_eval ON public.assessment_submissions(user_id, evaluation_id);
CREATE INDEX IF NOT EXISTS idx_submissions_user_student ON public.assessment_submissions(user_id, student_id);
CREATE INDEX IF NOT EXISTS idx_submissions_user_status ON public.assessment_submissions(user_id, submission_status);

-- 2) gradebook_entries
CREATE TABLE IF NOT EXISTS public.gradebook_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  evaluation_id uuid NOT NULL REFERENCES public.evaluations(id) ON DELETE CASCADE,
  evaluation_student_id uuid NOT NULL REFERENCES public.evaluation_students(id) ON DELETE CASCADE,
  assessment_submission_id uuid REFERENCES public.assessment_submissions(id) ON DELETE SET NULL,
  grade_numeric numeric(4,2),
  grade_text text,
  weight numeric(5,2) NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'draft',
  source text NOT NULL DEFAULT 'manual',
  teacher_feedback text,
  published_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT gradebook_eval_student_unique UNIQUE (evaluation_id, student_id),
  CONSTRAINT gradebook_eval_student_id_unique UNIQUE (evaluation_student_id),
  CONSTRAINT gradebook_status_check CHECK (
    status IN ('draft', 'pending_review', 'published', 'exempted', 'absent')
  ),
  CONSTRAINT gradebook_source_check CHECK (
    source IN ('manual', 'submission', 'imported')
  )
);

CREATE INDEX IF NOT EXISTS idx_gradebook_user_eval ON public.gradebook_entries(user_id, evaluation_id);
CREATE INDEX IF NOT EXISTS idx_gradebook_user_student ON public.gradebook_entries(user_id, student_id);
CREATE INDEX IF NOT EXISTS idx_gradebook_user_status ON public.gradebook_entries(user_id, status);
CREATE INDEX IF NOT EXISTS idx_gradebook_user_course ON public.gradebook_entries(user_id, course_id);

ALTER TABLE public.assessment_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gradebook_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can select own submissions"
ON public.assessment_submissions FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own submissions"
ON public.assessment_submissions FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own submissions"
ON public.assessment_submissions FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own submissions"
ON public.assessment_submissions FOR DELETE
USING (auth.uid() = user_id);

CREATE POLICY "Users can select own gradebook entries"
ON public.gradebook_entries FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own gradebook entries"
ON public.gradebook_entries FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own gradebook entries"
ON public.gradebook_entries FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own gradebook entries"
ON public.gradebook_entries FOR DELETE
USING (auth.uid() = user_id);

-- ============================================================
-- FIN GRUPO 2 — Reportar resultado antes de continuar con Grupo 3
-- ============================================================
