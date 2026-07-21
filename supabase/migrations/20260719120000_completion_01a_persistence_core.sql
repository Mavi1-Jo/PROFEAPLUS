-- 0. Extend evaluations
ALTER TABLE public.evaluations ADD COLUMN IF NOT EXISTS max_score numeric;
-- 1. teacher_rubrics
CREATE TABLE public.teacher_rubrics (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    course_id uuid REFERENCES public.courses(id) ON DELETE RESTRICT,
    title text NOT NULL,
    description text,
    criteria jsonb NOT NULL,
    total_score numeric NOT NULL CHECK (total_score > 0),
    status text NOT NULL CHECK (status IN ('draft', 'active', 'archived')),
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now(),
    archived_at timestamptz,
    CONSTRAINT criteria_not_empty CHECK (jsonb_typeof(criteria) = 'array' AND jsonb_array_length(criteria) > 0),
    CONSTRAINT archived_requires_date CHECK (
        (status = 'archived' AND archived_at IS NOT NULL) OR 
        (status IN ('draft', 'active') AND archived_at IS NULL)
    )
);

CREATE INDEX idx_teacher_rubrics_user_status_created ON public.teacher_rubrics(user_id, status, created_at DESC);
CREATE INDEX idx_teacher_rubrics_course ON public.teacher_rubrics(course_id);

-- 2. pedagogical_reports
CREATE TABLE public.pedagogical_reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
    student_id uuid REFERENCES public.students(id) ON DELETE RESTRICT,
    report_type text NOT NULL,
    title text NOT NULL,
    period text,
    source_summary jsonb,
    ai_draft_content text,
    teacher_edited_content text,
    status text NOT NULL CHECK (status IN ('draft', 'approved', 'archived')),
    approved_at timestamptz,
    archived_at timestamptz,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now(),
    CONSTRAINT approved_archived_requires_content CHECK (
        status = 'draft' OR 
        (teacher_edited_content IS NOT NULL AND btrim(teacher_edited_content) <> '' AND approved_at IS NOT NULL)
    ),
    CONSTRAINT pedagogical_reports_status_timestamps CHECK (
        (status = 'draft' AND approved_at IS NULL AND archived_at IS NULL) OR
        (status = 'approved' AND approved_at IS NOT NULL AND archived_at IS NULL) OR
        (status = 'archived' AND approved_at IS NOT NULL AND archived_at IS NOT NULL)
    )
);

CREATE INDEX idx_pedagogical_reports_user_status_created ON public.pedagogical_reports(user_id, status, created_at DESC);
CREATE INDEX idx_pedagogical_reports_course ON public.pedagogical_reports(course_id);
CREATE INDEX idx_pedagogical_reports_student ON public.pedagogical_reports(student_id);
CREATE INDEX idx_pedagogical_reports_approved_at ON public.pedagogical_reports(approved_at);

-- 3. grading_records
CREATE TABLE public.grading_records (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
    evaluation_id uuid NOT NULL REFERENCES public.evaluations(id) ON DELETE RESTRICT,
    submission_id uuid REFERENCES public.assessment_submissions(id) ON DELETE SET NULL,
    rubric_id uuid REFERENCES public.teacher_rubrics(id) ON DELETE RESTRICT,
    input_type text NOT NULL,
    teacher_instructions text,
    ai_draft_feedback text,
    teacher_edited_feedback text,
    suggested_score numeric CHECK (suggested_score >= 0),
    approved_score numeric CHECK (approved_score >= 0),
    status text NOT NULL CHECK (status IN ('draft', 'reviewed', 'approved', 'archived')),
    approved_at timestamptz,
    archived_at timestamptz,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now(),
    CONSTRAINT approved_archived_requires_feedback CHECK (
        status IN ('draft', 'reviewed') OR 
        (teacher_edited_feedback IS NOT NULL AND btrim(teacher_edited_feedback) <> '' AND approved_score IS NOT NULL AND approved_at IS NOT NULL)
    ),
    CONSTRAINT grading_records_status_timestamps CHECK (
        (status IN ('draft', 'reviewed') AND approved_at IS NULL AND archived_at IS NULL) OR
        (status = 'approved' AND approved_at IS NOT NULL AND archived_at IS NULL) OR
        (status = 'archived' AND approved_at IS NOT NULL AND archived_at IS NOT NULL)
    )
);

CREATE UNIQUE INDEX idx_grading_records_single_approved ON public.grading_records(evaluation_id, student_id) WHERE status = 'approved';
CREATE INDEX idx_grading_records_user_status_created ON public.grading_records(user_id, status, created_at DESC);
CREATE INDEX idx_grading_records_course ON public.grading_records(course_id);
CREATE INDEX idx_grading_records_student ON public.grading_records(student_id);
CREATE INDEX idx_grading_records_evaluation ON public.grading_records(evaluation_id);
CREATE INDEX idx_grading_records_submission ON public.grading_records(submission_id);
CREATE INDEX idx_grading_records_rubric ON public.grading_records(rubric_id);
CREATE INDEX idx_grading_records_approved_at ON public.grading_records(approved_at);

