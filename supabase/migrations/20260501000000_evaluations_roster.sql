-- Fase B: Evaluaciones Grupales + Roster
-- Tablas: evaluations, evaluation_students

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

-- RLS
ALTER TABLE public.evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluation_students ENABLE ROW LEVEL SECURITY;

-- Policies for evaluations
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

-- Policies for evaluation_students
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
