-- Fase J: Quality Checker Pedagógico
-- Tabla quality_checks

-- Función updated_at (idempotente — también existe en Fase H)
CREATE OR REPLACE FUNCTION public.set_updated_at()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY INVOKER
  SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================
-- Tabla quality_checks
-- ============================================================
CREATE TABLE IF NOT EXISTS public.quality_checks (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  source_type   text        NOT NULL DEFAULT 'custom'
    CHECK (source_type IN (
      'custom', 'message', 'reinforcement', 'resource',
      'question', 'report', 'weekly_summary'
    )),
  source_id     uuid,
  course_id     uuid        REFERENCES public.courses(id) ON DELETE SET NULL,
  student_id    uuid        REFERENCES public.students(id) ON DELETE SET NULL,

  title         text        NOT NULL,
  original_text text        NOT NULL,
  improved_text text,
  context_text  text,

  overall_score numeric(3,1),
  risk_level    text        NOT NULL DEFAULT 'medium'
    CHECK (risk_level IN ('low', 'medium', 'high')),

  status        text        NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'reviewed', 'applied', 'archived')),

  findings      jsonb       NOT NULL DEFAULT '[]',
  suggestions   jsonb       NOT NULL DEFAULT '[]',
  checklist     jsonb       NOT NULL DEFAULT '{}',
  metadata      jsonb       NOT NULL DEFAULT '{}',

  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Índices
CREATE INDEX IF NOT EXISTS quality_checks_user_created
  ON public.quality_checks (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS quality_checks_source
  ON public.quality_checks (source_type, source_id);
CREATE INDEX IF NOT EXISTS quality_checks_course
  ON public.quality_checks (course_id);
CREATE INDEX IF NOT EXISTS quality_checks_student
  ON public.quality_checks (student_id);
CREATE INDEX IF NOT EXISTS quality_checks_status
  ON public.quality_checks (status);
CREATE INDEX IF NOT EXISTS quality_checks_risk_level
  ON public.quality_checks (risk_level);
CREATE INDEX IF NOT EXISTS quality_checks_findings_gin
  ON public.quality_checks USING GIN (findings);
CREATE INDEX IF NOT EXISTS quality_checks_suggestions_gin
  ON public.quality_checks USING GIN (suggestions);
CREATE INDEX IF NOT EXISTS quality_checks_checklist_gin
  ON public.quality_checks USING GIN (checklist);
CREATE INDEX IF NOT EXISTS quality_checks_metadata_gin
  ON public.quality_checks USING GIN (metadata);

-- RLS
ALTER TABLE public.quality_checks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can select own quality_checks"
  ON public.quality_checks FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own quality_checks"
  ON public.quality_checks FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own quality_checks"
  ON public.quality_checks FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own quality_checks"
  ON public.quality_checks FOR DELETE
  USING (auth.uid() = user_id);

-- Trigger updated_at
CREATE TRIGGER set_quality_checks_updated_at
  BEFORE UPDATE ON public.quality_checks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
