-- ============================================================
-- Migration: 20260922000001_p1_03_evidence_items.sql
-- Module: Evidence Center Docente / Portafolio Longitudinal (P1-03)
-- Complies strictly with Prompt Maestro v18 §182, TEACHER_ONLY orientation,
-- RLS tenant-binding, and child-table ownership validation.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.evidence_items (
  id                    uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id             uuid        NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  student_id            uuid        NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  title                 text        NOT NULL,
  evidence_type         text        NOT NULL,
  content               jsonb       NOT NULL DEFAULT '{}'::jsonb,
  curriculum_alignment  jsonb       NOT NULL DEFAULT '{"oa_ids": [], "skill_ids": [], "indicator_ids": []}'::jsonb,
  privacy_level         text        NOT NULL DEFAULT 'STANDARD',
  visibility            jsonb       NOT NULL DEFAULT '{"teacher": true, "utp": true, "family": false, "student": false, "leadership": false}'::jsonb,
  attachments           jsonb       NOT NULL DEFAULT '[]'::jsonb,
  metadata              jsonb       NOT NULL DEFAULT '{}'::jsonb,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT evidence_type_check CHECK (
    evidence_type IN (
      'ASSESSMENT_RESULT',
      'FORMATIVE_OBSERVATION',
      'STUDENT_WORK',
      'FEEDBACK_RECORD',
      'REINFORCEMENT_LOG',
      'ATTENDANCE_RECORD',
      'INTERVENTION_LOG',
      'MEETING_NOTES',
      'BEHAVIORAL_NOTE',
      'ACHIEVEMENT',
      'FLOW_EXECUTION'
    )
  ),

  CONSTRAINT privacy_level_check CHECK (
    privacy_level IN ('STANDARD', 'SENSITIVE', 'CONFIDENTIAL')
  )
);

-- Indexes for efficient timeline and course queries
CREATE INDEX IF NOT EXISTS idx_evidence_items_user_student
  ON public.evidence_items (user_id, student_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_evidence_items_course_student
  ON public.evidence_items (course_id, student_id);

CREATE INDEX IF NOT EXISTS idx_evidence_items_type
  ON public.evidence_items (user_id, evidence_type);

-- RLS Enforcement
ALTER TABLE public.evidence_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "evidence_items_select_own" ON public.evidence_items;
CREATE POLICY "evidence_items_select_own"
  ON public.evidence_items FOR SELECT
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "evidence_items_insert_own" ON public.evidence_items;
CREATE POLICY "evidence_items_insert_own"
  ON public.evidence_items FOR INSERT
  WITH CHECK (
    user_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.courses c
      WHERE c.id = evidence_items.course_id
        AND c.user_id = auth.uid()
    ) AND
    EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.id = evidence_items.student_id
        AND s.user_id = auth.uid()
        AND s.course_id = evidence_items.course_id
    )
  );

DROP POLICY IF EXISTS "evidence_items_update_own" ON public.evidence_items;
CREATE POLICY "evidence_items_update_own"
  ON public.evidence_items FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (
    user_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.courses c
      WHERE c.id = evidence_items.course_id
        AND c.user_id = auth.uid()
    ) AND
    EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.id = evidence_items.student_id
        AND s.user_id = auth.uid()
        AND s.course_id = evidence_items.course_id
    )
  );

DROP POLICY IF EXISTS "evidence_items_delete_own" ON public.evidence_items;
CREATE POLICY "evidence_items_delete_own"
  ON public.evidence_items FOR DELETE
  USING (user_id = auth.uid());

-- Permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON public.evidence_items TO authenticated;
GRANT ALL ON public.evidence_items TO service_role;
REVOKE ALL ON public.evidence_items FROM anon;
