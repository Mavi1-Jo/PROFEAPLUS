-- PROFEA-275: enlazar cada evaluacion con la preparacion desde la que se creo.
-- Columna opcional, sin efecto sobre filas existentes.
-- La clave foranea compuesta impide enlazar la preparacion de otro docente. No se usa una politica RLS
-- porque las de test_prep_documents ya consultan evaluations y Postgres detecta recursion infinita.
ALTER TABLE public.evaluations
  ADD COLUMN IF NOT EXISTS source_test_prep_id uuid;

ALTER TABLE public.test_prep_documents
  DROP CONSTRAINT IF EXISTS test_prep_documents_id_user_id_key;
ALTER TABLE public.test_prep_documents
  ADD CONSTRAINT test_prep_documents_id_user_id_key UNIQUE (id, user_id);

ALTER TABLE public.evaluations
  DROP CONSTRAINT IF EXISTS evaluations_source_test_prep_owner_fkey;
ALTER TABLE public.evaluations
  ADD CONSTRAINT evaluations_source_test_prep_owner_fkey
  FOREIGN KEY (source_test_prep_id, user_id)
  REFERENCES public.test_prep_documents (id, user_id)
  ON DELETE SET NULL (source_test_prep_id);

CREATE INDEX IF NOT EXISTS idx_evaluations_source_test_prep
  ON public.evaluations (source_test_prep_id)
  WHERE source_test_prep_id IS NOT NULL;
