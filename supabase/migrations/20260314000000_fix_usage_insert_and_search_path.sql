-- Bug #1: Agregar policy INSERT a usage_events (sin esto los endpoints IA no pueden registrar uso)
CREATE POLICY "Users can insert own usage"
ON public.usage_events FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Security Warning: Fijar search_path en handle_new_user
ALTER FUNCTION public.handle_new_user() SET search_path = public;