-- 4. student_memories extension
ALTER TABLE public.student_memories DROP CONSTRAINT IF EXISTS student_memories_student_id_key;
ALTER TABLE public.student_memories 
    ADD COLUMN IF NOT EXISTS ai_draft text,
    ADD COLUMN IF NOT EXISTS teacher_edited_content text,
    ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'superseded', 'archived')),
    ADD COLUMN IF NOT EXISTS source_window_start timestamptz,
    ADD COLUMN IF NOT EXISTS source_window_end timestamptz,
    ADD COLUMN IF NOT EXISTS safe_source_references jsonb,
    ADD COLUMN IF NOT EXISTS approved_at timestamptz,
    ADD COLUMN IF NOT EXISTS superseded_at timestamptz,
    ADD COLUMN IF NOT EXISTS archived_at timestamptz;
    
ALTER TABLE public.student_memories
    ADD CONSTRAINT check_source_window_order CHECK (source_window_end >= source_window_start),
    ADD CONSTRAINT check_approved_requires_content CHECK (
        status = 'draft' OR 
        (teacher_edited_content IS NOT NULL AND btrim(teacher_edited_content) <> '')
    ),
    ADD CONSTRAINT check_superseded_timestamps CHECK (
        status != 'superseded' OR (approved_at IS NOT NULL AND superseded_at IS NOT NULL)
    ),
    ADD CONSTRAINT check_archived_timestamps CHECK (
        status != 'archived' OR (approved_at IS NOT NULL AND archived_at IS NOT NULL)
    ),
    ADD CONSTRAINT check_draft_timestamps CHECK (
        status != 'draft' OR (approved_at IS NULL AND superseded_at IS NULL AND archived_at IS NULL)
    ),
    ADD CONSTRAINT check_approved_timestamps CHECK (
        status != 'approved' OR (approved_at IS NOT NULL AND superseded_at IS NULL AND archived_at IS NULL)
    );

CREATE UNIQUE INDEX idx_student_memories_single_approved
ON public.student_memories(user_id, student_id)
WHERE status = 'approved';

CREATE INDEX idx_student_memories_user_student_created ON public.student_memories(user_id, student_id, created_at DESC);
CREATE INDEX idx_student_memories_status ON public.student_memories(status);

-- 5. Validation Triggers
CREATE OR REPLACE FUNCTION public.validate_teacher_rubrics() RETURNS trigger
SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_course_owner uuid;
BEGIN
    IF NEW.course_id IS NOT NULL THEN
        SELECT user_id INTO v_course_owner FROM public.courses WHERE id = NEW.course_id;
        IF v_course_owner != NEW.user_id THEN
            RAISE EXCEPTION 'Course owner does not match rubric owner';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_validate_teacher_rubrics
BEFORE INSERT OR UPDATE ON public.teacher_rubrics
FOR EACH ROW EXECUTE FUNCTION public.validate_teacher_rubrics();

CREATE OR REPLACE FUNCTION public.validate_pedagogical_reports() RETURNS trigger
SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_course_owner uuid;
    v_student_owner uuid;
BEGIN
    SELECT user_id INTO v_course_owner FROM public.courses WHERE id = NEW.course_id;
    IF v_course_owner != NEW.user_id THEN
        RAISE EXCEPTION 'Course owner does not match report owner';
    END IF;

    IF NEW.student_id IS NOT NULL THEN
        SELECT user_id INTO v_student_owner FROM public.students WHERE id = NEW.student_id;
        IF v_student_owner != NEW.user_id THEN
            RAISE EXCEPTION 'Student owner does not match report owner';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_validate_pedagogical_reports
BEFORE INSERT OR UPDATE ON public.pedagogical_reports
FOR EACH ROW EXECUTE FUNCTION public.validate_pedagogical_reports();

CREATE OR REPLACE FUNCTION public.validate_grading_records() RETURNS trigger
SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_course_owner uuid;
    v_student_owner uuid;
    v_eval_course uuid;
    v_eval_max_score numeric;
    v_eval_student_exists boolean;
    v_sub_eval uuid;
    v_sub_student uuid;
    v_rubric_owner uuid;
BEGIN
    SELECT user_id INTO v_course_owner FROM public.courses WHERE id = NEW.course_id;
    IF v_course_owner != NEW.user_id THEN RAISE EXCEPTION 'Course owner mismatch'; END IF;

    SELECT user_id INTO v_student_owner FROM public.students WHERE id = NEW.student_id;
    IF v_student_owner != NEW.user_id THEN RAISE EXCEPTION 'Student owner mismatch'; END IF;

    SELECT course_id, max_score INTO v_eval_course, v_eval_max_score FROM public.evaluations WHERE id = NEW.evaluation_id;
    IF v_eval_course != NEW.course_id THEN RAISE EXCEPTION 'Evaluation does not belong to course'; END IF;

    SELECT EXISTS (SELECT 1 FROM public.evaluation_students WHERE evaluation_id = NEW.evaluation_id AND student_id = NEW.student_id) INTO v_eval_student_exists;
    IF NOT v_eval_student_exists THEN RAISE EXCEPTION 'Student not enrolled in evaluation'; END IF;

    IF NEW.submission_id IS NOT NULL THEN
        SELECT evaluation_id, student_id INTO v_sub_eval, v_sub_student FROM public.assessment_submissions WHERE id = NEW.submission_id;
        IF v_sub_eval != NEW.evaluation_id OR v_sub_student != NEW.student_id THEN
            RAISE EXCEPTION 'Submission does not match evaluation and student';
        END IF;
    END IF;

    IF NEW.rubric_id IS NOT NULL THEN
        SELECT user_id INTO v_rubric_owner FROM public.teacher_rubrics WHERE id = NEW.rubric_id;
        IF v_rubric_owner != NEW.user_id THEN RAISE EXCEPTION 'Rubric owner mismatch'; END IF;
    END IF;

    IF NEW.approved_score IS NOT NULL THEN
        IF v_eval_max_score IS NULL THEN
            RAISE EXCEPTION 'Cannot approve score without evaluation max_score';
        END IF;
        IF NEW.approved_score > v_eval_max_score THEN
            RAISE EXCEPTION 'Score exceeds evaluation max_score';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_validate_grading_records
