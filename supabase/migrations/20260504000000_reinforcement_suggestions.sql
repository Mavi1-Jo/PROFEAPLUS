-- Fase I: Reforzamiento automático
-- Tabla reinforcement_suggestions

CREATE TABLE IF NOT EXISTS public.reinforcement_suggestions (
  id                        uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                   uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id                 uuid        REFERENCES public.courses(id) ON DELETE SET NULL,
  student_id                uuid        REFERENCES public.students(id) ON DELETE SET NULL,
  evaluation_id             uuid        REFERENCES public.evaluations(id) ON DELETE SET NULL,
  alert_id                  uuid        REFERENCES public.alerts(id) ON DELETE SET NULL,
  teacher_task_id           uuid        REFERENCES public.teacher_tasks(id) ON DELETE SET NULL,
  title                     text        NOT NULL,
  summary                   text        NOT NULL,
  subject                   text,
  level                     text,
  learning_objective        text,
  evidence_json             jsonb       NOT NULL DEFAULT '{}',
  suggested_actions         jsonb       NOT NULL DEFAULT '[]',
  recommended_question_ids  uuid[]      NOT NULL DEFAULT '{}',
  recommended_resource_ids  uuid[]      NOT NULL DEFAULT '{}',
  teacher_notes             text,
  ai_narrative              text,
  source_type               text        NOT NULL DEFAULT 'ai'
    CHECK (source_type IN ('manual', 'ai', 'deterministic')),
  status                    text        NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'reviewed', 'applied', 'archived')),
  metadata                  jsonb       NOT NULL DEFAULT '{}',
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS reinforcement_suggestions_user_created
  ON public.reinforcement_suggestions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS reinforcement_suggestions_course_id
  ON public.reinforcement_suggestions (course_id);
CREATE INDEX IF NOT EXISTS reinforcement_suggestions_student_id
  ON public.reinforcement_suggestions (student_id);
CREATE INDEX IF NOT EXISTS reinforcement_suggestions_evaluation_id
  ON public.reinforcement_suggestions (evaluation_id);
CREATE INDEX IF NOT EXISTS reinforcement_suggestions_status
  ON public.reinforcement_suggestions (status);
CREATE INDEX IF NOT EXISTS reinforcement_suggestions_subject
  ON public.reinforcement_suggestions (subject);
CREATE INDEX IF NOT EXISTS reinforcement_suggestions_evidence_json
  ON public.reinforcement_suggestions USING GIN (evidence_json);
CREATE INDEX IF NOT EXISTS reinforcement_suggestions_suggested_actions
  ON public.reinforcement_suggestions USING GIN (suggested_actions);
CREATE INDEX IF NOT EXISTS reinforcement_suggestions_metadata
  ON public.reinforcement_suggestions USING GIN (metadata);

-- RLS
ALTER TABLE public.reinforcement_suggestions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can select own reinforcement_suggestions"
  ON public.reinforcement_suggestions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own reinforcement_suggestions"
  ON public.reinforcement_suggestions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own reinforcement_suggestions"
  ON public.reinforcement_suggestions FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own reinforcement_suggestions"
  ON public.reinforcement_suggestions FOR DELETE
  USING (auth.uid() = user_id);

-- Trigger: reuse set_updated_at from Phase H migration
CREATE TRIGGER set_reinforcement_suggestions_updated_at
  BEFORE UPDATE ON public.reinforcement_suggestions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
