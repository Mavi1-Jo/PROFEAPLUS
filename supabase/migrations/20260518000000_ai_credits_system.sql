-- ============================================================
-- PROMPT 2 — Sistema de Créditos IA Profe A+
-- Fecha: 2026-05-18
-- Descripción: Crea todas las tablas, índices, RLS y seeds del
--   sistema de créditos IA. No modifica tablas existentes.
--   No hace push remoto. Solo migración local.
--
-- Tablas creadas:
--   credit_wallets          — saldo rápido por usuario
--   credit_lots             — lotes con vencimiento (fuente de verdad)
--   credit_ledger           — log inmutable de movimientos
--   credit_reservations     — reservas durante operaciones en vuelo
--   ai_operation_catalog    — catálogo de operaciones y precios
--   credit_recharge_products   — productos de recarga one-shot
--   credit_recharge_purchases  — historial de recargas aprobadas
--   monthly_credit_grants   — log de grants mensuales por plan
--
-- Nota: set_updated_at() ya existe. No se recrea.
-- ============================================================

-- ============================================================
-- TABLA: credit_wallets
-- Saldo total rápido por usuario. Cache de la suma de credit_lots.
-- La verdad auditable vive en credit_ledger + credit_lots.
-- ============================================================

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

-- ============================================================
-- TABLA: credit_lots
-- Lotes de créditos por fuente y vencimiento.
-- Regla de consumo: ORDER BY expires_at ASC NULLS LAST, created_at ASC
-- ============================================================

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
-- Índice para consultas de saldo activo por usuario
create index if not exists idx_credit_lots_user_active_expiry
  on public.credit_lots(user_id, status, expires_at)
  where status = 'active';
-- Índice para orden de consumo FIFO por vencimiento
create index if not exists idx_credit_lots_expires_at
  on public.credit_lots(expires_at)
  where status = 'active';
create index if not exists idx_credit_lots_source
  on public.credit_lots(source_type, source_id);

drop trigger if exists set_credit_lots_updated_at on public.credit_lots;
create trigger set_credit_lots_updated_at
  before update on public.credit_lots
  for each row execute function public.set_updated_at();

-- ============================================================
-- TABLA: credit_reservations
-- Reservas temporales antes de invocar IA.
-- Expiran automáticamente si no se confirman en 15 minutos.
-- ============================================================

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

-- ============================================================
-- TABLA: credit_ledger
-- Log inmutable de cada movimiento de créditos.
-- NUNCA eliminar filas. NUNCA agregar updated_at.
-- Solo service role puede insertar.
-- ============================================================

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
-- Creada después de credit_reservations para evitar dependencia circular.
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

-- ============================================================
-- TABLA: ai_operation_catalog
-- Catálogo de operaciones IA con créditos y configuración.
-- Solo lectura para usuarios autenticados.
-- Solo service role puede modificar.
-- ============================================================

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

-- ============================================================
-- TABLA: credit_recharge_products
-- Catálogo de productos de recarga one-shot.
-- Precios corregidos PROMPT 1.1: $4.990 / $11.990 / $19.990.
-- Vencimiento: 90 días desde la compra.
-- ============================================================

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

-- ============================================================
-- TABLA: credit_recharge_purchases
-- Historial de recargas completadas por usuario.
-- Idempotencia por payment_id único.
-- ============================================================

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

-- ============================================================
-- TABLA: monthly_credit_grants
-- Registro de cada otorgamiento mensual de créditos por plan.
-- El UNIQUE (user_id, period_year, period_month) evita doble
-- otorgamiento ante webhooks duplicados de MercadoPago.
-- ============================================================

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

-- ============================================================
-- RLS — Row Level Security
-- Principio: usuario solo lee SUS datos.
-- Usuario NO puede insertar/actualizar/eliminar en ninguna tabla de créditos.
-- Las modificaciones son exclusivas del service role (server actions).
-- ============================================================

alter table public.credit_wallets         enable row level security;
alter table public.credit_lots            enable row level security;
alter table public.credit_ledger          enable row level security;
alter table public.credit_reservations    enable row level security;
alter table public.ai_operation_catalog   enable row level security;
alter table public.credit_recharge_products   enable row level security;
alter table public.credit_recharge_purchases  enable row level security;
alter table public.monthly_credit_grants  enable row level security;

-- credit_wallets: solo lectura del propio wallet
drop policy if exists "Users can read own credit wallet" on public.credit_wallets;
create policy "Users can read own credit wallet"
  on public.credit_wallets
  for select
  to authenticated
  using (auth.uid() = user_id);

-- credit_lots: solo lectura de los propios lotes
drop policy if exists "Users can read own credit lots" on public.credit_lots;
create policy "Users can read own credit lots"
  on public.credit_lots
  for select
  to authenticated
  using (auth.uid() = user_id);

-- credit_ledger: solo lectura del propio ledger
drop policy if exists "Users can read own credit ledger" on public.credit_ledger;
create policy "Users can read own credit ledger"
  on public.credit_ledger
  for select
  to authenticated
  using (auth.uid() = user_id);

-- credit_reservations: solo lectura de las propias reservas
drop policy if exists "Users can read own credit reservations" on public.credit_reservations;
create policy "Users can read own credit reservations"
  on public.credit_reservations
  for select
  to authenticated
  using (auth.uid() = user_id);