BEFORE INSERT OR UPDATE ON public.grading_records
FOR EACH ROW EXECUTE FUNCTION public.validate_grading_records();

CREATE OR REPLACE FUNCTION public.validate_student_memories() RETURNS trigger
SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_student_owner uuid;
BEGIN
    SELECT user_id INTO v_student_owner FROM public.students WHERE id = NEW.student_id;
    IF v_student_owner != NEW.user_id THEN RAISE EXCEPTION 'Student owner does not match memory user'; END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_validate_student_memories
BEFORE INSERT OR UPDATE ON public.student_memories
FOR EACH ROW EXECUTE FUNCTION public.validate_student_memories();

-- 6. updated_at triggers
CREATE OR REPLACE FUNCTION public.handle_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_teacher_rubrics_updated_at ON public.teacher_rubrics;
CREATE TRIGGER set_teacher_rubrics_updated_at
BEFORE UPDATE ON public.teacher_rubrics
FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_pedagogical_reports_updated_at ON public.pedagogical_reports;
CREATE TRIGGER set_pedagogical_reports_updated_at
BEFORE UPDATE ON public.pedagogical_reports
FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_grading_records_updated_at ON public.grading_records;
CREATE TRIGGER set_grading_records_updated_at
BEFORE UPDATE ON public.grading_records
FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_student_memories_updated_at ON public.student_memories;
CREATE TRIGGER set_student_memories_updated_at
BEFORE UPDATE ON public.student_memories
FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 7. Protection against physical deletion
CREATE OR REPLACE FUNCTION public.prevent_delete_teacher_rubrics() RETURNS trigger
SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.grading_records WHERE rubric_id = OLD.id) THEN
        RAISE EXCEPTION 'Cannot delete rubric referenced by grading records';
    END IF;
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_prevent_delete_teacher_rubrics BEFORE DELETE ON public.teacher_rubrics FOR EACH ROW EXECUTE FUNCTION public.prevent_delete_teacher_rubrics();

CREATE OR REPLACE FUNCTION public.prevent_delete_pedagogical_reports() RETURNS trigger
SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
    IF OLD.status IN ('approved', 'archived') THEN
        RAISE EXCEPTION 'Cannot delete approved or archived report';
    END IF;
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_prevent_delete_pedagogical_reports BEFORE DELETE ON public.pedagogical_reports FOR EACH ROW EXECUTE FUNCTION public.prevent_delete_pedagogical_reports();

CREATE OR REPLACE FUNCTION public.prevent_delete_grading_records() RETURNS trigger
SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
    IF OLD.status IN ('approved', 'archived') THEN
        RAISE EXCEPTION 'Cannot delete approved or archived grading record';
    END IF;
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_prevent_delete_grading_records BEFORE DELETE ON public.grading_records FOR EACH ROW EXECUTE FUNCTION public.prevent_delete_grading_records();

CREATE OR REPLACE FUNCTION public.prevent_delete_student_memories() RETURNS trigger
SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
    IF OLD.status IN ('approved', 'superseded', 'archived') THEN
        RAISE EXCEPTION 'Cannot delete approved, superseded or archived memory';
    END IF;
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_prevent_delete_student_memories BEFORE DELETE ON public.student_memories FOR EACH ROW EXECUTE FUNCTION public.prevent_delete_student_memories();

-- 8. RPC approve_grading_record
CREATE OR REPLACE FUNCTION public.approve_grading_record(
    p_record_id uuid,
    p_approved_score numeric
) RETURNS void AS $$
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
    v_gradebook_user_id uuid;
    v_gradebook_course_id uuid;
    v_already_approved boolean;
    v_existing_approved_score numeric;
    v_gradebook_grade_numeric numeric;
    v_eval_student_id uuid;
    v_uid uuid := auth.uid();
