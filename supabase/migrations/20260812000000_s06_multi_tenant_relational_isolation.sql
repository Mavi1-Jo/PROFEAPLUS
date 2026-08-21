-- Migration: 20260812000000_s06_multi_tenant_relational_isolation.sql
-- Purpose: Enforce strict multi-tenant relational isolation (S06) across all tenant-sensitive tables.

-- 1. teaching_resources
DROP POLICY IF EXISTS "tr_select_own" ON teaching_resources;
DROP POLICY IF EXISTS "tr_insert_own" ON teaching_resources;
DROP POLICY IF EXISTS "tr_update_own" ON teaching_resources;
DROP POLICY IF EXISTS "tr_delete_own" ON teaching_resources;
DROP POLICY IF EXISTS "Users can manage own teaching resources" ON teaching_resources;
DROP POLICY IF EXISTS "Users can select own teaching_resources" ON teaching_resources;
DROP POLICY IF EXISTS "Users can insert own teaching_resources" ON teaching_resources;
DROP POLICY IF EXISTS "Users can update own teaching_resources" ON teaching_resources;
DROP POLICY IF EXISTS "Users can delete own teaching_resources" ON teaching_resources;

CREATE POLICY "tr_select_own" ON teaching_resources
  FOR SELECT USING (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = teaching_resources.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = teaching_resources.student_id AND s.user_id = auth.uid() AND (teaching_resources.course_id IS NULL OR s.course_id = teaching_resources.course_id)))
  );

CREATE POLICY "tr_insert_own" ON teaching_resources
  FOR INSERT WITH CHECK (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = teaching_resources.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = teaching_resources.student_id AND s.user_id = auth.uid() AND (teaching_resources.course_id IS NULL OR s.course_id = teaching_resources.course_id)))
  );

CREATE POLICY "tr_update_own" ON teaching_resources
  FOR UPDATE USING (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = teaching_resources.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = teaching_resources.student_id AND s.user_id = auth.uid() AND (teaching_resources.course_id IS NULL OR s.course_id = teaching_resources.course_id)))
  ) WITH CHECK (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = teaching_resources.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = teaching_resources.student_id AND s.user_id = auth.uid() AND (teaching_resources.course_id IS NULL OR s.course_id = teaching_resources.course_id)))
  );

CREATE POLICY "tr_delete_own" ON teaching_resources
  FOR DELETE USING (auth.uid() = user_id);

-- 2. question_bank_items
DROP POLICY IF EXISTS "qbi_select_own" ON question_bank_items;
DROP POLICY IF EXISTS "qbi_insert_own" ON question_bank_items;
DROP POLICY IF EXISTS "qbi_update_own" ON question_bank_items;
DROP POLICY IF EXISTS "qbi_delete_own" ON question_bank_items;
DROP POLICY IF EXISTS "Users can manage own question bank items" ON question_bank_items;
DROP POLICY IF EXISTS "Users can select own question_bank_items" ON question_bank_items;
DROP POLICY IF EXISTS "Users can insert own question_bank_items" ON question_bank_items;
DROP POLICY IF EXISTS "Users can update own question_bank_items" ON question_bank_items;
DROP POLICY IF EXISTS "Users can delete own question_bank_items" ON question_bank_items;

CREATE POLICY "qbi_select_own" ON question_bank_items
  FOR SELECT USING (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = question_bank_items.course_id AND c.user_id = auth.uid())) AND
    (source_evaluation_id IS NULL OR EXISTS (SELECT 1 FROM evaluations e WHERE e.id = question_bank_items.source_evaluation_id AND e.user_id = auth.uid() AND (question_bank_items.course_id IS NULL OR e.course_id = question_bank_items.course_id)))
  );

CREATE POLICY "qbi_insert_own" ON question_bank_items
  FOR INSERT WITH CHECK (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = question_bank_items.course_id AND c.user_id = auth.uid())) AND
    (source_evaluation_id IS NULL OR EXISTS (SELECT 1 FROM evaluations e WHERE e.id = question_bank_items.source_evaluation_id AND e.user_id = auth.uid() AND (question_bank_items.course_id IS NULL OR e.course_id = question_bank_items.course_id)))
  );

