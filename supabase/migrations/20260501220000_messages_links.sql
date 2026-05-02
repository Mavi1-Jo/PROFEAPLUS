-- Fase F: conectar messages con alerts y teacher_tasks
-- Agrega columnas opcionales sin romper lo existente.

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS alert_id          uuid        REFERENCES public.alerts(id)         ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS teacher_task_id   uuid        REFERENCES public.teacher_tasks(id)  ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_type       text        NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS draft_status      text        NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS edited_text       text,
  ADD COLUMN IF NOT EXISTS approved_at       timestamptz,
  ADD COLUMN IF NOT EXISTS updated_at        timestamptz DEFAULT now();

ALTER TABLE public.messages
  ADD CONSTRAINT messages_source_type_check  CHECK (source_type  IN ('manual', 'alert', 'task')),
  ADD CONSTRAINT messages_draft_status_check CHECK (draft_status IN ('draft', 'edited', 'approved', 'copied', 'discarded'));

CREATE INDEX IF NOT EXISTS idx_messages_user_alert        ON public.messages(user_id, alert_id);
CREATE INDEX IF NOT EXISTS idx_messages_user_task         ON public.messages(user_id, teacher_task_id);
CREATE INDEX IF NOT EXISTS idx_messages_user_source       ON public.messages(user_id, source_type);
CREATE INDEX IF NOT EXISTS idx_messages_user_draft_status ON public.messages(user_id, draft_status);
