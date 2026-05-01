-- Seudonimización de Apellidos - Ley 21.719
ALTER TABLE public.students ALTER COLUMN last_name DROP NOT NULL;

UPDATE public.students
SET last_name = LEFT(last_name, 1) || '.'
WHERE last_name IS NOT NULL AND LENGTH(last_name) > 2;
