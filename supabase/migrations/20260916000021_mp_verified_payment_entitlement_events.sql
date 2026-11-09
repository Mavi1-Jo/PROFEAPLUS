-- Migration: 20260916000021_mp_verified_payment_entitlement_events.sql
-- Profe A+ Phase 8: Verified recurring payment events ledger & immutable payment idempotency RPC

-- 1. Create the verified payment events ledger table
CREATE TABLE IF NOT EXISTS public.mp_verified_payment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_payment_id text NOT NULL UNIQUE,
  provider_authorized_payment_id text UNIQUE,
  mp_preapproval_id text NOT NULL,
  mp_subscription_id text NOT NULL,
  subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider_status text NOT NULL,
  transaction_amount numeric NOT NULL,
  currency_id text NOT NULL,
  provider_paid_at timestamptz,
  processed_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for efficient lookup
CREATE INDEX IF NOT EXISTS idx_mp_verified_payments_sub ON public.mp_verified_payment_events(subscription_id);
CREATE INDEX IF NOT EXISTS idx_mp_verified_payments_user ON public.mp_verified_payment_events(user_id);
CREATE INDEX IF NOT EXISTS idx_mp_verified_payments_preapproval ON public.mp_verified_payment_events(mp_preapproval_id);
CREATE INDEX IF NOT EXISTS idx_mp_verified_payments_mp_sub_id ON public.mp_verified_payment_events(mp_subscription_id);

-- RLS protection: users can only view their own payment events; writes are restricted to service role / RPC
ALTER TABLE public.mp_verified_payment_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own payment events"
  ON public.mp_verified_payment_events
  FOR SELECT
  USING (auth.uid() = user_id);

REVOKE ALL ON public.mp_verified_payment_events FROM PUBLIC;
REVOKE ALL ON public.mp_verified_payment_events FROM anon;
REVOKE ALL ON public.mp_verified_payment_events FROM authenticated;
GRANT SELECT ON public.mp_verified_payment_events TO authenticated;
GRANT ALL ON public.mp_verified_payment_events TO service_role;