CREATE POLICY "qbi_update_own" ON question_bank_items
  FOR UPDATE USING (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = question_bank_items.course_id AND c.user_id = auth.uid())) AND
    (source_evaluation_id IS NULL OR EXISTS (SELECT 1 FROM evaluations e WHERE e.id = question_bank_items.source_evaluation_id AND e.user_id = auth.uid() AND (question_bank_items.course_id IS NULL OR e.course_id = question_bank_items.course_id)))
  ) WITH CHECK (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = question_bank_items.course_id AND c.user_id = auth.uid())) AND
    (source_evaluation_id IS NULL OR EXISTS (SELECT 1 FROM evaluations e WHERE e.id = question_bank_items.source_evaluation_id AND e.user_id = auth.uid() AND (question_bank_items.course_id IS NULL OR e.course_id = question_bank_items.course_id)))
  );

CREATE POLICY "qbi_delete_own" ON question_bank_items
  FOR DELETE USING (auth.uid() = user_id);

-- 3. student_memories
DROP POLICY IF EXISTS "select_student_memories" ON student_memories;
DROP POLICY IF EXISTS "insert_student_memories" ON student_memories;
DROP POLICY IF EXISTS "update_student_memories" ON student_memories;
DROP POLICY IF EXISTS "delete_student_memories" ON student_memories;
DROP POLICY IF EXISTS "Users can manage own memories" ON student_memories;

CREATE POLICY "select_student_memories" ON student_memories
  FOR SELECT USING (
    user_id = auth.uid() AND
    EXISTS (SELECT 1 FROM students s WHERE s.id = student_memories.student_id AND s.user_id = auth.uid())
  );

CREATE POLICY "insert_student_memories" ON student_memories
  FOR INSERT WITH CHECK (
    user_id = auth.uid() AND
    EXISTS (SELECT 1 FROM students s WHERE s.id = student_memories.student_id AND s.user_id = auth.uid())
  );

CREATE POLICY "update_student_memories" ON student_memories
  FOR UPDATE USING (
    user_id = auth.uid() AND
    EXISTS (SELECT 1 FROM students s WHERE s.id = student_memories.student_id AND s.user_id = auth.uid())
  ) WITH CHECK (
    user_id = auth.uid() AND
    EXISTS (SELECT 1 FROM students s WHERE s.id = student_memories.student_id AND s.user_id = auth.uid())
  );

CREATE POLICY "delete_student_memories" ON student_memories
  FOR DELETE USING (
    user_id = auth.uid() AND
    status <> ALL (ARRAY['approved'::text, 'superseded'::text, 'archived'::text]) AND
    EXISTS (SELECT 1 FROM students s WHERE s.id = student_memories.student_id AND s.user_id = auth.uid())
  );

-- 4. quality_checks
DROP POLICY IF EXISTS "Users can select own quality_checks" ON quality_checks;
DROP POLICY IF EXISTS "Users can insert own quality_checks" ON quality_checks;
DROP POLICY IF EXISTS "Users can update own quality_checks" ON quality_checks;
DROP POLICY IF EXISTS "Users can delete own quality_checks" ON quality_checks;

CREATE POLICY "Users can select own quality_checks" ON quality_checks
  FOR SELECT USING (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = quality_checks.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = quality_checks.student_id AND s.user_id = auth.uid() AND (quality_checks.course_id IS NULL OR s.course_id = quality_checks.course_id)))
  );

CREATE POLICY "Users can insert own quality_checks" ON quality_checks
  FOR INSERT WITH CHECK (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = quality_checks.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = quality_checks.student_id AND s.user_id = auth.uid() AND (quality_checks.course_id IS NULL OR s.course_id = quality_checks.course_id)))
  );

CREATE POLICY "Users can update own quality_checks" ON quality_checks
  FOR UPDATE USING (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = quality_checks.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = quality_checks.student_id AND s.user_id = auth.uid() AND (quality_checks.course_id IS NULL OR s.course_id = quality_checks.course_id)))
  ) WITH CHECK (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = quality_checks.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = quality_checks.student_id AND s.user_id = auth.uid() AND (quality_checks.course_id IS NULL OR s.course_id = quality_checks.course_id)))
  );

