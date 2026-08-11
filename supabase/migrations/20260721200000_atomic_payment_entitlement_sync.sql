-- Migration: 20260721200000_atomic_payment_entitlement_sync.sql

-- 1. Create the RPC for atomic synchronization
CREATE OR REPLACE FUNCTION public.sync_mp_subscription_to_entitlements(
  p_user_id uuid,
  p_mp_preapproval_id text,
  p_mp_external_reference text,
  p_mp_status text,
  p_mp_plan text,
  p_provider_updated_at timestamptz,
  p_current_period_end timestamptz,
  p_metadata jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_sub RECORD;
  v_entitlement RECORD;
  v_target_entitlement_status text;
  v_target_profile_plan text;
BEGIN
  -- Validate arguments
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'p_user_id cannot be null';
  END IF;
  IF p_mp_preapproval_id IS NULL OR p_mp_preapproval_id = '' THEN
    RAISE EXCEPTION 'p_mp_preapproval_id cannot be empty';
  END IF;
  IF p_mp_external_reference IS NULL OR p_mp_external_reference = '' THEN
    RAISE EXCEPTION 'p_mp_external_reference cannot be empty';
  END IF;

  IF p_mp_plan != 'profeaplus' THEN
    RAISE EXCEPTION 'Invalid plan: %', p_mp_plan;
  END IF;

  IF p_mp_status NOT IN ('authorized', 'paused', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid status: %', p_mp_status;
  END IF;

  -- Lock the existing subscription
  SELECT * INTO v_sub
  FROM public.subscriptions
  WHERE provider = 'mercadopago'
    AND mp_preapproval_id = p_mp_preapproval_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Subscription not found for preapproval_id: %', p_mp_preapproval_id;
  END IF;

  -- Ownership and reference checks
  IF v_sub.user_id != p_user_id THEN
    RAISE EXCEPTION 'Ownership mismatch: user_id does not match';
  END IF;
  IF v_sub.mp_external_reference != p_mp_external_reference THEN
    RAISE EXCEPTION 'Reference mismatch: external_reference does not match';
  END IF;

  -- Stale event guard
  IF p_provider_updated_at IS NOT NULL AND v_sub.mp_last_event_at IS NOT NULL THEN
    IF p_provider_updated_at < v_sub.mp_last_event_at THEN
      RETURN jsonb_build_object(
        'applied', false,
        'idempotent', false,
        'stale', true,
        'final_status', v_sub.mp_status
      );
    END IF;
  END IF;

  -- Same status and dates? Idempotent return (optional optimization, but good for logs)
  IF v_sub.mp_status = p_mp_status AND v_sub.mp_last_event_at = p_provider_updated_at THEN
    RETURN jsonb_build_object(
      'applied', true,
      'idempotent', true,
      'stale', false,
      'final_status', v_sub.mp_status
    );
  END IF;

  -- 1. Update subscriptions
  UPDATE public.subscriptions
  SET mp_status = p_mp_status,
      mp_plan = p_mp_plan,
      mp_last_event_at = p_provider_updated_at,
      current_period_end = p_current_period_end,
      mp_metadata = COALESCE(mp_metadata, '{}'::jsonb) || COALESCE(p_metadata, '{}'::jsonb)
  WHERE id = v_sub.id;

  -- Determine target states
  IF p_mp_status = 'authorized' THEN
    v_target_profile_plan := 'profeaplus';
    v_target_entitlement_status := 'active';
  ELSE
    v_target_profile_plan := 'free';
    v_target_entitlement_status := 'inactive';
  END IF;

  -- 2. Update profiles.plan
  UPDATE public.profiles
  SET plan = v_target_profile_plan
  WHERE user_id = p_user_id;

  -- 3. Upsert user_entitlements
  INSERT INTO public.user_entitlements (user_id, plan_key, status, valid_until)
  VALUES (p_user_id, 'profea_plus', v_target_entitlement_status, NULL)
  ON CONFLICT (user_id) DO UPDATE
  SET status = EXCLUDED.status,
      plan_key = EXCLUDED.plan_key,
      valid_until = EXCLUDED.valid_until,
      updated_at = now()
  WHERE public.user_entitlements.is_admin_override = false; -- Respect admin overrides

  RETURN jsonb_build_object(
    'applied', true,
    'idempotent', false,
    'stale', false,
    'final_status', p_mp_status
  );
END;
$$;

-- Secure the function
ALTER FUNCTION public.sync_mp_subscription_to_entitlements(uuid, text, text, text, text, timestamptz, timestamptz, jsonb) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.sync_mp_subscription_to_entitlements(uuid, text, text, text, text, timestamptz, timestamptz, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sync_mp_subscription_to_entitlements(uuid, text, text, text, text, timestamptz, timestamptz, jsonb) FROM anon;
REVOKE ALL ON FUNCTION public.sync_mp_subscription_to_entitlements(uuid, text, text, text, text, timestamptz, timestamptz, jsonb) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.sync_mp_subscription_to_entitlements(uuid, text, text, text, text, timestamptz, timestamptz, jsonb) TO service_role;

-- 2. Idempotent Backfill for existing authorized subscriptions
DO $$
DECLARE
  v_sub RECORD;
BEGIN
  FOR v_sub IN (
    SELECT s.user_id
    FROM public.subscriptions s
    LEFT JOIN public.user_entitlements ue ON s.user_id = ue.user_id
    WHERE s.provider = 'mercadopago'
      AND s.mp_status = 'authorized'
      AND s.mp_plan = 'profeaplus'
      AND s.mp_preapproval_id IS NOT NULL
      AND s.mp_external_reference IS NOT NULL
      AND s.user_id IS NOT NULL
      AND (ue.id IS NULL OR (ue.status != 'active' AND ue.is_admin_override = false))
  ) LOOP
    -- Update profiles.plan
    UPDATE public.profiles
    SET plan = 'profeaplus'
    WHERE user_id = v_sub.user_id;

    -- Upsert entitlement
    INSERT INTO public.user_entitlements (user_id, plan_key, status, valid_until)
    VALUES (v_sub.user_id, 'profea_plus', 'active', NULL)
    ON CONFLICT (user_id) DO UPDATE
    SET status = EXCLUDED.status,
        plan_key = EXCLUDED.plan_key,
        updated_at = now()
    WHERE public.user_entitlements.is_admin_override = false;
  END LOOP;
END;
$$;
