-- C06: Logical Request Idempotency and Durable Usage Reservation
ALTER TABLE public.ai_usage_events 
    ADD COLUMN IF NOT EXISTS idempotency_key text,
    ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'consumed',
    ADD COLUMN IF NOT EXISTS reserved_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS finalized_at timestamptz;

-- Backfill existing rows
UPDATE public.ai_usage_events 
SET idempotency_key = id::text, 
    status = 'consumed', 
    reserved_at = created_at, 
    finalized_at = created_at 
WHERE idempotency_key IS NULL;

-- Make idempotency_key NOT NULL after backfill
ALTER TABLE public.ai_usage_events 
    ALTER COLUMN idempotency_key SET NOT NULL;

-- Add check constraint for status states
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'ai_usage_events_status_check'
    ) THEN
        ALTER TABLE public.ai_usage_events 
            ADD CONSTRAINT ai_usage_events_status_check 
            CHECK (status IN ('reserved', 'consumed', 'failed', 'blocked'));
    END IF;
END $$;

-- Enforce per-user unique idempotency key
CREATE UNIQUE INDEX IF NOT EXISTS ai_usage_events_user_id_idempotency_key_idx 
    ON public.ai_usage_events (user_id, idempotency_key);
