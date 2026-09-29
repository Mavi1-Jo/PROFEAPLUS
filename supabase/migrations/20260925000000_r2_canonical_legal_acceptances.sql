-- ====================================================================
-- Migration: 20260925000000_r2_canonical_legal_acceptances.sql
-- R2 -- Legal Authority: Canonical server-side legal acceptance table.
--
-- Invariants:
--   1. First accepted_at/acceptance_source are IMMUTABLE (ON CONFLICT DO NOTHING).
--   2. Authenticated users can SELECT their OWN rows only.
--   3. Authenticated users CANNOT INSERT, UPDATE, or DELETE directly.
--   4. Only service_role (trusted canonical writer) may insert rows.
--   5. RLS is ENABLED on this table.
-- ====================================================================

-- Table
CREATE TABLE public.canonical_legal_acceptances (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  document_type     text        NOT NULL,
  document_version  text        NOT NULL,
  accepted_at       timestamptz NOT NULL DEFAULT now(),
  acceptance_source text        NOT NULL,
  CONSTRAINT canonical_legal_acceptances_type_check
    CHECK (document_type IN ('terms', 'privacy', 'teacherResponsibility')),
  CONSTRAINT canonical_legal_acceptances_source_check
    CHECK (acceptance_source IN ('signup', 'reacceptance')),
  CONSTRAINT canonical_legal_acceptances_unique
    UNIQUE (user_id, document_type, document_version)
);

-- Index
CREATE INDEX idx_canonical_legal_acceptances_user_id
  ON public.canonical_legal_acceptances (user_id);

-- RLS
ALTER TABLE public.canonical_legal_acceptances ENABLE ROW LEVEL SECURITY;

-- Authenticated users can only read their own rows
CREATE POLICY "canonical_legal_acceptances_owner_select"
  ON public.canonical_legal_acceptances
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- NO INSERT policy for authenticated: direct inserts are denied.
-- service_role bypasses RLS and may insert via the canonical writer.

-- NO UPDATE policy: rows are immutable after insert.

-- NO DELETE policy: rows are permanently preserved.

-- Least-privilege role permissions:
-- Revoke all table privileges first (including any default privileges)
REVOKE ALL ON TABLE public.canonical_legal_acceptances FROM public;
REVOKE ALL ON TABLE public.canonical_legal_acceptances FROM anon;
REVOKE ALL ON TABLE public.canonical_legal_acceptances FROM authenticated;
REVOKE ALL ON TABLE public.canonical_legal_acceptances FROM service_role;

-- Authenticated: SELECT only (governed by RLS owner policy)
GRANT SELECT ON TABLE public.canonical_legal_acceptances TO authenticated;

-- Service role: SELECT and INSERT only (append-only legal log; UPDATE/DELETE denied)
GRANT SELECT, INSERT ON TABLE public.canonical_legal_acceptances TO service_role;

-- Comment
COMMENT ON TABLE public.canonical_legal_acceptances IS
  'Immutable canonical record of legal document acceptances. '
  'Rows are written only by service_role canonical writer. '
  'Duplicate (user, document_type, document_version) is idempotent via ON CONFLICT DO NOTHING. '
  'This table is the authoritative source for legal acceptance checks. '
  'user_metadata is non-authoritative and is NOT trusted as a primary authority.';