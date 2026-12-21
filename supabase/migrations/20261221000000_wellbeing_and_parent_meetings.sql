-- PROFEA-707 / PROFEA-708: registro de convivencia/derivacion y ciclo de reunion de apoderados.
-- Owner-only (RLS por user_id). Sin diagnosticos ni sanciones automaticas; la derivacion y la
-- minuta requieren aprobacion explicita del docente. Sin DELETE para conservar trazabilidad.

-- 1) Convivencia / derivacion --------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wellbeing_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  course_id uuid REFERENCES public.courses(id) ON DELETE SET NULL,
  observation_type text NOT NULL DEFAULT 'convivencia',
  severity text NOT NULL DEFAULT 'baja',
  description text NOT NULL,
  occurred_on date NOT NULL DEFAULT current_date,
  status text NOT NULL DEFAULT 'registrada',
  referral_to text,
  referral_draft text,
  referral_approved_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT wellbeing_type_check CHECK (observation_type IN ('convivencia', 'conducta', 'socioemocional', 'otro')),
  CONSTRAINT wellbeing_severity_check CHECK (severity IN ('baja', 'media', 'alta')),
  CONSTRAINT wellbeing_status_check CHECK (status IN ('registrada', 'derivacion_borrador', 'derivada', 'cerrada')),
  CONSTRAINT wellbeing_referral_to_check CHECK (referral_to IS NULL OR referral_to IN ('orientador', 'psicologo', 'inspectoria', 'direccion', 'convivencia_escolar')),
  CONSTRAINT wellbeing_description_len CHECK (char_length(description) BETWEEN 1 AND 2000),
  CONSTRAINT wellbeing_referral_draft_len CHECK (referral_draft IS NULL OR char_length(referral_draft) <= 2000),
  -- No existe derivacion sin borrador, destino y aprobacion docente registrada.
  CONSTRAINT wellbeing_referral_requires_approval CHECK (
    status <> 'derivada' OR (referral_approved_at IS NOT NULL AND referral_to IS NOT NULL AND referral_draft IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_wellbeing_user_student ON public.wellbeing_observations(user_id, student_id);
CREATE INDEX IF NOT EXISTS idx_wellbeing_user_status ON public.wellbeing_observations(user_id, status);

ALTER TABLE public.wellbeing_observations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can select own wellbeing_observations" ON public.wellbeing_observations FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own wellbeing_observations" ON public.wellbeing_observations FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own wellbeing_observations" ON public.wellbeing_observations FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 2) Reuniones de apoderados ---------------------------------------------------
CREATE TABLE IF NOT EXISTS public.parent_meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title text NOT NULL,
  scheduled_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'convocada',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT parent_meetings_status_check CHECK (status IN ('convocada', 'realizada', 'cancelada')),
  CONSTRAINT parent_meetings_title_len CHECK (char_length(title) BETWEEN 1 AND 200)
);
CREATE INDEX IF NOT EXISTS idx_parent_meetings_user_course ON public.parent_meetings(user_id, course_id);

CREATE TABLE IF NOT EXISTS public.parent_meeting_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  meeting_id uuid NOT NULL REFERENCES public.parent_meetings(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  response text NOT NULL DEFAULT 'sin_respuesta',
  note text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT parent_meeting_responses_unique UNIQUE (meeting_id, student_id),
  CONSTRAINT parent_meeting_responses_check CHECK (response IN ('asistira', 'no_asistira', 'sin_respuesta')),
  CONSTRAINT parent_meeting_responses_note_len CHECK (note IS NULL OR char_length(note) <= 500)
);

CREATE TABLE IF NOT EXISTS public.parent_meeting_minutes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  meeting_id uuid NOT NULL UNIQUE REFERENCES public.parent_meetings(id) ON DELETE CASCADE,
  summary text NOT NULL DEFAULT '',
  agreements jsonb NOT NULL DEFAULT '[]'::jsonb,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT parent_meeting_minutes_summary_len CHECK (char_length(summary) <= 4000),
  CONSTRAINT parent_meeting_minutes_agreements_array CHECK (jsonb_typeof(agreements) = 'array')
);

ALTER TABLE public.parent_meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parent_meeting_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parent_meeting_minutes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can select own parent_meetings" ON public.parent_meetings FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own parent_meetings" ON public.parent_meetings FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own parent_meetings" ON public.parent_meetings FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can select own parent_meeting_responses" ON public.parent_meeting_responses FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own parent_meeting_responses" ON public.parent_meeting_responses FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own parent_meeting_responses" ON public.parent_meeting_responses FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can select own parent_meeting_minutes" ON public.parent_meeting_minutes FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own parent_meeting_minutes" ON public.parent_meeting_minutes FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own parent_meeting_minutes" ON public.parent_meeting_minutes FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
