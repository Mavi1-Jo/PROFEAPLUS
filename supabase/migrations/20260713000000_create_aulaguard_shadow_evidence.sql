-- Migration: Create AulaGuard Shadow Evidence table
-- Note: This is an isolated, private table for operational evidence only.

create table public.aulaguard_shadow_evidence (
    event_id text primary key check (event_id ~ '^[a-zA-Z0-9_-]+$'),
    schema_version text not null check (schema_version = '1'),
    request_fingerprint text not null check (request_fingerprint ~ '^[a-zA-Z0-9_-]+$'),
    
    occurred_at_minute_bucket bigint not null,
    expires_at timestamptz not null,

    phase text not null check (phase in ('preflight_evaluated', 'execution_completed', 'execution_failed')),
    operation_key text not null check (length(operation_key) <= 50),
    module_key text check (module_key is null or length(module_key) <= 50),
    plan_tier text check (plan_tier is null or length(plan_tier) <= 50),
    source text not null check (length(source) <= 50),

    scope_proposed_decision text not null,
    scope_effective_decision text not null,
    hard_cost_decision text,

    reason_groups text[] not null default '{}' check (array_length(reason_groups, 1) is null or array_length(reason_groups, 1) <= 10),
    integration_warnings text[] not null default '{}' check (array_length(integration_warnings, 1) is null or array_length(integration_warnings, 1) <= 10),

    input_size_bucket text not null,
    output_size_bucket text not null,
    latency_bucket text not null,
    file_count_bucket text not null,
    result_class text not null check (result_class in ('unknown', 'success', 'application_error', 'provider_error', 'timeout', 'blocked_by_guard')),

    executor_calls_observed smallint not null check (executor_calls_observed >= 0),
    duplicate_execution_suspected boolean not null default false,

    contains_raw_input boolean not null default false check (contains_raw_input = false),
    contains_raw_output boolean not null default false check (contains_raw_output = false),
    contains_student_data boolean not null default false check (contains_student_data = false),

    created_at timestamptz not null default now(),

    constraint valid_expiration check (expires_at > created_at)
);

-- Indices
create index idx_aulaguard_shadow_created_at on public.aulaguard_shadow_evidence(created_at);
create index idx_aulaguard_shadow_expires_at on public.aulaguard_shadow_evidence(expires_at);
create index idx_aulaguard_shadow_op_key on public.aulaguard_shadow_evidence(operation_key);
create index idx_aulaguard_shadow_plan_tier on public.aulaguard_shadow_evidence(plan_tier);
create index idx_aulaguard_shadow_phase on public.aulaguard_shadow_evidence(phase);
create index idx_aulaguard_shadow_req_fp on public.aulaguard_shadow_evidence(request_fingerprint);

-- RLS
alter table public.aulaguard_shadow_evidence enable row level security;
alter table public.aulaguard_shadow_evidence force row level security;

-- Revokes
revoke all on table public.aulaguard_shadow_evidence from anon;
revoke all on table public.aulaguard_shadow_evidence from authenticated;
revoke all on table public.aulaguard_shadow_evidence from public;

-- Funciones privadas (programación de purga pendiente para hito posterior)
create or replace function public.purge_expired_aulaguard_shadow_evidence()
returns void
language plpgsql
security definer set search_path = public
as $$
begin
    delete from public.aulaguard_shadow_evidence where expires_at <= now();
end;
$$;

revoke all on function public.purge_expired_aulaguard_shadow_evidence() from anon;
revoke all on function public.purge_expired_aulaguard_shadow_evidence() from authenticated;
revoke all on function public.purge_expired_aulaguard_shadow_evidence() from public;
