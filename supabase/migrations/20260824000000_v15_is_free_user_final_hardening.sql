-- ====================================================================
-- MIGRATION: 20260824000000_v15_is_free_user_final_hardening.sql
-- PURPOSE: Final Security Definer Search Path Hardening & Test UUID Purge
-- FINDINGS: F01 (search_path preservation on pg_proc) & F02 (test UUID purge)
-- ====================================================================

CREATE OR REPLACE FUNCTION public.is_free_user(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_plan text;
  v_status text;
  v_admin_override boolean;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN true;
  END IF;

  SELECT plan_key, status, is_admin_override
  INTO v_plan, v_status, v_admin_override
  FROM public.user_entitlements
  WHERE user_id = p_user_id;

  IF NOT FOUND THEN
    RETURN true;
  END IF;

  IF v_admin_override = true OR v_plan = 'admin' THEN
    RETURN false;
  END IF;

  IF v_plan = 'profea_plus' AND v_status = 'active' THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$;

-- Explicitly revoke direct execution privileges from PUBLIC, anon, and authenticated
REVOKE EXECUTE ON FUNCTION public.is_free_user(uuid)
  FROM PUBLIC, anon, authenticated;

-- Explicitly grant execution to service_role and postgres for internal / trigger / server execution
GRANT EXECUTE ON FUNCTION public.is_free_user(uuid)
  TO service_role, postgres;
