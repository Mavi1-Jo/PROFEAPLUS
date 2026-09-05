-- AE1-P1: Atomic Assessment Graded Outbox Migration
-- Function: public.approve_and_sync_grading(uuid, numeric)
-- Atomically emits assessment.graded outbox event upon initial grading approval

CREATE OR REPLACE FUNCTION public.approve_and_sync_grading(
    p_grading_record_id uuid,
    p_approved_score numeric
) RETURNS jsonb AS $$
DECLARE
    v_user_id uuid;
    v_status text;
    v_course_id uuid;
    v_student_id uuid;
    v_evaluation_id uuid;
    v_submission_id uuid;
    v_rubric_id uuid;
    v_feedback text;
    v_max_score numeric;
    v_already_approved boolean;
    v_existing_approved_score numeric;
    v_eval_student_id uuid;
    v_gradebook_id uuid;
    v_uid uuid := auth.uid();
BEGIN
    IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
    IF p_approved_score IS NULL THEN RAISE EXCEPTION 'Cannot approve without a score'; END IF;
    IF p_approved_score < 0 THEN RAISE EXCEPTION 'Score cannot be negative'; END IF;

    SELECT user_id, status, course_id, student_id, evaluation_id, submission_id, rubric_id, teacher_edited_feedback, approved_score
    INTO v_user_id, v_status, v_course_id, v_student_id, v_evaluation_id, v_submission_id, v_rubric_id, v_feedback, v_existing_approved_score
    FROM public.grading_records
    WHERE id = p_grading_record_id FOR UPDATE;

    IF NOT FOUND THEN RAISE EXCEPTION 'Record not found'; END IF;
    IF v_user_id != v_uid THEN RAISE EXCEPTION 'Forbidden'; END IF;

    IF NOT EXISTS (SELECT 1 FROM public.courses WHERE id = v_course_id AND user_id = v_uid) THEN
        RAISE EXCEPTION 'Forbidden course';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.students WHERE id = v_student_id AND user_id = v_uid) THEN
        RAISE EXCEPTION 'Forbidden student';
    END IF;

    IF v_status = 'archived' THEN RAISE EXCEPTION 'Cannot approve archived record'; END IF;

    v_already_approved := (v_status = 'approved');

    IF v_already_approved AND p_approved_score != v_existing_approved_score THEN
        RAISE EXCEPTION 'Cannot change score of already approved record';
    END IF;

    SELECT max_score INTO v_max_score FROM public.evaluations WHERE id = v_evaluation_id AND course_id = v_course_id;
    IF v_max_score IS NULL THEN RAISE EXCEPTION 'Evaluation max_score is missing'; END IF;
    IF p_approved_score > v_max_score THEN RAISE EXCEPTION 'Score exceeds evaluation max_score'; END IF;

    SELECT id INTO v_eval_student_id FROM public.evaluation_students WHERE evaluation_id = v_evaluation_id AND student_id = v_student_id;
    IF v_eval_student_id IS NULL THEN
        RAISE EXCEPTION 'Student is not assigned to this evaluation';
    END IF;

    PERFORM pg_advisory_xact_lock(
      hashtextextended(v_evaluation_id::text || ':' || v_student_id::text, 0)
    );

    IF v_rubric_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.teacher_rubrics WHERE id = v_rubric_id AND user_id = v_uid) THEN
        RAISE EXCEPTION 'Forbidden rubric';
    END IF;

    -- 1. Update grading_records
    IF NOT v_already_approved THEN
        UPDATE public.grading_records
        SET status = 'approved',
            approved_score = p_approved_score,
            approved_at = COALESCE(approved_at, now()),
            archived_at = NULL,
            updated_at = now()
        WHERE id = p_grading_record_id;
    END IF;

    -- 2. Upsert assessment_submissions
    SELECT id INTO v_submission_id
    FROM public.assessment_submissions
    WHERE evaluation_id = v_evaluation_id AND student_id = v_student_id AND user_id = v_uid
    FOR UPDATE;

    IF v_submission_id IS NOT NULL THEN
        UPDATE public.assessment_submissions
        SET grade_numeric = p_approved_score,
            teacher_feedback = COALESCE(v_feedback, teacher_feedback),
            submission_status = 'submitted',
            submitted_at = COALESCE(submitted_at, now()),
            updated_at = now()
        WHERE id = v_submission_id AND user_id = v_uid;
    ELSE
        INSERT INTO public.assessment_submissions (
            user_id, evaluation_id, evaluation_student_id, course_id, student_id,
            grade_numeric, teacher_feedback, submission_status, submitted_at, created_at, updated_at
        ) VALUES (
            v_uid, v_evaluation_id, v_eval_student_id, v_course_id, v_student_id,
            p_approved_score, v_feedback, 'submitted', now(), now(), now()
        ) RETURNING id INTO v_submission_id;
    END IF;

    UPDATE public.grading_records
    SET submission_id = v_submission_id
    WHERE id = p_grading_record_id AND submission_id IS NULL;

    -- 3. Update evaluation_students
    UPDATE public.evaluation_students
    SET grading_status = 'graded',
        submission_status = 'submitted',
        updated_at = now()
    WHERE id = v_eval_student_id AND user_id = v_uid;

    -- 4. Upsert gradebook_entries
    SELECT id INTO v_gradebook_id
    FROM public.gradebook_entries
    WHERE evaluation_id = v_evaluation_id AND student_id = v_student_id AND user_id = v_uid
    FOR UPDATE;

    IF v_gradebook_id IS NOT NULL THEN
        UPDATE public.gradebook_entries
        SET grade_numeric = p_approved_score,
            status = 'published',
            source = 'submission',
            teacher_feedback = COALESCE(v_feedback, teacher_feedback),
            assessment_submission_id = v_submission_id,
            published_at = COALESCE(published_at, now()),
            updated_at = now()
        WHERE id = v_gradebook_id AND user_id = v_uid;
    ELSE
        INSERT INTO public.gradebook_entries (
            user_id, course_id, student_id, evaluation_id, evaluation_student_id,
            assessment_submission_id, grade_numeric, status, source, teacher_feedback,
            published_at, created_at, updated_at
        ) VALUES (
            v_uid, v_course_id, v_student_id, v_evaluation_id, v_eval_student_id,
            v_submission_id, p_approved_score, 'published', 'submission', v_feedback,
            now(), now(), now()
        ) RETURNING id INTO v_gradebook_id;
    END IF;

    -- 5. Atomic Outbox Event Emission (assessment.graded) on initial approval
    IF NOT v_already_approved THEN
        INSERT INTO public.automation_events (
            event_id,
            event_type,
            event_version,
            schema_version,
            occurred_at,
            producer,
            actor,
            ownership_scope,
            teacher_id,
            aggregate_type,
            aggregate_id,
            reference_ids,
            minimal_facts,
            metadata,
            causation_id,
            correlation_id,
            origin_automation_execution_id,
            automation_depth,
            status
        ) VALUES (
            gen_random_uuid(),
            'assessment.graded',
            '1.0.0',
            '1.0.0',
            now(),
            'evaluations.grading_service',
            jsonb_build_object('type', 'TEACHER', 'id', v_uid::text),
            'teacher:' || v_uid::text,
            v_uid,
            'grading_record',
            p_grading_record_id::text,
            jsonb_build_object(
                'grading_record_id', p_grading_record_id::text,
                'course_id', v_course_id::text,
                'student_id', v_student_id::text,
                'evaluation_id', v_evaluation_id::text,
                'submission_id', v_submission_id::text,
                'evaluation_student_id', v_eval_student_id::text,
                'gradebook_entry_id', v_gradebook_id::text,
                'rubric_id', CASE WHEN v_rubric_id IS NOT NULL THEN v_rubric_id::text ELSE null END
            ),
            jsonb_build_object(
                'score_percentage', CASE WHEN v_max_score > 0 THEN round((p_approved_score / v_max_score) * 100, 2) ELSE 0 END,
                'score', p_approved_score,
                'approved_score', p_approved_score,
                'max_score', v_max_score,
                'status', 'approved'
            ),
            jsonb_build_object('source', 'approve_and_sync_grading'),
            NULL,
            p_grading_record_id::text,
            NULL,
            0,
            'PENDING'
        );
    END IF;

    RETURN jsonb_build_object(
        'grading_record_id', p_grading_record_id,
        'assessment_submission_id', v_submission_id,
        'evaluation_student_id', v_eval_student_id,
        'gradebook_entry_id', v_gradebook_id,
        'status', 'approved',
        'grade_numeric', p_approved_score
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

REVOKE ALL PRIVILEGES ON FUNCTION public.approve_and_sync_grading(uuid, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_and_sync_grading(uuid, numeric) TO authenticated;
