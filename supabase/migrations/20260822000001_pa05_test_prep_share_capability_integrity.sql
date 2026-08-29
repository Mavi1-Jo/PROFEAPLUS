-- Migration: 20260822000001_pa05_test_prep_share_capability_integrity.sql
-- Description: PA05 - Harden public test-prep share download record capability integrity.
-- Revokes public execution of the old link_id-only function and introduces capability-bound (token_hash) recording.

-- 1. Revoke public/anon/authenticated execution of the legacy naked link_id RPC
REVOKE EXECUTE ON FUNCTION public.profea_record_test_prep_share_download(uuid) FROM PUBLIC, anon, authenticated;

-- 2. Define the hardened capability-bound RPC requiring the SHA-256 token hash
CREATE OR REPLACE FUNCTION public.profea_record_test_prep_share_download(p_token_hash text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_rows_updated integer;
BEGIN
  IF p_token_hash IS NULL OR length(p_token_hash) < 10 THEN
    RETURN false;
  END IF;

  UPDATE public.test_prep_share_links
     SET download_count   = download_count + 1,
         last_accessed_at = now()
   WHERE token_hash = p_token_hash
     AND revoked_at IS NULL
     AND (expires_at IS NULL OR expires_at > now());

  GET DIAGNOSTICS v_rows_updated = ROW_COUNT;
  RETURN (v_rows_updated > 0);
END;
$$;

-- 3. Grant execute on the capability-bound function to anon, authenticated, and service_role
GRANT EXECUTE ON FUNCTION public.profea_record_test_prep_share_download(text) TO anon, authenticated, service_role;
