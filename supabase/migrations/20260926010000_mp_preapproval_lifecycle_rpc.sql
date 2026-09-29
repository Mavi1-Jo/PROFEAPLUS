-- Migration: 20260926010000_mp_preapproval_lifecycle_rpc.sql
-- R3: MercadoPago Preapproval Lifecycle Synchronization RPC
-- Provides atomic subscription lifecycle synchronization (resubscription, anti-hijacking, stale event protection)
-- Invariant: Lifecycle synchronization ONLY — NEVER grants paid entitlement or alters profile plan.

CREATE OR REPLACE FUNCTION public.apply_mp_preapproval_lifecycle(
  p_user_id uuid,
  p_mp_preapproval_id text,
  p_mp_external_reference text,
  p_mp_status text,
  p_mp_plan text DEFAULT 'profeaplus',
  p_provider_event_at timestamptz DEFAULT now(),
  p_current_period_end timestamptz DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_sub RECORD;
  v_conflict_sub RECORD;
  v_is_resubscription boolean := false;
BEGIN
  -- 1. Input validation
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'p_user_id cannot be null';
  END IF;

  IF p_mp_preapproval_id IS NULL OR trim(p_mp_preapproval_id) = '' THEN
    RAISE EXCEPTION 'p_mp_preapproval_id cannot be empty';
  END IF;

  IF p_mp_external_reference IS NULL OR trim(p_mp_external_reference) = '' THEN
    RAISE EXCEPTION 'p_mp_external_reference cannot be empty';
  END IF;

  IF p_mp_plan IS NULL OR trim(p_mp_plan) = '' THEN
    RAISE EXCEPTION 'p_mp_plan cannot be empty';
  END IF;

  IF p_mp_status NOT IN ('pending', 'authorized', 'paused', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid mp_status: %, must be pending, authorized, paused, or cancelled', p_mp_status;
  END IF;

  -- 2. Anti-hijacking guard: Ensure preapproval_id is not already owned by another user
  SELECT id, user_id INTO v_conflict_sub
  FROM public.subscriptions
  WHERE provider = 'mercadopago'
    AND mp_preapproval_id = p_mp_preapproval_id
    AND user_id != p_user_id;

  IF FOUND THEN
    RAISE EXCEPTION 'Preapproval % is already bound to another user; hijacking blocked', p_mp_preapproval_id;
  END IF;

  -- 3. Lock user's canonical subscription row (subscriptions.user_id is UNIQUE)
  SELECT * INTO v_sub
  FROM public.subscriptions
  WHERE user_id = p_user_id
  FOR UPDATE;

  -- Case A: Brand-new subscriber (no row exists for this user)
  IF NOT FOUND THEN
    INSERT INTO public.subscriptions (
      user_id,
      provider,
      mp_preapproval_id,
      mp_external_reference,
      mp_status,
      mp_plan,
      mp_last_event_at,
      current_period_end,
      mp_metadata
    ) VALUES (
      p_user_id,
      'mercadopago',
      p_mp_preapproval_id,
      p_mp_external_reference,
      p_mp_status,
      p_mp_plan,
      COALESCE(p_provider_event_at, now()),
      p_current_period_end,
      COALESCE(p_metadata, '{}'::jsonb)
    );

    RETURN jsonb_build_object(
      'applied', true,
      'idempotent', false,
      'stale', false,
      'resubscription', false,
      'final_status', p_mp_status,
      'preapproval_id', p_mp_preapproval_id
    );
  END IF;

  -- Case B: Returning subscriber / Resubscription with a new preapproval_id
  IF v_sub.mp_preapproval_id IS DISTINCT FROM p_mp_preapproval_id THEN
    v_is_resubscription := true;

    UPDATE public.subscriptions
    SET mp_preapproval_id = p_mp_preapproval_id,
        mp_external_reference = p_mp_external_reference,
        mp_status = p_mp_status,
        mp_plan = p_mp_plan,
        mp_last_event_at = COALESCE(p_provider_event_at, now()),
        current_period_end = p_current_period_end,
        mp_metadata = COALESCE(mp_metadata, '{}'::jsonb) || COALESCE(p_metadata, '{}'::jsonb)
    WHERE id = v_sub.id;

    RETURN jsonb_build_object(
      'applied', true,
      'idempotent', false,
      'stale', false,
      'resubscription', true,
      'final_status', p_mp_status,
      'preapproval_id', p_mp_preapproval_id
    );
  END IF;

  -- Case C: Same preapproval_id
  -- C1: Stale event guard — event timestamp is older than latest stored event
  IF p_provider_event_at IS NOT NULL AND v_sub.mp_last_event_at IS NOT NULL THEN
    IF p_provider_event_at < v_sub.mp_last_event_at THEN
      RETURN jsonb_build_object(
        'applied', false,
        'idempotent', false,
        'stale', true,
        'resubscription', false,
        'final_status', v_sub.mp_status,
        'preapproval_id', v_sub.mp_preapproval_id
      );
    END IF;
  END IF;

  -- C2: Cancelled state cannot be regressed by an authorized event for the same preapproval
  IF v_sub.mp_status = 'cancelled' AND p_mp_status = 'authorized' THEN
    RETURN jsonb_build_object(
      'applied', false,
      'idempotent', false,
      'stale', true,
      'resubscription', false,
      'reason', 'cancelled_preapproval_cannot_reauthorize',
      'final_status', v_sub.mp_status,
      'preapproval_id', v_sub.mp_preapproval_id
    );
  END IF;

  -- C3: Duplicate / Replay idempotency
  IF v_sub.mp_status = p_mp_status AND (v_sub.mp_last_event_at = p_provider_event_at OR p_provider_event_at IS NULL) THEN
    RETURN jsonb_build_object(
      'applied', true,
      'idempotent', true,
      'stale', false,
      'resubscription', false,
      'final_status', v_sub.mp_status,
      'preapproval_id', v_sub.mp_preapproval_id
    );
  END IF;

  -- C4: Normal lifecycle state progression
  UPDATE public.subscriptions
  SET mp_status = p_mp_status,
      mp_plan = p_mp_plan,
      mp_external_reference = p_mp_external_reference,
      mp_last_event_at = COALESCE(p_provider_event_at, v_sub.mp_last_event_at),
      current_period_end = COALESCE(p_current_period_end, v_sub.current_period_end),
      mp_metadata = COALESCE(mp_metadata, '{}'::jsonb) || COALESCE(p_metadata, '{}'::jsonb)
  WHERE id = v_sub.id;

  RETURN jsonb_build_object(
    'applied', true,
    'idempotent', false,
    'stale', false,
    'resubscription', false,
    'final_status', p_mp_status,
    'preapproval_id', p_mp_preapproval_id
  );
END;
$$;

-- Security Definer privileges: service_role only
ALTER FUNCTION public.apply_mp_preapproval_lifecycle(uuid, text, text, text, text, timestamptz, timestamptz, jsonb) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.apply_mp_preapproval_lifecycle(uuid, text, text, text, text, timestamptz, timestamptz, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.apply_mp_preapproval_lifecycle(uuid, text, text, text, text, timestamptz, timestamptz, jsonb) FROM anon;
REVOKE ALL ON FUNCTION public.apply_mp_preapproval_lifecycle(uuid, text, text, text, text, timestamptz, timestamptz, jsonb) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.apply_mp_preapproval_lifecycle(uuid, text, text, text, text, timestamptz, timestamptz, jsonb) TO service_role;
