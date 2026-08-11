-- Stage09 TASK-09-03: Safe operational telemetry sink.
-- S18 + R04: Replace recordAiTelemetryNoop() with real safe persistence.
--
-- Security model:
--   - No anon/authenticated SELECT privileges granted.
--   - service_role bypasses RLS (PostgreSQL default for privileged roles).
--     Privacy therefore depends on:
--       (a) server-only credential isolation (SUPABASE_SERVICE_ROLE_KEY never in NEXT_PUBLIC_)
--       (b) strict telemetry field allowlist enforced before insert
--       (c) no client-side exposure
--   - FORCE ROW LEVEL SECURITY enabled so future policies apply correctly.
--
-- Retention: 90 days. Cleanup function deletes rows older than 90 days.
-- No content columns: no prompt, output, student data, email, RUT, attachments.

CREATE TABLE public.ai_operational_telemetry (
    id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at       timestamptz NOT NULL    DEFAULT now(),
    operation_type   text        NOT NULL,
    pipeline_mode    text        NOT NULL DEFAULT 'unknown',
    success          boolean     NOT NULL,
    error_code       text        NULL,
    duration_ms      integer     NULL CHECK (duration_ms IS NULL OR duration_ms >= 0),
    retry_count      integer     NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
    environment      text        NOT NULL DEFAULT 'unknown',
    correlation_id   text        NULL,
    -- pseudonymous internal owner id (optional; omit if not operationally necessary)
    owner_id_hash    text        NULL
);

-- Prevent anon and authenticated roles from accessing telemetry.
-- Table is accessed exclusively via service_role from server-side code.
REVOKE ALL ON public.ai_operational_telemetry FROM anon;
REVOKE ALL ON public.ai_operational_telemetry FROM authenticated;
REVOKE ALL ON public.ai_operational_telemetry FROM public;

-- Enable RLS (no policies means all non-privileged access is denied).
ALTER TABLE public.ai_operational_telemetry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_operational_telemetry FORCE ROW LEVEL SECURITY;

-- No SELECT/INSERT/UPDATE/DELETE policies for anon or authenticated roles.
-- service_role bypasses RLS by default in PostgreSQL / Supabase.

-- Operational indexes for metrics queries (no PII fields indexed).
CREATE INDEX ai_operational_telemetry_created_at_idx
    ON public.ai_operational_telemetry (created_at DESC);

CREATE INDEX ai_operational_telemetry_operation_type_created_at_idx
    ON public.ai_operational_telemetry (operation_type, created_at DESC);

CREATE INDEX ai_operational_telemetry_success_created_at_idx
    ON public.ai_operational_telemetry (success, created_at DESC);

CREATE INDEX ai_operational_telemetry_error_code_idx
    ON public.ai_operational_telemetry (error_code)
    WHERE error_code IS NOT NULL;

-- Retention cleanup function: deletes rows older than 90 days.
-- Call this from a scheduled cron job or pg_cron if available.
-- Does NOT run automatically; must be invoked explicitly.
CREATE OR REPLACE FUNCTION public.cleanup_ai_operational_telemetry_90d()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    deleted_count integer;
BEGIN
    DELETE FROM public.ai_operational_telemetry
    WHERE created_at < NOW() - INTERVAL '90 days';
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$;

-- Revoke execute from non-privileged roles.
REVOKE EXECUTE ON FUNCTION public.cleanup_ai_operational_telemetry_90d() FROM anon;
REVOKE EXECUTE ON FUNCTION public.cleanup_ai_operational_telemetry_90d() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.cleanup_ai_operational_telemetry_90d() FROM public;