BEGIN
    IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
    IF p_approved_score IS NULL THEN RAISE EXCEPTION 'Cannot approve without a score'; END IF;
    IF p_approved_score < 0 THEN RAISE EXCEPTION 'Score cannot be negative'; END IF;

    SELECT user_id, status, course_id, student_id, evaluation_id, submission_id, rubric_id, teacher_edited_feedback, approved_score
    INTO v_user_id, v_status, v_course_id, v_student_id, v_evaluation_id, v_submission_id, v_rubric_id, v_feedback, v_existing_approved_score
    FROM public.grading_records
    WHERE id = p_record_id FOR UPDATE;

    IF NOT FOUND THEN RAISE EXCEPTION 'Record not found'; END IF;
    IF v_user_id != v_uid THEN RAISE EXCEPTION 'Forbidden'; END IF;

    IF NOT EXISTS (SELECT 1 FROM public.courses WHERE id = v_course_id AND user_id = v_uid) THEN
        RAISE EXCEPTION 'Forbidden course';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.students WHERE id = v_student_id AND user_id = v_uid) THEN
        RAISE EXCEPTION 'Forbidden student';
    END IF;

    PERFORM pg_advisory_xact_lock(
      hashtextextended(v_evaluation_id::text || ':' || v_student_id::text, 0)
    );

    IF v_status = 'archived' THEN RAISE EXCEPTION 'Cannot approve archived record'; END IF;

    v_already_approved := (v_status = 'approved');

    IF v_already_approved AND p_approved_score != v_existing_approved_score THEN
        RAISE EXCEPTION 'Cannot change score of already approved record';
    END IF;

    IF v_feedback IS NULL OR btrim(v_feedback) = '' THEN
        RAISE EXCEPTION 'Cannot approve without teacher feedback';
    END IF;

    SELECT max_score INTO v_max_score FROM public.evaluations WHERE id = v_evaluation_id AND course_id = v_course_id;
    IF v_max_score IS NULL THEN RAISE EXCEPTION 'Evaluation does not exist or max_score is missing for this course'; END IF;
    IF p_approved_score > v_max_score THEN RAISE EXCEPTION 'Score exceeds evaluation max_score'; END IF;

    SELECT id INTO v_eval_student_id FROM public.evaluation_students WHERE evaluation_id = v_evaluation_id AND student_id = v_student_id;
    IF v_eval_student_id IS NULL THEN
        RAISE EXCEPTION 'Student is not assigned to this evaluation';
    END IF;

    IF v_submission_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.assessment_submissions WHERE id = v_submission_id AND evaluation_id = v_evaluation_id AND student_id = v_student_id) THEN
        RAISE EXCEPTION 'Submission does not match evaluation and student';
    END IF;

    IF v_rubric_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.teacher_rubrics WHERE id = v_rubric_id AND user_id = v_uid) THEN
        RAISE EXCEPTION 'Forbidden rubric';
    END IF;

    SELECT user_id, course_id, grade_numeric
    INTO v_gradebook_user_id, v_gradebook_course_id, v_gradebook_grade_numeric
    FROM public.gradebook_entries
    WHERE evaluation_id = v_evaluation_id
      AND student_id = v_student_id
    FOR UPDATE;

    IF FOUND THEN
        IF v_gradebook_user_id != v_uid OR v_gradebook_course_id != v_course_id THEN
            RAISE EXCEPTION 'Gradebook entry owner or course mismatch';
        END IF;

        IF v_already_approved AND v_gradebook_grade_numeric != p_approved_score THEN
            RAISE EXCEPTION 'Inconsistent gradebook score for already approved grading record';
        END IF;

        IF NOT v_already_approved THEN
            UPDATE public.gradebook_entries
            SET grade_numeric = p_approved_score,
                status = 'published',
                updated_at = now()
            WHERE evaluation_id = v_evaluation_id
              AND student_id = v_student_id;
        END IF;
    ELSE
        INSERT INTO public.gradebook_entries (evaluation_id, student_id, grade_numeric, status, user_id, course_id, evaluation_student_id)
        VALUES (v_evaluation_id, v_student_id, p_approved_score, 'published', v_uid, v_course_id, v_eval_student_id);
    END IF;

    IF NOT v_already_approved THEN
        UPDATE public.grading_records
        SET status = 'approved',
            approved_score = p_approved_score,
            approved_at = now(),
            archived_at = NULL
        WHERE id = p_record_id;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- 9. RPC approve_student_memory
CREATE OR REPLACE FUNCTION public.approve_student_memory(
    p_memory_id uuid
) RETURNS void AS $$
DECLARE
    v_user_id uuid;
    v_student_id uuid;
    v_status text;
    v_content text;
    v_uid uuid := auth.uid();
BEGIN
    IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

    SELECT user_id, student_id, status, teacher_edited_content 
    INTO v_user_id, v_student_id, v_status, v_content
    FROM public.student_memories
    WHERE id = p_memory_id FOR UPDATE;

    IF NOT FOUND THEN RAISE EXCEPTION 'Memory not found'; END IF;
    IF v_user_id != v_uid THEN RAISE EXCEPTION 'Forbidden'; END IF;

    IF NOT EXISTS (SELECT 1 FROM public.students WHERE id = v_student_id AND user_id = v_uid) THEN
        RAISE EXCEPTION 'Forbidden student';
    END IF;

    IF v_status IN ('superseded', 'archived') THEN
        RAISE EXCEPTION 'Cannot approve superseded or archived memory';
    END IF;

    IF v_status = 'approved' THEN
        RETURN;
    END IF;

    IF v_content IS NULL OR btrim(v_content) = '' THEN
        RAISE EXCEPTION 'Cannot approve without teacher content';
    END IF;

    PERFORM pg_advisory_xact_lock(
      hashtextextended(v_uid::text || ':' || v_student_id::text, 0)
    );

    PERFORM 1
    FROM public.student_memories
    WHERE user_id = v_uid
      AND student_id = v_student_id
      AND status = 'approved'
    FOR UPDATE;

    UPDATE public.student_memories
    SET status = 'superseded', superseded_at = now(), updated_at = now()
    WHERE user_id = v_uid AND student_id = v_student_id AND status = 'approved';

    UPDATE public.student_memories
    SET status = 'approved', approved_at = now(), superseded_at = NULL, archived_at = NULL, updated_at = now()
    WHERE id = p_memory_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- 10. RLS
ALTER TABLE public.teacher_rubrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_rubrics FORCE ROW LEVEL SECURITY;

