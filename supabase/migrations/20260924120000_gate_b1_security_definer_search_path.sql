-- ====================================================================
-- MIGRATION: 20260924120000_gate_b1_security_definer_search_path.sql
-- PURPOSE: Harden SECURITY DEFINER search_path for enforce_c07_atomic_resource_caps()
-- FINDING: B1-C — enforce_c07_atomic_resource_caps() SECURITY DEFINER lacks explicit safe search_path
-- INVARIANT: No change to function body, signature, owner, or grants.
-- ====================================================================

ALTER FUNCTION public.enforce_c07_atomic_resource_caps()
  SET search_path TO public, pg_temp;
