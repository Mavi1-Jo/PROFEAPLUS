DROP POLICY IF EXISTS "Users can insert own institutional_documents" ON public.institutional_documents;
DROP POLICY IF EXISTS "Users can update own institutional_documents" ON public.institutional_documents;
DROP POLICY IF EXISTS "Users can insert own alerts" ON public.alerts;
DROP POLICY IF EXISTS "Users can update own alerts" ON public.alerts;
DROP POLICY IF EXISTS "Users can insert own system_events" ON public.system_events;
DROP POLICY IF EXISTS "Users can update own system_events" ON public.system_events;
DROP POLICY IF EXISTS teacher_tasks_insert_owner ON public.teacher_tasks;
DROP POLICY IF EXISTS teacher_tasks_update_owner ON public.teacher_tasks;

CREATE POLICY "alerts_s06_relational_insert" ON public.alerts
FOR INSERT TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND (course_id IS NULL OR EXISTS (SELECT 1 FROM public.courses c WHERE c.id = alerts.course_id AND c.user_id = auth.uid()))
  AND (student_id IS NULL OR EXISTS (SELECT 1 FROM public.students s WHERE s.id = alerts.student_id AND s.user_id = auth.uid() AND (alerts.course_id IS NULL OR s.course_id = alerts.course_id)))
  AND (evaluation_id IS NULL OR EXISTS (SELECT 1 FROM public.evaluations e WHERE e.id = alerts.evaluation_id AND e.user_id = auth.uid() AND (alerts.course_id IS NULL OR e.course_id = alerts.course_id)))
  AND (evaluation_student_id IS NULL OR EXISTS (SELECT 1 FROM public.evaluation_students es WHERE es.id = alerts.evaluation_student_id AND es.user_id = auth.uid() AND (alerts.course_id IS NULL OR es.course_id = alerts.course_id) AND (alerts.student_id IS NULL OR es.student_id = alerts.student_id) AND (alerts.evaluation_id IS NULL OR es.evaluation_id = alerts.evaluation_id)))
  AND (assessment_submission_id IS NULL OR EXISTS (SELECT 1 FROM public.assessment_submissions sub WHERE sub.id = alerts.assessment_submission_id AND sub.user_id = auth.uid() AND (alerts.course_id IS NULL OR sub.course_id = alerts.course_id) AND (alerts.student_id IS NULL OR sub.student_id = alerts.student_id) AND (alerts.evaluation_id IS NULL OR sub.evaluation_id = alerts.evaluation_id)))
  AND (gradebook_entry_id IS NULL OR EXISTS (SELECT 1 FROM public.gradebook_entries ge WHERE ge.id = alerts.gradebook_entry_id AND ge.user_id = auth.uid() AND (alerts.course_id IS NULL OR ge.course_id = alerts.course_id) AND (alerts.student_id IS NULL OR ge.student_id = alerts.student_id) AND (alerts.evaluation_id IS NULL OR ge.evaluation_id = alerts.evaluation_id)))
  AND (system_event_id IS NULL OR EXISTS (SELECT 1 FROM public.system_events se WHERE se.id = alerts.system_event_id AND se.user_id = auth.uid() AND (alerts.course_id IS NULL OR se.course_id = alerts.course_id) AND (alerts.student_id IS NULL OR se.student_id = alerts.student_id) AND (alerts.evaluation_id IS NULL OR se.evaluation_id = alerts.evaluation_id)))
);

