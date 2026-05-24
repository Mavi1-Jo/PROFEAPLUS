-- ============================================================
-- MIGRACIÓN: 20260524000000_test_prep_module.sql
-- Módulo: Preparación de pruebas
-- PROMPT 15.1
--
-- Tablas:
--   public.test_prep_documents     — documento maestro con blueprint JSON
--   public.test_prep_questions     — preguntas con respuestas y explicaciones
--   public.test_prep_exports       — archivos DOCX/PDF en storage
--   public.test_prep_share_links   — links compartibles para alumnos
--
-- Storage:
--   storage.buckets: test-prep-exports (privado)
--   storage.objects: policies owner-only por auth.uid()
--
-- Catálogo IA:
--   test_prep_suggest_blueprint
--   test_prep_generate_document
--   test_prep_adjust_document
--   test_prep_regenerate_section
--   test_prep_answer_key_rebuild
--   test_prep_generate_variant
--
-- Seguridad:
--   RLS owner-only en las 4 tablas.
--   Bucket privado — sin lectura pública.
--   Storage policies: usuario solo accede a su propio prefijo auth.uid()/.
--   token_hash en share_links — nunca el token raw.
--   Links públicos futuros: server-side con service role, validando hash+expiración+revocación.
--
-- Dependencias:
--   public.set_updated_at()         — existe desde 20260503000000_question_bank_resources.sql
--   public.courses                   — existe desde 20260307000000_init.sql
--   public.monthly_plans             — existe desde 20260523000000_monthly_planning.sql
--   public.ai_operation_catalog      — existe desde 20260518000000_ai_credits_system.sql
--
-- NO aplicar en STAGING/producción sin ejecutar primero el plan de PROMPT 15.2+
-- ============================================================

-- ============================================================
-- 0. STORAGE BUCKET — test-prep-exports (privado)
-- ============================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'test-prep-exports',
  'test-prep-exports',
  false,
  20971520, -- 20 MB por archivo
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update set
  public             = false,
  file_size_limit    = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Storage policies: el usuario autenticado solo puede acceder a archivos
-- cuyo path comienza con su propio auth.uid().
-- Path esperado: {user_id}/{document_id}/{export_id}.{format}
-- La ruta pública /compartir/material/[token] usará service role server-side.

drop policy if exists "Users can read own test prep exports"   on storage.objects;
drop policy if exists "Users can upload own test prep exports" on storage.objects;
drop policy if exists "Users can update own test prep exports" on storage.objects;
drop policy if exists "Users can delete own test prep exports" on storage.objects;

create policy "Users can read own test prep exports"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'test-prep-exports'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can upload own test prep exports"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'test-prep-exports'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can update own test prep exports"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'test-prep-exports'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'test-prep-exports'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can delete own test prep exports"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'test-prep-exports'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================
-- 1. TABLA test_prep_documents
-- Documento maestro de preparación de prueba.
-- Soporta fuente manual y desde planificación mensual.
-- Blueprint JSON guarda la estructura propuesta por IA (editable).
-- ============================================================

