-- PROFEA-707 / PROFEA-708: la migracion 20261221000000 no otorgo privilegios de Data API (el docente no
-- podia leer ni escribir) y sus politicas no comprobaban que la reunion, el estudiante o el curso
-- referenciados fueran propios. Sin DELETE, igual que antes.

GRANT SELECT, INSERT, UPDATE ON TABLE
  public.wellbeing_observations,
  public.parent_meetings,
  public.parent_meeting_responses,
  public.parent_meeting_minutes
TO authenticated, service_role;

ALTER POLICY "Users can insert own wellbeing_observations" ON public.wellbeing_observations
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND s.user_id = auth.uid())
    AND (course_id IS NULL OR EXISTS (SELECT 1 FROM public.courses c WHERE c.id = course_id AND c.user_id = auth.uid()))
  );
ALTER POLICY "Users can update own wellbeing_observations" ON public.wellbeing_observations
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND s.user_id = auth.uid())
    AND (course_id IS NULL OR EXISTS (SELECT 1 FROM public.courses c WHERE c.id = course_id AND c.user_id = auth.uid()))
  );

ALTER POLICY "Users can insert own parent_meetings" ON public.parent_meetings
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.courses c WHERE c.id = course_id AND c.user_id = auth.uid())
  );
ALTER POLICY "Users can update own parent_meetings" ON public.parent_meetings
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.courses c WHERE c.id = course_id AND c.user_id = auth.uid())
  );

ALTER POLICY "Users can insert own parent_meeting_responses" ON public.parent_meeting_responses
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.parent_meetings m WHERE m.id = meeting_id AND m.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND s.user_id = auth.uid())
  );
ALTER POLICY "Users can update own parent_meeting_responses" ON public.parent_meeting_responses
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.parent_meetings m WHERE m.id = meeting_id AND m.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND s.user_id = auth.uid())
  );

ALTER POLICY "Users can insert own parent_meeting_minutes" ON public.parent_meeting_minutes
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.parent_meetings m WHERE m.id = meeting_id AND m.user_id = auth.uid())
  );
ALTER POLICY "Users can update own parent_meeting_minutes" ON public.parent_meeting_minutes
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.parent_meetings m WHERE m.id = meeting_id AND m.user_id = auth.uid())
  );