CREATE POLICY "alerts_s06_relational_update" ON public.alerts
FOR UPDATE TO authenticated
USING (user_id = auth.uid())
WITH CHECK (
  user_id = auth.uid()
  AND (course_id IS NULL OR EXISTS (SELECT 1 FROM public.courses c WHERE c.id = alerts.course_id AND c.user_id = auth.uid()))
  AND (student_id IS NULL OR EXISTS (SELECT 1 FROM public.students s WHERE s.id = alerts.student_id AND s.user_id = auth.uid() AND (alerts.course_id IS NULL OR s.course_id = alerts.course_id)))
  AND (evaluation_id IS NULL OR EXISTS (SELECT 1 FROM public.evaluations e WHERE e.id = alerts.evaluation_id AND e.user_id = auth.uid() AND (alerts.course_id IS NULL OR e.course_id = alerts.course_id)))
  AND (evaluation_student_id IS NULL OR EXISTS (SELECT 1 FROM public.evaluation_students es WHERE es.id = alerts.evaluation_student_id AND es.user_id = auth.uid() AND (alerts.course_id IS NULL OR es.course_id = alerts.course_id) AND (alerts.student_id IS NULL OR es.student_id = alerts.student_id) AND (alerts.evaluation_id IS NULL OR es.evaluation_id = alerts.evaluation_id)))
  AND (assessment_submission_id IS NULL OR EXISTS (SELECT 1 FROM public.assessment_submissions sub WHERE sub.id = alerts.assessment_submission_id AND sub.user_id = auth.uid() AND (alerts.course_id IS NULL OR sub.course_id = alerts.course_id) AND (alerts.student_id IS NULL OR sub.student_id = alerts.student_id) AND (alerts.evaluation_id IS NULL OR sub.evaluation_id = alerts.evaluation_id)))
  AND (gradebook_entry_id IS NULL OR EXISTS (SELECT 1 FROM public.gradebook_entries ge WHERE ge.id = alerts.gradebook_entry_id AND ge.user_id = auth.uid() AND (alerts.course_id IS NULL OR ge.course_id = alerts.course_id) AND (alerts.student_id IS NULL OR ge.student_id = alerts.student_id) AND (alerts.evaluation_id IS NULL OR ge.evaluation_id = alerts.evaluation_id)))
  AND (system_event_id IS NULL OR EXISTS (SELECT 1 FROM public.system_events se WHERE se.id = alerts.system_event_id AND se.user_id = auth.uid() AND (alerts.course_id IS NULL OR se.course_id = alerts.course_id) AND (alerts.student_id IS NULL OR se.student_id = alerts.student_id) AND (alerts.evaluation_id IS NULL OR se.evaluation_id = alerts.evaluation_id)))
);

CREATE POLICY "system_events_s06_relational_insert" ON public.system_events
FOR INSERT TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND (course_id IS NULL OR EXISTS (SELECT 1 FROM public.courses c WHERE c.id = system_events.course_id AND c.user_id = auth.uid()))
  AND (student_id IS NULL OR EXISTS (SELECT 1 FROM public.students s WHERE s.id = system_events.student_id AND s.user_id = auth.uid() AND (system_events.course_id IS NULL OR s.course_id = system_events.course_id)))
  AND (evaluation_id IS NULL OR EXISTS (SELECT 1 FROM public.evaluations e WHERE e.id = system_events.evaluation_id AND e.user_id = auth.uid() AND (system_events.course_id IS NULL OR e.course_id = system_events.course_id)))
  AND (evaluation_student_id IS NULL OR EXISTS (SELECT 1 FROM public.evaluation_students es WHERE es.id = system_events.evaluation_student_id AND es.user_id = auth.uid() AND (system_events.course_id IS NULL OR es.course_id = system_events.course_id) AND (system_events.student_id IS NULL OR es.student_id = system_events.student_id) AND (system_events.evaluation_id IS NULL OR es.evaluation_id = system_events.evaluation_id)))
  AND (assessment_submission_id IS NULL OR EXISTS (SELECT 1 FROM public.assessment_submissions sub WHERE sub.id = system_events.assessment_submission_id AND sub.user_id = auth.uid() AND (system_events.course_id IS NULL OR sub.course_id = system_events.course_id) AND (system_events.student_id IS NULL OR sub.student_id = system_events.student_id) AND (system_events.evaluation_id IS NULL OR sub.evaluation_id = system_events.evaluation_id)))
  AND (gradebook_entry_id IS NULL OR EXISTS (SELECT 1 FROM public.gradebook_entries ge WHERE ge.id = system_events.gradebook_entry_id AND ge.user_id = auth.uid() AND (system_events.course_id IS NULL OR ge.course_id = system_events.course_id) AND (system_events.student_id IS NULL OR ge.student_id = system_events.student_id) AND (system_events.evaluation_id IS NULL OR ge.evaluation_id = system_events.evaluation_id)))
);

