-- PROMPT 11.7B — MercadoPago subscription tracking
-- Agrega tracking de MercadoPago sin romper schema legacy Stripe.
-- No borra datos. No cambia profiles.plan.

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
