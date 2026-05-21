-- ============================================================
-- GRUPO 4 — CONTENIDO Y SOPORTE
-- Proyecto STAGING: giasausvuiyuygmiriyn
-- PRODUCCIÓN PROHIBIDA: pajhtlpltxbaobkuxajm
-- Migraciones: 16–21 de 27
-- Prerequisito: Grupos 1, 2 y 3 aplicados exitosamente
-- ============================================================
-- *** CRÍTICO: Este grupo define public.set_updated_at() ***
-- *** El Grupo 5 (Créditos IA) requiere esta función.    ***
-- *** NO ejecutar Grupo 5 sin haber ejecutado Grupo 4.   ***
-- ============================================================

-- MIGRATION: 20260503000000_question_bank_resources.sql
-- *** DEFINE set_updated_at() — función requerida por todas las migraciones siguientes ***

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

CREATE TRIGGER set_question_bank_items_updated_at
  BEFORE UPDATE ON public.question_bank_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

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

CREATE TRIGGER set_teaching_resources_updated_at
  BEFORE UPDATE ON public.teaching_resources
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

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

-- ============================================================
-- MIGRATION: 20260504000000_reinforcement_suggestions.sql
-- ============================================================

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

CREATE TRIGGER set_reinforcement_suggestions_updated_at
  BEFORE UPDATE ON public.reinforcement_suggestions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- MIGRATION: 20260505000000_quality_checks.sql
-- ============================================================

-- Función updated_at (idempotente — también existe en migration anterior)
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

CREATE TRIGGER set_quality_checks_updated_at
  BEFORE UPDATE ON public.quality_checks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- MIGRATION: 20260506000000_institutional_documents.sql
-- ============================================================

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

ALTER TABLE public.institutional_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can select own institutional_documents" ON public.institutional_documents FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own institutional_documents" ON public.institutional_documents FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own institutional_documents" ON public.institutional_documents FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own institutional_documents" ON public.institutional_documents FOR DELETE USING (auth.uid() = user_id);

CREATE TRIGGER set_institutional_documents_updated_at
BEFORE UPDATE ON public.institutional_documents
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- MIGRATION: 20260507000000_admin_access.sql
-- ============================================================

CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE IF NOT EXISTS public.admin_users (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  email       citext      NOT NULL UNIQUE,
  role        text        NOT NULL DEFAULT 'admin'
                CHECK (role IN ('admin', 'superadmin')),
  is_active   boolean     NOT NULL DEFAULT true,
  notes       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_updated_at_admin_users ON public.admin_users;
CREATE TRIGGER set_updated_at_admin_users
  BEFORE UPDATE ON public.admin_users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS admin_users_email_idx  ON public.admin_users (email);
CREATE INDEX IF NOT EXISTS admin_users_active_idx ON public.admin_users (is_active);
CREATE INDEX IF NOT EXISTS admin_users_role_idx   ON public.admin_users (role);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_users
    WHERE lower(email::text) = lower(coalesce(auth.jwt()->>'email', ''))
      AND is_active = true
  );
$$;

DROP POLICY IF EXISTS "admin_users_select_admins"      ON public.admin_users;
DROP POLICY IF EXISTS "admin_users_insert_superadmins" ON public.admin_users;
DROP POLICY IF EXISTS "admin_users_update_superadmins" ON public.admin_users;
DROP POLICY IF EXISTS "admin_users_delete_superadmins" ON public.admin_users;

CREATE POLICY "admin_users_select_admins"
  ON public.admin_users
  FOR SELECT
  USING (public.is_current_user_admin());

CREATE POLICY "admin_users_insert_superadmins"
  ON public.admin_users
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE lower(email::text) = lower(coalesce(auth.jwt()->>'email', ''))
        AND role = 'superadmin'
        AND is_active = true
    )
  );

CREATE POLICY "admin_users_update_superadmins"
  ON public.admin_users
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE lower(email::text) = lower(coalesce(auth.jwt()->>'email', ''))
        AND role = 'superadmin'
        AND is_active = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE lower(email::text) = lower(coalesce(auth.jwt()->>'email', ''))
        AND role = 'superadmin'
        AND is_active = true
    )
  );

CREATE POLICY "admin_users_delete_superadmins"
  ON public.admin_users
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE lower(email::text) = lower(coalesce(auth.jwt()->>'email', ''))
        AND role = 'superadmin'
        AND is_active = true
    )
  );

-- ============================================================
-- MIGRATION: 20260507130000_user_navigation_preferences.sql
-- ============================================================

CREATE TABLE IF NOT EXISTS public.user_navigation_preferences (
  user_id         uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  expanded_groups jsonb       NOT NULL DEFAULT '{}',
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS set_updated_at_user_navigation_preferences ON public.user_navigation_preferences;
CREATE TRIGGER set_updated_at_user_navigation_preferences
  BEFORE UPDATE ON public.user_navigation_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.user_navigation_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "nav_prefs_select_own" ON public.user_navigation_preferences;
DROP POLICY IF EXISTS "nav_prefs_insert_own" ON public.user_navigation_preferences;
DROP POLICY IF EXISTS "nav_prefs_update_own" ON public.user_navigation_preferences;
DROP POLICY IF EXISTS "nav_prefs_delete_own" ON public.user_navigation_preferences;

CREATE POLICY "nav_prefs_select_own"
  ON public.user_navigation_preferences
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "nav_prefs_insert_own"
  ON public.user_navigation_preferences
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "nav_prefs_update_own"
  ON public.user_navigation_preferences
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "nav_prefs_delete_own"
  ON public.user_navigation_preferences
  FOR DELETE
  USING (auth.uid() = user_id);

-- ============================================================
-- FIN GRUPO 4 — Reportar resultado antes de continuar con Grupo 5
-- CRÍTICO: set_updated_at() ahora disponible para Grupo 5
-- ============================================================
