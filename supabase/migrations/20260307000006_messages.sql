-- Tabla de mensajes / comunicaciones a apoderados (Fase 8)
-- Nota: renombrada desde 20260307000004_messages.sql (timestamp duplicado con memories).
-- El schema fue aplicado en remoto antes del registro. Migración marcada idempotente.

CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id uuid REFERENCES public.courses(id) ON DELETE SET NULL,
  student_id uuid REFERENCES public.students(id) ON DELETE SET NULL,
  message_type text NOT NULL DEFAULT 'aviso',
  tone text NOT NULL DEFAULT 'neutral',
  prompt_version text NOT NULL DEFAULT 'v1',
  input_context text,
  output_text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_messages_user_created ON public.messages(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_user_type ON public.messages(user_id, message_type, created_at DESC);

-- RLS
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own messages" ON public.messages;
CREATE POLICY "Users can manage own messages"
ON public.messages FOR ALL
USING (auth.uid() = user_id);
