-- Migration: 20260922030000_p2_01_google_classroom.sql
-- Description: Google Classroom and External LMS Teacher Integrations Registry & Sync Tracking
-- Classification: TEACHER_ONLY (P2-01, REQ-075, GAP-P2-01)

-- 1. Teacher Integrations Table (Strictly teacher-scoped)
CREATE TABLE IF NOT EXISTS public.teacher_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('google_classroom', 'microsoft_teams', 'canvas', 'moodle')),
  status TEXT NOT NULL DEFAULT 'disconnected' CHECK (status IN ('disconnected', 'connected', 'sandbox_mock', 'error')),
  external_account_email TEXT,
  scopes TEXT[] DEFAULT '{}',
  last_synced_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  CONSTRAINT teacher_integrations_user_provider_key UNIQUE (user_id, provider)
);

-- RLS
ALTER TABLE public.teacher_integrations ENABLE ROW LEVEL SECURITY;

CREATE POLICY teacher_integrations_owner_all ON public.teacher_integrations
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 2. Google Classroom Import History Table
CREATE TABLE IF NOT EXISTS public.google_classroom_imports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  external_course_id TEXT NOT NULL,
  external_course_name TEXT NOT NULL,
  target_course_id UUID REFERENCES public.courses(id) ON DELETE SET NULL,
  students_imported_count INTEGER DEFAULT 0 NOT NULL,
  coursework_imported_count INTEGER DEFAULT 0 NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'failed')),
  synced_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- RLS
ALTER TABLE public.google_classroom_imports ENABLE ROW LEVEL SECURITY;

CREATE POLICY google_classroom_imports_owner_all ON public.google_classroom_imports
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Indexes for efficient queries
CREATE INDEX IF NOT EXISTS idx_teacher_integrations_user ON public.teacher_integrations(user_id);
CREATE INDEX IF NOT EXISTS idx_google_classroom_imports_user ON public.google_classroom_imports(user_id);

-- Explicit Data API Grants for authenticated teachers and service_role
GRANT ALL ON TABLE public.teacher_integrations TO authenticated;
GRANT ALL ON TABLE public.teacher_integrations TO service_role;

GRANT ALL ON TABLE public.google_classroom_imports TO authenticated;
GRANT ALL ON TABLE public.google_classroom_imports TO service_role;

