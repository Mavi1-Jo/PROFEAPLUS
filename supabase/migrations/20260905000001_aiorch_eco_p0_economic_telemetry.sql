-- Migration: 20260905000001_aiorch_eco_p0_economic_telemetry.sql
-- Description: Additive columns for AI Orchestrator P0 durable economic telemetry on public.ai_gateway_metrics
-- and server-authoritative trust hardening (revoking direct client write grants).
-- Purely additive DDL, preserves RLS, no PII/prompt content.

ALTER TABLE public.ai_gateway_metrics
  ADD COLUMN IF NOT EXISTS cached_input_tokens integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reasoning_tokens integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS input_token_source text NULL,
  ADD COLUMN IF NOT EXISTS cached_token_source text NULL,
  ADD COLUMN IF NOT EXISTS output_token_source text NULL,
  ADD COLUMN IF NOT EXISTS reasoning_token_source text NULL,
  ADD COLUMN IF NOT EXISTS retry_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fallback_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cost_estimate_status text NULL,
  ADD COLUMN IF NOT EXISTS cost_basis_id text NULL,
  ADD COLUMN IF NOT EXISTS cost_basis_source text NULL,
  ADD COLUMN IF NOT EXISTS cost_basis_version text NULL,
  ADD COLUMN IF NOT EXISTS cost_basis_rate_class text NULL DEFAULT 'standard_paid',
  ADD COLUMN IF NOT EXISTS cost_basis_retrieved_at date NULL,
  ADD COLUMN IF NOT EXISTS cost_basis_effective_until date NULL,
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'USD',
  ADD COLUMN IF NOT EXISTS provider_billed_cost_usd numeric(12, 8) NULL,
  ADD COLUMN IF NOT EXISTS correlation_id text NULL,
  ADD COLUMN IF NOT EXISTS ai_mode text NULL,
  ADD COLUMN IF NOT EXISTS pipeline_mode text NULL,
  ADD COLUMN IF NOT EXISTS step_role text NULL,
  ADD COLUMN IF NOT EXISTS step_index integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS plan_at_execution text NULL;

-- Indexes for correlation and lookup
CREATE INDEX IF NOT EXISTS idx_ai_gateway_metrics_correlation_id
  ON public.ai_gateway_metrics(correlation_id)
  WHERE correlation_id IS NOT NULL;

-- Add check constraints for non-negative values and allowed enum-like values
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_gateway_metrics_p0_tokens_non_negative'
  ) THEN
    ALTER TABLE public.ai_gateway_metrics
      ADD CONSTRAINT ai_gateway_metrics_p0_tokens_non_negative
      CHECK (
        cached_input_tokens >= 0 AND
        reasoning_tokens >= 0 AND
        retry_count >= 0 AND
        fallback_count >= 0 AND
        step_index >= 0 AND
        (provider_billed_cost_usd IS NULL OR provider_billed_cost_usd >= 0)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_gateway_metrics_input_token_source_check'
  ) THEN
    ALTER TABLE public.ai_gateway_metrics
      ADD CONSTRAINT ai_gateway_metrics_input_token_source_check
      CHECK (input_token_source IS NULL OR input_token_source IN ('PROVIDER_MEASURED', 'LOCALLY_ESTIMATED', 'UNKNOWN'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_gateway_metrics_cached_token_source_check'
  ) THEN
    ALTER TABLE public.ai_gateway_metrics
      ADD CONSTRAINT ai_gateway_metrics_cached_token_source_check
      CHECK (cached_token_source IS NULL OR cached_token_source IN ('PROVIDER_MEASURED', 'LOCALLY_ESTIMATED', 'UNKNOWN'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_gateway_metrics_output_token_source_check'
  ) THEN
    ALTER TABLE public.ai_gateway_metrics
      ADD CONSTRAINT ai_gateway_metrics_output_token_source_check
      CHECK (output_token_source IS NULL OR output_token_source IN ('PROVIDER_MEASURED', 'LOCALLY_ESTIMATED', 'UNKNOWN'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_gateway_metrics_reasoning_token_source_check'
  ) THEN
    ALTER TABLE public.ai_gateway_metrics
      ADD CONSTRAINT ai_gateway_metrics_reasoning_token_source_check
      CHECK (reasoning_token_source IS NULL OR reasoning_token_source IN ('PROVIDER_MEASURED', 'LOCALLY_ESTIMATED', 'UNKNOWN'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_gateway_metrics_cost_estimate_status_check'
  ) THEN
    ALTER TABLE public.ai_gateway_metrics
      ADD CONSTRAINT ai_gateway_metrics_cost_estimate_status_check
      CHECK (cost_estimate_status IS NULL OR cost_estimate_status IN ('CONFIGURED_PRICE_ESTIMATE', 'PROVIDER_REPORTED', 'UNKNOWN', 'INCOMPLETE_UNVERIFIED_TOOL_USE'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_gateway_metrics_cost_basis_rate_class_check'
  ) THEN
    ALTER TABLE public.ai_gateway_metrics
      ADD CONSTRAINT ai_gateway_metrics_cost_basis_rate_class_check
      CHECK (cost_basis_rate_class IS NULL OR cost_basis_rate_class IN ('standard_paid', 'flex_paid', 'priority_paid', 'batch_paid', 'unknown'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_gateway_metrics_ai_mode_check'
  ) THEN
    ALTER TABLE public.ai_gateway_metrics
      ADD CONSTRAINT ai_gateway_metrics_ai_mode_check
      CHECK (ai_mode IS NULL OR ai_mode IN ('ahorro', 'standard', 'completo'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_gateway_metrics_pipeline_mode_check'
  ) THEN
    ALTER TABLE public.ai_gateway_metrics
      ADD CONSTRAINT ai_gateway_metrics_pipeline_mode_check
      CHECK (pipeline_mode IS NULL OR pipeline_mode IN ('single', 'reviewed', 'validated', 'adaptive', 'budget', 'premium', 'fallback', 'batch', 'mock'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_gateway_metrics_plan_at_execution_check'
  ) THEN
    ALTER TABLE public.ai_gateway_metrics
      ADD CONSTRAINT ai_gateway_metrics_plan_at_execution_check
      CHECK (plan_at_execution IS NULL OR plan_at_execution IN ('GRATIS', 'PROFE_PLUS', 'NONCOMMERCIAL_ADMIN'));
  END IF;
END $$;

-- RLS and Server-Authoritative Trust Hardening:
-- Drop direct client INSERT policy so client cannot forge telemetry rows.
DROP POLICY IF EXISTS "Users can insert own ai gateway metrics" ON public.ai_gateway_metrics;
DROP POLICY IF EXISTS "Allow authenticated insert" ON public.ai_gateway_metrics;
DROP POLICY IF EXISTS "ai_gateway_metrics_insert_policy" ON public.ai_gateway_metrics;

-- Revoke mutating privileges from client roles
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.ai_gateway_metrics FROM anon, authenticated, public;

-- Retain SELECT for own metrics (for user dashboard/auditing)
GRANT SELECT ON TABLE public.ai_gateway_metrics TO authenticated;

-- Service role retains full access for server-authoritative telemetry writes
GRANT ALL ON TABLE public.ai_gateway_metrics TO service_role;