CREATE POLICY select_teacher_rubrics ON public.teacher_rubrics FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY insert_teacher_rubrics ON public.teacher_rubrics FOR INSERT TO authenticated WITH CHECK (
    user_id = auth.uid() 
    AND (course_id IS NULL OR EXISTS (SELECT 1 FROM public.courses AS c WHERE c.id = teacher_rubrics.course_id AND c.user_id = auth.uid()))
);
CREATE POLICY update_teacher_rubrics ON public.teacher_rubrics FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (
    user_id = auth.uid()
    AND (course_id IS NULL OR EXISTS (SELECT 1 FROM public.courses AS c WHERE c.id = teacher_rubrics.course_id AND c.user_id = auth.uid()))
);
CREATE POLICY delete_teacher_rubrics ON public.teacher_rubrics FOR DELETE TO authenticated USING (user_id = auth.uid() AND NOT EXISTS (SELECT 1 FROM public.grading_records AS g WHERE g.rubric_id = teacher_rubrics.id));

ALTER TABLE public.pedagogical_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pedagogical_reports FORCE ROW LEVEL SECURITY;

CREATE POLICY select_pedagogical_reports ON public.pedagogical_reports FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY insert_pedagogical_reports ON public.pedagogical_reports FOR INSERT TO authenticated WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.courses AS c WHERE c.id = pedagogical_reports.course_id AND c.user_id = auth.uid())
    AND (student_id IS NULL OR EXISTS (SELECT 1 FROM public.students AS s WHERE s.id = pedagogical_reports.student_id AND s.user_id = auth.uid()))
);
CREATE POLICY update_pedagogical_reports ON public.pedagogical_reports FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.courses AS c WHERE c.id = pedagogical_reports.course_id AND c.user_id = auth.uid())
    AND (student_id IS NULL OR EXISTS (SELECT 1 FROM public.students AS s WHERE s.id = pedagogical_reports.student_id AND s.user_id = auth.uid()))
);
CREATE POLICY delete_pedagogical_reports ON public.pedagogical_reports FOR DELETE TO authenticated USING (user_id = auth.uid() AND status NOT IN ('approved', 'archived'));

ALTER TABLE public.grading_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grading_records FORCE ROW LEVEL SECURITY;

CREATE POLICY select_grading_records ON public.grading_records FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE POLICY insert_grading_records ON public.grading_records FOR INSERT TO authenticated WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.courses AS c WHERE c.id = grading_records.course_id AND c.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.students AS s WHERE s.id = grading_records.student_id AND s.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.evaluations AS e WHERE e.id = grading_records.evaluation_id AND e.course_id = grading_records.course_id)
    AND EXISTS (SELECT 1 FROM public.evaluation_students AS es WHERE es.evaluation_id = grading_records.evaluation_id AND es.student_id = grading_records.student_id)
    AND (grading_records.submission_id IS NULL OR EXISTS (SELECT 1 FROM public.assessment_submissions AS sub WHERE sub.id = grading_records.submission_id AND sub.evaluation_id = grading_records.evaluation_id AND sub.student_id = grading_records.student_id))
    AND (grading_records.rubric_id IS NULL OR EXISTS (SELECT 1 FROM public.teacher_rubrics AS tr WHERE tr.id = grading_records.rubric_id AND tr.user_id = auth.uid()))
);

CREATE POLICY update_grading_records ON public.grading_records FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.courses AS c WHERE c.id = grading_records.course_id AND c.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.students AS s WHERE s.id = grading_records.student_id AND s.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.evaluations AS e WHERE e.id = grading_records.evaluation_id AND e.course_id = grading_records.course_id)
    AND EXISTS (SELECT 1 FROM public.evaluation_students AS es WHERE es.evaluation_id = grading_records.evaluation_id AND es.student_id = grading_records.student_id)
    AND (grading_records.submission_id IS NULL OR EXISTS (SELECT 1 FROM public.assessment_submissions AS sub WHERE sub.id = grading_records.submission_id AND sub.evaluation_id = grading_records.evaluation_id AND sub.student_id = grading_records.student_id))
    AND (grading_records.rubric_id IS NULL OR EXISTS (SELECT 1 FROM public.teacher_rubrics AS tr WHERE tr.id = grading_records.rubric_id AND tr.user_id = auth.uid()))
);

CREATE POLICY delete_grading_records ON public.grading_records FOR DELETE TO authenticated USING (user_id = auth.uid() AND status NOT IN ('approved', 'archived'));

DO $$
DECLARE
    pol record;
BEGIN
    FOR pol IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'student_memories'
    LOOP
        EXECUTE 'DROP POLICY IF EXISTS ' || quote_ident(pol.policyname) || ' ON public.student_memories';
    END LOOP;
END
$$;

ALTER TABLE public.student_memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_memories FORCE ROW LEVEL SECURITY;

CREATE POLICY select_student_memories ON public.student_memories FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY insert_student_memories ON public.student_memories FOR INSERT TO authenticated WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.students AS s WHERE s.id = student_memories.student_id AND s.user_id = auth.uid())
);
CREATE POLICY update_student_memories ON public.student_memories FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.students AS s WHERE s.id = student_memories.student_id AND s.user_id = auth.uid())
);
CREATE POLICY delete_student_memories ON public.student_memories FOR DELETE TO authenticated USING (user_id = auth.uid() AND status NOT IN ('approved', 'superseded', 'archived'));





