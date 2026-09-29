-- ====================================================================
-- MIGRATION: 20260926050000_atomic_export_quota_and_download_limits.sql
-- PURPOSE: P2-13 (Atomic test prep download cap) & P2-14 (Atomic export quota reservation)
-- HARDENING: Concurrency serialization via advisory lock, atomic state transition,
--            storage join from test_prep_exports, service_role execution only.
-- ====================================================================

-- 1. Table: export_quota_reservations
CREATE TABLE IF NOT EXISTS public.export_quota_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  resource_type text NOT NULL DEFAULT 'exports',
  status text NOT NULL CHECK (status IN ('RESERVED', 'COMPLETED', 'RELEASED')),
  month_window text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  finalized_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_export_quota_reservations_user_window_status
  ON public.export_quota_reservations (user_id, month_window, status);

ALTER TABLE public.export_quota_reservations ENABLE ROW LEVEL SECURITY;

-- Explicitly revoke all direct mutations from anon and authenticated
REVOKE ALL ON TABLE public.export_quota_reservations FROM public, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.export_quota_reservations TO service_role;

-- 2. Function: profea_reserve_export_quota
CREATE OR REPLACE FUNCTION public.profea_reserve_export_quota(
  p_user_id uuid,
  p_resource_type text DEFAULT 'exports',
  p_limit int DEFAULT 5
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_is_free boolean;
  v_month_window text;
  v_active_count int;
  v_reservation_id uuid;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'p_user_id cannot be null';
  END IF;

  -- Transactional advisory lock on user to serialize concurrent reservation requests
  PERFORM pg_advisory_xact_lock(hashtext('export_quota_' || p_user_id::text));

  v_is_free := public.is_free_user(p_user_id);
  v_month_window := to_char(now() AT TIME ZONE 'utc', 'YYYY-MM');

  IF NOT v_is_free THEN
    -- Paid / Admin user has unlimited quota
    v_reservation_id := gen_random_uuid();
    INSERT INTO public.export_quota_reservations (
      id, user_id, resource_type, status, month_window, created_at
    ) VALUES (
      v_reservation_id, p_user_id, COALESCE(p_resource_type, 'exports'), 'RESERVED', v_month_window, now()
    );

    RETURN jsonb_build_object(
      'allowed', true,
      'reservation_id', v_reservation_id,
      'is_free', false
    );
  END IF;

  -- For Free user, calculate active quota consumption in current month
  -- Active count = COMPLETED + active RESERVED
  SELECT count(*) INTO v_active_count
  FROM public.export_quota_reservations
  WHERE user_id = p_user_id
    AND month_window = v_month_window
    AND status IN ('RESERVED', 'COMPLETED');

  IF v_active_count >= COALESCE(p_limit, 5) THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'QUOTA_EXCEEDED',
      'current_count', v_active_count,
      'max_allowed', COALESCE(p_limit, 5),
      'message', 'Alcanzaste el límite de exportaciones del plan Gratis (5 al mes).'
    );
  END IF;

  v_reservation_id := gen_random_uuid();
  INSERT INTO public.export_quota_reservations (
    id, user_id, resource_type, status, month_window, created_at
  ) VALUES (
    v_reservation_id, p_user_id, COALESCE(p_resource_type, 'exports'), 'RESERVED', v_month_window, now()
  );

  RETURN jsonb_build_object(
    'allowed', true,
    'reservation_id', v_reservation_id,
    'is_free', true,
    'current_count', v_active_count + 1,
    'max_allowed', COALESCE(p_limit, 5)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.profea_reserve_export_quota(uuid, text, int) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.profea_reserve_export_quota(uuid, text, int) TO service_role;

-- 3. Function: profea_complete_export_quota
CREATE OR REPLACE FUNCTION public.profea_complete_export_quota(
  p_reservation_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_res record;
BEGIN
  IF p_reservation_id IS NULL THEN
    RAISE EXCEPTION 'p_reservation_id cannot be null';
  END IF;

  SELECT id, user_id, status
  INTO v_res
  FROM public.export_quota_reservations
  WHERE id = p_reservation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'reason', 'RESERVATION_NOT_FOUND'
    );
  END IF;

  IF v_res.status = 'COMPLETED' THEN
    RETURN jsonb_build_object(
      'success', false,
      'reason', 'ALREADY_COMPLETED'
    );
  END IF;

  IF v_res.status != 'RESERVED' THEN
    RETURN jsonb_build_object(
      'success', false,
      'reason', 'INVALID_STATE_TRANSITION',
      'current_status', v_res.status
    );
  END IF;

  UPDATE public.export_quota_reservations
  SET status = 'COMPLETED',
      finalized_at = now()
  WHERE id = p_reservation_id;

  RETURN jsonb_build_object(
    'success', true,
    'reservation_id', p_reservation_id,
    'status', 'COMPLETED'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.profea_complete_export_quota(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.profea_complete_export_quota(uuid) TO service_role;

-- 4. Function: profea_release_export_quota
CREATE OR REPLACE FUNCTION public.profea_release_export_quota(
  p_reservation_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_res record;
BEGIN
  IF p_reservation_id IS NULL THEN
    RAISE EXCEPTION 'p_reservation_id cannot be null';
  END IF;

  SELECT id, user_id, status
  INTO v_res
  FROM public.export_quota_reservations
  WHERE id = p_reservation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'reason', 'RESERVATION_NOT_FOUND'
    );
  END IF;

  IF v_res.status = 'COMPLETED' THEN
    RETURN jsonb_build_object(
      'success', false,
      'reason', 'COMPLETED_CANNOT_BE_RELEASED'
    );
  END IF;

  IF v_res.status = 'RELEASED' THEN
    RETURN jsonb_build_object(
      'success', false,
      'reason', 'ALREADY_RELEASED'
    );
  END IF;

  IF v_res.status != 'RESERVED' THEN
    RETURN jsonb_build_object(
      'success', false,
      'reason', 'INVALID_STATE_TRANSITION',
      'current_status', v_res.status
    );
  END IF;

  UPDATE public.export_quota_reservations
  SET status = 'RELEASED',
      finalized_at = now()
  WHERE id = p_reservation_id;

  RETURN jsonb_build_object(
    'success', true,
    'reservation_id', p_reservation_id,
    'status', 'RELEASED'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.profea_release_export_quota(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.profea_release_export_quota(uuid) TO service_role;

-- 5. Function: profea_consume_test_prep_download
CREATE OR REPLACE FUNCTION public.profea_consume_test_prep_download(
  p_token_hash text
)
RETURNS TABLE (
  link_id uuid,
  document_title text,
  subject text,
  level text,
  export_id uuid,
  storage_bucket text,
  storage_path text,
  download_count integer,
  max_downloads integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_link_id uuid;
BEGIN
  IF p_token_hash IS NULL OR length(btrim(p_token_hash)) < 10 THEN
    RETURN;
  END IF;

  -- Atomically lock share link row with eligibility checks
  SELECT l.id INTO v_link_id
  FROM public.test_prep_share_links l
  WHERE l.token_hash = p_token_hash
    AND l.revoked_at IS NULL
    AND (l.expires_at IS NULL OR l.expires_at > now())
    AND (l.max_downloads IS NULL OR l.download_count < l.max_downloads)
  FOR UPDATE;

  IF v_link_id IS NULL THEN
    RETURN;
  END IF;

  -- Atomically increment download_count with qualified table reference to avoid PL/pgSQL variable ambiguity
  UPDATE public.test_prep_share_links AS tpsl
  SET download_count = tpsl.download_count + 1,
      last_accessed_at = now()
  WHERE tpsl.id = v_link_id;

  -- Return legitimate storage metadata joined from test_prep_exports
  RETURN QUERY
  SELECT
    l.id AS link_id,
    d.title AS document_title,
    d.subject AS subject,
    d.level AS level,
    e.id AS export_id,
    e.storage_bucket AS storage_bucket,
    e.storage_path AS storage_path,
    l.download_count AS download_count,
    l.max_downloads AS max_downloads
  FROM public.test_prep_share_links l
  JOIN public.test_prep_documents d
    ON d.id = l.document_id
   AND d.user_id = l.user_id
  JOIN public.test_prep_exports e
    ON e.id = l.export_id
   AND e.document_id = l.document_id
   AND e.user_id = l.user_id
  WHERE l.id = v_link_id
    AND d.status IN ('generated', 'reviewed')
    AND e.status = 'ready'
    AND e.deleted_at IS NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.profea_consume_test_prep_download(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.profea_consume_test_prep_download(text) TO service_role;
