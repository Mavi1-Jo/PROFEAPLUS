-- ====================================================================
-- MIGRATION: 20260922010000_p2_04_data_subject_requests.sql
-- PURPOSE: P2-04 ARCOP Data Subject Rights Portal (Chile Law 21.719)
-- SCOPE: Teacher product privacy self-service under statutory 15-day SLA.
-- ====================================================================

-- 1. Create data_subject_requests table
CREATE TABLE IF NOT EXISTS public.data_subject_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  requester_email text NOT NULL,
  requester_name text NOT NULL,
  requester_type text NOT NULL CHECK (requester_type IN ('DOCENTE', 'APODERADO', 'ESTUDIANTE', 'OTRO')),
  right_exercised text NOT NULL CHECK (
    right_exercised IN (
      'ACCESO',
      'RECTIFICACION',
      'CANCELACION',
      'OPOSICION',
      'PORTABILIDAD',
      'BLOQUEO',
      'OPOSICION_PERFILADO'
    )
  ),
  details text NOT NULL,
  status text NOT NULL DEFAULT 'RECEIVED' CHECK (
    status IN (
      'RECEIVED',
      'UNDER_REVIEW',
      'COMPLETED',
      'PARTIALLY_COMPLETED',
      'DENIED'
    )
  ),
  token_hash text NOT NULL UNIQUE,
  received_at timestamptz NOT NULL DEFAULT now(),
  deadline_at timestamptz NOT NULL,
  resolution jsonb NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Indexes for fast lookup and integrity
CREATE INDEX IF NOT EXISTS idx_data_subject_requests_user_id
  ON public.data_subject_requests(user_id);

CREATE INDEX IF NOT EXISTS idx_data_subject_requests_token_hash
  ON public.data_subject_requests(token_hash);

CREATE INDEX IF NOT EXISTS idx_data_subject_requests_email
  ON public.data_subject_requests(requester_email);

-- 3. Layer 1 Object Privileges (PostgREST)
REVOKE ALL ON TABLE public.data_subject_requests FROM anon, public;
GRANT SELECT, INSERT, UPDATE ON TABLE public.data_subject_requests TO authenticated, service_role;

-- 4. Layer 2 Row-Level Security (RLS)
ALTER TABLE public.data_subject_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "data_subject_requests_tenant_select" ON public.data_subject_requests;
CREATE POLICY "data_subject_requests_tenant_select"
  ON public.data_subject_requests
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "data_subject_requests_tenant_insert" ON public.data_subject_requests;
CREATE POLICY "data_subject_requests_tenant_insert"
  ON public.data_subject_requests
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- 5. Helper Function: Calculate 15 Business Days Statutory Deadline (Ley 21.719)
CREATE OR REPLACE FUNCTION public.profea_calculate_business_deadline(
  p_start_date timestamptz,
  p_business_days integer DEFAULT 15
)
RETURNS timestamptz
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_current date := p_start_date::date;
  v_added integer := 0;
  v_dow integer;
BEGIN
  WHILE v_added < p_business_days LOOP
    v_current := v_current + 1;
    v_dow := EXTRACT(DOW FROM v_current);
    -- 0 = Sunday, 6 = Saturday in Postgres
    IF v_dow != 0 AND v_dow != 6 THEN
      v_added := v_added + 1;
    END IF;
  END LOOP;
  RETURN (v_current::text || ' ' || (p_start_date::time)::text)::timestamptz;
END;
$$;

