-- P0-03: Guardian Contact Info on students and WhatsApp deep-link audit on messages
-- Part of P0 Product Closure: safe, direct family communication without external API costs

-- 1. Extend students table with canonical guardian contact info and consent
ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS guardian_name text,
  ADD COLUMN IF NOT EXISTS guardian_phone text,
  ADD COLUMN IF NOT EXISTS guardian_relationship text DEFAULT 'apoderado',
  ADD COLUMN IF NOT EXISTS guardian_consent_status text NOT NULL DEFAULT 'GRANTED';

ALTER TABLE public.students
  DROP CONSTRAINT IF EXISTS students_guardian_consent_check;

ALTER TABLE public.students
  ADD CONSTRAINT students_guardian_consent_check
  CHECK (guardian_consent_status IN ('GRANTED', 'PENDING', 'REVOKED'));

-- 2. Extend messages table with delivery audit columns
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS delivery_channel text NOT NULL DEFAULT 'in_app',
  ADD COLUMN IF NOT EXISTS whatsapp_opened_at timestamptz;

-- 3. Indexes for fast lookup
CREATE INDEX IF NOT EXISTS idx_students_guardian_phone ON public.students(user_id, guardian_phone);
CREATE INDEX IF NOT EXISTS idx_messages_delivery_channel ON public.messages(user_id, delivery_channel);
