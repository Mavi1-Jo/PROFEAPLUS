-- PROMPT 12.4A — Drop empty legacy tables
-- Todas las tablas fueron verificadas con 0 filas en Supabase remoto (2026-05-09).
-- No se usa CASCADE en DROP TABLE para evitar efectos colaterales no controlados.
-- La FK evaluations.rubric_id → rubrics(id) se elimina explícitamente antes del DROP.

-- 1. Eliminar style_samples (FK a style_profiles, no al revés)
drop table if exists public.style_samples;

-- 2. Eliminar assessments (FK a rubrics, cursos, estudiantes — no quedan FKs desde tablas activas hacia assessments)
drop table if exists public.assessments;

-- 3. Eliminar documents (FK a cursos, estudiantes — no quedan FKs desde tablas activas hacia documents)
drop table if exists public.documents;

-- 4. Eliminar FK de evaluations → rubrics antes de poder eliminar rubrics
alter table public.evaluations drop constraint if exists evaluations_rubric_id_fkey;

-- 5. Eliminar rubrics (ya no tiene FKs entrantes desde tablas activas)
drop table if exists public.rubrics;