CREATE POLICY "Users can delete own quality_checks" ON quality_checks
  FOR DELETE USING (auth.uid() = user_id);

-- 5. test_prep_documents
DROP POLICY IF EXISTS "Users can manage own test prep documents" ON test_prep_documents;

CREATE POLICY "Users can manage own test prep documents" ON test_prep_documents
  FOR ALL USING (
    user_id = auth.uid() AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = test_prep_documents.course_id AND c.user_id = auth.uid())) AND
    (source_plan_id IS NULL OR EXISTS (SELECT 1 FROM monthly_plans mp WHERE mp.id = test_prep_documents.source_plan_id AND mp.user_id = auth.uid() AND (test_prep_documents.course_id IS NULL OR mp.course_id = test_prep_documents.course_id))) AND
    (source_evaluation_id IS NULL OR EXISTS (SELECT 1 FROM evaluations e WHERE e.id = test_prep_documents.source_evaluation_id AND e.user_id = auth.uid() AND (test_prep_documents.course_id IS NULL OR e.course_id = test_prep_documents.course_id)))
  ) WITH CHECK (
    user_id = auth.uid() AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = test_prep_documents.course_id AND c.user_id = auth.uid())) AND
    (source_plan_id IS NULL OR EXISTS (SELECT 1 FROM monthly_plans mp WHERE mp.id = test_prep_documents.source_plan_id AND mp.user_id = auth.uid() AND (test_prep_documents.course_id IS NULL OR mp.course_id = test_prep_documents.course_id))) AND
    (source_evaluation_id IS NULL OR EXISTS (SELECT 1 FROM evaluations e WHERE e.id = test_prep_documents.source_evaluation_id AND e.user_id = auth.uid() AND (test_prep_documents.course_id IS NULL OR e.course_id = test_prep_documents.course_id)))
  );

-- 6. test_prep_questions
DROP POLICY IF EXISTS "Users can manage own test prep questions" ON test_prep_questions;

CREATE POLICY "Users can manage own test prep questions" ON test_prep_questions
  FOR ALL USING (
    user_id = auth.uid() AND
    EXISTS (SELECT 1 FROM test_prep_documents tpd WHERE tpd.id = test_prep_questions.document_id AND tpd.user_id = auth.uid())
  ) WITH CHECK (
    user_id = auth.uid() AND
    EXISTS (SELECT 1 FROM test_prep_documents tpd WHERE tpd.id = test_prep_questions.document_id AND tpd.user_id = auth.uid())
  );

-- 7. test_prep_exports
DROP POLICY IF EXISTS "Users can manage own test prep exports" ON test_prep_exports;

CREATE POLICY "Users can manage own test prep exports" ON test_prep_exports
  FOR ALL USING (
    user_id = auth.uid() AND
    EXISTS (SELECT 1 FROM test_prep_documents tpd WHERE tpd.id = test_prep_exports.document_id AND tpd.user_id = auth.uid())
  ) WITH CHECK (
    user_id = auth.uid() AND
    EXISTS (SELECT 1 FROM test_prep_documents tpd WHERE tpd.id = test_prep_exports.document_id AND tpd.user_id = auth.uid())
  );

-- 8. evaluations
DROP POLICY IF EXISTS "Users can select own evaluations" ON evaluations;
DROP POLICY IF EXISTS "Users can insert own evaluations" ON evaluations;
DROP POLICY IF EXISTS "Users can update own evaluations" ON evaluations;
DROP POLICY IF EXISTS "Users can delete own evaluations" ON evaluations;

CREATE POLICY "Users can select own evaluations" ON evaluations
  FOR SELECT USING (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = evaluations.course_id AND c.user_id = auth.uid()))
  );

CREATE POLICY "Users can insert own evaluations" ON evaluations
  FOR INSERT WITH CHECK (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = evaluations.course_id AND c.user_id = auth.uid()))
  );

