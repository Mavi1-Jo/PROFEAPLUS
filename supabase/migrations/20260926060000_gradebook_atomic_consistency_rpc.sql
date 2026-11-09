-- ====================================================================
-- MIGRATION: 20260926060000_gradebook_atomic_consistency_rpc.sql
-- PURPOSE: P2-18 (Gradebook cross-table consistency)
-- HARDENING: Coordinate gradebook_entries and evaluation_students.grading_status
--            in a single PostgreSQL transaction with strict tenant derivation via auth.uid().
-- ====================================================================

CREATE OR REPLACE FUNCTION public.profea_save_gradebook_entry(
  p_course_id uuid,
  p_student_id uuid,
  p_evaluation_id uuid,
  p_evaluation_student_id uuid,
  p_status text DEFAULT 'draft',
  p_source text DEFAULT 'manual',
  p_grade_numeric numeric DEFAULT NULL,
  p_grade_text text DEFAULT NULL,
  p_weight numeric DEFAULT 1.0,
  p_teacher_feedback text DEFAULT NULL,
  p_assessment_submission_id uuid DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid;
  v_eval_student record;
  v_existing_entry_id uuid;
  v_grading_status text;
  v_entry_id uuid;
  v_evaluation_student_rows integer;
BEGIN
  -- 1. Derive authenticated teacher identity from auth context
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED: Operation requires authenticated session';
  END IF;

  -- 2. Validate domain constraints for status and source
  IF p_status NOT IN ('draft', 'pending_review', 'published', 'exempted', 'absent') THEN
    RAISE EXCEPTION 'INVALID_STATUS: Invalid gradebook status %', p_status;
  END IF;
  IF p_source NOT IN ('manual', 'submission', 'imported') THEN
    RAISE EXCEPTION 'INVALID_SOURCE: Invalid gradebook source %', p_source;
  END IF;

  -- 3. Verify tenant ownership & relational binding on evaluation_students
  SELECT id, user_id, course_id, student_id, evaluation_id
  INTO v_eval_student
  FROM public.evaluation_students
  WHERE id = p_evaluation_student_id
    AND user_id = v_user_id
    AND course_id = p_course_id
    AND student_id = p_student_id
    AND evaluation_id = p_evaluation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'RELATION_INVALID_OR_UNAUTHORIZED: Referenced evaluation student does not belong to authorized teacher scope';
  END IF;

  -- Verify course and evaluation also match caller user_id explicitly
  IF NOT EXISTS (
    SELECT 1 FROM public.courses WHERE id = p_course_id AND user_id = v_user_id
  ) OR NOT EXISTS (
    SELECT 1 FROM public.evaluations WHERE id = p_evaluation_id AND user_id = v_user_id
  ) OR NOT EXISTS (
    SELECT 1 FROM public.students WHERE id = p_student_id AND user_id = v_user_id AND course_id = p_course_id
  ) THEN
    RAISE EXCEPTION 'RELATION_INVALID_OR_UNAUTHORIZED: Inconsistent tenant scope for course, student, or evaluation';
  END IF;

  -- 4. Derive grading_status for evaluation_students
  CASE p_status
    WHEN 'published' THEN v_grading_status := 'graded';
    WHEN 'exempted' THEN v_grading_status := 'graded';
    WHEN 'pending_review' THEN v_grading_status := 'needs_teacher_approval';
    WHEN 'draft' THEN v_grading_status := 'not_started';
    WHEN 'absent' THEN v_grading_status := 'not_started';
    ELSE v_grading_status := 'not_started';
  END CASE;

  -- 5. Upsert gradebook_entries
  SELECT id INTO v_existing_entry_id
  FROM public.gradebook_entries
  WHERE evaluation_student_id = p_evaluation_student_id
    AND user_id = v_user_id
  FOR UPDATE;

  IF v_existing_entry_id IS NOT NULL THEN
    UPDATE public.gradebook_entries
    SET
      course_id = p_course_id,
      student_id = p_student_id,
      evaluation_id = p_evaluation_id,
      status = p_status,
      source = p_source,
      grade_numeric = p_grade_numeric,
      grade_text = p_grade_text,
      weight = COALESCE(p_weight, 1.0),
      teacher_feedback = p_teacher_feedback,
      assessment_submission_id = p_assessment_submission_id,
      metadata = COALESCE(p_metadata, '{}'::jsonb),
      updated_at = now()
    WHERE id = v_existing_entry_id
    RETURNING id INTO v_entry_id;
  ELSE
    INSERT INTO public.gradebook_entries (
      user_id,
      course_id,
      student_id,
      evaluation_id,
      evaluation_student_id,
      status,
      source,
      grade_numeric,
      grade_text,
      weight,
      teacher_feedback,
      assessment_submission_id,
      metadata,
      created_at,
      updated_at
    ) VALUES (
      v_user_id,
      p_course_id,
      p_student_id,
      p_evaluation_id,
      p_evaluation_student_id,
      p_status,
      p_source,
      p_grade_numeric,
      p_grade_text,
      COALESCE(p_weight, 1.0),
      p_teacher_feedback,
      p_assessment_submission_id,
      COALESCE(p_metadata, '{}'::jsonb),
      now(),
      now()
    )
    RETURNING id INTO v_entry_id;
  END IF;

  -- 6. Atomically update evaluation_students.grading_status in the same transaction
  UPDATE public.evaluation_students
  SET
    grading_status = v_grading_status,
    updated_at = now()
  WHERE id = p_evaluation_student_id
    AND user_id = v_user_id;

  -- Enforce zero-row guard: second write MUST affect exactly one row
  GET DIAGNOSTICS v_evaluation_student_rows = ROW_COUNT;
  IF v_evaluation_student_rows <> 1 THEN
    RAISE EXCEPTION 'GRADEBOOK_EVALUATION_STUDENT_TRANSITION_FAILED: Expected 1 affected row, got %', v_evaluation_student_rows;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'entry_id', v_entry_id,
    'grading_status', v_grading_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.profea_save_gradebook_entry(uuid, uuid, uuid, uuid, text, text, numeric, text, numeric, text, uuid, jsonb) FROM public, anon, service_role;
GRANT EXECUTE ON FUNCTION public.profea_save_gradebook_entry(uuid, uuid, uuid, uuid, text, text, numeric, text, numeric, text, uuid, jsonb) TO authenticated;