CREATE POLICY "system_events_s06_relational_update" ON public.system_events
FOR UPDATE TO authenticated
USING (user_id = auth.uid())
WITH CHECK (
  user_id = auth.uid()
  AND (course_id IS NULL OR EXISTS (SELECT 1 FROM public.courses c WHERE c.id = system_events.course_id AND c.user_id = auth.uid()))
  AND (student_id IS NULL OR EXISTS (SELECT 1 FROM public.students s WHERE s.id = system_events.student_id AND s.user_id = auth.uid() AND (system_events.course_id IS NULL OR s.course_id = system_events.course_id)))
  AND (evaluation_id IS NULL OR EXISTS (SELECT 1 FROM public.evaluations e WHERE e.id = system_events.evaluation_id AND e.user_id = auth.uid() AND (system_events.course_id IS NULL OR e.course_id = system_events.course_id)))
  AND (evaluation_student_id IS NULL OR EXISTS (SELECT 1 FROM public.evaluation_students es WHERE es.id = system_events.evaluation_student_id AND es.user_id = auth.uid() AND (system_events.course_id IS NULL OR es.course_id = system_events.course_id) AND (system_events.student_id IS NULL OR es.student_id = system_events.student_id) AND (system_events.evaluation_id IS NULL OR es.evaluation_id = system_events.evaluation_id)))
  AND (assessment_submission_id IS NULL OR EXISTS (SELECT 1 FROM public.assessment_submissions sub WHERE sub.id = system_events.assessment_submission_id AND sub.user_id = auth.uid() AND (system_events.course_id IS NULL OR sub.course_id = system_events.course_id) AND (system_events.student_id IS NULL OR sub.student_id = system_events.student_id) AND (system_events.evaluation_id IS NULL OR sub.evaluation_id = system_events.evaluation_id)))
  AND (gradebook_entry_id IS NULL OR EXISTS (SELECT 1 FROM public.gradebook_entries ge WHERE ge.id = system_events.gradebook_entry_id AND ge.user_id = auth.uid() AND (system_events.course_id IS NULL OR ge.course_id = system_events.course_id) AND (system_events.student_id IS NULL OR ge.student_id = system_events.student_id) AND (system_events.evaluation_id IS NULL OR ge.evaluation_id = system_events.evaluation_id)))
);