CREATE POLICY "Users can update own evaluations" ON evaluations
  FOR UPDATE USING (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = evaluations.course_id AND c.user_id = auth.uid()))
  ) WITH CHECK (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = evaluations.course_id AND c.user_id = auth.uid()))
  );

CREATE POLICY "Users can delete own evaluations" ON evaluations
  FOR DELETE USING (auth.uid() = user_id);

-- 9. evaluation_students
DROP POLICY IF EXISTS "Users can select own evaluation_students" ON evaluation_students;
DROP POLICY IF EXISTS "Users can insert own evaluation_students" ON evaluation_students;
DROP POLICY IF EXISTS "Users can update own evaluation_students" ON evaluation_students;
DROP POLICY IF EXISTS "Users can delete own evaluation_students" ON evaluation_students;

CREATE POLICY "Users can select own evaluation_students" ON evaluation_students
  FOR SELECT USING (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM evaluations e WHERE e.id = evaluation_students.evaluation_id AND e.user_id = auth.uid()) AND
    EXISTS (SELECT 1 FROM courses c WHERE c.id = evaluation_students.course_id AND c.user_id = auth.uid()) AND
    EXISTS (SELECT 1 FROM students s WHERE s.id = evaluation_students.student_id AND s.user_id = auth.uid() AND s.course_id = evaluation_students.course_id)
  );

CREATE POLICY "Users can insert own evaluation_students" ON evaluation_students
  FOR INSERT WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM evaluations e WHERE e.id = evaluation_students.evaluation_id AND e.user_id = auth.uid()) AND
    EXISTS (SELECT 1 FROM courses c WHERE c.id = evaluation_students.course_id AND c.user_id = auth.uid()) AND
    EXISTS (SELECT 1 FROM students s WHERE s.id = evaluation_students.student_id AND s.user_id = auth.uid() AND s.course_id = evaluation_students.course_id)
  );

CREATE POLICY "Users can update own evaluation_students" ON evaluation_students
  FOR UPDATE USING (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM evaluations e WHERE e.id = evaluation_students.evaluation_id AND e.user_id = auth.uid()) AND
    EXISTS (SELECT 1 FROM courses c WHERE c.id = evaluation_students.course_id AND c.user_id = auth.uid()) AND
    EXISTS (SELECT 1 FROM students s WHERE s.id = evaluation_students.student_id AND s.user_id = auth.uid() AND s.course_id = evaluation_students.course_id)
  ) WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM evaluations e WHERE e.id = evaluation_students.evaluation_id AND e.user_id = auth.uid()) AND
    EXISTS (SELECT 1 FROM courses c WHERE c.id = evaluation_students.course_id AND c.user_id = auth.uid()) AND
    EXISTS (SELECT 1 FROM students s WHERE s.id = evaluation_students.student_id AND s.user_id = auth.uid() AND s.course_id = evaluation_students.course_id)
  );

CREATE POLICY "Users can delete own evaluation_students" ON evaluation_students
  FOR DELETE USING (auth.uid() = user_id);

-- 10. assessment_submissions
DROP POLICY IF EXISTS "Users can select own submissions" ON assessment_submissions;
DROP POLICY IF EXISTS "Users can insert own submissions" ON assessment_submissions;
DROP POLICY IF EXISTS "Users can update own submissions" ON assessment_submissions;
DROP POLICY IF EXISTS "Users can delete own submissions" ON assessment_submissions;

CREATE POLICY "Users can select own submissions" ON assessment_submissions
  FOR SELECT USING (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM evaluations e WHERE e.id = assessment_submissions.evaluation_id AND e.user_id = auth.uid()) AND
    EXISTS (SELECT 1 FROM students s WHERE s.id = assessment_submissions.student_id AND s.user_id = auth.uid() AND s.course_id = assessment_submissions.course_id)
  );

CREATE POLICY "Users can insert own submissions" ON assessment_submissions
  FOR INSERT WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM evaluations e WHERE e.id = assessment_submissions.evaluation_id AND e.user_id = auth.uid()) AND
    EXISTS (SELECT 1 FROM students s WHERE s.id = assessment_submissions.student_id AND s.user_id = auth.uid() AND s.course_id = assessment_submissions.course_id)
  );

