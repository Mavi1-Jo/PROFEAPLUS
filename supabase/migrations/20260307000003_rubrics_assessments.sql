-- Tablas de evaluación (Fase 7)

-- rubrics
CREATE TABLE IF NOT EXISTS public.rubrics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  criteria_json jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rubrics_user_created ON public.rubrics(user_id, created_at DESC);

-- assessments
CREATE TABLE IF NOT EXISTS public.assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  student_id uuid REFERENCES public.students(id) ON DELETE CASCADE,
  rubric_id uuid REFERENCES public.rubrics(id),
  title text NOT NULL,
  input_text text,
  ai_suggestion_json jsonb,
  final_grade text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_assessments_user_course ON public.assessments(user_id, course_id);
CREATE INDEX IF NOT EXISTS idx_assessments_student ON public.assessments(student_id);

-- RLS
ALTER TABLE public.rubrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own rubrics"
ON public.rubrics FOR ALL
USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own assessments"
ON public.assessments FOR ALL
USING (auth.uid() = user_id);