CREATE POLICY "teacher_tasks_s06_relational_insert" ON public.teacher_tasks
FOR INSERT TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND (course_id IS NULL OR EXISTS (SELECT 1 FROM public.courses c WHERE c.id = teacher_tasks.course_id AND c.user_id = auth.uid()))
  AND (student_id IS NULL OR EXISTS (SELECT 1 FROM public.students s WHERE s.id = teacher_tasks.student_id AND s.user_id = auth.uid() AND (teacher_tasks.course_id IS NULL OR s.course_id = teacher_tasks.course_id)))
  AND (evaluation_id IS NULL OR EXISTS (SELECT 1 FROM public.evaluations e WHERE e.id = teacher_tasks.evaluation_id AND e.user_id = auth.uid() AND (teacher_tasks.course_id IS NULL OR e.course_id = teacher_tasks.course_id)))
  AND (evaluation_student_id IS NULL OR EXISTS (SELECT 1 FROM public.evaluation_students es WHERE es.id = teacher_tasks.evaluation_student_id AND es.user_id = auth.uid() AND (teacher_tasks.course_id IS NULL OR es.course_id = teacher_tasks.course_id) AND (teacher_tasks.student_id IS NULL OR es.student_id = teacher_tasks.student_id) AND (teacher_tasks.evaluation_id IS NULL OR es.evaluation_id = teacher_tasks.evaluation_id)))
  AND (alert_id IS NULL OR EXISTS (SELECT 1 FROM public.alerts al WHERE al.id = teacher_tasks.alert_id AND al.user_id = auth.uid() AND (teacher_tasks.course_id IS NULL OR al.course_id = teacher_tasks.course_id) AND (teacher_tasks.student_id IS NULL OR al.student_id = teacher_tasks.student_id) AND (teacher_tasks.evaluation_id IS NULL OR al.evaluation_id = teacher_tasks.evaluation_id)))
  AND (system_event_id IS NULL OR EXISTS (SELECT 1 FROM public.system_events se WHERE se.id = teacher_tasks.system_event_id AND se.user_id = auth.uid() AND (teacher_tasks.course_id IS NULL OR se.course_id = teacher_tasks.course_id) AND (teacher_tasks.student_id IS NULL OR se.student_id = teacher_tasks.student_id) AND (teacher_tasks.evaluation_id IS NULL OR se.evaluation_id = teacher_tasks.evaluation_id)))
);

CREATE POLICY "teacher_tasks_s06_relational_update" ON public.teacher_tasks
FOR UPDATE TO authenticated
USING (user_id = auth.uid())
WITH CHECK (
  user_id = auth.uid()
  AND (course_id IS NULL OR EXISTS (SELECT 1 FROM public.courses c WHERE c.id = teacher_tasks.course_id AND c.user_id = auth.uid()))
  AND (student_id IS NULL OR EXISTS (SELECT 1 FROM public.students s WHERE s.id = teacher_tasks.student_id AND s.user_id = auth.uid() AND (teacher_tasks.course_id IS NULL OR s.course_id = teacher_tasks.course_id)))
  AND (evaluation_id IS NULL OR EXISTS (SELECT 1 FROM public.evaluations e WHERE e.id = teacher_tasks.evaluation_id AND e.user_id = auth.uid() AND (teacher_tasks.course_id IS NULL OR e.course_id = teacher_tasks.course_id)))
  AND (evaluation_student_id IS NULL OR EXISTS (SELECT 1 FROM public.evaluation_students es WHERE es.id = teacher_tasks.evaluation_student_id AND es.user_id = auth.uid() AND (teacher_tasks.course_id IS NULL OR es.course_id = teacher_tasks.course_id) AND (teacher_tasks.student_id IS NULL OR es.student_id = teacher_tasks.student_id) AND (teacher_tasks.evaluation_id IS NULL OR es.evaluation_id = teacher_tasks.evaluation_id)))
  AND (alert_id IS NULL OR EXISTS (SELECT 1 FROM public.alerts al WHERE al.id = teacher_tasks.alert_id AND al.user_id = auth.uid() AND (teacher_tasks.course_id IS NULL OR al.course_id = teacher_tasks.course_id) AND (teacher_tasks.student_id IS NULL OR al.student_id = teacher_tasks.student_id) AND (teacher_tasks.evaluation_id IS NULL OR al.evaluation_id = teacher_tasks.evaluation_id)))
  AND (system_event_id IS NULL OR EXISTS (SELECT 1 FROM public.system_events se WHERE se.id = teacher_tasks.system_event_id AND se.user_id = auth.uid() AND (teacher_tasks.course_id IS NULL OR se.course_id = teacher_tasks.course_id) AND (teacher_tasks.student_id IS NULL OR se.student_id = teacher_tasks.student_id) AND (teacher_tasks.evaluation_id IS NULL OR se.evaluation_id = teacher_tasks.evaluation_id)))
);