-- 2. Create the atomic payment entitlement function
CREATE OR REPLACE FUNCTION public.apply_verified_mp_payment_entitlement(
  p_mp_preapproval_id text DEFAULT NULL,
  p_provider_payment_id text DEFAULT NULL,
  p_provider_authorized_payment_id text DEFAULT NULL,
  p_transaction_amount numeric DEFAULT 22000,
  p_currency_id text DEFAULT 'CLP',
  p_provider_status text DEFAULT 'approved',
  p_provider_paid_at timestamptz DEFAULT now(),
  p_current_period_end timestamptz DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb,
  p_mp_subscription_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_preapproval_id text;
  v_sub_count int;
  v_sub RECORD;
  v_user_id uuid;
  v_existing_event RECORD;
  v_target_period_end timestamptz;
BEGIN
  -- 1. Input validations
  v_preapproval_id := COALESCE(p_mp_preapproval_id, p_mp_subscription_id);

  IF v_preapproval_id IS NULL OR trim(v_preapproval_id) = '' THEN
    RAISE EXCEPTION 'p_mp_preapproval_id cannot be empty';
  END IF;

  IF p_provider_payment_id IS NULL OR trim(p_provider_payment_id) = '' THEN
    RAISE EXCEPTION 'p_provider_payment_id cannot be empty';
  END IF;

  IF p_transaction_amount IS NULL OR p_transaction_amount != 22000 THEN
    RAISE EXCEPTION 'Invalid transaction amount: %, expected 22000', p_transaction_amount;
  END IF;

  IF p_currency_id IS NULL OR p_currency_id != 'CLP' THEN
    RAISE EXCEPTION 'Invalid currency: %, expected CLP', p_currency_id;
  END IF;

  IF p_provider_status IS NULL OR p_provider_status != 'approved' THEN
    RAISE EXCEPTION 'Invalid provider status: %, expected approved', p_provider_status;
  END IF;

  -- 2. Validate single subscription match (cardinality = 1, fail closed if != 1)
  SELECT count(*) INTO v_sub_count
  FROM public.subscriptions
  WHERE provider = 'mercadopago'
    AND mp_preapproval_id = v_preapproval_id;

  IF v_sub_count = 0 THEN
    RAISE EXCEPTION 'Subscription not found for preapproval_id: %', v_preapproval_id;
  ELSIF v_sub_count > 1 THEN
    RAISE EXCEPTION 'Multiple subscriptions found for preapproval_id: %; fail closed', v_preapproval_id;
  END IF;

  SELECT * INTO v_sub
  FROM public.subscriptions
  WHERE provider = 'mercadopago'
    AND mp_preapproval_id = v_preapproval_id
  FOR UPDATE;

  -- Derive user strictly from local subscription authority
  v_user_id := v_sub.user_id;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Subscription has no associated user_id';
  END IF;

  -- 3. Idempotency Check on immutable provider payment ID
  SELECT * INTO v_existing_event
  FROM public.mp_verified_payment_events
  WHERE provider_payment_id = p_provider_payment_id;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'applied', false,
      'duplicate', true,
      'reason', 'payment_already_processed',
      'payment_id', p_provider_payment_id
    );
  END IF;

  -- 4. Calculate period end (30 days from paid_at or specified period end)
  v_target_period_end := COALESCE(
    p_current_period_end,
    COALESCE(p_provider_paid_at, now()) + interval '30 days'
  );

  -- 5. Insert payment event ledger (Atomic with entitlement mutation)
  BEGIN
    INSERT INTO public.mp_verified_payment_events (
      provider_payment_id,
      provider_authorized_payment_id,
      mp_preapproval_id,
      mp_subscription_id,
      subscription_id,
      user_id,
      provider_status,
      transaction_amount,
      currency_id,
      provider_paid_at,
      processed_at
    ) VALUES (
      p_provider_payment_id,
      p_provider_authorized_payment_id,
      v_preapproval_id,
      v_preapproval_id,
      v_sub.id,
      v_user_id,
      p_provider_status,
      p_transaction_amount,
      p_currency_id,
      COALESCE(p_provider_paid_at, now()),
      now()
    );
  EXCEPTION
    WHEN unique_violation THEN
      -- Concurrent duplicate race: return idempotent duplicate
      RETURN jsonb_build_object(
        'applied', false,
        'duplicate', true,
        'reason', 'concurrent_duplicate_payment',
        'payment_id', p_provider_payment_id
      );
  END;

  -- 6. Update subscriptions
  UPDATE public.subscriptions
  SET mp_status = 'authorized',
      mp_plan = 'profeaplus',
      current_period_end = v_target_period_end,
      mp_metadata = COALESCE(mp_metadata, '{}'::jsonb) || COALESCE(p_metadata, '{}'::jsonb)
  WHERE id = v_sub.id;

  -- 7. Update profiles.plan
  UPDATE public.profiles
  SET plan = 'profeaplus'
  WHERE user_id = v_user_id;

  -- 8. Upsert user_entitlements
  INSERT INTO public.user_entitlements (user_id, plan_key, status, valid_until)
  VALUES (v_user_id, 'profea_plus', 'active', v_target_period_end)
  ON CONFLICT (user_id) DO UPDATE
  SET plan_key = 'profea_plus',
      status = 'active',
      valid_until = EXCLUDED.valid_until,
      updated_at = now()
  WHERE public.user_entitlements.is_admin_override = false;

  RETURN jsonb_build_object(
    'applied', true,
    'duplicate', false,
    'reason', 'payment_applied_successfully',
    'payment_id', p_provider_payment_id,
    'user_id', v_user_id,
    'valid_until', v_target_period_end
  );
END;
$$;

ALTER FUNCTION public.apply_verified_mp_payment_entitlement(text, text, text, numeric, text, text, timestamptz, timestamptz, jsonb, text) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.apply_verified_mp_payment_entitlement(text, text, text, numeric, text, text, timestamptz, timestamptz, jsonb, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.apply_verified_mp_payment_entitlement(text, text, text, numeric, text, text, timestamptz, timestamptz, jsonb, text) FROM anon;
REVOKE ALL ON FUNCTION public.apply_verified_mp_payment_entitlement(text, text, text, numeric, text, text, timestamptz, timestamptz, jsonb, text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.apply_verified_mp_payment_entitlement(text, text, text, numeric, text, text, timestamptz, timestamptz, jsonb, text) TO service_role;
