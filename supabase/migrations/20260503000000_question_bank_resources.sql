-- Phase H: Question bank and teaching resources

-- ============================================================
-- Shared updated_at trigger function (safe, with search_path)
-- ============================================================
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
-- Table: question_bank_items
-- ============================================================
CREATE TABLE IF NOT EXISTS public.question_bank_items (
  id                   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id            uuid        REFERENCES public.courses(id) ON DELETE SET NULL,
  source_evaluation_id uuid        REFERENCES public.evaluations(id) ON DELETE SET NULL,

  question_text        text        NOT NULL,
  answer_key           text,
  explanation          text,

  question_type        text        NOT NULL DEFAULT 'open'
    CHECK (question_type IN ('open', 'multiple_choice', 'true_false', 'short_answer', 'essay', 'other')),
  subject              text,
  level                text,
  learning_objective   text,
  skill                text,
  difficulty           text        NOT NULL DEFAULT 'medium'
    CHECK (difficulty IN ('easy', 'medium', 'hard')),
  tags                 text[]      NOT NULL DEFAULT '{}',
  source_type          text        NOT NULL DEFAULT 'manual'
    CHECK (source_type IN ('manual', 'ai', 'evaluation', 'import')),
  status               text        NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'archived')),
  metadata             jsonb       NOT NULL DEFAULT '{}',

  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_qbi_user_created
  ON public.question_bank_items (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_qbi_course
  ON public.question_bank_items (course_id);

CREATE INDEX IF NOT EXISTS idx_qbi_subject
  ON public.question_bank_items (subject);

CREATE INDEX IF NOT EXISTS idx_qbi_difficulty
  ON public.question_bank_items (difficulty);

CREATE INDEX IF NOT EXISTS idx_qbi_status
  ON public.question_bank_items (status);

CREATE INDEX IF NOT EXISTS idx_qbi_tags
  ON public.question_bank_items USING GIN (tags);

CREATE INDEX IF NOT EXISTS idx_qbi_metadata
  ON public.question_bank_items USING GIN (metadata);

-- updated_at trigger
CREATE TRIGGER set_question_bank_items_updated_at
  BEFORE UPDATE ON public.question_bank_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- RLS
ALTER TABLE public.question_bank_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "qbi_select_own"
  ON public.question_bank_items FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "qbi_insert_own"
  ON public.question_bank_items FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "qbi_update_own"
  ON public.question_bank_items FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "qbi_delete_own"
  ON public.question_bank_items FOR DELETE
  USING (auth.uid() = user_id);

-- ============================================================
-- Table: teaching_resources
-- ============================================================
CREATE TABLE IF NOT EXISTS public.teaching_resources (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id         uuid        REFERENCES public.courses(id) ON DELETE SET NULL,
  student_id        uuid        REFERENCES public.students(id) ON DELETE SET NULL,

  title             text        NOT NULL,
  description       text,
  resource_type     text        NOT NULL DEFAULT 'activity'
    CHECK (resource_type IN ('activity', 'worksheet', 'reading', 'video', 'link', 'strategy', 'guide', 'other')),
  subject           text,
  level             text,
  learning_objective text,
  content_text      text,
  url               text,
  tags              text[]      NOT NULL DEFAULT '{}',
  source_type       text        NOT NULL DEFAULT 'manual'
    CHECK (source_type IN ('manual', 'ai', 'import')),
  status            text        NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'archived')),
  metadata          jsonb       NOT NULL DEFAULT '{}',

  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_tr_user_created
  ON public.teaching_resources (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_tr_course
  ON public.teaching_resources (course_id);

CREATE INDEX IF NOT EXISTS idx_tr_student
  ON public.teaching_resources (student_id);

CREATE INDEX IF NOT EXISTS idx_tr_subject
  ON public.teaching_resources (subject);

CREATE INDEX IF NOT EXISTS idx_tr_resource_type
  ON public.teaching_resources (resource_type);

CREATE INDEX IF NOT EXISTS idx_tr_status
  ON public.teaching_resources (status);

CREATE INDEX IF NOT EXISTS idx_tr_tags
  ON public.teaching_resources USING GIN (tags);

CREATE INDEX IF NOT EXISTS idx_tr_metadata
  ON public.teaching_resources USING GIN (metadata);

-- updated_at trigger
CREATE TRIGGER set_teaching_resources_updated_at
  BEFORE UPDATE ON public.teaching_resources
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- RLS
ALTER TABLE public.teaching_resources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tr_select_own"
  ON public.teaching_resources FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "tr_insert_own"
  ON public.teaching_resources FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "tr_update_own"
  ON public.teaching_resources FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "tr_delete_own"
  ON public.teaching_resources FOR DELETE
  USING (auth.uid() = user_id);
