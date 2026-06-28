create table if not exists public.ai_gateway_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid null,
  operation text not null,
  provider text not null default 'gemini',
  model text null,

  estimated_input_tokens integer not null default 0,
  estimated_output_tokens integer not null default 0,
  estimated_total_tokens integer not null default 0,
  estimated_cost_usd numeric(12, 8) not null default 0,

  latency_ms integer not null default 0,

  safe_context_applied boolean not null default false,
  data_safety_check_applied boolean not null default false,
  teacher_review_required boolean not null default true,
  blocked_before_provider boolean not null default false,

  success boolean not null default true,
  error_code text null,

  created_at timestamptz not null default now()
);

alter table public.ai_gateway_metrics
  add constraint ai_gateway_metrics_operation_not_empty
  check (length(trim(operation)) > 0);

alter table public.ai_gateway_metrics
  add constraint ai_gateway_metrics_provider_allowed
  check (provider in ('gemini'));

alter table public.ai_gateway_metrics
  add constraint ai_gateway_metrics_tokens_non_negative
  check (
    estimated_input_tokens >= 0 and
    estimated_output_tokens >= 0 and
    estimated_total_tokens >= 0 and
    estimated_cost_usd >= 0 and
    latency_ms >= 0
  );

create index if not exists ai_gateway_metrics_created_at_idx
  on public.ai_gateway_metrics (created_at desc);

create index if not exists ai_gateway_metrics_user_created_idx
  on public.ai_gateway_metrics (user_id, created_at desc);

create index if not exists ai_gateway_metrics_operation_created_idx
  on public.ai_gateway_metrics (operation, created_at desc);

alter table public.ai_gateway_metrics enable row level security;

create policy "Users can view own ai gateway metrics"
on public.ai_gateway_metrics
for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can insert own ai gateway metrics"
on public.ai_gateway_metrics
for insert
to authenticated
with check (auth.uid() = user_id);
