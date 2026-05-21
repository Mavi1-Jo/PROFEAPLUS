-- ============================================================
-- GRUPO 5 — ADMIN, NAV Y CRÉDITOS IA
-- Proyecto STAGING: giasausvuiyuygmiriyn
-- PRODUCCIÓN PROHIBIDA: pajhtlpltxbaobkuxajm
-- Migraciones: 22–27 de 27
-- Prerequisito: Grupos 1, 2, 3 Y 4 aplicados exitosamente
-- Prerequisito crítico: public.set_updated_at() debe existir (definida en Grupo 4)
-- ============================================================

-- MIGRATION: 20260509000000_drop_empty_legacy_tables.sql
-- Todas las tablas fueron verificadas con 0 filas en remoto.
-- No se usa CASCADE en DROP TABLE para evitar efectos colaterales no controlados.
-- La FK evaluations.rubric_id → rubrics(id) se elimina explícitamente antes del DROP.

-- 1. Eliminar style_samples (FK a style_profiles, no al revés)
drop table if exists public.style_samples;

-- 2. Eliminar assessments (FK a rubrics, cursos, estudiantes)
drop table if exists public.assessments;

-- 3. Eliminar documents (FK a cursos, estudiantes)
drop table if exists public.documents;

-- 4. Eliminar FK de evaluations → rubrics antes de poder eliminar rubrics
alter table public.evaluations drop constraint if exists evaluations_rubric_id_fkey;

-- 5. Eliminar rubrics (ya no tiene FKs entrantes desde tablas activas)
drop table if exists public.rubrics;

-- ============================================================
-- MIGRATION: 20260509100000_quality_checks_expires_at.sql
-- ============================================================

alter table public.quality_checks
  add column if not exists expires_at timestamptz;

create index if not exists idx_quality_checks_expires_at
  on public.quality_checks(user_id, expires_at)
  where expires_at is not null;

create index if not exists idx_quality_checks_status_created_at
  on public.quality_checks(user_id, status, created_at);

-- ============================================================
-- MIGRATION: 20260509110000_monthly_usage_summaries.sql
-- ============================================================

create table if not exists public.monthly_usage_summaries (
  id                  uuid        primary key default gen_random_uuid(),
  user_id             uuid        not null references auth.users(id) on delete cascade,
  month_start         date        not null,
  event_type          text        not null,
  event_count         integer     not null default 0 check (event_count >= 0),
  total_units         integer     not null default 0 check (total_units >= 0),
  first_event_at      timestamptz,
  last_event_at       timestamptz,
  source_event_count  integer     not null default 0 check (source_event_count >= 0),
  aggregation_version integer     not null default 1,
  metadata            jsonb       not null default '{}'::jsonb,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  constraint monthly_usage_summaries_month_start_check
    check (month_start = date_trunc('month', month_start)::date),

  constraint monthly_usage_summaries_unique
    unique (user_id, month_start, event_type)
);

alter table public.monthly_usage_summaries enable row level security;

drop policy if exists "Users can read own monthly usage summaries"
  on public.monthly_usage_summaries;

create policy "Users can read own monthly usage summaries"
  on public.monthly_usage_summaries
  for select
  to authenticated
  using (auth.uid() = user_id);

create index if not exists idx_monthly_usage_summaries_user_month
  on public.monthly_usage_summaries(user_id, month_start desc);

create index if not exists idx_monthly_usage_summaries_month_event
  on public.monthly_usage_summaries(month_start desc, event_type);

create index if not exists idx_monthly_usage_summaries_updated_at
  on public.monthly_usage_summaries(updated_at desc);

create trigger set_monthly_usage_summaries_updated_at
  before update on public.monthly_usage_summaries
  for each row execute function public.set_updated_at();

create or replace function public.preview_monthly_usage_aggregation(
  p_before_month date default date_trunc('month', now())::date
)
returns table (
  month_start      date,
  event_type       text,
  user_count       bigint,
  event_count      bigint,
  total_units      bigint,
  first_event_at   timestamptz,
  last_event_at    timestamptz
)
language sql
stable
set search_path = public
as $$
  select
    date_trunc('month', ue.created_at)::date  as month_start,
    ue.event_type,
    count(distinct ue.user_id)::bigint         as user_count,
    count(*)::bigint                           as event_count,
    coalesce(sum(ue.units), 0)::bigint         as total_units,
    min(ue.created_at)                         as first_event_at,
    max(ue.created_at)                         as last_event_at
  from public.usage_events ue
  where ue.created_at < p_before_month
  group by 1, 2
  order by 1 desc, 2 asc;
$$;

create or replace function public.aggregate_monthly_usage_summaries(
  p_before_month date default date_trunc('month', now())::date
)
returns table (
  affected_rows bigint
)
language plpgsql
volatile
set search_path = public
as $$
declare
  v_count bigint;
begin
  insert into public.monthly_usage_summaries (
    user_id,
    month_start,
    event_type,
    event_count,
    total_units,
    first_event_at,
    last_event_at,
    source_event_count,
    aggregation_version,
    metadata,
    updated_at
  )
  select
    ue.user_id,
    date_trunc('month', ue.created_at)::date          as month_start,
    ue.event_type,
    count(*)::integer                                  as event_count,
    coalesce(sum(ue.units), 0)::integer                as total_units,
    min(ue.created_at)                                 as first_event_at,
    max(ue.created_at)                                 as last_event_at,
    count(*)::integer                                  as source_event_count,
    1                                                  as aggregation_version,
    jsonb_build_object(
      'aggregatedBy',  'aggregate_monthly_usage_summaries',
      'beforeMonth',   p_before_month,
      'aggregatedAt',  now()
    )                                                  as metadata,
    now()                                              as updated_at
  from public.usage_events ue
  where ue.created_at < p_before_month
  group by ue.user_id, date_trunc('month', ue.created_at)::date, ue.event_type
  on conflict (user_id, month_start, event_type)
  do update set
    event_count         = excluded.event_count,
    total_units         = excluded.total_units,
    first_event_at      = excluded.first_event_at,
    last_event_at       = excluded.last_event_at,
    source_event_count  = excluded.source_event_count,
    aggregation_version = excluded.aggregation_version,
    metadata            = excluded.metadata,
    updated_at          = now();

  get diagnostics v_count = row_count;

  return query select v_count;
end;
$$;

revoke all on function public.preview_monthly_usage_aggregation(date)
  from public, anon, authenticated;

