-- Tablas de estilo (Fase 5)

-- style_profiles
CREATE TABLE IF NOT EXISTS public.style_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active',
  style_summary jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_style_profiles_user_created ON public.style_profiles(user_id, created_at DESC);

-- style_samples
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

-- RLS
ALTER TABLE public.style_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.style_samples ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own style profiles"
ON public.style_profiles FOR ALL
USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own style samples"
ON public.style_samples FOR ALL
USING (auth.uid() = user_id);
