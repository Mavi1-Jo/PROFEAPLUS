-- ====================================================================
-- Migration: 20260924110000_gate_a_consent_arcop_relational_safety.sql
-- Description: Independent Audit Remediation Gate A:
--   1. Finding A: Enforce fail-closed guardian consent default ('PENDING')
--   2. Finding B & C: Enforce statutory 30 calendar days deadline and trust-boundary
--      user_id derivation exclusively from auth.uid()
--   3. Finding D: Enforce post-S06 relational tenant foreign key isolation
--      for guardian_consent_links (student_id) and google_classroom_imports (target_course_id)
-- ====================================================================

-- --------------------------------------------------------------------
-- 1. FINDING A: Guardian Consent Default Hardening (Fail-Closed)
-- --------------------------------------------------------------------
ALTER TABLE public.students 
  ALTER COLUMN guardian_consent_status SET DEFAULT 'PENDING';

-- --------------------------------------------------------------------
-- 2. FINDING B & C: Public ARCOP Request Hardening
--    - Statutory deadline: 30 calendar days (Ley 21.719)
--    - Trust boundary: ignore caller-supplied p_user_id; derive strictly
--      from auth.uid() (or NULL if unauthenticated)
-- --------------------------------------------------------------------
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
  v_stored_right text;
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

  -- Validate right exercised (supports both CANCELACION and SUPRESION for compatibility)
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

  -- Validate details length
  IF p_details IS NULL OR length(trim(p_details)) < 10 THEN
    RAISE EXCEPTION 'DETAILS_INSUFFICIENT: La solicitud debe incluir una descripción clara (mínimo 10 caracteres)';
  END IF;

  -- Validate token hash length (SHA-256 hex = 64 chars)
  IF p_token_hash IS NULL OR length(p_token_hash) != 64 THEN
    RAISE EXCEPTION 'TOKEN_HASH_INVALID: Hash criptográfico inválido';
  END IF;

  -- Trust boundary: Set effective user_id STRICTLY from auth.uid()
  -- Caller-supplied p_user_id is NEVER trusted (prevents attacker assigning victim user_id)
  IF auth.uid() IS NOT NULL THEN
    v_effective_user_id := auth.uid();
  ELSE
    v_effective_user_id := NULL;
  END IF;

  -- Calculate statutory deadline (30 calendar days per Ley 21.719)
  v_deadline := v_received + INTERVAL '30 days';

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

REVOKE ALL ON FUNCTION public.profea_submit_arcop_request FROM public;
GRANT EXECUTE ON FUNCTION public.profea_submit_arcop_request TO anon, authenticated, service_role;

-- --------------------------------------------------------------------
-- 3. FINDING D: Post-S06 Relational Tenant Foreign Key Isolation
-- --------------------------------------------------------------------

-- A. guardian_consent_links (student_id MUST belong to auth.uid())
DROP POLICY IF EXISTS "guardian_consent_links_teacher_insert" ON public.guardian_consent_links;
CREATE POLICY "guardian_consent_links_teacher_insert"
  ON public.guardian_consent_links
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.id = guardian_consent_links.student_id
        AND s.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "guardian_consent_links_teacher_update" ON public.guardian_consent_links;
CREATE POLICY "guardian_consent_links_teacher_update"
  ON public.guardian_consent_links
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.id = guardian_consent_links.student_id
        AND s.user_id = auth.uid()
    )
  );

-- B. google_classroom_imports (target_course_id MUST belong to auth.uid() if set)
DROP POLICY IF EXISTS "google_classroom_imports_owner_all" ON public.google_classroom_imports;
CREATE POLICY "google_classroom_imports_owner_all"
  ON public.google_classroom_imports
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id AND
    (
      target_course_id IS NULL OR
      EXISTS (
        SELECT 1 FROM public.courses c
        WHERE c.id = google_classroom_imports.target_course_id
          AND c.user_id = auth.uid()
      )
    )
  );