CREATE POLICY "Users can update own submissions" ON assessment_submissions
  FOR UPDATE USING (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM evaluations e WHERE e.id = assessment_submissions.evaluation_id AND e.user_id = auth.uid()) AND
    EXISTS (SELECT 1 FROM students s WHERE s.id = assessment_submissions.student_id AND s.user_id = auth.uid() AND s.course_id = assessment_submissions.course_id)
  ) WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM evaluations e WHERE e.id = assessment_submissions.evaluation_id AND e.user_id = auth.uid()) AND
    EXISTS (SELECT 1 FROM students s WHERE s.id = assessment_submissions.student_id AND s.user_id = auth.uid() AND s.course_id = assessment_submissions.course_id)
  );

CREATE POLICY "Users can delete own submissions" ON assessment_submissions
  FOR DELETE USING (auth.uid() = user_id);

-- 11. gradebook_entries
DROP POLICY IF EXISTS "Users can select own gradebook entries" ON gradebook_entries;
DROP POLICY IF EXISTS "Users can insert own gradebook entries" ON gradebook_entries;
DROP POLICY IF EXISTS "Users can update own gradebook entries" ON gradebook_entries;
DROP POLICY IF EXISTS "Users can delete own gradebook entries" ON gradebook_entries;

CREATE POLICY "Users can select own gradebook entries" ON gradebook_entries
  FOR SELECT USING (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM courses c WHERE c.id = gradebook_entries.course_id AND c.user_id = auth.uid()) AND
    EXISTS (SELECT 1 FROM students s WHERE s.id = gradebook_entries.student_id AND s.user_id = auth.uid() AND s.course_id = gradebook_entries.course_id) AND
    EXISTS (SELECT 1 FROM evaluations e WHERE e.id = gradebook_entries.evaluation_id AND e.user_id = auth.uid() AND e.course_id = gradebook_entries.course_id)
  );

CREATE POLICY "Users can insert own gradebook entries" ON gradebook_entries
  FOR INSERT WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM courses c WHERE c.id = gradebook_entries.course_id AND c.user_id = auth.uid()) AND
    EXISTS (SELECT 1 FROM students s WHERE s.id = gradebook_entries.student_id AND s.user_id = auth.uid() AND s.course_id = gradebook_entries.course_id) AND
    EXISTS (SELECT 1 FROM evaluations e WHERE e.id = gradebook_entries.evaluation_id AND e.user_id = auth.uid() AND e.course_id = gradebook_entries.course_id)
  );

CREATE POLICY "Users can update own gradebook entries" ON gradebook_entries
  FOR UPDATE USING (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM courses c WHERE c.id = gradebook_entries.course_id AND c.user_id = auth.uid()) AND
    EXISTS (SELECT 1 FROM students s WHERE s.id = gradebook_entries.student_id AND s.user_id = auth.uid() AND s.course_id = gradebook_entries.course_id) AND
    EXISTS (SELECT 1 FROM evaluations e WHERE e.id = gradebook_entries.evaluation_id AND e.user_id = auth.uid() AND e.course_id = gradebook_entries.course_id)
  ) WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM courses c WHERE c.id = gradebook_entries.course_id AND c.user_id = auth.uid()) AND
    EXISTS (SELECT 1 FROM students s WHERE s.id = gradebook_entries.student_id AND s.user_id = auth.uid() AND s.course_id = gradebook_entries.course_id) AND
    EXISTS (SELECT 1 FROM evaluations e WHERE e.id = gradebook_entries.evaluation_id AND e.user_id = auth.uid() AND e.course_id = gradebook_entries.course_id)
  );

CREATE POLICY "Users can delete own gradebook entries" ON gradebook_entries
  FOR DELETE USING (auth.uid() = user_id);