revoke all on function public.aggregate_monthly_usage_summaries(date)
  from public, anon, authenticated;

grant execute on function public.preview_monthly_usage_aggregation(date)
  to service_role;

grant execute on function public.aggregate_monthly_usage_summaries(date)
  to service_role;

-- ============================================================
-- MIGRATION: 20260510000000_add_mercadopago_subscription_tracking.sql
-- ============================================================

alter table public.subscriptions
  add column if not exists provider text not null default 'mercadopago',
  add column if not exists mp_preapproval_id text,
  add column if not exists mp_status text,
  add column if not exists mp_plan text,
  add column if not exists mp_payer_id text,
  add column if not exists mp_external_reference text,
  add column if not exists mp_last_event_at timestamptz,
  add column if not exists mp_metadata jsonb not null default '{}'::jsonb;

create unique index if not exists idx_subscriptions_mp_preapproval_id
  on public.subscriptions(mp_preapproval_id)
  where mp_preapproval_id is not null;

create index if not exists idx_subscriptions_user_provider
  on public.subscriptions(user_id, provider);

create index if not exists idx_subscriptions_mp_status
  on public.subscriptions(mp_status)
  where mp_status is not null;

-- ============================================================
-- MIGRATION: 20260518000000_ai_credits_system.sql
-- Sistema de Créditos IA — tablas, índices, RLS y seeds
-- ============================================================

-- TABLA: credit_wallets
create table if not exists public.credit_wallets (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null references auth.users(id) on delete cascade,
  plan_type              text not null default 'free',
  balance                integer not null default 0,
  monthly_grant          integer not null default 0,
  period_start           timestamptz,
  period_end             timestamptz,
  last_monthly_grant_at  timestamptz,
  metadata               jsonb not null default '{}'::jsonb,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),

  constraint credit_wallets_user_unique
    unique (user_id),
  constraint credit_wallets_balance_non_negative
    check (balance >= 0),
  constraint credit_wallets_monthly_grant_non_negative
    check (monthly_grant >= 0),
  constraint credit_wallets_plan_type_check check (
    plan_type in ('free', 'aula', 'avanza', 'potencia', 'admin', 'demo')
  )
);

create index if not exists idx_credit_wallets_user_id
  on public.credit_wallets(user_id);
create index if not exists idx_credit_wallets_plan_type
  on public.credit_wallets(plan_type);

drop trigger if exists set_credit_wallets_updated_at on public.credit_wallets;
create trigger set_credit_wallets_updated_at
  before update on public.credit_wallets
  for each row execute function public.set_updated_at();

-- TABLA: credit_lots
create table if not exists public.credit_lots (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  source_type      text not null,
  source_id        text,
  credits_granted  integer not null,
  credits_remaining integer not null,
  plan_type        text,
  period_start     timestamptz,
  period_end       timestamptz,
  expires_at       timestamptz,
  status           text not null default 'active',
  metadata         jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  constraint credit_lots_source_type_check check (
    source_type in ('monthly_plan', 'recharge', 'promo', 'manual_adjustment', 'refund')
  ),
  constraint credit_lots_status_check check (
    status in ('active', 'consumed', 'expired', 'cancelled')
  ),
  constraint credit_lots_credits_granted_positive
    check (credits_granted > 0),
  constraint credit_lots_credits_remaining_non_negative
    check (credits_remaining >= 0),
  constraint credit_lots_remaining_lte_granted
    check (credits_remaining <= credits_granted),
  constraint credit_lots_plan_type_check check (
    plan_type is null
    or plan_type in ('free', 'aula', 'avanza', 'potencia', 'admin', 'demo')
  )
);

create index if not exists idx_credit_lots_user_id
  on public.credit_lots(user_id);
create index if not exists idx_credit_lots_user_active_expiry
  on public.credit_lots(user_id, status, expires_at)
  where status = 'active';
create index if not exists idx_credit_lots_expires_at
  on public.credit_lots(expires_at)
  where status = 'active';
create index if not exists idx_credit_lots_source
  on public.credit_lots(source_type, source_id);

drop trigger if exists set_credit_lots_updated_at on public.credit_lots;
create trigger set_credit_lots_updated_at
  before update on public.credit_lots
  for each row execute function public.set_updated_at();

-- TABLA: credit_reservations
create table if not exists public.credit_reservations (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade,
  operation_type    text not null,
  estimated_credits integer not null,
  final_credits     integer,
  status            text not null default 'pending',
  mode              text not null default 'standard',
  idempotency_key   text,
  metadata          jsonb not null default '{}'::jsonb,
  expires_at        timestamptz not null default (now() + interval '15 minutes'),
  created_at        timestamptz not null default now(),
  resolved_at       timestamptz,

  constraint credit_reservations_estimated_positive
    check (estimated_credits > 0),
  constraint credit_reservations_final_non_negative
    check (final_credits is null or final_credits >= 0),
  constraint credit_reservations_status_check check (
    status in ('pending', 'committed', 'refunded', 'expired', 'cancelled')
  ),
  constraint credit_reservations_mode_check check (
    mode in ('ahorro', 'standard', 'completo', 'presentacion', 'presentacion_imagenes')
  )
);

create index if not exists idx_credit_reservations_user_id
  on public.credit_reservations(user_id);
create index if not exists idx_credit_reservations_status
  on public.credit_reservations(status);
create index if not exists idx_credit_reservations_expires_at
  on public.credit_reservations(expires_at)
  where status = 'pending';
create index if not exists idx_credit_reservations_operation_type
  on public.credit_reservations(operation_type);
create unique index if not exists idx_credit_reservations_idempotency_key
  on public.credit_reservations(idempotency_key)
  where idempotency_key is not null;

-- TABLA: credit_ledger
create table if not exists public.credit_ledger (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  lot_id           uuid references public.credit_lots(id) on delete set null,
  reservation_id   uuid,
  type             text not null,
  amount           integer not null,
  balance_after    integer,
  operation_type   text,
  plan_type        text,
  source           text,
  source_id        text,
  idempotency_key  text,
  expires_at       timestamptz,
  metadata         jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now(),

  constraint credit_ledger_type_check check (
    type in (
      'grant_monthly',
      'grant_recharge',
      'grant_promo',
      'reserve',
      'commit',
      'refund',
      'expire',
      'adjustment'
    )
  ),
  constraint credit_ledger_plan_type_check check (
    plan_type is null
    or plan_type in ('free', 'aula', 'avanza', 'potencia', 'admin', 'demo')
  )
);

