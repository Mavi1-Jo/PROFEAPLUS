-- ====================================================================
-- MIGRATION: 20260926030000_arcop_atomic_rate_limited_submit.sql
-- PURPOSE: R5.1 Remediation: ARCOP Public Input Bounds & Durable Rate-Limiting
-- FINDINGS: P2-03 (ARCOP public input bounds + durable abuse/rate control),
--           H-05 (Public bounds)
-- STANDARDS: R0.2 SET search_path = public, pg_temp; Least privilege grants
-- ====================================================================

-- 1. Create durable rate-limiting table for ARCOP submissions
-- Minimized: stores HMAC fingerprint only; NEVER persists raw IP addresses.
CREATE TABLE IF NOT EXISTS public.arcop_rate_limit_buckets (
  fingerprint text PRIMARY KEY,
  request_count integer NOT NULL DEFAULT 1,
  window_start timestamptz NOT NULL DEFAULT now(),
  last_request_at timestamptz NOT NULL DEFAULT now()
);

-- Layer 1 Object Privileges: Strictly server-only / SECURITY DEFINER
REVOKE ALL ON TABLE public.arcop_rate_limit_buckets FROM anon, authenticated, public;
GRANT ALL ON TABLE public.arcop_rate_limit_buckets TO service_role;

-- Layer 2 Row-Level Security
ALTER TABLE public.arcop_rate_limit_buckets ENABLE ROW LEVEL SECURITY;
-- No policies granted to anon or authenticated (PostgreSQL denies direct access)

-- 2. Drop legacy function signature to ensure single canonical RPC
DROP FUNCTION IF EXISTS public.profea_submit_arcop_request(text, text, text, text, text, text, uuid);