-- 12. reinforcement_suggestions
DROP POLICY IF EXISTS "Users can select own reinforcement_suggestions" ON reinforcement_suggestions;
DROP POLICY IF EXISTS "Users can insert own reinforcement_suggestions" ON reinforcement_suggestions;
DROP POLICY IF EXISTS "Users can update own reinforcement_suggestions" ON reinforcement_suggestions;
DROP POLICY IF EXISTS "Users can delete own reinforcement_suggestions" ON reinforcement_suggestions;

CREATE POLICY "Users can select own reinforcement_suggestions" ON reinforcement_suggestions
  FOR SELECT USING (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = reinforcement_suggestions.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = reinforcement_suggestions.student_id AND s.user_id = auth.uid() AND (reinforcement_suggestions.course_id IS NULL OR s.course_id = reinforcement_suggestions.course_id))) AND
    (evaluation_id IS NULL OR EXISTS (SELECT 1 FROM evaluations e WHERE e.id = reinforcement_suggestions.evaluation_id AND e.user_id = auth.uid() AND (reinforcement_suggestions.course_id IS NULL OR e.course_id = reinforcement_suggestions.course_id)))
  );

CREATE POLICY "Users can insert own reinforcement_suggestions" ON reinforcement_suggestions
  FOR INSERT WITH CHECK (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = reinforcement_suggestions.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = reinforcement_suggestions.student_id AND s.user_id = auth.uid() AND (reinforcement_suggestions.course_id IS NULL OR s.course_id = reinforcement_suggestions.course_id))) AND
    (evaluation_id IS NULL OR EXISTS (SELECT 1 FROM evaluations e WHERE e.id = reinforcement_suggestions.evaluation_id AND e.user_id = auth.uid() AND (reinforcement_suggestions.course_id IS NULL OR e.course_id = reinforcement_suggestions.course_id)))
  );

CREATE POLICY "Users can update own reinforcement_suggestions" ON reinforcement_suggestions
  FOR UPDATE USING (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = reinforcement_suggestions.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = reinforcement_suggestions.student_id AND s.user_id = auth.uid() AND (reinforcement_suggestions.course_id IS NULL OR s.course_id = reinforcement_suggestions.course_id))) AND
    (evaluation_id IS NULL OR EXISTS (SELECT 1 FROM evaluations e WHERE e.id = reinforcement_suggestions.evaluation_id AND e.user_id = auth.uid() AND (reinforcement_suggestions.course_id IS NULL OR e.course_id = reinforcement_suggestions.course_id)))
  ) WITH CHECK (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = reinforcement_suggestions.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = reinforcement_suggestions.student_id AND s.user_id = auth.uid() AND (reinforcement_suggestions.course_id IS NULL OR s.course_id = reinforcement_suggestions.course_id))) AND
    (evaluation_id IS NULL OR EXISTS (SELECT 1 FROM evaluations e WHERE e.id = reinforcement_suggestions.evaluation_id AND e.user_id = auth.uid() AND (reinforcement_suggestions.course_id IS NULL OR e.course_id = reinforcement_suggestions.course_id)))
  );

CREATE POLICY "Users can delete own reinforcement_suggestions" ON reinforcement_suggestions
  FOR DELETE USING (auth.uid() = user_id);

-- 13. students
DROP POLICY IF EXISTS "Users can do all to own students" ON students;
DROP POLICY IF EXISTS "students_select_own" ON students;
DROP POLICY IF EXISTS "students_insert_own" ON students;
DROP POLICY IF EXISTS "students_update_own" ON students;
DROP POLICY IF EXISTS "students_delete_own" ON students;

CREATE POLICY "students_select_own" ON students
  FOR SELECT USING (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = students.course_id AND c.user_id = auth.uid()))
  );

CREATE POLICY "students_insert_own" ON students
  FOR INSERT WITH CHECK (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = students.course_id AND c.user_id = auth.uid()))
  );

CREATE POLICY "students_update_own" ON students
  FOR UPDATE USING (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = students.course_id AND c.user_id = auth.uid()))
  ) WITH CHECK (
    auth.uid() = user_id AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = students.course_id AND c.user_id = auth.uid()))
  );

CREATE POLICY "students_delete_own" ON students
  FOR DELETE USING (auth.uid() = user_id);

