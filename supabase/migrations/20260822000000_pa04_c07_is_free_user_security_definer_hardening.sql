-- ====================================================================
-- MIGRATION: 20260822000000_pa04_c07_is_free_user_security_definer_hardening.sql
-- PURPOSE: Harden public.is_free_user(uuid) security definer boundary
-- TASK: PA04 (Security Definer Search Path & Privilege Hardening)
--
-- 1. Pin explicit search_path to prevent malicious object substitution.
-- 2. Revoke direct EXECUTE privilege from PUBLIC, anon, and authenticated roles
--    to prevent unauthorized cross-user entitlement probing (oracle resistance).
-- ====================================================================

-- 1. Explicit search_path hardening
ALTER FUNCTION public.is_free_user(uuid)
  SET search_path = public, pg_temp;

-- 2. Revoke direct execution privileges from non-administrative roles
REVOKE EXECUTE ON FUNCTION public.is_free_user(uuid)
  FROM PUBLIC, anon, authenticated;