-- 11. Security Privileges

-- Tablas privadas
REVOKE ALL PRIVILEGES
ON TABLE
  public.teacher_rubrics,
  public.pedagogical_reports,
  public.grading_records
FROM PUBLIC, anon, authenticated;

REVOKE ALL PRIVILEGES
ON TABLE public.student_memories
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE
  public.teacher_rubrics,
  public.pedagogical_reports,
  public.grading_records,
  public.student_memories
TO authenticated;

-- Tablas base requeridas
GRANT SELECT
ON TABLE
  public.courses,
  public.students,
  public.evaluations,
  public.evaluation_students,
  public.assessment_submissions
TO authenticated;

GRANT SELECT, INSERT, UPDATE
ON TABLE public.gradebook_entries
TO authenticated;

-- Funciones auxiliares
REVOKE ALL PRIVILEGES
ON FUNCTION public.validate_teacher_rubrics()
FROM PUBLIC, anon, authenticated;

REVOKE ALL PRIVILEGES
ON FUNCTION public.validate_pedagogical_reports()
FROM PUBLIC, anon, authenticated;

REVOKE ALL PRIVILEGES
ON FUNCTION public.validate_grading_records()
FROM PUBLIC, anon, authenticated;

REVOKE ALL PRIVILEGES
ON FUNCTION public.validate_student_memories()
FROM PUBLIC, anon, authenticated;

REVOKE ALL PRIVILEGES
ON FUNCTION public.prevent_delete_teacher_rubrics()
FROM PUBLIC, anon, authenticated;

REVOKE ALL PRIVILEGES
ON FUNCTION public.prevent_delete_pedagogical_reports()
FROM PUBLIC, anon, authenticated;

REVOKE ALL PRIVILEGES
ON FUNCTION public.prevent_delete_grading_records()
FROM PUBLIC, anon, authenticated;

REVOKE ALL PRIVILEGES
ON FUNCTION public.prevent_delete_student_memories()
FROM PUBLIC, anon, authenticated;

REVOKE ALL PRIVILEGES
ON FUNCTION public.handle_updated_at()
FROM PUBLIC, anon, authenticated;

-- RPCs
REVOKE ALL PRIVILEGES
ON FUNCTION public.approve_grading_record(uuid, numeric)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE
ON FUNCTION public.approve_grading_record(uuid, numeric)
TO authenticated;

REVOKE ALL PRIVILEGES
ON FUNCTION public.approve_student_memory(uuid)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE
ON FUNCTION public.approve_student_memory(uuid)
TO authenticated;
-- 12. State Machines and Immutability

-- Teacher Rubrics State Machine
CREATE OR REPLACE FUNCTION public.enforce_teacher_rubric_transition()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
      IF NEW.status <> 'draft' THEN
        RAISE EXCEPTION 'Initial status must be draft';
      END IF;
      IF NEW.archived_at IS NOT NULL THEN
        RAISE EXCEPTION 'Initial timestamps must be NULL in draft';
      END IF;
      RETURN NEW;
    END IF;

    IF OLD.status = 'draft' THEN
        IF NEW.status = 'archived' THEN
            RAISE EXCEPTION 'Invalid transition from draft to archived';
        END IF;
    ELSIF OLD.status = 'active' THEN
        IF NEW.status = 'draft' THEN
            RAISE EXCEPTION 'Invalid transition from active to draft';
        END IF;
    ELSIF OLD.status = 'archived' THEN
        IF NEW.status IN ('draft', 'active') THEN
            RAISE EXCEPTION 'Invalid transition from archived';
        END IF;
        IF NEW.archived_at IS DISTINCT FROM OLD.archived_at THEN
            RAISE EXCEPTION 'archived_at is immutable';
        END IF;
        -- Enforce immutability for archived
        IF NEW.user_id IS DISTINCT FROM OLD.user_id OR
           NEW.course_id IS DISTINCT FROM OLD.course_id OR
           NEW.title IS DISTINCT FROM OLD.title OR
           NEW.criteria::text IS DISTINCT FROM OLD.criteria::text OR
           NEW.total_score IS DISTINCT FROM OLD.total_score THEN
            RAISE EXCEPTION 'Immutable fields cannot be changed when archived';
        END IF;
    END IF;

    IF NEW.status = 'archived' AND OLD.status != 'archived' THEN
        NEW.archived_at = COALESCE(NEW.archived_at, now());
    ELSIF NEW.status != 'archived' THEN
        IF NEW.archived_at IS NOT NULL THEN
            RAISE EXCEPTION 'archived_at must be NULL when not archived';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER tr_enforce_teacher_rubric_transition
BEFORE INSERT OR UPDATE ON public.teacher_rubrics
FOR EACH ROW EXECUTE FUNCTION public.enforce_teacher_rubric_transition();