-- 14. messages
DROP POLICY IF EXISTS "Users can manage own messages" ON messages;
DROP POLICY IF EXISTS "messages_manage_own" ON messages;

CREATE POLICY "messages_manage_own" ON messages
  FOR ALL USING (
    user_id = auth.uid() AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = messages.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = messages.student_id AND s.user_id = auth.uid() AND (messages.course_id IS NULL OR s.course_id = messages.course_id)))
  ) WITH CHECK (
    user_id = auth.uid() AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = messages.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = messages.student_id AND s.user_id = auth.uid() AND (messages.course_id IS NULL OR s.course_id = messages.course_id)))
  );

-- 15. monthly_plans
DROP POLICY IF EXISTS "Users can manage own monthly plans" ON monthly_plans;
DROP POLICY IF EXISTS "monthly_plans_manage_own" ON monthly_plans;

CREATE POLICY "monthly_plans_manage_own" ON monthly_plans
  FOR ALL USING (
    user_id = auth.uid() AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = monthly_plans.course_id AND c.user_id = auth.uid()))
  ) WITH CHECK (
    user_id = auth.uid() AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = monthly_plans.course_id AND c.user_id = auth.uid()))
  );

-- 16. institutional_documents
DROP POLICY IF EXISTS "Users can manage own institutional documents" ON institutional_documents;
DROP POLICY IF EXISTS "institutional_documents_manage_own" ON institutional_documents;

CREATE POLICY "institutional_documents_manage_own" ON institutional_documents
  FOR ALL USING (
    user_id = auth.uid() AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = institutional_documents.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = institutional_documents.student_id AND s.user_id = auth.uid() AND (institutional_documents.course_id IS NULL OR s.course_id = institutional_documents.course_id))) AND
    (evaluation_id IS NULL OR EXISTS (SELECT 1 FROM evaluations e WHERE e.id = institutional_documents.evaluation_id AND e.user_id = auth.uid() AND (institutional_documents.course_id IS NULL OR e.course_id = institutional_documents.course_id)))
  ) WITH CHECK (
    user_id = auth.uid() AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = institutional_documents.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = institutional_documents.student_id AND s.user_id = auth.uid() AND (institutional_documents.course_id IS NULL OR s.course_id = institutional_documents.course_id))) AND
    (evaluation_id IS NULL OR EXISTS (SELECT 1 FROM evaluations e WHERE e.id = institutional_documents.evaluation_id AND e.user_id = auth.uid() AND (institutional_documents.course_id IS NULL OR e.course_id = institutional_documents.course_id)))
  );

-- 17. private_grading_attachments
DROP POLICY IF EXISTS "Users can select own private grading attachments" ON private_grading_attachments;
DROP POLICY IF EXISTS "Users can insert own private grading attachments" ON private_grading_attachments;
DROP POLICY IF EXISTS "Users can update own private grading attachments" ON private_grading_attachments;
DROP POLICY IF EXISTS "Users can delete own private grading attachments" ON private_grading_attachments;
DROP POLICY IF EXISTS "pga_manage_own" ON private_grading_attachments;

CREATE POLICY "pga_manage_own" ON private_grading_attachments
  FOR ALL USING (
    user_id = auth.uid() AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = private_grading_attachments.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = private_grading_attachments.student_id AND s.user_id = auth.uid() AND (private_grading_attachments.course_id IS NULL OR s.course_id = private_grading_attachments.course_id))) AND
    (evaluation_id IS NULL OR EXISTS (SELECT 1 FROM evaluations e WHERE e.id = private_grading_attachments.evaluation_id AND e.user_id = auth.uid() AND (private_grading_attachments.course_id IS NULL OR e.course_id = private_grading_attachments.course_id)))
  ) WITH CHECK (
    user_id = auth.uid() AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = private_grading_attachments.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = private_grading_attachments.student_id AND s.user_id = auth.uid() AND (private_grading_attachments.course_id IS NULL OR s.course_id = private_grading_attachments.course_id))) AND
    (evaluation_id IS NULL OR EXISTS (SELECT 1 FROM evaluations e WHERE e.id = private_grading_attachments.evaluation_id AND e.user_id = auth.uid() AND (private_grading_attachments.course_id IS NULL OR e.course_id = private_grading_attachments.course_id)))
  );

