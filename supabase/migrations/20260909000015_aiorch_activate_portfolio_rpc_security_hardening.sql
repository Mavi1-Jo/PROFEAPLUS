-- =============================================================================
-- Migration: 20260909000015_aiorch_activate_portfolio_rpc_security_hardening.sql
-- PROFE A+ — AI Orchestrator Economics (AIORCH-MP03 / MP07 Alignment)
-- Hardening: Least-Privilege Execution on Portfolio Activation RPC
--
-- Revokes public, anon, and authenticated EXECUTE privileges from
-- public.activate_portfolio_atomic_rpc. Grants EXECUTE exclusively to
-- service_role, aligning portfolio activation security with MP07 governed
-- promotion authority.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Revoke EXECUTE from PUBLIC, anon, and authenticated
-- -----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.activate_portfolio_atomic_rpc(
  text,
  uuid,
  uuid,
  text,
  text,
  text,
  text
) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.activate_portfolio_atomic_rpc(
  text,
  uuid,
  uuid,
  text,
  text,
  text,
  text
) FROM anon;

REVOKE ALL ON FUNCTION public.activate_portfolio_atomic_rpc(
  text,
  uuid,
  uuid,
  text,
  text,
  text,
  text
) FROM authenticated;

-- -----------------------------------------------------------------------------
-- 2. Grant EXECUTE Exclusively to service_role
-- -----------------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.activate_portfolio_atomic_rpc(
  text,
  uuid,
  uuid,
  text,
  text,
  text,
  text
) TO service_role;
