-- Fase K: Documentos institucionales avanzados

CREATE TABLE IF NOT EXISTS public.institutional_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id uuid REFERENCES public.courses(id) ON DELETE SET NULL,
  student_id uuid REFERENCES public.students(id) ON DELETE SET NULL,
  evaluation_id uuid REFERENCES public.evaluations(id) ON DELETE SET NULL,
  weekly_summary_id uuid REFERENCES public.weekly_summaries(id) ON DELETE SET NULL,
  reinforcement_suggestion_id uuid REFERENCES public.reinforcement_suggestions(id) ON DELETE SET NULL,
  quality_check_id uuid REFERENCES public.quality_checks(id) ON DELETE SET NULL,

  document_type text NOT NULL
    CHECK (document_type IN (
      'utp_report',
      'course_report',
      'student_report',
      'meeting_minutes',
      'support_plan',
      'alerts_followup',
      'weekly_institutional_summary',
      'evaluation_report',
      'internal_communication',
      'custom'
    )),
  title text NOT NULL,
  objective text,
  audience text,

  source_context jsonb NOT NULL DEFAULT '{}',
  content_md text NOT NULL,
  improved_content_md text,
  teacher_notes text,

  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'reviewed', 'approved', 'archived')),
  risk_level text DEFAULT 'medium'
    CHECK (risk_level IN ('low', 'medium', 'high')),

  metadata jsonb NOT NULL DEFAULT '{}',

  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Índices
CREATE INDEX IF NOT EXISTS institutional_documents_user_created ON public.institutional_documents(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS institutional_documents_course ON public.institutional_documents(course_id);
CREATE INDEX IF NOT EXISTS institutional_documents_student ON public.institutional_documents(student_id);
CREATE INDEX IF NOT EXISTS institutional_documents_evaluation ON public.institutional_documents(evaluation_id);
CREATE INDEX IF NOT EXISTS institutional_documents_weekly_summary ON public.institutional_documents(weekly_summary_id);
CREATE INDEX IF NOT EXISTS institutional_documents_reinforcement ON public.institutional_documents(reinforcement_suggestion_id);
CREATE INDEX IF NOT EXISTS institutional_documents_quality_check ON public.institutional_documents(quality_check_id);
CREATE INDEX IF NOT EXISTS institutional_documents_type ON public.institutional_documents(document_type);
CREATE INDEX IF NOT EXISTS institutional_documents_status ON public.institutional_documents(status);
CREATE INDEX IF NOT EXISTS institutional_documents_risk_level ON public.institutional_documents(risk_level);
CREATE INDEX IF NOT EXISTS institutional_documents_source_context_gin ON public.institutional_documents USING GIN(source_context);
CREATE INDEX IF NOT EXISTS institutional_documents_metadata_gin ON public.institutional_documents USING GIN(metadata);

-- RLS
ALTER TABLE public.institutional_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can select own institutional_documents" ON public.institutional_documents FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own institutional_documents" ON public.institutional_documents FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own institutional_documents" ON public.institutional_documents FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own institutional_documents" ON public.institutional_documents FOR DELETE USING (auth.uid() = user_id);

-- Trigger
CREATE TRIGGER set_institutional_documents_updated_at
BEFORE UPDATE ON public.institutional_documents
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
