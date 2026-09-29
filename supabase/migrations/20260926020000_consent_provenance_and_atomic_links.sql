-- ====================================================================
-- MIGRATION: 20260926020000_consent_provenance_and_atomic_links.sql
-- PURPOSE: R5.1 Remediation: Consent Provenance Event Model & Atomic Regeneration
-- FINDINGS: P2-08 (Consent provenance), P2-17 (Atomic link regeneration),
--           H-05 (Public consent payload bounds)
-- STANDARDS: R0.2 SET search_path = public, pg_temp; Least privilege grants
-- ====================================================================

-- 1. Create append-only student_consent_events table
CREATE TABLE IF NOT EXISTS public.student_consent_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  consent_status text NOT NULL CHECK (consent_status IN ('PENDING', 'GRANTED', 'REVOKED')),
  source text NOT NULL CHECK (source IN ('guardian_link', 'teacher_attestation', 'imported', 'admin')),
  link_id uuid NULL REFERENCES public.guardian_consent_links(id) ON DELETE SET NULL,
  actor_user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  notes text NULL,
  occurred_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Indexes for efficient lookup and audit isolation
CREATE INDEX IF NOT EXISTS idx_student_consent_events_student_id
  ON public.student_consent_events(student_id);

CREATE INDEX IF NOT EXISTS idx_student_consent_events_user_student
  ON public.student_consent_events(user_id, student_id);

CREATE INDEX IF NOT EXISTS idx_student_consent_events_occurred_at
  ON public.student_consent_events(occurred_at DESC);

-- 3. Layer 1 Privileges: Immutability & Provenance Integrity Enforced (R5.3 Section 10)
-- Direct INSERT, UPDATE and DELETE are strictly revoked for all roles including service_role.
-- Prevents fabricated provenance history; all writes must occur through trusted SECURITY DEFINER RPCs.
REVOKE ALL ON TABLE public.student_consent_events FROM anon, authenticated, service_role, public;
GRANT SELECT ON TABLE public.student_consent_events TO authenticated, service_role;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.student_consent_events FROM anon, authenticated, service_role, public;

-- 4. Layer 2 Row-Level Security (RLS)
ALTER TABLE public.student_consent_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "student_consent_events_teacher_select" ON public.student_consent_events;
CREATE POLICY "student_consent_events_teacher_select"
  ON public.student_consent_events
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "student_consent_events_teacher_insert" ON public.student_consent_events;
CREATE POLICY "student_consent_events_teacher_insert"
  ON public.student_consent_events
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.id = student_consent_events.student_id
        AND s.user_id = auth.uid()
    )
  );