-- ai_operation_catalog: lectura pública para usuarios autenticados (operaciones activas)
drop policy if exists "Authenticated users can read active AI operations" on public.ai_operation_catalog;
create policy "Authenticated users can read active AI operations"
  on public.ai_operation_catalog
  for select
  to authenticated
  using (active = true);

-- credit_recharge_products: lectura pública para usuarios autenticados (productos activos)
drop policy if exists "Authenticated users can read active recharge products" on public.credit_recharge_products;
create policy "Authenticated users can read active recharge products"
  on public.credit_recharge_products
  for select
  to authenticated
  using (active = true);

-- credit_recharge_purchases: solo lectura de las propias compras
drop policy if exists "Users can read own recharge purchases" on public.credit_recharge_purchases;
create policy "Users can read own recharge purchases"
  on public.credit_recharge_purchases
  for select
  to authenticated
  using (auth.uid() = user_id);

-- monthly_credit_grants: solo lectura de los propios grants
drop policy if exists "Users can read own monthly credit grants" on public.monthly_credit_grants;
create policy "Users can read own monthly credit grants"
  on public.monthly_credit_grants
  for select
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================
-- SEED: ai_operation_catalog
-- Catálogo conservador de operaciones. On conflict actualiza.
-- Fuente: docs/AI_CREDITS_AUDIT_AND_DESIGN.md (PROMPT 1 + 1.1)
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
  -- Comunicaciones (baratos, sin confirmación)
  ('generate_message_short',  'Mensaje a apoderado',    'Comunicaciones', 5,  12,  8,  false, false, null, false, null, 'cheap',    '{"current_event":"generate_message"}'::jsonb),
  ('generate_message_task',   'Mensaje desde tarea',    'Comunicaciones', 5,  12,  8,  false, false, null, false, null, 'cheap',    '{"current_event":"generate_message"}'::jsonb),
  ('generate_message_alert',  'Mensaje desde alerta',   'Comunicaciones', 5,  12,  8,  false, false, null, false, null, 'cheap',    '{"current_event":"generate_message"}'::jsonb),

  -- Revisión y corrección
  ('run_quality_check',                    'Revisión pedagógica',           'Comunicaciones', 8,   18,  12,  false, false, null, false, null, 'cheap',    '{"current_event":"run_quality_check"}'::jsonb),
  ('generate_grading',                     'Corrección con IA',             'Evaluaciones',   10,  25,  15,  false, false, null, false, null, 'standard', '{"current_event":"generate_grading"}'::jsonb),
  ('generate_memory',                      'Perfil de estudiante',          'Seguimiento',    8,   15,  10,  false, false, null, false, null, 'cheap',    '{"current_event":"generate_memory"}'::jsonb),
  ('generate_style',                       'Mi estilo de redacción',        'Configuración',  8,   15,  10,  false, false, null, false, null, 'cheap',    '{"current_event":"generate_style"}'::jsonb),

  -- Seguimiento (confirmación para los costosos)
  ('generate_reinforcement_suggestion',    'Apoyo a estudiantes',           'Seguimiento',    30,  60,  40,  false, true,  20,   true,  80,   'standard', '{"current_event":"generate_reinforcement_suggestion"}'::jsonb),
  ('generate_weekly_summary',              'Resumen semanal',               'Seguimiento',    80,  180, 100, true,  true,  50,   true,  180,  'standard', '{"current_event":"generate_weekly_summary"}'::jsonb),

  -- Informes
  ('generate_report_brief',  'Informe breve de estudiante',     'Comunicaciones', 30,  50,  40,  true, false, null, false, null, 'standard', '{"current_event":"generate_report"}'::jsonb),
  ('generate_report_full',   'Informe completo con evidencia',  'Comunicaciones', 70,  120, 90,  true, true,  40,   true,  120,  'standard', '{"current_event":"generate_report"}'::jsonb),

  -- Evaluaciones y materiales
  ('generate_question_bank',               'Banco de preguntas',            'Evaluaciones', 80,  160, 120, true, true,  60,   true,  160,  'standard', '{"current_event":"generate_question_bank","unit":"10_questions"}'::jsonb),
  ('generate_teaching_resource_simple',    'Recurso pedagógico simple',     'Materiales',   80,  140, 100, true, false, null, false, null, 'standard', '{"current_event":"generate_teaching_resource"}'::jsonb),
  ('generate_teaching_resource_guide',     'Guía imprimible',               'Materiales',   120, 220, 170, true, true,  80,   true,  220,  'standard', '{"current_event":"generate_teaching_resource"}'::jsonb),
  ('generate_institutional_document',      'Documento escolar institucional','Materiales',  160, 350, 250, true, true,  120,  true,  350,  'premium',  '{"current_event":"generate_institutional_document"}'::jsonb),

  -- Planificador (futuro — aún no implementado en acciones)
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

-- ============================================================
-- SEED: credit_recharge_products
-- Precios DEFINITIVOS post PROMPT 1.1:
--   +1.000 cr — $4.990 — 90 días
--   +3.000 cr — $11.990 — 90 días
--   +6.000 cr — $19.990 — 90 días
-- Las recargas son más caras por crédito que los planes
-- para mantener incentivo de upgrade.
-- ============================================================

insert into public.credit_recharge_products (
  code,
  display_name,
  credits,
  price_clp,
  expires_after_days,
  active,
  metadata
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
