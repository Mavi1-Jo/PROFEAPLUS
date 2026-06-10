-- Tabla de estado y derechos del usuario
CREATE TABLE public.user_entitlements (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    plan_key text not null default 'free',
    status text not null default 'active',
    is_admin_override boolean not null default false,
    valid_until timestamptz null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique(user_id)
);

-- Habilitar RLS en user_entitlements
ALTER TABLE public.user_entitlements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own entitlements"
    ON public.user_entitlements FOR SELECT
    USING (auth.uid() = user_id);

-- Tabla de eventos de uso de IA
CREATE TABLE public.ai_usage_events (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    operation text not null,
    task_class text not null,
    model_tier text not null,
    requested_tier text not null,
    applied_tier text not null,
    task_weight integer not null default 1,
    was_degraded boolean not null default false,
    was_blocked boolean not null default false,
    block_reason text null,
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
);

-- Índices para consultas rápidas de uso diario/semanal
CREATE INDEX ai_usage_events_user_id_created_at_idx ON public.ai_usage_events(user_id, created_at desc);
CREATE INDEX ai_usage_events_user_id_model_tier_created_at_idx ON public.ai_usage_events(user_id, model_tier, created_at desc);
CREATE INDEX ai_usage_events_user_id_task_class_created_at_idx ON public.ai_usage_events(user_id, task_class, created_at desc);

-- Habilitar RLS en ai_usage_events
ALTER TABLE public.ai_usage_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own usage events"
    ON public.ai_usage_events FOR SELECT
    USING (auth.uid() = user_id);

-- Tabla de bloqueos temporales de funciones pesadas
CREATE TABLE public.feature_cooldowns (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    feature_key text not null,
    reason text not null,
    cooldown_until timestamptz not null,
    created_at timestamptz not null default now(),
    unique(user_id, feature_key)
);

-- Índice para consultar cooldowns activos
CREATE INDEX feature_cooldowns_user_id_feature_key_cooldown_until_idx ON public.feature_cooldowns(user_id, feature_key, cooldown_until);

-- Habilitar RLS en feature_cooldowns
ALTER TABLE public.feature_cooldowns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own feature cooldowns"
    ON public.feature_cooldowns FOR SELECT
    USING (auth.uid() = user_id);

-- Otorga los permisos a los roles anónimos y autenticados
GRANT SELECT ON public.user_entitlements TO anon, authenticated;
GRANT SELECT ON public.ai_usage_events TO anon, authenticated;
GRANT SELECT ON public.feature_cooldowns TO anon, authenticated;
