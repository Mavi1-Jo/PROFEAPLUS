-- Migration: 20260908000003_aiorch_eco_gold_contract_hash.sql
-- Description: AI Orchestrator Economics (AIORCH-ECO) Gold Case Contract Hash Schema Extension.
-- Binds human approval to the complete machine-evaluated Gold case contract hash and version.

ALTER TABLE public.ai_benchmark_human_validations
  ADD COLUMN IF NOT EXISTS input_payload_hash text,
  ADD COLUMN IF NOT EXISTS gold_case_contract_hash text,
  ADD COLUMN IF NOT EXISTS gold_case_contract_hash_version integer NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS idx_ai_benchmark_human_validations_contract_hash
  ON public.ai_benchmark_human_validations(case_id, case_version, gold_case_contract_hash);
