-- =============================================================================
-- Migration: 20260909000016_aiorch_telemetry_provider_compatibility.sql
-- PROFE A+ — AI Orchestrator Economics (AIORCH-MP02 / MP13)
-- Telemetry Provider Domain Compatibility Repair
--
-- Replaces the legacy single-provider check constraint ('gemini') on
-- public.ai_gateway_metrics with the canonical AIORCH provider domain
-- while strictly preserving backward compatibility with legacy telemetry.
-- Also expands pipeline_mode check to accommodate 'aiorch_authoritative'.
-- =============================================================================

-- 1. Replace provider check constraint
ALTER TABLE public.ai_gateway_metrics
  DROP CONSTRAINT IF EXISTS ai_gateway_metrics_provider_allowed;

ALTER TABLE public.ai_gateway_metrics
  ADD CONSTRAINT ai_gateway_metrics_provider_allowed
  CHECK (provider IN (
    'gemini',
    'google_gemini',
    'openai',
    'anthropic',
    'mistral',
    'alibaba_qwen',
    'minimax',
    'deepseek',
    'xai',
    'cohere',
    'moonshot',
    'zai',
    'mock_provider',
    'custom_openai_compatible'
  ));

-- 2. Ensure pipeline_mode check accommodates aiorch_authoritative
ALTER TABLE public.ai_gateway_metrics
  DROP CONSTRAINT IF EXISTS ai_gateway_metrics_pipeline_mode_check;

ALTER TABLE public.ai_gateway_metrics
  ADD CONSTRAINT ai_gateway_metrics_pipeline_mode_check
  CHECK (
    pipeline_mode IS NULL OR
    pipeline_mode IN (
      'single',
      'reviewed',
      'validated',
      'adaptive',
      'budget',
      'premium',
      'fallback',
      'batch',
      'mock',
      'aiorch_authoritative'
    )
  );
