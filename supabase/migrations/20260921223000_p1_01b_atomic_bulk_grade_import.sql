-- P1-01B: Atomic Bulk Grade CSV Import RPC Migration
-- Function: public.import_evaluation_grades_bulk(uuid, jsonb)
-- Executes multi-table atomic import into evaluation_students and gradebook_entries
-- Security mode: SECURITY INVOKER (caller-enforced RLS with fail-closed ownership checks)

CREATE OR REPLACE FUNCTION public.import_evaluation_grades_bulk(
    p_evaluation_id uuid,
    p_grades jsonb
) RETURNS jsonb AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_eval_id uuid;
    v_course_id uuid;
    v_elem jsonb;
    v_student_id uuid;
    v_eval_student_id uuid;
    v_grade_numeric numeric;
    v_grade_text text;
    v_is_absent boolean;
    v_existing_gb_id uuid;
    v_prev_num numeric;
    v_prev_text text;
    v_prev_status text;
    v_count integer := 0;
BEGIN
    -- 1. Authentication check
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    -- 2. Input validation
    IF p_evaluation_id IS NULL THEN
        RAISE EXCEPTION 'p_evaluation_id cannot be null';
    END IF;

    IF p_grades IS NULL OR jsonb_typeof(p_grades) != 'array' THEN
        RAISE EXCEPTION 'p_grades must be a non-null JSON array';
    END IF;

    IF jsonb_array_length(p_grades) = 0 THEN
        RAISE EXCEPTION 'p_grades cannot be empty';
    END IF;

    -- 3. Lock evaluation and verify ownership
    SELECT id, course_id
    INTO v_eval_id, v_course_id
    FROM public.evaluations
    WHERE id = p_evaluation_id AND user_id = v_uid
    FOR UPDATE;

    IF v_eval_id IS NULL THEN
        RAISE EXCEPTION 'Evaluation not found or access denied';
    END IF;

    -- 4. Check for duplicate student_ids within the payload (fail-closed)
    IF EXISTS (
        SELECT (elem->>'student_id')::uuid
        FROM jsonb_array_elements(p_grades) AS elem
        GROUP BY (elem->>'student_id')::uuid
        HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'Duplicate student_id found in import payload';
    END IF;

    -- 5. Process each grade row atomically
    FOR v_elem IN SELECT * FROM jsonb_array_elements(p_grades)
    LOOP
        v_student_id := (v_elem->>'student_id')::uuid;
        IF v_student_id IS NULL THEN
            RAISE EXCEPTION 'student_id is required for every row in payload';
        END IF;

        v_is_absent := COALESCE((v_elem->>'is_absent')::boolean, false);

        IF v_elem ? 'grade_numeric' AND v_elem->>'grade_numeric' IS NOT NULL THEN
            v_grade_numeric := (v_elem->>'grade_numeric')::numeric;
        ELSE
            v_grade_numeric := NULL;
        END IF;

        IF v_elem ? 'grade_text' AND v_elem->>'grade_text' IS NOT NULL THEN
            v_grade_text := (v_elem->>'grade_text');
        ELSE
            v_grade_text := NULL;
        END IF;

        -- Verify student belongs to evaluation roster
        SELECT id INTO v_eval_student_id
        FROM public.evaluation_students
        WHERE evaluation_id = p_evaluation_id
          AND student_id = v_student_id
          AND user_id = v_uid;

        IF v_eval_student_id IS NULL THEN
            RAISE EXCEPTION 'Student % does not belong to evaluation roster', v_student_id;
        END IF;

        IF v_is_absent THEN
            -- Case: Ausente
            UPDATE public.evaluation_students
            SET attendance_status = 'absent',
                submission_status = 'missing',
                grading_status = 'not_started',
                updated_at = now()
            WHERE id = v_eval_student_id AND user_id = v_uid;

            -- Find existing gradebook entry
            SELECT id, grade_numeric, grade_text, status
            INTO v_existing_gb_id, v_prev_num, v_prev_text, v_prev_status
            FROM public.gradebook_entries
            WHERE evaluation_id = p_evaluation_id
              AND student_id = v_student_id
              AND user_id = v_uid;

            IF v_existing_gb_id IS NOT NULL THEN
                UPDATE public.gradebook_entries
                SET status = 'absent',
                    grade_numeric = NULL,
                    grade_text = NULL,
                    source = 'imported',
                    metadata = jsonb_set(
                        COALESCE(metadata, '{}'::jsonb),
                        '{previous_import}',
                        jsonb_build_object(
                            'grade_numeric', v_prev_num,
                            'grade_text', v_prev_text,
                            'status', v_prev_status,
                            'replaced_at', now()
                        )
                    ),
                    updated_at = now()
                WHERE id = v_existing_gb_id AND user_id = v_uid;
            ELSE
                INSERT INTO public.gradebook_entries (
                    user_id, course_id, student_id, evaluation_id, evaluation_student_id,
                    grade_numeric, grade_text, weight, status, source, metadata, updated_at
                ) VALUES (
                    v_uid, v_course_id, v_student_id, p_evaluation_id, v_eval_student_id,
                    NULL, NULL, 1, 'absent', 'imported', '{}'::jsonb, now()
                );
            END IF;

        ELSE
            -- Case: Valid Grade (numeric or textual)
            IF v_grade_numeric IS NOT NULL THEN
                IF v_grade_numeric < 1.0 OR v_grade_numeric > 7.0 THEN
                    RAISE EXCEPTION 'Numeric grade % out of range [1.0, 7.0]', v_grade_numeric;
                END IF;
            END IF;

            IF v_grade_text IS NOT NULL THEN
                IF v_grade_text NOT IN ('MB', 'B', 'S', 'I', 'Aprobado', 'Reprobado') THEN
                    RAISE EXCEPTION 'Invalid text grade concept %', v_grade_text;
                END IF;
            END IF;

            IF v_grade_numeric IS NULL AND v_grade_text IS NULL THEN
                RAISE EXCEPTION 'Grade row for student % must provide grade_numeric, grade_text, or is_absent', v_student_id;
            END IF;

            -- Update evaluation_students to present / submitted / graded
            UPDATE public.evaluation_students
            SET attendance_status = 'present',
                submission_status = 'submitted',
                grading_status = 'graded',
                updated_at = now()
            WHERE id = v_eval_student_id AND user_id = v_uid;

            -- Find existing gradebook entry
            SELECT id, grade_numeric, grade_text, status
            INTO v_existing_gb_id, v_prev_num, v_prev_text, v_prev_status
            FROM public.gradebook_entries
            WHERE evaluation_id = p_evaluation_id
              AND student_id = v_student_id
              AND user_id = v_uid;

            IF v_existing_gb_id IS NOT NULL THEN
                UPDATE public.gradebook_entries
                SET status = 'published',
                    grade_numeric = v_grade_numeric,
                    grade_text = v_grade_text,
                    source = 'imported',
                    published_at = COALESCE(published_at, now()),
                    metadata = jsonb_set(
                        COALESCE(metadata, '{}'::jsonb),
                        '{previous_import}',
                        jsonb_build_object(
                            'grade_numeric', v_prev_num,
                            'grade_text', v_prev_text,
                            'status', v_prev_status,
                            'replaced_at', now()
                        )
                    ),
                    updated_at = now()
                WHERE id = v_existing_gb_id AND user_id = v_uid;
            ELSE
                INSERT INTO public.gradebook_entries (
                    user_id, course_id, student_id, evaluation_id, evaluation_student_id,
                    grade_numeric, grade_text, weight, status, source, published_at, metadata, updated_at
                ) VALUES (
                    v_uid, v_course_id, v_student_id, p_evaluation_id, v_eval_student_id,
                    v_grade_numeric, v_grade_text, 1, 'published', 'imported', now(), '{}'::jsonb, now()
                );
            END IF;
        END IF;

        v_count := v_count + 1;
    END LOOP;

    RETURN jsonb_build_object(
        'success', true,
        'count', v_count,
        'evaluation_id', p_evaluation_id
    );
END;
$$ LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp;

REVOKE ALL PRIVILEGES ON FUNCTION public.import_evaluation_grades_bulk(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_evaluation_grades_bulk(uuid, jsonb) TO authenticated;
