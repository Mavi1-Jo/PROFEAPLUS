-- PROMPT 12.8 — monthly_usage_summaries
-- Tabla agregada mensual para reducir dependencia futura de usage_events detallados.
-- No borra usage_events. No modifica datos existentes.
-- Funciones de preview y agregación solo ejecutables por service_role.

-- ─── Tabla ───────────────────────────────────────────────────────────────────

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

-- ─── RLS ─────────────────────────────────────────────────────────────────────

alter table public.monthly_usage_summaries enable row level security;

drop policy if exists "Users can read own monthly usage summaries"
  on public.monthly_usage_summaries;

create policy "Users can read own monthly usage summaries"
  on public.monthly_usage_summaries
  for select
  to authenticated
  using (auth.uid() = user_id);

-- ─── Índices ─────────────────────────────────────────────────────────────────

create index if not exists idx_monthly_usage_summaries_user_month
  on public.monthly_usage_summaries(user_id, month_start desc);

create index if not exists idx_monthly_usage_summaries_month_event
  on public.monthly_usage_summaries(month_start desc, event_type);

create index if not exists idx_monthly_usage_summaries_updated_at
  on public.monthly_usage_summaries(updated_at desc);

-- ─── Trigger updated_at ──────────────────────────────────────────────────────

create trigger set_monthly_usage_summaries_updated_at
  before update on public.monthly_usage_summaries
  for each row execute function public.set_updated_at();

-- ─── Función preview (solo lee, no escribe) ───────────────────────────────────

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

-- ─── Función agregación idempotente (upsert, no borra events) ────────────────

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

-- ─── Revocar acceso público a las funciones ───────────────────────────────────

revoke all on function public.preview_monthly_usage_aggregation(date)
  from public, anon, authenticated;

revoke all on function public.aggregate_monthly_usage_summaries(date)
  from public, anon, authenticated;

-- Conceder solo a service_role (operaciones admin server-side)
grant execute on function public.preview_monthly_usage_aggregation(date)
  to service_role;

grant execute on function public.aggregate_monthly_usage_summaries(date)
  to service_role;