create table if not exists public.test_prep_documents (
  id              uuid          not null default gen_random_uuid() primary key,
  user_id         uuid          not null references auth.users(id) on delete cascade,

  -- Metadatos del documento
  title           text          not null,
  subject         text          not null,
  level           text,
  course_id       uuid          references public.courses(id) on delete set null,

  -- Fuente del material
  -- 'manual': el profesor ingresó los contenidos directamente
  -- 'monthly_plan': se tomó desde semanas de una planificación mensual
  -- 'reinforcement': desde una sugerencia de reforzamiento (futuro)
  -- 'evaluation': desde resultados de evaluación (futuro)
  source_type       text  not null default 'manual'
    constraint test_prep_documents_source_type_check
      check (source_type in ('manual', 'monthly_plan', 'reinforcement', 'evaluation')),
  source_plan_id    uuid  references public.monthly_plans(id) on delete set null,
  source_week_ids   uuid[] not null default '{}',
  -- FKs sin constraint referencial (tablas no creadas aún en este módulo)
  source_reinforcement_id uuid,
  source_evaluation_id    uuid,

  -- Contenido editable (texto libre, sin formato fijo)
  contents_text     text,   -- Contenidos a evaluar
  objective_text    text,   -- Objetivo de la prueba/preparación
  skills_text       text,   -- Habilidades a reforzar
  instructions_text text,   -- Instrucciones para el estudiante
  study_tips_text   text,   -- Consejos de estudio (última sección del doc)

  -- Configuración de generación
  credit_mode     text  not null default 'standard'
    constraint test_prep_documents_credit_mode_check
      check (credit_mode in ('ahorro', 'standard', 'completo')),
  question_types  text[] not null default '{}',
  difficulty      text  not null default 'mixed'
    constraint test_prep_documents_difficulty_check
      check (difficulty in ('easy', 'mixed', 'hard')),
  include_answers boolean not null default true,
  total_questions int
    constraint test_prep_documents_total_questions_check
      check (total_questions is null or total_questions >= 0),
  total_points    int
    constraint test_prep_documents_total_points_check
      check (total_points is null or total_points >= 0),

  -- Blueprint JSON: estructura propuesta por IA, editada por el docente.
  -- Formato sugerido: { sections: [{ type, count, difficulty, topic }] }
  -- No hay tabla separada; esto permite edición in-place sin joins adicionales.
  blueprint_json  jsonb,

  -- Estado del documento
  -- draft           → recién creado, sin blueprint ni generación
  -- blueprint_ready → IA propuso blueprint, docente aún no confirma generación
  -- generated       → IA generó el documento completo
  -- reviewed        → docente revisó y aprobó el contenido
  -- published       → docente decidió compartir (share link activo)
  -- archived        → archivado, ya no activo
  status  text  not null default 'draft'
    constraint test_prep_documents_status_check
      check (status in ('draft', 'blueprint_ready', 'generated', 'reviewed', 'published', 'archived')),

  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Índices
create index if not exists idx_test_prep_docs_user_status
  on public.test_prep_documents (user_id, status);
create index if not exists idx_test_prep_docs_user_created
  on public.test_prep_documents (user_id, created_at desc);
create index if not exists idx_test_prep_docs_course
  on public.test_prep_documents (course_id);
create index if not exists idx_test_prep_docs_plan
  on public.test_prep_documents (source_plan_id);
create index if not exists idx_test_prep_docs_subject
  on public.test_prep_documents (user_id, subject);

-- RLS
alter table public.test_prep_documents enable row level security;

drop policy if exists "Users can manage own test prep documents" on public.test_prep_documents;
create policy "Users can manage own test prep documents"
  on public.test_prep_documents for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Trigger updated_at (reutiliza set_updated_at existente)
drop trigger if exists set_test_prep_documents_updated_at on public.test_prep_documents;
create trigger set_test_prep_documents_updated_at
  before update on public.test_prep_documents
  for each row execute function public.set_updated_at();

-- ============================================================
-- 2. TABLA test_prep_questions
-- Preguntas individuales del documento.
-- Incluye respuesta correcta, explicación y cálculo paso a paso.
-- La desnormalización (user_id) facilita RLS sin joins.
-- ============================================================

create table if not exists public.test_prep_questions (
  id           uuid not null default gen_random_uuid() primary key,
  document_id  uuid not null references public.test_prep_documents(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,

  -- Posición en el documento
  order_index      int  not null default 0
    constraint test_prep_questions_order_index_check check (order_index >= 0),
  question_number  int  not null
    constraint test_prep_questions_number_check check (question_number > 0),
  section_label    text,  -- "Sección 1 — Alternativas"

  -- Contenido de la pregunta
  question_text   text not null,
  question_type   text not null
    constraint test_prep_questions_type_check
      check (question_type in (
        'alternatives',
        'true_false',
        'matching',
        'fill_blank',
        'short_answer',
        'long_answer',
        'problem_solving',
        'calculation',
        'reading_comprehension',
        'case_analysis',
        'mixed'
      )),
  -- Para 'alternatives': array de strings ["A. texto", "B. texto", ...]
  -- Para 'matching':     array de pares { "a": "col_a", "b": "col_b" }
  options          jsonb,
  correct_answer   text not null,
  explanation      text not null,       -- Por qué es correcta
  calculation_steps text,              -- Pasos numerados para calculation/problem_solving

  -- Clasificación pedagógica
  difficulty  text not null default 'medium'
    constraint test_prep_questions_difficulty_check
      check (difficulty in ('easy', 'medium', 'hard')),
  topic  text,   -- Subtema dentro del contenido evaluado
  skill  text,   -- Habilidad evaluada (comprensión, análisis, aplicación, etc.)
  points int  not null default 1
    constraint test_prep_questions_points_check check (points >= 0),

  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Índices
create index if not exists idx_test_prep_questions_document
  on public.test_prep_questions (document_id, order_index);
create index if not exists idx_test_prep_questions_user
  on public.test_prep_questions (user_id);
create index if not exists idx_test_prep_questions_type
  on public.test_prep_questions (document_id, question_type);

-- RLS
alter table public.test_prep_questions enable row level security;

drop policy if exists "Users can manage own test prep questions" on public.test_prep_questions;
create policy "Users can manage own test prep questions"
  on public.test_prep_questions for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Trigger updated_at
drop trigger if exists set_test_prep_questions_updated_at on public.test_prep_questions;
create trigger set_test_prep_questions_updated_at
  before update on public.test_prep_questions
  for each row execute function public.set_updated_at();

-- ============================================================
-- 3. TABLA test_prep_exports
-- Registro de archivos DOCX/PDF generados y subidos a Storage.
-- Un documento puede tener múltiples exports (re-generaciones).
-- La signed URL se genera server-side; aquí se guarda solo el path.
-- Regenerar el archivo desde contenido aprobado NO consume Créditos IA.
-- ============================================================

create table if not exists public.test_prep_exports (
  id           uuid not null default gen_random_uuid() primary key,
  document_id  uuid not null references public.test_prep_documents(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,

  -- Archivo en storage
  format          text not null
    constraint test_prep_exports_format_check
      check (format in ('docx', 'pdf')),
  storage_bucket  text not null default 'test-prep-exports',
  storage_path    text not null,    -- {user_id}/{document_id}/{export_id}.{format}
  file_size_bytes bigint
    constraint test_prep_exports_size_check
      check (file_size_bytes is null or file_size_bytes >= 0),

  -- Ciclo de vida del archivo
  created_at    timestamptz not null default now(),
  expires_at    timestamptz,        -- Según plan: Free=7d, Aula=90d, Avanza=12m, Potencia=24m
  downloaded_at timestamptz,        -- Última descarga registrada del docente
  deleted_at    timestamptz,        -- Cuando el archivo fue eliminado del storage

  -- Estado del archivo en storage
  -- generating → se está generando/subiendo
  -- ready      → disponible para descarga
  -- expired    → tiempo de vida del plan expirado; el archivo fue eliminado
  -- deleted    → eliminado manualmente o por archivado
  -- error      → fallo durante generación/subida
  status  text not null default 'ready'
    constraint test_prep_exports_status_check
      check (status in ('generating', 'ready', 'expired', 'deleted', 'error'))
);

-- Índices
create index if not exists idx_test_prep_exports_document
  on public.test_prep_exports (document_id);
create index if not exists idx_test_prep_exports_user
  on public.test_prep_exports (user_id);
create index if not exists idx_test_prep_exports_cleanup
  on public.test_prep_exports (status, expires_at)
  where status in ('ready', 'generating');
create unique index if not exists idx_test_prep_exports_storage_path
  on public.test_prep_exports (storage_path);

-- RLS
alter table public.test_prep_exports enable row level security;

drop policy if exists "Users can manage own test prep exports" on public.test_prep_exports;
create policy "Users can manage own test prep exports"
  on public.test_prep_exports for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Nota sobre acceso público futuro:
-- La ruta /compartir/material/[token] verificará el token_hash de share_links
-- y usará service role server-side para obtener la signed URL del storage.
-- No se crea policy pública aquí. El service role tiene acceso implícito.

-- ============================================================
-- 4. TABLA test_prep_share_links
-- Links compartibles para alumnos.
-- El token raw viaja en la URL. Solo se almacena el hash SHA-256.
-- El alumno no necesita cuenta. Solo descarga.
-- No se expone: user_id, course_id, storage_path ni datos del curso.
-- ============================================================

create table if not exists public.test_prep_share_links (
  id           uuid not null default gen_random_uuid() primary key,
  document_id  uuid not null references public.test_prep_documents(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  -- export_id puede ser null si el link se creó antes de generar el archivo
  export_id    uuid references public.test_prep_exports(id) on delete set null,

  -- Seguridad del token
  -- token_hash: SHA-256 del token raw (32 chars, nanoid o uuid)
  -- El token raw NUNCA se almacena en DB
  -- Verificación: hash(token_en_url) === token_hash_en_db
  token_hash  text not null unique,

  -- Configuración del link
  label            text,                      -- Nombre del link (ej: "Grupo 3B")
  allowed_formats  text[] not null default '{pdf}',

  -- Control de acceso
  expires_at       timestamptz,               -- null = sin límite temporal
  revoked_at       timestamptz,               -- null = activo
  max_downloads    int
    constraint test_prep_share_links_max_downloads_check
      check (max_downloads is null or max_downloads >= 0),
  download_count   int not null default 0
    constraint test_prep_share_links_download_count_check
      check (download_count >= 0),

  -- Timestamps
  created_at       timestamptz not null default now(),
  last_accessed_at timestamptz
);

-- Índices
create unique index if not exists idx_test_prep_share_links_token
  on public.test_prep_share_links (token_hash);
create index if not exists idx_test_prep_share_links_document
  on public.test_prep_share_links (document_id);
create index if not exists idx_test_prep_share_links_user
  on public.test_prep_share_links (user_id);
create index if not exists idx_test_prep_share_links_expiry
  on public.test_prep_share_links (expires_at)
  where expires_at is not null;
create index if not exists idx_test_prep_share_links_active
  on public.test_prep_share_links (document_id, revoked_at)
  where revoked_at is null;

-- RLS: el docente gestiona sus links.
-- El acceso público (validación del token) ocurre via service role en server action/route.
-- No se crea policy pública para evitar exposición de token_hash o datos del documento.
alter table public.test_prep_share_links enable row level security;

drop policy if exists "Users can manage own test prep share links" on public.test_prep_share_links;
create policy "Users can manage own test prep share links"
  on public.test_prep_share_links for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ============================================================
-- 5. CATÁLOGO ai_operation_catalog — Operaciones Preparación de pruebas
--
-- Reglas:
--   has_ahorro_mode = true, has_completo_mode = true para todas.
--   credits_min = credits_ahorro_estimate (modo más barato).
--   credits_max = credits_completo_estimate (modo más costoso).
--   credits_estimate = valor estándar.
--   requires_confirmation = true (todas las operaciones de IA confirman antes).
--   model_tier = 'standard' para todas excepto generate_document = 'premium'.
--   active = true.
--   on conflict: actualiza todo excepto created_at.
--
-- Acciones que NO consumen créditos (documentado, no implementado aquí):
--   guardar, editar manualmente, ver preview, aprobar, exportar DOCX/PDF
--   desde contenido aprobado, regenerar archivo, descargar, compartir link,
--   revocar link, ver estadísticas, archivar.
-- ============================================================

insert into public.ai_operation_catalog (
  operation_type,
  display_name,
  module,
  credits_min,
  credits_max,
  credits_estimate,
  requires_confirmation,
  has_ahorro_mode,
  credits_ahorro_estimate,
  has_completo_mode,
  credits_completo_estimate,
  model_tier,
  metadata
) values
  -- Paso 1: IA sugiere la estructura (blueprint) antes de generar el documento completo.
  -- Es barato para que el docente pueda revisar la distribución antes de gastar más.
  (
    'test_prep_suggest_blueprint',
    'Sugerir estructura de preparación',
    'Preparación de pruebas',
    60, 180, 100,
    true,
    true,  60,
    true,  180,
    'standard',
    '{"module":"test_prep","step":"suggest_blueprint"}'::jsonb
  ),
  -- Paso 2: IA genera el documento completo con preguntas, respuestas y explicaciones.
  -- Es la operación más costosa del módulo (premium por el volumen de texto generado).
  (
    'test_prep_generate_document',
    'Generar documento de preparación',
    'Preparación de pruebas',
    280, 950, 520,
    true,
    true,  280,
    true,  950,
    'premium',
    '{"module":"test_prep","step":"generate_document"}'::jsonb
  ),
  -- Ajustar el documento completo (ej: cambiar tono, agregar contexto, mejorar instrucciones).
  (
    'test_prep_adjust_document',
    'Ajustar documento de preparación',
    'Preparación de pruebas',
    100, 350, 200,
    true,
    true,  100,
    true,  350,
    'standard',
    '{"module":"test_prep","step":"adjust_document"}'::jsonb
  ),
  -- Regenerar una sección específica (ej: solo las alternativas, solo el desarrollo).
  (
    'test_prep_regenerate_section',
    'Regenerar sección de preparación',
    'Preparación de pruebas',
    120, 420, 240,
    true,
    true,  120,
    true,  420,
    'standard',
    '{"module":"test_prep","step":"regenerate_section"}'::jsonb
  ),
  -- Reconstruir la pauta de respuestas desde las preguntas existentes.
  -- Útil si el docente editó preguntas manualmente y quiere que la IA
  -- regenere explicaciones coherentes.
  (
    'test_prep_answer_key_rebuild',
    'Reconstruir pauta de respuestas',
    'Preparación de pruebas',
    100, 320, 180,
    true,
    true,  100,
    true,  320,
    'standard',
    '{"module":"test_prep","step":"answer_key_rebuild"}'::jsonb
  ),
  -- Generar una variante del documento (mismos contenidos, preguntas distintas).
  -- Útil para evitar que los alumnos copien entre sí.
  (
    'test_prep_generate_variant',
    'Generar variante del documento',
    'Preparación de pruebas',
    160, 520, 300,
    true,
    true,  160,
    true,  520,
    'standard',
    '{"module":"test_prep","step":"generate_variant"}'::jsonb
  )

on conflict (operation_type) do update set
  display_name              = excluded.display_name,
  module                    = excluded.module,
  credits_min               = excluded.credits_min,
  credits_max               = excluded.credits_max,
  credits_estimate          = excluded.credits_estimate,
  requires_confirmation     = excluded.requires_confirmation,
  has_ahorro_mode           = excluded.has_ahorro_mode,
  credits_ahorro_estimate   = excluded.credits_ahorro_estimate,
  has_completo_mode         = excluded.has_completo_mode,
  credits_completo_estimate = excluded.credits_completo_estimate,
  model_tier                = excluded.model_tier,
  active                    = true,
  metadata                  = excluded.metadata,
  updated_at                = now();

-- ============================================================
-- FIN MIGRACIÓN 20260524000000_test_prep_module.sql
-- ============================================================
--
-- Notas de seguridad para server actions (PROMPT 15.2+):
--
-- 1. Validar ownership en server actions:
--    - course_id: verificar que courses.user_id = auth.uid()
--    - source_plan_id: verificar que monthly_plans.user_id = auth.uid()
--    - source_week_ids: verificar que cada week pertenece al plan y al usuario
--    Las FK a estas tablas no garantizan ownership — la verificación debe
--    ser explícita en cada server action.
--
-- 2. Patrón de export/share:
--    - El token raw se genera con nanoid(32) en la server action.
--    - Se hashea con SHA-256 antes de guardarlo en token_hash.
--    - La verificación en /compartir/material/[token] usa service role
--      para buscar el token_hash y verificar expiración y revocación.
--    - Se retorna solo los campos necesarios para la UI pública:
--      título, asignatura, nivel, instrucciones. Nunca: user_id, course_id,
--      storage_path, datos de estudiantes.
--
-- 3. Export path en Storage:
--    {auth.uid()}/{document_id}/{export_id}.{format}
--    Esto garantiza que la storage policy (foldername[1] = auth.uid()::text)
--    funcione correctamente.
--
-- ============================================================
