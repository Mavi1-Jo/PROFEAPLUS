-- ====================================================================
-- MIGRATION: 20260922000000_p1_06_guardian_consent_links.sql
-- PURPOSE: P1-06 Teacher-Controlled Public Web Guardian Consent Capture
-- SCOPE: Teacher-only product orientation. Direct public atomic web page
--        for guardian consent without creating a Family portal or accounts.
-- ====================================================================

-- 1. Create guardian_consent_links table
CREATE TABLE IF NOT EXISTS public.guardian_consent_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz NULL,
  resolved_at timestamptz NULL,
  decision text NULL CHECK (decision IN ('GRANTED', 'REVOKED')),
  guardian_name_snapshot text NULL,
  guardian_phone_snapshot text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Indexes for performance and isolation
CREATE INDEX IF NOT EXISTS idx_guardian_consent_links_user_student
  ON public.guardian_consent_links(user_id, student_id);

CREATE INDEX IF NOT EXISTS idx_guardian_consent_links_token_hash
  ON public.guardian_consent_links(token_hash);

-- 3. Layer 1 Object Privileges (PostgREST)
REVOKE ALL ON TABLE public.guardian_consent_links FROM anon, public;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.guardian_consent_links TO authenticated, service_role;

-- 4. Layer 2 Row-Level Security (RLS)
ALTER TABLE public.guardian_consent_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "guardian_consent_links_teacher_select" ON public.guardian_consent_links;
CREATE POLICY "guardian_consent_links_teacher_select"
  ON public.guardian_consent_links
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "guardian_consent_links_teacher_insert" ON public.guardian_consent_links;
CREATE POLICY "guardian_consent_links_teacher_insert"
  ON public.guardian_consent_links
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "guardian_consent_links_teacher_update" ON public.guardian_consent_links;
CREATE POLICY "guardian_consent_links_teacher_update"
  ON public.guardian_consent_links
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "guardian_consent_links_teacher_delete" ON public.guardian_consent_links;
CREATE POLICY "guardian_consent_links_teacher_delete"
  ON public.guardian_consent_links
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- 5. Public RPC: Resolve Consent Link by Token Hash
-- Returns minimal pedagogical info for the public page without leaking RUT or unnecessary PII.
CREATE OR REPLACE FUNCTION public.profea_resolve_consent_link(p_token_hash text)
RETURNS TABLE (
  link_id uuid,
  student_first_name text,
  student_last_name text,
  course_name text,
  guardian_name text,
  guardian_phone text,
  guardian_relationship text,
  expires_at timestamptz,
  is_expired boolean,
  is_revoked boolean,
  is_resolved boolean,
  current_decision text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF p_token_hash IS NULL OR length(trim(p_token_hash)) < 32 THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    l.id AS link_id,
    s.first_name AS student_first_name,
    CASE 
      WHEN length(trim(s.last_name)) > 0 THEN substring(trim(s.last_name) from 1 for 1) || '.'
      ELSE ''
    END AS student_last_name,
    c.name AS course_name,
    s.guardian_name,
    s.guardian_phone,
    s.guardian_relationship,
    l.expires_at,
    (l.expires_at <= now()) AS is_expired,
    (l.revoked_at IS NOT NULL) AS is_revoked,
    (l.resolved_at IS NOT NULL) AS is_resolved,
    l.decision AS current_decision
  FROM public.guardian_consent_links l
  JOIN public.students s ON s.id = l.student_id AND s.user_id = l.user_id
  JOIN public.courses c ON c.id = s.course_id AND c.user_id = l.user_id
  WHERE l.token_hash = p_token_hash
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.profea_resolve_consent_link(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.profea_resolve_consent_link(text) TO anon, authenticated;

-- 6. Public RPC: Submit Consent Decision
-- Atomically registers the guardian's decision and updates the student record.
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
SET search_path = public, auth
AS $$
#variable_conflict use_column
DECLARE
  v_link RECORD;
  v_now timestamptz := now();
  v_clean_name text := NULLIF(trim(p_guardian_name), '');
  v_clean_phone text := NULLIF(trim(p_guardian_phone), '');
BEGIN
  IF p_token_hash IS NULL OR length(trim(p_token_hash)) < 32 THEN
    RAISE EXCEPTION 'INVALID_TOKEN: Token hash is missing or malformed';
  END IF;

  IF p_decision NOT IN ('GRANTED', 'REVOKED') THEN
    RAISE EXCEPTION 'INVALID_DECISION: Decision must be GRANTED or REVOKED';
  END IF;

  -- Lock the link record for update
  SELECT l.id, l.user_id, l.student_id, l.expires_at, l.revoked_at, l.resolved_at, l.decision
  INTO v_link
  FROM public.guardian_consent_links l
  WHERE l.token_hash = p_token_hash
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

  RETURN QUERY
  SELECT true AS success, p_decision AS decision, v_now AS resolved_at;
END;
$$;

REVOKE ALL ON FUNCTION public.profea_submit_consent_decision(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.profea_submit_consent_decision(text, text, text, text) TO anon, authenticated;