-- Pedagogical Reports State Machine
CREATE OR REPLACE FUNCTION public.enforce_pedagogical_report_transition()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
      IF NEW.status <> 'draft' THEN
        RAISE EXCEPTION 'Initial status must be draft';
      END IF;
      IF NEW.approved_at IS NOT NULL OR NEW.archived_at IS NOT NULL THEN
        RAISE EXCEPTION 'Initial timestamps must be NULL in draft';
      END IF;
      RETURN NEW;
    END IF;

    IF OLD.status IN ('approved', 'archived')
       AND NEW.approved_at IS DISTINCT FROM OLD.approved_at THEN
        RAISE EXCEPTION 'approved_at is immutable';
    END IF;

    IF OLD.status = 'draft' THEN
        IF NEW.status = 'archived' THEN
            RAISE EXCEPTION 'Invalid transition from draft to archived';
        END IF;
        IF NEW.status = 'approved' THEN
            IF NULLIF(trim(NEW.teacher_edited_content), '') IS NULL THEN
                RAISE EXCEPTION 'teacher_edited_content cannot be empty when approved';
            END IF;
            NEW.approved_at = COALESCE(NEW.approved_at, now());
        END IF;
    ELSIF OLD.status = 'approved' THEN
        IF NEW.status = 'draft' THEN
            RAISE EXCEPTION 'Invalid transition from approved to draft';
        END IF;
        -- Immutable fields when approved or archived
        IF NEW.user_id IS DISTINCT FROM OLD.user_id OR
           NEW.course_id IS DISTINCT FROM OLD.course_id OR
           NEW.student_id IS DISTINCT FROM OLD.student_id OR
           NEW.report_type IS DISTINCT FROM OLD.report_type OR
           NEW.title IS DISTINCT FROM OLD.title OR
           NEW.teacher_edited_content IS DISTINCT FROM OLD.teacher_edited_content THEN
            RAISE EXCEPTION 'Immutable fields cannot be changed after approval';
        END IF;
    ELSIF OLD.status = 'archived' THEN
        IF NEW.status IN ('draft', 'approved') THEN
            RAISE EXCEPTION 'Invalid transition from archived';
        END IF;
        IF NEW.archived_at IS DISTINCT FROM OLD.archived_at THEN
            RAISE EXCEPTION 'archived_at is immutable';
        END IF;
        -- Immutable fields check already handled since it was approved before
        IF NEW.user_id IS DISTINCT FROM OLD.user_id OR
           NEW.course_id IS DISTINCT FROM OLD.course_id OR
           NEW.student_id IS DISTINCT FROM OLD.student_id OR
           NEW.report_type IS DISTINCT FROM OLD.report_type OR
           NEW.title IS DISTINCT FROM OLD.title OR
           NEW.teacher_edited_content IS DISTINCT FROM OLD.teacher_edited_content THEN
            RAISE EXCEPTION 'Immutable fields cannot be changed when archived';
        END IF;
    END IF;

    IF NEW.status = 'archived' AND OLD.status != 'archived' THEN
        NEW.archived_at = COALESCE(NEW.archived_at, now());
    ELSIF NEW.status != 'archived' THEN
        IF NEW.archived_at IS NOT NULL THEN
            RAISE EXCEPTION 'archived_at must be NULL when not archived';
        END IF;
    END IF;

    IF NEW.status != 'approved' AND NEW.status != 'archived' THEN
        IF NEW.approved_at IS NOT NULL THEN
            RAISE EXCEPTION 'approved_at must be NULL before approval';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER tr_enforce_pedagogical_report_transition
BEFORE INSERT OR UPDATE ON public.pedagogical_reports
FOR EACH ROW EXECUTE FUNCTION public.enforce_pedagogical_report_transition();

-- Grading Records State Machine
CREATE OR REPLACE FUNCTION public.enforce_grading_record_transition()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
    auth_rpc text;
BEGIN
    IF TG_OP = 'INSERT' THEN
      IF NEW.status <> 'draft' THEN
        RAISE EXCEPTION 'Initial status must be draft';
      END IF;
      IF NEW.approved_score IS NOT NULL OR NEW.approved_at IS NOT NULL OR NEW.archived_at IS NOT NULL THEN
        RAISE EXCEPTION 'Initial approval fields must be NULL in draft';
      END IF;
      RETURN NEW;
    END IF;

    SELECT pg_get_userbyid(p.proowner)
    INTO auth_rpc
    FROM pg_proc p
    WHERE p.oid = 'public.approve_grading_record(uuid,numeric)'::regprocedure;

    IF OLD.status IN ('approved', 'archived')
       AND NEW.approved_at IS DISTINCT FROM OLD.approved_at THEN
      RAISE EXCEPTION 'approved_at is immutable';
    END IF;

    IF OLD.status IN ('approved', 'archived')
       AND NEW.approved_score IS DISTINCT FROM OLD.approved_score THEN
      RAISE EXCEPTION 'approved_score is immutable without RPC';
    END IF;

    IF OLD.status IN ('draft', 'reviewed') THEN
        IF NEW.status = 'approved' THEN
            -- MUST be done via RPC
            IF current_user <> auth_rpc THEN
                RAISE EXCEPTION 'Cannot transition to approved directly';
            END IF;
        ELSIF NEW.status = 'archived' THEN
            RAISE EXCEPTION 'Cannot transition to archived directly from %', OLD.status;
        ELSIF NEW.status NOT IN ('draft', 'reviewed') THEN
            RAISE EXCEPTION 'Invalid transition from %', OLD.status;
        END IF;
    ELSIF OLD.status = 'approved' THEN
        IF NEW.status IN ('draft', 'reviewed') THEN
            RAISE EXCEPTION 'Invalid transition from approved to %', NEW.status;
        END IF;
    ELSIF OLD.status = 'archived' THEN
        IF NEW.status != 'archived' THEN
            RAISE EXCEPTION 'Invalid transition from archived';
        END IF;
        IF NEW.archived_at IS DISTINCT FROM OLD.archived_at THEN
            RAISE EXCEPTION 'archived_at is immutable';
        END IF;
    END IF;

    IF OLD.status IN ('approved', 'archived') THEN
        IF NEW.user_id IS DISTINCT FROM OLD.user_id OR
           NEW.course_id IS DISTINCT FROM OLD.course_id OR
           NEW.student_id IS DISTINCT FROM OLD.student_id OR
           NEW.evaluation_id IS DISTINCT FROM OLD.evaluation_id OR
           NEW.submission_id IS DISTINCT FROM OLD.submission_id OR
           NEW.rubric_id IS DISTINCT FROM OLD.rubric_id OR
           NEW.input_type IS DISTINCT FROM OLD.input_type OR
           NEW.teacher_edited_feedback IS DISTINCT FROM OLD.teacher_edited_feedback THEN
            RAISE EXCEPTION 'Immutable fields cannot be changed after approval';
        END IF;
    END IF;

    IF NEW.status = 'archived' AND OLD.status != 'archived' THEN
        NEW.archived_at = COALESCE(NEW.archived_at, now());
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER tr_enforce_grading_record_transition
BEFORE INSERT OR UPDATE ON public.grading_records
FOR EACH ROW EXECUTE FUNCTION public.enforce_grading_record_transition();