create index if not exists idx_credit_ledger_user_id
  on public.credit_ledger(user_id);
create index if not exists idx_credit_ledger_user_created_at
  on public.credit_ledger(user_id, created_at desc);
create index if not exists idx_credit_ledger_lot_id
  on public.credit_ledger(lot_id);
create index if not exists idx_credit_ledger_reservation_id
  on public.credit_ledger(reservation_id);
create index if not exists idx_credit_ledger_operation_type
  on public.credit_ledger(operation_type);
create index if not exists idx_credit_ledger_type
  on public.credit_ledger(type);
create unique index if not exists idx_credit_ledger_idempotency_key
  on public.credit_ledger(idempotency_key)
  where idempotency_key is not null;

-- FK desde credit_ledger.reservation_id a credit_reservations(id)
do $$
begin
  if not exists (
    select 1
    from information_schema.table_constraints
    where constraint_schema = 'public'
      and constraint_name = 'credit_ledger_reservation_id_fkey'
  ) then
    alter table public.credit_ledger
      add constraint credit_ledger_reservation_id_fkey
      foreign key (reservation_id)
      references public.credit_reservations(id)
      on delete set null;
  end if;
end $$;

-- TABLA: ai_operation_catalog
create table if not exists public.ai_operation_catalog (
  operation_type            text primary key,
  display_name              text not null,
  module                    text not null,
  credits_min               integer not null,
  credits_max               integer not null,
  credits_estimate          integer not null,
  requires_confirmation     boolean not null default false,
  has_ahorro_mode           boolean not null default false,
  credits_ahorro_estimate   integer,
  has_completo_mode         boolean not null default false,
  credits_completo_estimate integer,
  model_tier                text not null default 'standard',
  active                    boolean not null default true,
  metadata                  jsonb not null default '{}'::jsonb,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),

  constraint ai_operation_catalog_credits_valid check (
    credits_min >= 0
    and credits_max >= credits_min
    and credits_estimate >= credits_min
    and credits_estimate <= credits_max
  ),
  constraint ai_operation_catalog_model_tier_check check (
    model_tier in ('cheap', 'standard', 'premium', 'image', 'hybrid')
  )
);

create index if not exists idx_ai_operation_catalog_module
  on public.ai_operation_catalog(module);
create index if not exists idx_ai_operation_catalog_active
  on public.ai_operation_catalog(active);

drop trigger if exists set_ai_operation_catalog_updated_at on public.ai_operation_catalog;
create trigger set_ai_operation_catalog_updated_at
  before update on public.ai_operation_catalog
  for each row execute function public.set_updated_at();

-- TABLA: credit_recharge_products
create table if not exists public.credit_recharge_products (
  id                  uuid primary key default gen_random_uuid(),
  code                text not null unique,
  display_name        text not null,
  credits             integer not null,
  price_clp           integer not null,
  expires_after_days  integer not null default 90,
  active              boolean not null default true,
  metadata            jsonb not null default '{}'::jsonb,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  constraint credit_recharge_products_credits_positive
    check (credits > 0),
  constraint credit_recharge_products_price_positive
    check (price_clp > 0),
  constraint credit_recharge_products_expiry_positive
    check (expires_after_days > 0)
);

create index if not exists idx_credit_recharge_products_active
  on public.credit_recharge_products(active);

drop trigger if exists set_credit_recharge_products_updated_at on public.credit_recharge_products;
create trigger set_credit_recharge_products_updated_at
  before update on public.credit_recharge_products
  for each row execute function public.set_updated_at();

-- TABLA: credit_recharge_purchases
create table if not exists public.credit_recharge_purchases (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  product_id       uuid references public.credit_recharge_products(id) on delete set null,
  credits_granted  integer not null,
  price_paid_clp   integer not null,
  payment_provider text not null default 'mercadopago',
  payment_id       text,
  status           text not null default 'pending',
  lot_id           uuid references public.credit_lots(id) on delete set null,
  metadata         jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now(),
  approved_at      timestamptz,

  constraint credit_recharge_purchases_credits_positive
    check (credits_granted > 0),
  constraint credit_recharge_purchases_price_positive
    check (price_paid_clp > 0),
  constraint credit_recharge_purchases_status_check check (
    status in ('pending', 'approved', 'rejected', 'cancelled', 'refunded')
  )
);

create index if not exists idx_credit_recharge_purchases_user_id
  on public.credit_recharge_purchases(user_id);
create index if not exists idx_credit_recharge_purchases_product_id
  on public.credit_recharge_purchases(product_id);
create index if not exists idx_credit_recharge_purchases_status
  on public.credit_recharge_purchases(status);
create unique index if not exists idx_credit_recharge_purchases_payment_id
  on public.credit_recharge_purchases(payment_id)
  where payment_id is not null;

-- TABLA: monthly_credit_grants
create table if not exists public.monthly_credit_grants (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  plan_type      text not null,
  credits_granted integer not null,
  period_year    integer not null,
  period_month   integer not null,
  period_start   timestamptz not null,
  period_end     timestamptz not null,
  lot_id         uuid references public.credit_lots(id) on delete set null,
  source         text not null default 'plan_renewal',
  metadata       jsonb not null default '{}'::jsonb,
  granted_at     timestamptz not null default now(),

  constraint monthly_credit_grants_plan_type_check check (
    plan_type in ('free', 'aula', 'avanza', 'potencia', 'admin', 'demo')
  ),
  constraint monthly_credit_grants_credits_non_negative
    check (credits_granted >= 0),
  constraint monthly_credit_grants_month_check
    check (period_month between 1 and 12),
  constraint monthly_credit_grants_year_check
    check (period_year >= 2026),
  constraint monthly_credit_grants_source_check check (
    source in ('plan_renewal', 'plan_activation', 'manual', 'correction', 'promo')
  )
);

create unique index if not exists idx_monthly_credit_grants_user_period
  on public.monthly_credit_grants(user_id, period_year, period_month);
create index if not exists idx_monthly_credit_grants_user_id
  on public.monthly_credit_grants(user_id);
create index if not exists idx_monthly_credit_grants_lot_id
  on public.monthly_credit_grants(lot_id);

