-- ============================================================
-- GRUPO 1 — FOUNDATION
-- Proyecto STAGING: giasausvuiyuygmiriyn
-- PRODUCCIÓN PROHIBIDA: pajhtlpltxbaobkuxajm
-- Migraciones: 1–5 de 27
-- ============================================================
-- Verificar visualmente que estás en giasausvuiyuygmiriyn antes de ejecutar.
-- ============================================================

-- MIGRATION: 20260307000000_init.sql
-- Extensiones
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
-- Habilitaremos pgvector cuando se use en etapa de IA
-- CREATE EXTENSION IF NOT EXISTS "vector";

-- 1) profiles
CREATE TABLE public.profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  locale text NOT NULL DEFAULT 'es-CL',
  plan text NOT NULL DEFAULT 'free',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Trigger para crear profile cuando se registra un usuario
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (user_id)
  VALUES (new.id);
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- 2) subscriptions
CREATE TABLE public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_customer_id text,
  stripe_subscription_id text,
  status text,
  current_period_end timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_sub_stripe_customer_id ON public.subscriptions(stripe_customer_id);
CREATE INDEX idx_sub_stripe_subscription_id ON public.subscriptions(stripe_subscription_id);

-- 3) usage_events
CREATE TABLE public.usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  units int NOT NULL DEFAULT 1,
  meta jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_usage_user_id_created_at ON public.usage_events(user_id, created_at DESC);
CREATE INDEX idx_usage_user_event_created ON public.usage_events(user_id, event_type, created_at DESC);

-- 4) courses
CREATE TABLE public.courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  level text,
  school_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_courses_user_id_created ON public.courses(user_id, created_at DESC);
CREATE INDEX idx_courses_user_id_name ON public.courses(user_id, name);

-- 5) students
CREATE TABLE public.students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  first_name text NOT NULL,
  last_name text NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_students_user_course ON public.students(user_id, course_id);
CREATE INDEX idx_students_user_last ON public.students(user_id, last_name);
CREATE INDEX idx_students_course_last ON public.students(course_id, last_name);

-- RLS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usage_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Users can view own profile"
ON public.profiles FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can update own profile"
ON public.profiles FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can view own sub"
ON public.subscriptions FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can view own usage"
ON public.usage_events FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can do all to own courses"
ON public.courses FOR ALL
USING (auth.uid() = user_id);

CREATE POLICY "Users can do all to own students"
ON public.students FOR ALL
USING (auth.uid() = user_id);

-- ============================================================
-- MIGRATION: 20260307000001_style_profiles.sql
-- ============================================================

CREATE TABLE IF NOT EXISTS public.style_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active',
  style_summary jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_style_profiles_user_created ON public.style_profiles(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.style_samples (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  style_profile_id uuid NOT NULL REFERENCES public.style_profiles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source text,
  text_excerpt text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_style_samples_user_created ON public.style_samples(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_style_samples_profile ON public.style_samples(style_profile_id);

ALTER TABLE public.style_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.style_samples ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own style profiles"
ON public.style_profiles FOR ALL
USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own style samples"
ON public.style_samples FOR ALL
USING (auth.uid() = user_id);

-- ============================================================
-- MIGRATION: 20260307000002_documents.sql
-- ============================================================

CREATE TABLE IF NOT EXISTS public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  student_id uuid REFERENCES public.students(id) ON DELETE CASCADE,
  doc_type text NOT NULL DEFAULT 'informe',
  prompt_version text NOT NULL DEFAULT 'v1',
  output_text text,
  export_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_documents_user_created ON public.documents(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_documents_student ON public.documents(student_id);

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own documents"
ON public.documents FOR ALL
USING (auth.uid() = user_id);

-- ============================================================
-- MIGRATION: 20260307000003_rubrics_assessments.sql
-- ============================================================

CREATE TABLE IF NOT EXISTS public.rubrics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  criteria_json jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rubrics_user_created ON public.rubrics(user_id, created_at DESC);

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

ALTER TABLE public.rubrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own rubrics"
ON public.rubrics FOR ALL
USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own assessments"
ON public.assessments FOR ALL
USING (auth.uid() = user_id);

-- ============================================================
-- MIGRATION: 20260307000004_memories.sql
-- ============================================================

create table public.student_memories (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    student_id uuid not null references public.students(id) on delete cascade,
    content_json jsonb not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique(student_id)
);

create index student_memories_user_id_idx on public.student_memories (user_id);

alter table public.student_memories enable row level security;

create policy "Users can view their own student memories"
    on public.student_memories for select
    using (auth.uid() = user_id);

create policy "Users can insert their own student memories"
    on public.student_memories for insert
    with check (auth.uid() = user_id);

create policy "Users can update their own student memories"
    on public.student_memories for update
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

create policy "Users can delete their own student memories"
    on public.student_memories for delete
    using (auth.uid() = user_id);

-- ============================================================
-- FIN GRUPO 1 — Reportar resultado antes de continuar con Grupo 2
-- ============================================================