-- Student Memories State Machine
CREATE OR REPLACE FUNCTION public.enforce_student_memory_transition()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
    auth_rpc text;
BEGIN
    IF TG_OP = 'INSERT' THEN
      IF NEW.status <> 'draft' THEN
        RAISE EXCEPTION 'Initial status must be draft';
      END IF;
      IF NEW.approved_at IS NOT NULL OR NEW.superseded_at IS NOT NULL OR NEW.archived_at IS NOT NULL THEN
        RAISE EXCEPTION 'Initial timestamps must be NULL in draft';
      END IF;
      RETURN NEW;
    END IF;

    SELECT pg_get_userbyid(p.proowner)
    INTO auth_rpc
    FROM pg_proc p
    WHERE p.oid = 'public.approve_student_memory(uuid)'::regprocedure;

    IF OLD.status = 'draft' THEN
        IF NEW.status = 'approved' THEN
            IF current_user <> auth_rpc THEN
                RAISE EXCEPTION 'Cannot transition to approved directly';
            END IF;
        ELSIF NEW.status != 'draft' THEN
            RAISE EXCEPTION 'Invalid transition from draft';
        END IF;
    ELSIF OLD.status = 'approved' THEN
        IF NEW.status = 'superseded' THEN
            IF current_user <> auth_rpc THEN
                RAISE EXCEPTION 'Cannot transition to superseded directly';
            END IF;
        ELSIF NEW.status = 'draft' THEN
            RAISE EXCEPTION 'Invalid transition from approved to draft';
        END IF;
    ELSIF OLD.status = 'superseded' THEN
        IF NEW.status IN ('draft', 'approved') THEN
            RAISE EXCEPTION 'Invalid transition from superseded';
        END IF;
    ELSIF OLD.status = 'archived' THEN
        IF NEW.status != 'archived' THEN
            RAISE EXCEPTION 'Invalid transition from archived';
        END IF;
    END IF;

    IF OLD.status IN ('approved', 'superseded', 'archived')
       AND NEW.approved_at IS DISTINCT FROM OLD.approved_at THEN
      RAISE EXCEPTION 'approved_at is immutable';
    END IF;

    IF OLD.status IN ('superseded', 'archived') AND NEW.superseded_at IS DISTINCT FROM OLD.superseded_at THEN
        RAISE EXCEPTION 'superseded_at is immutable';
    END IF;

    IF OLD.status = 'archived' AND NEW.archived_at IS DISTINCT FROM OLD.archived_at THEN
        RAISE EXCEPTION 'archived_at is immutable';
    END IF;

    IF OLD.status IN ('approved', 'superseded', 'archived') THEN
        IF NEW.user_id IS DISTINCT FROM OLD.user_id OR
           NEW.student_id IS DISTINCT FROM OLD.student_id OR
           NEW.source_window_start IS DISTINCT FROM OLD.source_window_start OR
           NEW.source_window_end IS DISTINCT FROM OLD.source_window_end OR
           NEW.safe_source_references::text IS DISTINCT FROM OLD.safe_source_references::text OR
           NEW.content_json::text IS DISTINCT FROM OLD.content_json::text OR
           NEW.teacher_edited_content IS DISTINCT FROM OLD.teacher_edited_content THEN
            RAISE EXCEPTION 'Immutable fields cannot be changed after approval';
        END IF;
    END IF;

    IF NEW.status = 'superseded' AND OLD.status != 'superseded' THEN
        NEW.superseded_at = COALESCE(NEW.superseded_at, now());
    END IF;
    IF NEW.status = 'archived' AND OLD.status != 'archived' THEN
        NEW.archived_at = COALESCE(NEW.archived_at, now());
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER tr_enforce_student_memory_transition
BEFORE INSERT OR UPDATE ON public.student_memories
FOR EACH ROW EXECUTE FUNCTION public.enforce_student_memory_transition();

REVOKE ALL ON FUNCTION public.enforce_teacher_rubric_transition() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_pedagogical_report_transition() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_grading_record_transition() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_student_memory_transition() FROM PUBLIC, anon, authenticated;