-- RLS para todas las tablas de créditos
alter table public.credit_wallets         enable row level security;
alter table public.credit_lots            enable row level security;
alter table public.credit_ledger          enable row level security;
alter table public.credit_reservations    enable row level security;
alter table public.ai_operation_catalog   enable row level security;
alter table public.credit_recharge_products   enable row level security;
alter table public.credit_recharge_purchases  enable row level security;
alter table public.monthly_credit_grants  enable row level security;

drop policy if exists "Users can read own credit wallet" on public.credit_wallets;
create policy "Users can read own credit wallet"
  on public.credit_wallets
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can read own credit lots" on public.credit_lots;
create policy "Users can read own credit lots"
  on public.credit_lots
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can read own credit ledger" on public.credit_ledger;
create policy "Users can read own credit ledger"
  on public.credit_ledger
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can read own credit reservations" on public.credit_reservations;
create policy "Users can read own credit reservations"
  on public.credit_reservations
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Authenticated users can read active AI operations" on public.ai_operation_catalog;
create policy "Authenticated users can read active AI operations"
  on public.ai_operation_catalog
  for select
  to authenticated
  using (active = true);

drop policy if exists "Authenticated users can read active recharge products" on public.credit_recharge_products;
create policy "Authenticated users can read active recharge products"
  on public.credit_recharge_products
  for select
  to authenticated
  using (active = true);

drop policy if exists "Users can read own recharge purchases" on public.credit_recharge_purchases;
create policy "Users can read own recharge purchases"
  on public.credit_recharge_purchases
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can read own monthly credit grants" on public.monthly_credit_grants;
create policy "Users can read own monthly credit grants"
  on public.monthly_credit_grants
  for select
  to authenticated
  using (auth.uid() = user_id);

-- SEED: ai_operation_catalog (21 operaciones)
insert into public.ai_operation_catalog (
  operation_type, display_name, module,
  credits_min, credits_max, credits_estimate,
  requires_confirmation, has_ahorro_mode, credits_ahorro_estimate,
  has_completo_mode, credits_completo_estimate, model_tier, metadata
) values
  ('generate_message_short',  'Mensaje a apoderado',    'Comunicaciones', 5,  12,  8,  false, false, null, false, null, 'cheap',    '{"current_event":"generate_message"}'::jsonb),
  ('generate_message_task',   'Mensaje desde tarea',    'Comunicaciones', 5,  12,  8,  false, false, null, false, null, 'cheap',    '{"current_event":"generate_message"}'::jsonb),
  ('generate_message_alert',  'Mensaje desde alerta',   'Comunicaciones', 5,  12,  8,  false, false, null, false, null, 'cheap',    '{"current_event":"generate_message"}'::jsonb),
  ('run_quality_check',                    'Revisión pedagógica',           'Comunicaciones', 8,   18,  12,  false, false, null, false, null, 'cheap',    '{"current_event":"run_quality_check"}'::jsonb),
  ('generate_grading',                     'Corrección con IA',             'Evaluaciones',   10,  25,  15,  false, false, null, false, null, 'standard', '{"current_event":"generate_grading"}'::jsonb),
  ('generate_memory',                      'Perfil de estudiante',          'Seguimiento',    8,   15,  10,  false, false, null, false, null, 'cheap',    '{"current_event":"generate_memory"}'::jsonb),
  ('generate_style',                       'Mi estilo de redacción',        'Configuración',  8,   15,  10,  false, false, null, false, null, 'cheap',    '{"current_event":"generate_style"}'::jsonb),
  ('generate_reinforcement_suggestion',    'Apoyo a estudiantes',           'Seguimiento',    30,  60,  40,  false, true,  20,   true,  80,   'standard', '{"current_event":"generate_reinforcement_suggestion"}'::jsonb),
  ('generate_weekly_summary',              'Resumen semanal',               'Seguimiento',    80,  180, 100, true,  true,  50,   true,  180,  'standard', '{"current_event":"generate_weekly_summary"}'::jsonb),
  ('generate_report_brief',  'Informe breve de estudiante',     'Comunicaciones', 30,  50,  40,  true, false, null, false, null, 'standard', '{"current_event":"generate_report"}'::jsonb),
  ('generate_report_full',   'Informe completo con evidencia',  'Comunicaciones', 70,  120, 90,  true, true,  40,   true,  120,  'standard', '{"current_event":"generate_report"}'::jsonb),
  ('generate_question_bank',               'Banco de preguntas',            'Evaluaciones', 80,  160, 120, true, true,  60,   true,  160,  'standard', '{"current_event":"generate_question_bank","unit":"10_questions"}'::jsonb),
  ('generate_teaching_resource_simple',    'Recurso pedagógico simple',     'Materiales',   80,  140, 100, true, false, null, false, null, 'standard', '{"current_event":"generate_teaching_resource"}'::jsonb),
  ('generate_teaching_resource_guide',     'Guía imprimible',               'Materiales',   120, 220, 170, true, true,  80,   true,  220,  'standard', '{"current_event":"generate_teaching_resource"}'::jsonb),
  ('generate_institutional_document',      'Documento escolar institucional','Materiales',  160, 350, 250, true, true,  120,  true,  350,  'premium',  '{"current_event":"generate_institutional_document"}'::jsonb),
  ('generate_lesson_plan',          'Planificación de una clase',              'Materiales', 40,   90,   65,   true, false, null, false, null,  'standard', '{"future":true}'::jsonb),
  ('generate_weekly_plan',          'Planificación semanal',                   'Materiales', 180,  350,  265,  true, true,  120,  true,  450,   'premium',  '{"future":true}'::jsonb),
  ('generate_monthly_map',          'Mapa mensual de clases',                  'Materiales', 350,  700,  525,  true, true,  180,  true,  800,   'premium',  '{"future":true}'::jsonb),
  ('generate_presentation_text',    'Presentación solo texto',                 'Materiales', 450,  800,  625,  true, true,  250,  true,  900,   'premium',  '{"future":true}'::jsonb),
  ('generate_presentation_images',  'Presentación con imágenes',               'Materiales', 1200, 2400, 1800, true, true,  700,  true,  2600,  'image',    '{"future":true}'::jsonb),
  ('generate_monthly_full_package', 'Mes completo con planificación y materiales','Materiales',3000,6000,4500, true, true, 1500,  true,  6500,  'hybrid',   '{"future":true}'::jsonb)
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

