-- PROFEA A+ — Preferencias de navegación por usuario
-- Persiste el estado collapsed/expanded del sidebar agrupado por usuario

CREATE TABLE IF NOT EXISTS public.user_navigation_preferences (
  user_id         uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  expanded_groups jsonb       NOT NULL DEFAULT '{}',
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- Trigger updated_at (reutiliza set_updated_at existente)
DROP TRIGGER IF EXISTS set_updated_at_user_navigation_preferences ON public.user_navigation_preferences;
CREATE TRIGGER set_updated_at_user_navigation_preferences
  BEFORE UPDATE ON public.user_navigation_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- RLS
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
