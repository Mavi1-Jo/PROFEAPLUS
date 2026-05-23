-- ============================================================
-- PROMPT 14.1 — Planificación mensual: modelo de datos
-- Tablas, RLS, índices y catálogo de operaciones IA
--
-- Crea:
--   public.monthly_plans
--   public.monthly_plan_documents
--   public.monthly_plan_weeks
--   public.monthly_plan_materials
--
-- Agrega 7 entradas en ai_operation_catalog (prefijo monthly_planning_*)
--
-- Prerrequisito:
--   public.set_updated_at() ya existe (migración 20260503000000)
--   public.courses ya existe (migración 20260307000000)
--   public.ai_operation_catalog ya existe (migración 20260518000000)
--
-- NO ejecutar remotamente sin QA previo en staging.
-- ============================================================

-- ============================================================
-- 1. TABLA monthly_plans
-- Representa una planificación mensual creada por el docente.
-- ============================================================

create table if not exists public.monthly_plans (
  id                uuid        primary key default gen_random_uuid(),
  user_id           uuid        not null references auth.users(id) on delete cascade,
  course_id         uuid        references public.courses(id) on delete set null,
  subject           text        not null,
  level             text,
  country           text        not null default 'CL',
  month_year        text        not null
    check (month_year ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  weeks_count       smallint    not null default 4
    check (weeks_count between 1 and 5),
  hours_per_week    smallint
    check (hours_per_week is null or hours_per_week between 1 and 20),
  general_objective text,
  teaching_style    text,
  inclusive_focus   boolean     not null default false,
  credit_mode       text        not null default 'standard'
    check (credit_mode in ('ahorro', 'standard', 'completo')),
  status            text        not null default 'draft'
    check (status in ('draft', 'map_proposed', 'in_progress', 'completed', 'archived')),
  expires_at        timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- RLS
alter table public.monthly_plans enable row level security;

drop policy if exists "Users can manage own monthly plans" on public.monthly_plans;
create policy "Users can manage own monthly plans"
  on public.monthly_plans for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Trigger updated_at (reutiliza public.set_updated_at existente)
drop trigger if exists set_monthly_plans_updated_at on public.monthly_plans;
create trigger set_monthly_plans_updated_at
  before update on public.monthly_plans
  for each row execute function public.set_updated_at();

-- ============================================================
-- 2. TABLA monthly_plan_documents
-- Documento curricular/institucional asociado a la planificación.
-- MVP: el docente pega texto. file_url es para fase futura (upload).
-- ============================================================

create table if not exists public.monthly_plan_documents (
  id            uuid        primary key default gen_random_uuid(),
  plan_id       uuid        not null references public.monthly_plans(id) on delete cascade,
  user_id       uuid        not null references auth.users(id) on delete cascade,
  document_name text        not null,
  document_type text
    check (document_type is null or document_type in (
      'oa_curriculum', 'temario', 'pauta_utp',
      'planificacion', 'programa', 'otro'
    )),
  content_text  text,
  file_url      text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- RLS
alter table public.monthly_plan_documents enable row level security;

drop policy if exists "Users can manage own monthly plan documents" on public.monthly_plan_documents;
create policy "Users can manage own monthly plan documents"
  on public.monthly_plan_documents for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Trigger updated_at
drop trigger if exists set_monthly_plan_documents_updated_at on public.monthly_plan_documents;
create trigger set_monthly_plan_documents_updated_at
  before update on public.monthly_plan_documents
  for each row execute function public.set_updated_at();

-- ============================================================
-- 3. TABLA monthly_plan_weeks
-- Cada semana del mes (1-5). Contiene el mapa propuesto por la IA
-- y el estado de aprobación/generación por parte del docente.
-- ============================================================

create table if not exists public.monthly_plan_weeks (
  id                   uuid        primary key default gen_random_uuid(),
  plan_id              uuid        not null references public.monthly_plans(id) on delete cascade,
  user_id              uuid        not null references auth.users(id) on delete cascade,
  week_number          smallint    not null
    check (week_number between 1 and 5),
  week_label           text,
  status               text        not null default 'proposed'
    check (status in (
      'proposed', 'approved', 'generating',
      'generated', 'in_use', 'completed', 'archived'
    )),
  proposed_objectives  text,
  proposed_content     text,
  proposed_activities  text,
  teacher_notes        text,
  approved_at          timestamptz,
  generated_at         timestamptz,
  expires_at           timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (plan_id, week_number)
);

-- RLS
alter table public.monthly_plan_weeks enable row level security;

drop policy if exists "Users can manage own monthly plan weeks" on public.monthly_plan_weeks;
create policy "Users can manage own monthly plan weeks"
  on public.monthly_plan_weeks for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Trigger updated_at
drop trigger if exists set_monthly_plan_weeks_updated_at on public.monthly_plan_weeks;
create trigger set_monthly_plan_weeks_updated_at
  before update on public.monthly_plan_weeks
  for each row execute function public.set_updated_at();

-- ============================================================
-- 4. TABLA monthly_plan_materials
-- Materiales generados por la IA para cada semana.
-- adjustment_used: 1 ajuste menor gratuito por semana (política).
-- ============================================================

create table if not exists public.monthly_plan_materials (
  id              uuid        primary key default gen_random_uuid(),
  week_id         uuid        not null references public.monthly_plan_weeks(id) on delete cascade,
  plan_id         uuid        not null references public.monthly_plans(id) on delete cascade,
  user_id         uuid        not null references auth.users(id) on delete cascade,
  material_type   text        not null
    check (material_type in (
      'week_plan', 'objectives', 'activities',
      'printable_resource', 'presentation', 'guide',
      'test', 'answer_key', 'rubric', 'reinforcement',
      'teacher_checklist', 'parent_message',
      'differentiated', 'visual_brief', 'other'
    )),
  title           text,
  content_text    text,
  status          text        not null default 'draft'
    check (status in ('draft', 'approved', 'archived')),
  adjustment_used boolean     not null default false,
  expires_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- RLS
alter table public.monthly_plan_materials enable row level security;

drop policy if exists "Users can manage own monthly plan materials" on public.monthly_plan_materials;
create policy "Users can manage own monthly plan materials"
  on public.monthly_plan_materials for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Trigger updated_at
drop trigger if exists set_monthly_plan_materials_updated_at on public.monthly_plan_materials;
create trigger set_monthly_plan_materials_updated_at
  before update on public.monthly_plan_materials
  for each row execute function public.set_updated_at();

-- ============================================================
-- 5. ÍNDICES
-- ============================================================

-- monthly_plans
create index if not exists idx_monthly_plans_user_created
  on public.monthly_plans (user_id, created_at desc);

create index if not exists idx_monthly_plans_user_month
  on public.monthly_plans (user_id, month_year);

create index if not exists idx_monthly_plans_user_status
  on public.monthly_plans (user_id, status);

-- monthly_plan_documents
create index if not exists idx_monthly_plan_documents_plan
  on public.monthly_plan_documents (plan_id);

create index if not exists idx_monthly_plan_documents_user
  on public.monthly_plan_documents (user_id, created_at desc);

-- monthly_plan_weeks
create index if not exists idx_monthly_plan_weeks_plan_week
  on public.monthly_plan_weeks (plan_id, week_number);

create index if not exists idx_monthly_plan_weeks_user_status
  on public.monthly_plan_weeks (user_id, status);

-- monthly_plan_materials
create index if not exists idx_monthly_plan_materials_week_type
  on public.monthly_plan_materials (week_id, material_type);

create index if not exists idx_monthly_plan_materials_plan
  on public.monthly_plan_materials (plan_id);

create index if not exists idx_monthly_plan_materials_user_created
  on public.monthly_plan_materials (user_id, created_at desc);

create index if not exists idx_monthly_plan_materials_user_expires
  on public.monthly_plan_materials (user_id, expires_at);

-- ============================================================
-- 6. CATÁLOGO ai_operation_catalog — Operaciones Planificación mensual
--
-- Reglas:
--   - Imágenes: has_ahorro_mode = false, credits_ahorro_estimate = null
--   - Resto:    has_ahorro_mode = true,  has_completo_mode = true
--   - Todas:    active = true (default y on conflict)
--   - No se modifican entradas existentes (generate_weekly_plan, etc.)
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
  -- Analizar documento y proponer mapa (operación barata, primer paso)
  (
    'monthly_planning_analyze_document',
    'Analizar documento y proponer mapa mensual',
    'Planificación',
    150, 450, 250,
    true,
    true,  150,
    true,  450,
    'standard',
    '{"module":"monthly_planning","step":"analyze"}'::jsonb
  ),
  -- Planificación de una semana (sin materiales completos)
  (
    'monthly_planning_generate_week_plan',
    'Generar planificación semanal',
    'Planificación',
    450, 1600, 900,
    true,
    true,  450,
    true,  1600,
    'premium',
    '{"module":"monthly_planning","step":"week_plan"}'::jsonb
  ),
  -- Materiales completos de una semana
  (
    'monthly_planning_generate_week_materials',
    'Generar materiales de una semana',
    'Planificación',
    900, 2800, 1600,
    true,
    true,  900,
    true,  2800,
    'premium',
    '{"module":"monthly_planning","step":"week_materials"}'::jsonb
  ),
  -- Bundle mensual 4 semanas (más económico que 4 × semana individual)
  (
    'monthly_planning_generate_month_4w',
    'Generar mes completo de 4 semanas',
    'Planificación',
    3200, 10500, 5800,
    true,
    true,  3200,
    true,  10500,
    'premium',
    '{"module":"monthly_planning","step":"month_4w"}'::jsonb
  ),
  -- Bundle mensual 5 semanas
  (
    'monthly_planning_generate_month_5w',
    'Generar mes completo de 5 semanas',
    'Planificación',
    4000, 12500, 7200,
    true,
    true,  4000,
    true,  12500,
    'premium',
    '{"module":"monthly_planning","step":"month_5w"}'::jsonb
  ),
  -- Pack visual semanal (opcional, sin modo ahorro)
  (
    'monthly_planning_image_pack_week',
    'Pack visual semanal con imágenes IA',
    'Planificación',
    900, 2000, 900,
    true,
    false, null,
    true,  2000,
    'image',
    '{"module":"monthly_planning","step":"image_pack_week","optional":true}'::jsonb
  ),
  -- Pack visual mensual (opcional, sin modo ahorro)
  (
    'monthly_planning_image_pack_month',
    'Pack visual mensual con imágenes IA',
    'Planificación',
    3500, 6500, 3500,
    true,
    false, null,
    true,  6500,
    'image',
    '{"module":"monthly_planning","step":"image_pack_month","optional":true}'::jsonb
  ),
  -- Ajuste de material generado (operación barata, individual)
  (
    'monthly_planning_adjust_material',
    'Ajustar material generado',
    'Planificación',
    150, 600, 300,
    true,
    true,  150,
    true,  600,
    'standard',
    '{"module":"monthly_planning","step":"adjust_material"}'::jsonb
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