-- SEED: credit_recharge_products
insert into public.credit_recharge_products (
  code, display_name, credits, price_clp, expires_after_days, active, metadata
) values
  (
    'recharge_1000_90d',
    '+1.000 Créditos IA',
    1000,
    4990,
    90,
    true,
    '{"strategy":"emergency_small","cost_per_credit":4.99}'::jsonb
  ),
  (
    'recharge_3000_90d',
    '+3.000 Créditos IA',
    3000,
    11990,
    90,
    true,
    '{"strategy":"heavy_week","cost_per_credit":3.99}'::jsonb
  ),
  (
    'recharge_6000_90d',
    '+6.000 Créditos IA',
    6000,
    19990,
    90,
    true,
    '{"strategy":"high_one_time_usage","cost_per_credit":3.33}'::jsonb
  )
on conflict (code) do update set
  display_name       = excluded.display_name,
  credits            = excluded.credits,
  price_clp          = excluded.price_clp,
  expires_after_days = excluded.expires_after_days,
  active             = excluded.active,
  metadata           = excluded.metadata,
  updated_at         = now();

-- ============================================================
-- MIGRATION: 20260518001000_ai_credits_engine_functions.sql
-- Motor server-side Créditos IA — funciones RPC security definer
-- ============================================================

-- HELPER: profea_plan_monthly_credits
create or replace function public.profea_plan_monthly_credits(
  p_plan_type text
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_credits integer;
begin
  if p_plan_type = 'free'     then v_credits := 0;
  elsif p_plan_type = 'aula'     then v_credits := 2000;
  elsif p_plan_type = 'avanza'   then v_credits := 6000;
  elsif p_plan_type = 'potencia' then v_credits := 15000;
  elsif p_plan_type = 'admin'    then v_credits := 999999;
  elsif p_plan_type = 'demo'     then v_credits := 0;
  else
    raise exception 'INVALID_PLAN_TYPE: plan type % is not recognized', p_plan_type;
  end if;
  return v_credits;
end;
$$;

revoke all on function public.profea_plan_monthly_credits(text) from public, anon, authenticated;
grant execute on function public.profea_plan_monthly_credits(text) to service_role;

-- UTILITY: profea_ensure_credit_wallet
create or replace function public.profea_ensure_credit_wallet(
  p_user_id  uuid,
  p_plan_type text default 'free'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet_id uuid;
begin
  if p_user_id is null then
    raise exception 'INVALID_INPUT: user_id cannot be null';
  end if;

  insert into credit_wallets (user_id, plan_type, monthly_grant)
  values (p_user_id, p_plan_type, profea_plan_monthly_credits(p_plan_type))
  on conflict (user_id) do nothing;

  select id into v_wallet_id
  from credit_wallets
  where user_id = p_user_id;

  return v_wallet_id;
end;
$$;

revoke all on function public.profea_ensure_credit_wallet(uuid, text) from public, anon, authenticated;
grant execute on function public.profea_ensure_credit_wallet(uuid, text) to service_role;

-- OPERATION: profea_grant_monthly_credits
create or replace function public.profea_grant_monthly_credits(
  p_user_id        uuid,
  p_plan_type      text,
  p_period_start   timestamptz,
  p_period_end     timestamptz,
  p_source         text    default 'plan_renewal',
  p_idempotency_key text   default null,
  p_metadata       jsonb   default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_credits         integer;
  v_period_year     integer;
  v_period_month    integer;
  v_wallet_id       uuid;
  v_wallet_balance  integer;
  v_lot_id          uuid;
  v_grant_id        uuid;
  v_expired_credits integer := 0;
begin
  if p_user_id is null then
    raise exception 'INVALID_INPUT: user_id cannot be null';
  end if;
  if p_period_start is null or p_period_end is null then
    raise exception 'INVALID_INPUT: period_start and period_end are required';
  end if;

  v_credits      := profea_plan_monthly_credits(p_plan_type);
  v_period_year  := extract(year  from p_period_start)::integer;
  v_period_month := extract(month from p_period_start)::integer;

  perform profea_ensure_credit_wallet(p_user_id, p_plan_type);

  select id, balance into v_wallet_id, v_wallet_balance
  from credit_wallets
  where user_id = p_user_id
  for update;

  insert into monthly_credit_grants (
    user_id, plan_type, credits_granted,
    period_year, period_month, period_start, period_end,
    source, metadata
  )
  values (
    p_user_id, p_plan_type, v_credits,
    v_period_year, v_period_month, p_period_start, p_period_end,
    p_source, p_metadata
  )
  on conflict (user_id, period_year, period_month) do nothing
  returning id into v_grant_id;

  if v_grant_id is null then
    return jsonb_build_object(
      'ok',             true,
      'idempotent',     true,
      'credits_granted', 0,
      'balance_after',  v_wallet_balance,
      'lot_id',         null,
      'plan_type',      p_plan_type
    );
  end if;

  select coalesce(sum(credits_remaining), 0) into v_expired_credits
  from credit_lots
  where user_id = p_user_id
    and source_type = 'monthly_plan'
    and status = 'active'
    and (period_end is null or period_end < p_period_start);

  if v_expired_credits > 0 then
    update credit_lots
    set credits_remaining = 0,
        status = 'expired',
        updated_at = now()
    where user_id = p_user_id
      and source_type = 'monthly_plan'
      and status = 'active'
      and (period_end is null or period_end < p_period_start);

    insert into credit_ledger (
      user_id, type, amount, balance_after,
      plan_type, source, metadata
    ) values (
      p_user_id, 'expire', -v_expired_credits,
      v_wallet_balance - v_expired_credits,
      p_plan_type, 'period_rollover', p_metadata
    );

    update credit_wallets
    set balance    = greatest(0, balance - v_expired_credits),
        updated_at = now()
    where id = v_wallet_id;

    v_wallet_balance := greatest(0, v_wallet_balance - v_expired_credits);
  end if;

  if v_credits = 0 then
    update credit_wallets
    set plan_type             = p_plan_type,
        monthly_grant         = 0,
        period_start          = p_period_start,
        period_end            = p_period_end,
        last_monthly_grant_at = now(),
        updated_at            = now()
    where id = v_wallet_id;

    update monthly_credit_grants set lot_id = null where id = v_grant_id;

    return jsonb_build_object(
      'ok',             true,
      'idempotent',     false,
      'credits_granted', 0,
      'balance_after',  v_wallet_balance,
      'lot_id',         null,
      'plan_type',      p_plan_type
    );
  end if;

  insert into credit_lots (
    user_id, source_type, source_id,
    credits_granted, credits_remaining,
    plan_type, period_start, period_end, expires_at
  ) values (
    p_user_id, 'monthly_plan',
    'monthly:' || p_plan_type || ':' || v_period_year || ':' || v_period_month,
    v_credits, v_credits,
    p_plan_type, p_period_start, p_period_end, p_period_end
  )
  returning id into v_lot_id;

  insert into credit_ledger (
    user_id, lot_id, type, amount, balance_after,
    plan_type, source, source_id,
    idempotency_key, expires_at, metadata
  ) values (
    p_user_id, v_lot_id, 'grant_monthly',
    v_credits, v_wallet_balance + v_credits,
    p_plan_type, p_source,
    'monthly:' || v_period_year || ':' || v_period_month,
    coalesce(p_idempotency_key, 'monthly:' || p_user_id || ':' || v_period_year || ':' || v_period_month),
    p_period_end, p_metadata
  );

  update credit_wallets
  set balance               = balance + v_credits,
      plan_type             = p_plan_type,
      monthly_grant         = v_credits,
      period_start          = p_period_start,
      period_end            = p_period_end,
      last_monthly_grant_at = now(),
      updated_at            = now()
  where id = v_wallet_id;

  update monthly_credit_grants set lot_id = v_lot_id where id = v_grant_id;

  return jsonb_build_object(
    'ok',             true,
    'idempotent',     false,
    'credits_granted', v_credits,
    'balance_after',  v_wallet_balance + v_credits,
    'lot_id',         v_lot_id,
    'plan_type',      p_plan_type
  );
end;
$$;

revoke all on function public.profea_grant_monthly_credits(uuid,text,timestamptz,timestamptz,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.profea_grant_monthly_credits(uuid,text,timestamptz,timestamptz,text,text,jsonb) to service_role;

-- OPERATION: profea_apply_credit_recharge
create or replace function public.profea_apply_credit_recharge(
  p_user_id      uuid,
  p_product_code text,
  p_payment_id   text,
  p_metadata     jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_product       record;
  v_wallet_id     uuid;
  v_wallet_balance integer;
  v_lot_id        uuid;
  v_purchase_id   uuid;
  v_expires_at    timestamptz;
  v_idempotency   text;
begin
  if p_user_id is null then
    raise exception 'INVALID_INPUT: user_id cannot be null';
  end if;
  if p_payment_id is null or trim(p_payment_id) = '' then
    raise exception 'INVALID_INPUT: payment_id is required for recharges';
  end if;

  select * into v_product
  from credit_recharge_products
  where code = p_product_code and active = true;

  if not found then
    raise exception 'RECHARGE_PRODUCT_NOT_FOUND: product % not found or inactive', p_product_code;
  end if;

  v_idempotency := 'recharge:' || p_payment_id;
  v_expires_at  := now() + (v_product.expires_after_days || ' days')::interval;

  if exists (
    select 1 from credit_recharge_purchases
    where payment_id = p_payment_id and status = 'approved'
  ) then
    select cw.id, cw.balance into v_wallet_id, v_wallet_balance
    from credit_wallets cw where cw.user_id = p_user_id;

    return jsonb_build_object(
      'ok',             true,
      'idempotent',     true,
      'credits_granted', v_product.credits,
      'balance_after',  coalesce(v_wallet_balance, 0),
      'expires_at',     v_expires_at,
      'lot_id',         null
    );
  end if;

  perform profea_ensure_credit_wallet(p_user_id, 'free');

  select id, balance into v_wallet_id, v_wallet_balance
  from credit_wallets
  where user_id = p_user_id
  for update;

  insert into credit_lots (
    user_id, source_type, source_id,
    credits_granted, credits_remaining,
    expires_at
  ) values (
    p_user_id, 'recharge', p_payment_id,
    v_product.credits, v_product.credits,
    v_expires_at
  )
  returning id into v_lot_id;

  insert into credit_recharge_purchases (
    user_id, product_id, credits_granted,
    price_paid_clp, payment_provider, payment_id,
    status, lot_id, metadata, approved_at
  ) values (
    p_user_id, v_product.id, v_product.credits,
    v_product.price_clp, 'mercadopago', p_payment_id,
    'approved', v_lot_id, p_metadata, now()
  )
  returning id into v_purchase_id;

  insert into credit_ledger (
    user_id, lot_id, type, amount, balance_after,
    source, source_id, idempotency_key, expires_at, metadata
  ) values (
    p_user_id, v_lot_id, 'grant_recharge',
    v_product.credits, v_wallet_balance + v_product.credits,
    'mercadopago', p_payment_id,
    v_idempotency, v_expires_at, p_metadata
  );

  update credit_wallets
  set balance    = balance + v_product.credits,
      updated_at = now()
  where id = v_wallet_id;

  return jsonb_build_object(
    'ok',             true,
    'idempotent',     false,
    'credits_granted', v_product.credits,
    'balance_after',  v_wallet_balance + v_product.credits,
    'expires_at',     v_expires_at,
    'lot_id',         v_lot_id
  );
end;
$$;

revoke all on function public.profea_apply_credit_recharge(uuid,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.profea_apply_credit_recharge(uuid,text,text,jsonb) to service_role;

-- OPERATION: profea_reserve_credits
create or replace function public.profea_reserve_credits(
  p_user_id           uuid,
  p_operation_type    text,
  p_estimated_credits integer,
  p_mode              text    default 'standard',
  p_idempotency_key   text    default null,
  p_metadata          jsonb   default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet_id      uuid;
  v_wallet_balance integer;
  v_wallet_plan    text;
  v_reservation_id uuid;
  v_lot_row        record;
  v_credits_needed integer;
  v_from_lot       integer;
  v_credits_taken  integer := 0;
  v_lots_used      integer := 0;
  v_existing_res   record;
begin
  if p_user_id is null then
    raise exception 'INVALID_INPUT: user_id cannot be null';
  end if;
  if p_estimated_credits <= 0 then
    raise exception 'INVALID_INPUT: estimated_credits must be positive';
  end if;
  if p_mode not in ('ahorro','standard','completo','presentacion','presentacion_imagenes') then
    raise exception 'INVALID_MODE: mode % is not valid', p_mode;
  end if;

  if not exists (
    select 1 from ai_operation_catalog
    where operation_type = p_operation_type and active = true
  ) then
    raise exception 'INVALID_OPERATION_TYPE: % not found or inactive', p_operation_type;
  end if;

  if p_idempotency_key is not null then
    select * into v_existing_res
    from credit_reservations
    where idempotency_key = p_idempotency_key
    limit 1;

    if found then
      select balance into v_wallet_balance
      from credit_wallets where user_id = p_user_id;
      return jsonb_build_object(
        'ok',               true,
        'idempotent',       true,
        'reservation_id',   v_existing_res.id,
        'estimated_credits', p_estimated_credits,
        'balance_after',    coalesce(v_wallet_balance, 0),
        'expires_at',       v_existing_res.expires_at,
        'lots_used',        0
      );
    end if;
  end if;

  perform profea_ensure_credit_wallet(p_user_id, 'free');

  select id, balance, plan_type into v_wallet_id, v_wallet_balance, v_wallet_plan
  from credit_wallets
  where user_id = p_user_id
  for update;

  if v_wallet_balance < p_estimated_credits then
    raise exception 'INSUFFICIENT_CREDITS: balance % < needed %', v_wallet_balance, p_estimated_credits;
  end if;

  insert into credit_reservations (
    user_id, operation_type, estimated_credits,
    status, mode, idempotency_key, metadata
  ) values (
    p_user_id, p_operation_type, p_estimated_credits,
    'pending', p_mode, p_idempotency_key, p_metadata
  )
  returning id into v_reservation_id;

  v_credits_needed := p_estimated_credits;

  for v_lot_row in
    select id, credits_remaining
    from credit_lots
    where user_id = p_user_id
      and status = 'active'
      and credits_remaining > 0
      and (expires_at is null or expires_at > now())
    order by expires_at asc nulls last, created_at asc
    for update
  loop
    exit when v_credits_needed <= 0;

    v_from_lot       := least(v_credits_needed, v_lot_row.credits_remaining);
    v_credits_needed := v_credits_needed - v_from_lot;
    v_credits_taken  := v_credits_taken  + v_from_lot;
    v_lots_used      := v_lots_used + 1;

    update credit_lots
    set credits_remaining = credits_remaining - v_from_lot,
        status = case
          when credits_remaining - v_from_lot = 0 then 'consumed'
          else 'active'
        end,
        updated_at = now()
    where id = v_lot_row.id;

    insert into credit_ledger (
      user_id, lot_id, reservation_id,
      type, amount,
      operation_type, plan_type, source,
      metadata
    ) values (
      p_user_id, v_lot_row.id, v_reservation_id,
      'reserve', -v_from_lot,
      p_operation_type, v_wallet_plan, 'reservation',
      p_metadata
    );
  end loop;

  if v_credits_taken < p_estimated_credits then
    raise exception 'CREDIT_LOTS_INCONSISTENT: wallet had % but lots provided only %',
      v_wallet_balance, v_credits_taken;
  end if;

  update credit_wallets
  set balance    = balance - p_estimated_credits,
      updated_at = now()
  where id = v_wallet_id;

  return jsonb_build_object(
    'ok',               true,
    'idempotent',       false,
    'reservation_id',   v_reservation_id,
    'estimated_credits', p_estimated_credits,
    'balance_after',    v_wallet_balance - p_estimated_credits,
    'expires_at',       now() + interval '15 minutes',
    'lots_used',        v_lots_used
  );
end;
$$;

revoke all on function public.profea_reserve_credits(uuid,text,integer,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.profea_reserve_credits(uuid,text,integer,text,text,jsonb) to service_role;

-- OPERATION: profea_commit_credits
create or replace function public.profea_commit_credits(
  p_reservation_id uuid,
  p_final_credits  integer default null,
  p_metadata       jsonb   default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_res           record;
  v_effective     integer;
  v_refund        integer;
  v_wallet_id     uuid;
  v_balance       integer;
  v_wallet_plan   text;
  v_remaining_ref integer;
  v_ledger_row    record;
  v_refund_lot    integer;
  v_lot_not_expired boolean;
begin
  select * into v_res
  from credit_reservations
  where id = p_reservation_id
  for update;

  if not found then
    raise exception 'RESERVATION_NOT_FOUND: %', p_reservation_id;
  end if;

  if v_res.status = 'committed' then
    select balance into v_balance from credit_wallets where user_id = v_res.user_id;
    return jsonb_build_object(
      'ok',               true,
      'idempotent',       true,
      'reservation_id',   p_reservation_id,
      'estimated_credits', v_res.estimated_credits,
      'final_credits',    v_res.final_credits,
      'refunded',         0,
      'balance_after',    v_balance
    );
  end if;

  if v_res.status != 'pending' then
    raise exception 'RESERVATION_NOT_PENDING: cannot commit reservation with status %', v_res.status;
  end if;

  v_effective := coalesce(p_final_credits, v_res.estimated_credits);
  if v_effective < 0 then
    raise exception 'INVALID_INPUT: final_credits cannot be negative';
  end if;
  v_effective := least(v_effective, v_res.estimated_credits);
  v_refund    := v_res.estimated_credits - v_effective;

  select id, balance, plan_type into v_wallet_id, v_balance, v_wallet_plan
  from credit_wallets
  where user_id = v_res.user_id
  for update;

  if v_refund > 0 then
    v_remaining_ref := v_refund;

    for v_ledger_row in
      select l.lot_id, (-l.amount) as debited
      from credit_ledger l
      where l.reservation_id = p_reservation_id
        and l.type = 'reserve'
        and l.lot_id is not null
      order by l.created_at desc
    loop
      exit when v_remaining_ref <= 0;

      v_refund_lot    := least(v_remaining_ref, v_ledger_row.debited);
      v_remaining_ref := v_remaining_ref - v_refund_lot;

      select (expires_at is null or expires_at > now())
        into v_lot_not_expired
      from credit_lots where id = v_ledger_row.lot_id;

      update credit_lots
      set credits_remaining = least(credits_remaining + v_refund_lot, credits_granted),
          status = case
            when status = 'consumed' and v_lot_not_expired then 'active'
            else status
          end,
          updated_at = now()
      where id = v_ledger_row.lot_id;

      insert into credit_ledger (
        user_id, lot_id, reservation_id,
        type, amount, operation_type, plan_type, source, metadata
      ) values (
        v_res.user_id, v_ledger_row.lot_id, p_reservation_id,
        'refund', v_refund_lot,
        v_res.operation_type, v_wallet_plan, 'commit_adjustment', p_metadata
      );
    end loop;

    update credit_wallets
    set balance    = balance + v_refund,
        updated_at = now()
    where id = v_wallet_id;

    v_balance := v_balance + v_refund;
  end if;

  insert into credit_ledger (
    user_id, reservation_id,
    type, amount, balance_after,
    operation_type, plan_type, metadata
  ) values (
    v_res.user_id, p_reservation_id,
    'commit', 0, v_balance,
    v_res.operation_type, v_wallet_plan,
    p_metadata || jsonb_build_object(
      'estimated', v_res.estimated_credits,
      'final',     v_effective,
      'refunded',  v_refund
    )
  );

  update credit_reservations
  set status       = 'committed',
      final_credits = v_effective,
      resolved_at  = now(),
      metadata     = metadata || p_metadata
  where id = p_reservation_id;

  return jsonb_build_object(
    'ok',               true,
    'idempotent',       false,
    'reservation_id',   p_reservation_id,
    'estimated_credits', v_res.estimated_credits,
    'final_credits',    v_effective,
    'refunded',         v_refund,
    'balance_after',    v_balance
  );
end;
$$;

revoke all on function public.profea_commit_credits(uuid,integer,jsonb) from public, anon, authenticated;
grant execute on function public.profea_commit_credits(uuid,integer,jsonb) to service_role;

-- OPERATION: profea_refund_credits
create or replace function public.profea_refund_credits(
  p_reservation_id uuid,
  p_reason         text  default 'generation_failed',
  p_metadata       jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_res             record;
  v_wallet_id       uuid;
  v_balance         integer;
  v_wallet_plan     text;
  v_total_refunded  integer := 0;
  v_ledger_row      record;
  v_lot_not_expired boolean;
begin
  select * into v_res
  from credit_reservations
  where id = p_reservation_id
  for update;

  if not found then
    raise exception 'RESERVATION_NOT_FOUND: %', p_reservation_id;
  end if;

  if v_res.status = 'refunded' then
    select balance into v_balance from credit_wallets where user_id = v_res.user_id;
    return jsonb_build_object(
      'ok',             true,
      'idempotent',     true,
      'reservation_id', p_reservation_id,
      'refunded',       0,
      'balance_after',  v_balance,
      'reason',         p_reason
    );
  end if;

  if v_res.status != 'pending' then
    raise exception 'RESERVATION_NOT_PENDING: cannot refund reservation with status %', v_res.status;
  end if;

  select id, balance, plan_type into v_wallet_id, v_balance, v_wallet_plan
  from credit_wallets
  where user_id = v_res.user_id
  for update;

  for v_ledger_row in
    select l.lot_id, (-l.amount) as debited
    from credit_ledger l
    where l.reservation_id = p_reservation_id
      and l.type = 'reserve'
      and l.lot_id is not null
    order by l.created_at desc
  loop
    select (expires_at is null or expires_at > now())
      into v_lot_not_expired
    from credit_lots where id = v_ledger_row.lot_id;

    update credit_lots
    set credits_remaining = least(credits_remaining + v_ledger_row.debited, credits_granted),
        status = case
          when status = 'consumed' and v_lot_not_expired then 'active'
          else status
        end,
        updated_at = now()
    where id = v_ledger_row.lot_id;

    v_total_refunded := v_total_refunded + v_ledger_row.debited;

    insert into credit_ledger (
      user_id, lot_id, reservation_id,
      type, amount, operation_type, plan_type, source, metadata
    ) values (
      v_res.user_id, v_ledger_row.lot_id, p_reservation_id,
      'refund', v_ledger_row.debited,
      v_res.operation_type, v_wallet_plan, p_reason,
      p_metadata || jsonb_build_object('reason', p_reason)
    );
  end loop;

  if v_total_refunded > 0 then
    update credit_wallets
    set balance    = balance + v_total_refunded,
        updated_at = now()
    where id = v_wallet_id;
    v_balance := v_balance + v_total_refunded;
  end if;

  update credit_reservations
  set status        = 'refunded',
      final_credits = 0,
      resolved_at   = now(),
      metadata      = metadata || p_metadata || jsonb_build_object('reason', p_reason)
  where id = p_reservation_id;

  return jsonb_build_object(
    'ok',             true,
    'idempotent',     false,
    'reservation_id', p_reservation_id,
    'refunded',       v_total_refunded,
    'balance_after',  v_balance,
    'reason',         p_reason
  );
end;
$$;

revoke all on function public.profea_refund_credits(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.profea_refund_credits(uuid,text,jsonb) to service_role;

-- QUERY: profea_get_credit_balance
create or replace function public.profea_get_credit_balance(
  p_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet          record;
  v_monthly_used    integer;
  v_monthly_remain  integer;
  v_active_lots     jsonb;
begin
  select * into v_wallet
  from credit_wallets
  where user_id = p_user_id;

  if not found then
    return jsonb_build_object(
      'balance',          0,
      'plan_type',        'free',
      'monthly_grant',    0,
      'period_start',     null,
      'period_end',       null,
      'used_this_period', 0,
      'active_lots',      '[]'::jsonb
    );
  end if;

  select coalesce(sum(credits_remaining), 0) into v_monthly_remain
  from credit_lots
  where user_id = p_user_id
    and source_type = 'monthly_plan'
    and status = 'active'
    and (period_start = v_wallet.period_start or period_start is null);

  v_monthly_used := greatest(0, v_wallet.monthly_grant - v_monthly_remain);

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id',               id,
      'source_type',      source_type,
      'credits_remaining', credits_remaining,
      'expires_at',       expires_at
    ) order by expires_at asc nulls last
  ), '[]'::jsonb) into v_active_lots
  from credit_lots
  where user_id = p_user_id
    and status = 'active'
    and credits_remaining > 0
    and (expires_at is null or expires_at > now());

  return jsonb_build_object(
    'balance',          v_wallet.balance,
    'plan_type',        v_wallet.plan_type,
    'monthly_grant',    v_wallet.monthly_grant,
    'period_start',     v_wallet.period_start,
    'period_end',       v_wallet.period_end,
    'used_this_period', v_monthly_used,
    'active_lots',      v_active_lots
  );
end;
$$;

revoke all on function public.profea_get_credit_balance(uuid) from public, anon, authenticated;
grant execute on function public.profea_get_credit_balance(uuid) to service_role;

-- ============================================================
-- FIN GRUPO 5 — Todas las 27 migraciones aplicadas
-- Ejecutar 06_VERIFY_STAGING.sql para verificar el resultado
-- ============================================================
