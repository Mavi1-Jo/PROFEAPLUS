-- PROFEA-956: conservar el objetivo de aprendizaje que el profesor redacta al crear una evaluacion.
-- Hasta ahora solo se guardaban los codigos "OA nn" (oa_codes) y el texto libre se perdia.
-- Columna opcional, sin efecto sobre filas existentes; hereda las politicas RLS de la tabla (owner-only).
ALTER TABLE public.evaluations
  ADD COLUMN IF NOT EXISTS objective_text text;

ALTER TABLE public.evaluations
  DROP CONSTRAINT IF EXISTS evaluations_objective_text_len;
ALTER TABLE public.evaluations
  ADD CONSTRAINT evaluations_objective_text_len
  CHECK (objective_text IS NULL OR char_length(objective_text) <= 2000);