-- 6. Public RPC: Submit ARCOP Request (SECURITY DEFINER)
-- Allows public data subjects to exercise statutory privacy rights safely.
CREATE OR REPLACE FUNCTION public.profea_submit_arcop_request(
  p_requester_email text,
  p_requester_name text,
  p_requester_type text,
  p_right_exercised text,
  p_details text,
  p_token_hash text,
  p_user_id uuid DEFAULT NULL
)
RETURNS TABLE (
  request_id uuid,
  request_status text,
  received_at timestamptz,
  deadline_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_effective_user_id uuid := NULL;
  v_deadline timestamptz;
  v_new_id uuid;
  v_received timestamptz := now();
BEGIN
  -- Validate email format
  IF p_requester_email IS NULL OR p_requester_email !~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
    RAISE EXCEPTION 'EMAIL_INVALID: Formato de correo electrónico inválido';
  END IF;

  -- Validate requester name
  IF p_requester_name IS NULL OR length(trim(p_requester_name)) < 2 THEN
    RAISE EXCEPTION 'NAME_REQUIRED: El nombre del titular es requerido';
  END IF;

  -- Validate requester type
  IF p_requester_type NOT IN ('DOCENTE', 'APODERADO', 'ESTUDIANTE', 'OTRO') THEN
    RAISE EXCEPTION 'REQUESTER_TYPE_INVALID: Tipo de solicitante inválido';
  END IF;

  -- Validate right exercised
  IF p_right_exercised NOT IN (
    'ACCESO',
    'RECTIFICACION',
    'CANCELACION',
    'OPOSICION',
    'PORTABILIDAD',
    'BLOQUEO',
    'OPOSICION_PERFILADO'
  ) THEN
    RAISE EXCEPTION 'RIGHT_INVALID: Derecho ARCOP no reconocido';
  END IF;

  -- Validate details length
  IF p_details IS NULL OR length(trim(p_details)) < 10 THEN
    RAISE EXCEPTION 'DETAILS_INSUFFICIENT: La solicitud debe incluir una descripción clara (mínimo 10 caracteres)';
  END IF;

  -- Validate token hash length (SHA-256 hex = 64 chars)
  IF p_token_hash IS NULL OR length(p_token_hash) != 64 THEN
    RAISE EXCEPTION 'TOKEN_HASH_INVALID: Hash criptográfico inválido';
  END IF;

  -- Set effective user_id if authenticated
  IF auth.uid() IS NOT NULL THEN
    v_effective_user_id := auth.uid();
  ELSIF p_user_id IS NOT NULL THEN
    v_effective_user_id := p_user_id;
  END IF;

  -- Calculate statutory deadline (15 business days per Ley 21.719)
  v_deadline := public.profea_calculate_business_deadline(v_received, 15);

  -- Insert record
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
    p_right_exercised,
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

REVOKE ALL ON FUNCTION public.profea_submit_arcop_request FROM public;
GRANT EXECUTE ON FUNCTION public.profea_submit_arcop_request TO anon, authenticated, service_role;

-- 7. Public RPC: Check Status by Token Hash (PII-Safe)
-- Returns public tracking information without leaking personal identifiers.
CREATE OR REPLACE FUNCTION public.profea_get_arcop_status(p_token_hash text)
RETURNS TABLE (
  request_id uuid,
  right_exercised text,
  requester_type text,
  status text,
  received_at timestamptz,
  deadline_at timestamptz,
  resolved_at timestamptz,
  outcome text,
  action_summary text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF p_token_hash IS NULL OR length(p_token_hash) != 64 THEN
    RAISE EXCEPTION 'INVALID_TOKEN: Token de consulta inválido';
  END IF;

  RETURN QUERY
  SELECT
    r.id AS request_id,
    r.right_exercised,
    r.requester_type,
    r.status,
    r.received_at,
    r.deadline_at,
    (r.resolution->>'resolved_at')::timestamptz AS resolved_at,
    (r.resolution->>'outcome')::text AS outcome,
    (r.resolution->>'action_summary')::text AS action_summary
  FROM public.data_subject_requests r
  WHERE r.token_hash = lower(trim(p_token_hash));
END;
$$;

REVOKE ALL ON FUNCTION public.profea_get_arcop_status FROM public;
GRANT EXECUTE ON FUNCTION public.profea_get_arcop_status TO anon, authenticated, service_role;