-- 18. teacher_rubrics
DROP POLICY IF EXISTS "teacher_rubrics_manage_own" ON teacher_rubrics;
DROP POLICY IF EXISTS "Users can do all to own teacher_rubrics" ON teacher_rubrics;
DROP POLICY IF EXISTS "Users can select own teacher_rubrics" ON teacher_rubrics;
DROP POLICY IF EXISTS "Users can insert own teacher_rubrics" ON teacher_rubrics;
DROP POLICY IF EXISTS "Users can update own teacher_rubrics" ON teacher_rubrics;
DROP POLICY IF EXISTS "Users can delete own teacher_rubrics" ON teacher_rubrics;

CREATE POLICY "teacher_rubrics_manage_own" ON teacher_rubrics
  FOR ALL USING (
    user_id = auth.uid() AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = teacher_rubrics.course_id AND c.user_id = auth.uid()))
  ) WITH CHECK (
    user_id = auth.uid() AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = teacher_rubrics.course_id AND c.user_id = auth.uid()))
  );

-- 19. pedagogical_reports
DROP POLICY IF EXISTS "pedagogical_reports_manage_own" ON pedagogical_reports;
DROP POLICY IF EXISTS "Users can select own pedagogical_reports" ON pedagogical_reports;
DROP POLICY IF EXISTS "Users can insert own pedagogical_reports" ON pedagogical_reports;
DROP POLICY IF EXISTS "Users can update own pedagogical_reports" ON pedagogical_reports;
DROP POLICY IF EXISTS "Users can delete own pedagogical_reports" ON pedagogical_reports;

CREATE POLICY "pedagogical_reports_manage_own" ON pedagogical_reports
  FOR ALL USING (
    user_id = auth.uid() AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = pedagogical_reports.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = pedagogical_reports.student_id AND s.user_id = auth.uid() AND (pedagogical_reports.course_id IS NULL OR s.course_id = pedagogical_reports.course_id)))
  ) WITH CHECK (
    user_id = auth.uid() AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = pedagogical_reports.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = pedagogical_reports.student_id AND s.user_id = auth.uid() AND (pedagogical_reports.course_id IS NULL OR s.course_id = pedagogical_reports.course_id)))
  );

-- 20. grading_records
DROP POLICY IF EXISTS "grading_records_manage_own" ON grading_records;
DROP POLICY IF EXISTS "Users can select own grading_records" ON grading_records;
DROP POLICY IF EXISTS "Users can insert own grading_records" ON grading_records;
DROP POLICY IF EXISTS "Users can update own grading_records" ON grading_records;
DROP POLICY IF EXISTS "Users can delete own grading_records" ON grading_records;

CREATE POLICY "grading_records_manage_own" ON grading_records
  FOR ALL USING (
    user_id = auth.uid() AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = grading_records.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = grading_records.student_id AND s.user_id = auth.uid() AND (grading_records.course_id IS NULL OR s.course_id = grading_records.course_id))) AND
    (evaluation_id IS NULL OR EXISTS (SELECT 1 FROM evaluations e WHERE e.id = grading_records.evaluation_id AND e.user_id = auth.uid() AND (grading_records.course_id IS NULL OR e.course_id = grading_records.course_id)))
  ) WITH CHECK (
    user_id = auth.uid() AND
    (course_id IS NULL OR EXISTS (SELECT 1 FROM courses c WHERE c.id = grading_records.course_id AND c.user_id = auth.uid())) AND
    (student_id IS NULL OR EXISTS (SELECT 1 FROM students s WHERE s.id = grading_records.student_id AND s.user_id = auth.uid() AND (grading_records.course_id IS NULL OR s.course_id = grading_records.course_id))) AND
    (evaluation_id IS NULL OR EXISTS (SELECT 1 FROM evaluations e WHERE e.id = grading_records.evaluation_id AND e.user_id = auth.uid() AND (grading_records.course_id IS NULL OR e.course_id = grading_records.course_id)))
  );
