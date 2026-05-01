-- Fase C: Submissions + Gradebook
-- Tablas: assessment_submissions, gradebook_entries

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

-- RLS
ALTER TABLE public.assessment_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gradebook_entries ENABLE ROW LEVEL SECURITY;

-- Policies for assessment_submissions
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

-- Policies for gradebook_entries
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
