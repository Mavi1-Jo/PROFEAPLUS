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

-- Configuración de Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usage_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;

-- Políticas (Policies)

-- Profiles
CREATE POLICY "Users can view own profile" 
ON public.profiles FOR SELECT 
USING (auth.uid() = user_id);

CREATE POLICY "Users can update own profile" 
ON public.profiles FOR UPDATE 
USING (auth.uid() = user_id);

-- Subscriptions (User solo lee, webhook inserta/actualiza)
CREATE POLICY "Users can view own sub" 
ON public.subscriptions FOR SELECT 
USING (auth.uid() = user_id);

-- Usage Events
CREATE POLICY "Users can view own usage" 
ON public.usage_events FOR SELECT 
USING (auth.uid() = user_id);

-- Courses
CREATE POLICY "Users can do all to own courses" 
ON public.courses FOR ALL 
USING (auth.uid() = user_id);

-- Students
CREATE POLICY "Users can do all to own students" 
ON public.students FOR ALL 
USING (auth.uid() = user_id);