-- 5. Atomic Link Regeneration RPC (P2-17)
-- Guarantees that revoking old links and inserting a new link happen in one atomic transaction.
-- If new link insertion fails, old link is NOT revoked.
CREATE OR REPLACE FUNCTION public.profea_regenerate_guardian_consent_link(
  p_student_id uuid,
  p_token_hash text,
  p_expires_at timestamptz
)
RETURNS TABLE (
  link_id uuid,
  student_id uuid,
  token_hash text,
  expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_caller_id uuid;
  v_student RECORD;
  v_now timestamptz := now();
  v_new_link_id uuid;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED: Autenticación requerida para generar enlaces de consentimiento';
  END IF;

  IF p_student_id IS NULL THEN
    RAISE EXCEPTION 'STUDENT_REQUIRED: ID del estudiante es requerido';
  END IF;

  IF p_token_hash IS NULL OR length(trim(p_token_hash)) != 64 OR p_token_hash !~* '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'INVALID_TOKEN_HASH: Hash de token inválido (requiere 64 caracteres hex)';
  END IF;

  IF p_expires_at IS NULL OR p_expires_at <= v_now THEN
    RAISE EXCEPTION 'INVALID_EXPIRY: La fecha de expiración debe ser futura';
  END IF;

  -- Verify student ownership with row lock
  SELECT s.id, s.course_id, s.guardian_consent_status
  INTO v_student
  FROM public.students s
  WHERE s.id = p_student_id AND s.user_id = v_caller_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'STUDENT_NOT_FOUND: Estudiante no encontrado o no pertenece al docente';
  END IF;

  -- Step 1: Revoke previous active, unresolved links for this student
  UPDATE public.guardian_consent_links
  SET
    revoked_at = v_now,
    updated_at = v_now
  WHERE user_id = v_caller_id
    AND student_id = p_student_id
    AND resolved_at IS NULL
    AND revoked_at IS NULL;

  -- Step 2: Insert new link
  INSERT INTO public.guardian_consent_links (
    user_id,
    student_id,
    token_hash,
    expires_at,
    created_at,
    updated_at
  ) VALUES (
    v_caller_id,
    p_student_id,
    lower(trim(p_token_hash)),
    p_expires_at,
    v_now,
    v_now
  )
  RETURNING id INTO v_new_link_id;

  -- Step 3: Transition student status to PENDING if not already PENDING
  IF v_student.guardian_consent_status != 'PENDING' THEN
    UPDATE public.students
    SET
      guardian_consent_status = 'PENDING'
    WHERE id = p_student_id AND user_id = v_caller_id;

    INSERT INTO public.student_consent_events (
      student_id,
      user_id,
      consent_status,
      source,
      link_id,
      actor_user_id,
      notes,
      occurred_at
    ) VALUES (
      p_student_id,
      v_caller_id,
      'PENDING',
      'teacher_attestation',
      v_new_link_id,
      v_caller_id,
      'Estado restablecido a PENDING tras regeneración de enlace',
      v_now
    );
  END IF;

  RETURN QUERY
  SELECT
    v_new_link_id AS link_id,
    p_student_id AS student_id,
    lower(trim(p_token_hash)) AS token_hash,
    p_expires_at AS expires_at;
END;
$$;

-- Least privilege: physical caller is authenticated teacher only
REVOKE ALL ON FUNCTION public.profea_regenerate_guardian_consent_link(uuid, text, timestamptz) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.profea_regenerate_guardian_consent_link(uuid, text, timestamptz) TO authenticated;

-- 6. Teacher Direct Attestation RPC (P2-08)
-- Authenticated, relationally isolated direct attestation with append-only provenance event.
CREATE OR REPLACE FUNCTION public.profea_attest_student_consent(
  p_student_id uuid,
  p_decision text,
  p_notes text DEFAULT NULL
)
RETURNS TABLE (
  success boolean,
  decision text,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_caller_id uuid;
  v_student RECORD;
  v_now timestamptz := now();
  v_clean_notes text := NULLIF(trim(p_notes), '');
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED: Autenticación requerida para atestar consentimiento';
  END IF;

  IF p_decision NOT IN ('GRANTED', 'REVOKED', 'PENDING') THEN
    RAISE EXCEPTION 'INVALID_DECISION: Decisión debe ser GRANTED, REVOKED o PENDING';
  END IF;

  IF v_clean_notes IS NOT NULL AND length(v_clean_notes) > 500 THEN
    RAISE EXCEPTION 'NOTES_EXCEEDS_BOUNDS: Las observaciones no pueden exceder 500 caracteres';
  END IF;

  -- Verify student ownership with row lock
  SELECT s.id, s.course_id, s.guardian_consent_status
  INTO v_student
  FROM public.students s
  WHERE s.id = p_student_id AND s.user_id = v_caller_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'STUDENT_NOT_FOUND: Estudiante no encontrado o no pertenece al docente';
  END IF;

  -- Step 1: Update student consent status
  UPDATE public.students
  SET
    guardian_consent_status = p_decision
  WHERE id = p_student_id AND user_id = v_caller_id;

  -- Step 2: Revoke active links if resolved directly
  IF p_decision IN ('GRANTED', 'REVOKED') THEN
    UPDATE public.guardian_consent_links
    SET
      revoked_at = v_now,
      updated_at = v_now
    WHERE user_id = v_caller_id
      AND student_id = p_student_id
      AND resolved_at IS NULL
      AND revoked_at IS NULL;
  END IF;

  -- Step 3: Write immutable provenance event
  INSERT INTO public.student_consent_events (
    student_id,
    user_id,
    consent_status,
    source,
    link_id,
    actor_user_id,
    notes,
    occurred_at
  ) VALUES (
    p_student_id,
    v_caller_id,
    p_decision,
    'teacher_attestation',
    NULL,
    v_caller_id,
    COALESCE(v_clean_notes, 'Atestación directa registrada por el docente'),
    v_now
  );

  RETURN QUERY
  SELECT true AS success, p_decision AS decision, v_now AS updated_at;
END;
$$;

-- Least privilege: physical caller is authenticated teacher only
REVOKE ALL ON FUNCTION public.profea_attest_student_consent(uuid, text, text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.profea_attest_student_consent(uuid, text, text) TO authenticated;

-- 7. Update Public Consent Decision RPC (P2-08, H-05)
-- Atomically writes provenance event source='guardian_link' and enforces payload bounds.
CREATE OR REPLACE FUNCTION public.profea_submit_consent_decision(
  p_token_hash text,
  p_decision text,
  p_guardian_name text DEFAULT NULL,
  p_guardian_phone text DEFAULT NULL
)
RETURNS TABLE (
  success boolean,
  decision text,
  resolved_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_link RECORD;
  v_now timestamptz := now();
  v_clean_name text := NULLIF(trim(p_guardian_name), '');
  v_clean_phone text := NULLIF(trim(p_guardian_phone), '');
BEGIN
  IF p_token_hash IS NULL OR length(trim(p_token_hash)) != 64 OR p_token_hash !~* '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'INVALID_TOKEN: Token hash is missing or malformed';
  END IF;

  IF p_decision NOT IN ('GRANTED', 'REVOKED') THEN
    RAISE EXCEPTION 'INVALID_DECISION: Decision must be GRANTED or REVOKED';
  END IF;

  -- Enforce payload bounds on guardian contact snapshots (H-05)
  IF v_clean_name IS NOT NULL AND length(v_clean_name) > 100 THEN
    RAISE EXCEPTION 'NAME_EXCEEDS_BOUNDS: El nombre del apoderado no puede exceder 100 caracteres';
  END IF;

  IF v_clean_phone IS NOT NULL AND length(v_clean_phone) > 30 THEN
    RAISE EXCEPTION 'PHONE_EXCEEDS_BOUNDS: El teléfono del apoderado no puede exceder 30 caracteres';
  END IF;

  -- Lock the link record for update
  SELECT l.id, l.user_id, l.student_id, l.expires_at, l.revoked_at, l.resolved_at, l.decision
  INTO v_link
  FROM public.guardian_consent_links l
  WHERE l.token_hash = lower(trim(p_token_hash))
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'LINK_NOT_FOUND: The requested consent link does not exist';
  END IF;

  IF v_link.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'LINK_REVOKED: This consent link has been revoked by the teacher';
  END IF;

  IF v_link.expires_at <= v_now THEN
    RAISE EXCEPTION 'LINK_EXPIRED: This consent link has expired';
  END IF;

  IF v_link.resolved_at IS NOT NULL THEN
    RAISE EXCEPTION 'LINK_ALREADY_RESOLVED: This consent link has already been resolved';
  END IF;

  -- Update the link audit state
  UPDATE public.guardian_consent_links
  SET
    resolved_at = v_now,
    decision = p_decision,
    guardian_name_snapshot = COALESCE(v_clean_name, guardian_name_snapshot),
    guardian_phone_snapshot = COALESCE(v_clean_phone, guardian_phone_snapshot),
    updated_at = v_now
  WHERE id = v_link.id;

  -- Update student record with new consent status and optional contact updates
  UPDATE public.students
  SET
    guardian_consent_status = p_decision,
    guardian_name = COALESCE(v_clean_name, guardian_name),
    guardian_phone = COALESCE(v_clean_phone, guardian_phone)
  WHERE id = v_link.student_id AND user_id = v_link.user_id;

  -- Write append-only provenance event atomically with source='guardian_link'
  INSERT INTO public.student_consent_events (
    student_id,
    user_id,
    consent_status,
    source,
    link_id,
    actor_user_id,
    notes,
    occurred_at
  ) VALUES (
    v_link.student_id,
    v_link.user_id,
    p_decision,
    'guardian_link',
    v_link.id,
    NULL,
    'Registrado vía enlace público familiar seguro',
    v_now
  );

  RETURN QUERY
  SELECT true AS success, p_decision AS decision, v_now AS resolved_at;
END;
$$;

-- Least privilege: public portal callers are anon and authenticated
REVOKE ALL ON FUNCTION public.profea_submit_consent_decision(text, text, text, text) FROM PUBLIC, service_role;
GRANT EXECUTE ON FUNCTION public.profea_submit_consent_decision(text, text, text, text) TO anon, authenticated;