-- 3. Guarded ARCOP Submission RPC
-- Atomically:
--   - Validates normalized bounded payload (P2-03, H-05)
--   - Checks and records rate-limit consumption durably (P2-03)
--   - Inserts ARCOP petition without leaking raw IP or internal database errors
CREATE OR REPLACE FUNCTION public.profea_submit_arcop_request(
  p_requester_email text,
  p_requester_name text,
  p_requester_type text,
  p_right_exercised text,
  p_details text,
  p_token_hash text,
  p_user_id uuid DEFAULT NULL,
  p_fingerprint text DEFAULT NULL
)
RETURNS TABLE (
  request_id uuid,
  request_status text,
  received_at timestamptz,
  deadline_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_effective_user_id uuid := NULL;
  v_effective_fingerprint text;
  v_deadline timestamptz;
  v_new_id uuid;
  v_received timestamptz := now();
  v_stored_right text;
  v_bucket_count integer;
  v_bucket_start timestamptz;
  v_max_requests integer := 5;
  v_window_interval interval := INTERVAL '15 minutes';
BEGIN
  -- ------------------------------------------------------------------
  -- 1. BOUNDED PAYLOAD VALIDATIONS (Findings P2-03 & H-05)
  -- ------------------------------------------------------------------

  -- Validate requester email: bounded length [5, 254] and RFC regex
  IF p_requester_email IS NULL OR length(trim(p_requester_email)) < 5 THEN
    RAISE EXCEPTION 'EMAIL_INVALID: Formato de correo electrónico inválido';
  END IF;

  IF length(trim(p_requester_email)) > 254 THEN
    RAISE EXCEPTION 'EMAIL_EXCEEDS_BOUNDS: El correo electrónico excede el límite de 254 caracteres';
  END IF;

  IF p_requester_email !~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
    RAISE EXCEPTION 'EMAIL_INVALID: Formato de correo electrónico inválido';
  END IF;

  -- Validate requester name: bounded length [2, 100]
  IF p_requester_name IS NULL OR length(trim(p_requester_name)) < 2 THEN
    RAISE EXCEPTION 'NAME_REQUIRED: El nombre del titular es requerido';
  END IF;

  IF length(trim(p_requester_name)) > 100 THEN
    RAISE EXCEPTION 'NAME_EXCEEDS_BOUNDS: El nombre excede el largo máximo permitido (100 caracteres)';
  END IF;

  -- Validate requester type enum
  IF p_requester_type NOT IN ('DOCENTE', 'APODERADO', 'ESTUDIANTE', 'OTRO') THEN
    RAISE EXCEPTION 'REQUESTER_TYPE_INVALID: Tipo de solicitante inválido';
  END IF;

  -- Validate right exercised enum
  IF p_right_exercised NOT IN (
    'ACCESO',
    'RECTIFICACION',
    'CANCELACION',
    'SUPRESION',
    'OPOSICION',
    'PORTABILIDAD',
    'BLOQUEO',
    'OPOSICION_PERFILADO'
  ) THEN
    RAISE EXCEPTION 'RIGHT_INVALID: Derecho ARCOP no reconocido';
  END IF;

  -- Map public SUPRESION to CANCELACION compatibility identifier for internal storage
  IF p_right_exercised = 'SUPRESION' THEN
    v_stored_right := 'CANCELACION';
  ELSE
    v_stored_right := p_right_exercised;
  END IF;

  -- Validate details length: bounded [10, 2000]
  IF p_details IS NULL OR length(trim(p_details)) < 10 THEN
    RAISE EXCEPTION 'DETAILS_INSUFFICIENT: La solicitud debe incluir una descripción clara (mínimo 10 caracteres)';
  END IF;

  IF length(trim(p_details)) > 2000 THEN
    RAISE EXCEPTION 'DETAILS_EXCEEDS_BOUNDS: La descripción excede el límite máximo permitido (2000 caracteres)';
  END IF;

  -- Validate token hash length (SHA-256 hex = 64 chars)
  IF p_token_hash IS NULL OR length(trim(p_token_hash)) != 64 OR p_token_hash !~* '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'TOKEN_HASH_INVALID: Hash criptográfico inválido';
  END IF;

  -- ------------------------------------------------------------------
  -- 2. DURABLE ATOMIC RATE LIMITING (Finding P2-03)
  -- Uses server-supplied HMAC fingerprint; fallback to token_hash if omitted.
  -- Raw IP is NEVER stored.
  -- ------------------------------------------------------------------
  IF p_fingerprint IS NOT NULL AND length(trim(p_fingerprint)) = 64 AND p_fingerprint ~* '^[0-9a-f]{64}$' THEN
    v_effective_fingerprint := lower(trim(p_fingerprint));
  ELSE
    v_effective_fingerprint := lower(trim(p_token_hash));
  END IF;

  -- Lock bucket row for update (serializes concurrent submissions for same identity)
  SELECT request_count, window_start
  INTO v_bucket_count, v_bucket_start
  FROM public.arcop_rate_limit_buckets
  WHERE fingerprint = v_effective_fingerprint
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.arcop_rate_limit_buckets (
      fingerprint, request_count, window_start, last_request_at
    ) VALUES (
      v_effective_fingerprint, 1, v_received, v_received
    );
  ELSE
    IF v_received >= v_bucket_start + v_window_interval THEN
      -- Active window expired: reset window and count to 1
      UPDATE public.arcop_rate_limit_buckets
      SET request_count = 1,
          window_start = v_received,
          last_request_at = v_received
      WHERE fingerprint = v_effective_fingerprint;
    ELSE
      -- Inside active window: enforce rate limit
      IF v_bucket_count >= v_max_requests THEN
        RAISE EXCEPTION 'RATE_LIMIT_EXCEEDED: Demasiadas solicitudes. Intenta nuevamente más tarde.';
      END IF;

      UPDATE public.arcop_rate_limit_buckets
      SET request_count = request_count + 1,
          last_request_at = v_received
      WHERE fingerprint = v_effective_fingerprint;
    END IF;
  END IF;

  -- ------------------------------------------------------------------
  -- 3. TRUST BOUNDARY: Effective user ID strictly from auth.uid()
  -- ------------------------------------------------------------------
  IF auth.uid() IS NOT NULL THEN
    v_effective_user_id := auth.uid();
  ELSE
    v_effective_user_id := NULL;
  END IF;

  -- Statutory deadline: 30 calendar days per Ley 21.719
  v_deadline := v_received + INTERVAL '30 days';

  -- ------------------------------------------------------------------
  -- 4. INSERT RECORD ATOMICALLY
  -- ------------------------------------------------------------------
  INSERT INTO public.data_subject_requests (
    user_id,
    requester_email,
    requester_name,
    requester_type,
    right_exercised,
    details,
    token_hash,
    received_at,
    deadline_at,
    status
  ) VALUES (
    v_effective_user_id,
    lower(trim(p_requester_email)),
    trim(p_requester_name),
    p_requester_type,
    v_stored_right,
    trim(p_details),
    lower(trim(p_token_hash)),
    v_received,
    v_deadline,
    'RECEIVED'
  )
  RETURNING id INTO v_new_id;

  RETURN QUERY
  SELECT
    v_new_id AS request_id,
    'RECEIVED'::text AS request_status,
    v_received AS received_at,
    v_deadline AS deadline_at;
END;
$$;

-- Least privilege: strictly server-only callable via trusted service_role (R5.3)
-- Prevents untrusted anon/authenticated callers from bypassing rate-limiting by rotating caller-chosen fingerprints
REVOKE ALL ON FUNCTION public.profea_submit_arcop_request(text, text, text, text, text, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.profea_submit_arcop_request(text, text, text, text, text, text, uuid, text) TO service_role;
