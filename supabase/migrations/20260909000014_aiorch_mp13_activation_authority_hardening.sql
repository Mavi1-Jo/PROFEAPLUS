-- =============================================================================
-- Migration: 20260909000014_aiorch_mp13_activation_authority_hardening.sql
-- PROFE A+ — AI Orchestrator Economics (AIORCH-MP13)
-- Hardening: Single Canonical Mutation Authority Enforcement
--
-- Restricts runtime service_role table-level permissions to SELECT only.
-- All mutations on ai_runtime_activation_policies and ai_runtime_activation_audits
-- must execute exclusively through the SECURITY DEFINER RPC:
-- public.set_runtime_activation_policy_rpc
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Revoke Direct Mutation Privileges from service_role
-- -----------------------------------------------------------------------------
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.ai_runtime_activation_policies FROM service_role;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.ai_runtime_activation_audits FROM service_role;

-- Ensure SELECT remains for operational read models
GRANT SELECT ON TABLE public.ai_runtime_activation_policies TO service_role;
GRANT SELECT ON TABLE public.ai_runtime_activation_audits TO service_role;

-- -----------------------------------------------------------------------------
-- 2. Update Row Level Security Policies
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Service role full access on activation policies" ON public.ai_runtime_activation_policies;
DROP POLICY IF EXISTS "Service role select only on activation policies" ON public.ai_runtime_activation_policies;
CREATE POLICY "Service role select only on activation policies"
  ON public.ai_runtime_activation_policies
  FOR SELECT
  TO service_role
  USING (true);

DROP POLICY IF EXISTS "Service role full access on activation audits" ON public.ai_runtime_activation_audits;
DROP POLICY IF EXISTS "Service role select only on activation audits" ON public.ai_runtime_activation_audits;
CREATE POLICY "Service role select only on activation audits"
  ON public.ai_runtime_activation_audits
  FOR SELECT
  TO service_role
  USING (true);
