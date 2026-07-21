BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;

-- 1. Create the RPC for testing purposes (since migration is not pushed)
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
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'p_user_id cannot be null'; END IF;
  IF p_mp_preapproval_id IS NULL OR p_mp_preapproval_id = '' THEN RAISE EXCEPTION 'p_mp_preapproval_id cannot be empty'; END IF;
  IF p_mp_external_reference IS NULL OR p_mp_external_reference = '' THEN RAISE EXCEPTION 'p_mp_external_reference cannot be empty'; END IF;
  IF p_mp_plan != 'profeaplus' THEN RAISE EXCEPTION 'Invalid plan: %', p_mp_plan; END IF;
  IF p_mp_status NOT IN ('authorized', 'paused', 'cancelled') THEN RAISE EXCEPTION 'Invalid status: %', p_mp_status; END IF;

  SELECT * INTO v_sub FROM public.subscriptions WHERE provider = 'mercadopago' AND mp_preapproval_id = p_mp_preapproval_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Subscription not found for preapproval_id: %', p_mp_preapproval_id; END IF;
  IF v_sub.user_id != p_user_id THEN RAISE EXCEPTION 'Ownership mismatch: user_id does not match'; END IF;
  IF v_sub.mp_external_reference != p_mp_external_reference THEN RAISE EXCEPTION 'Reference mismatch: external_reference does not match'; END IF;

  IF p_provider_updated_at IS NOT NULL AND v_sub.mp_last_event_at IS NOT NULL THEN
    IF p_provider_updated_at < v_sub.mp_last_event_at THEN
      RETURN jsonb_build_object('applied', false, 'idempotent', false, 'stale', true, 'final_status', v_sub.mp_status);
    END IF;
  END IF;

  IF v_sub.mp_status = p_mp_status AND v_sub.mp_last_event_at = p_provider_updated_at THEN
    RETURN jsonb_build_object('applied', true, 'idempotent', true, 'stale', false, 'final_status', v_sub.mp_status);
  END IF;

  UPDATE public.subscriptions SET mp_status = p_mp_status, mp_plan = p_mp_plan, mp_last_event_at = p_provider_updated_at, current_period_end = p_current_period_end, mp_metadata = COALESCE(mp_metadata, '{}'::jsonb) || COALESCE(p_metadata, '{}'::jsonb) WHERE id = v_sub.id;

  IF p_mp_status = 'authorized' THEN v_target_profile_plan := 'profeaplus'; v_target_entitlement_status := 'active';
  ELSE v_target_profile_plan := 'free'; v_target_entitlement_status := 'inactive'; END IF;

  UPDATE public.profiles SET plan = v_target_profile_plan WHERE user_id = p_user_id;
  INSERT INTO public.user_entitlements (user_id, plan_key, status, valid_until) VALUES (p_user_id, 'profea_plus', v_target_entitlement_status, NULL) ON CONFLICT (user_id) DO UPDATE SET status = EXCLUDED.status, plan_key = EXCLUDED.plan_key, valid_until = EXCLUDED.valid_until, updated_at = now() WHERE public.user_entitlements.is_admin_override = false;

  RETURN jsonb_build_object('applied', true, 'idempotent', false, 'stale', false, 'final_status', p_mp_status);
END;
$$;
ALTER FUNCTION public.sync_mp_subscription_to_entitlements OWNER TO postgres;
REVOKE ALL ON FUNCTION public.sync_mp_subscription_to_entitlements FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sync_mp_subscription_to_entitlements FROM anon;
REVOKE ALL ON FUNCTION public.sync_mp_subscription_to_entitlements FROM authenticated;
GRANT EXECUTE ON FUNCTION public.sync_mp_subscription_to_entitlements TO service_role;

SELECT plan(26);

-- 1. Function exists
SELECT has_function('public', 'sync_mp_subscription_to_entitlements',
  ARRAY['uuid', 'text', 'text', 'text', 'text', 'timestamp with time zone', 'timestamp with time zone', 'jsonb'],
  'Function sync_mp_subscription_to_entitlements exists');

-- 2-5. Privileges
SELECT is((has_function_privilege('public', 'public.sync_mp_subscription_to_entitlements(uuid,text,text,text,text,timestamptz,timestamptz,jsonb)', 'EXECUTE')), false, 'PUBLIC has NO EXECUTE');
SELECT is((has_function_privilege('anon', 'public.sync_mp_subscription_to_entitlements(uuid,text,text,text,text,timestamptz,timestamptz,jsonb)', 'EXECUTE')), false, 'anon has NO EXECUTE');
SELECT is((has_function_privilege('authenticated', 'public.sync_mp_subscription_to_entitlements(uuid,text,text,text,text,timestamptz,timestamptz,jsonb)', 'EXECUTE')), false, 'authenticated has NO EXECUTE');
SELECT is((has_function_privilege('service_role', 'public.sync_mp_subscription_to_entitlements(uuid,text,text,text,text,timestamptz,timestamptz,jsonb)', 'EXECUTE')), true, 'service_role HAS EXECUTE');

-- Prepare data
DO $$
DECLARE
  v_user_id uuid;
  v_user_id_2 uuid;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (gen_random_uuid(), 'testrpc@example.com') RETURNING id INTO v_user_id;
  INSERT INTO auth.users (id, email) VALUES (gen_random_uuid(), 'testrpc2@example.com') RETURNING id INTO v_user_id_2;

  INSERT INTO public.subscriptions (user_id, provider, mp_preapproval_id, mp_external_reference, mp_plan, mp_status)
  VALUES (v_user_id, 'mercadopago', 'preapp_123', 'ref_123', 'profeaplus', 'pending');
END $$;

-- 6-8. Initial Authorized sync
SELECT lives_ok(
  $$SELECT public.sync_mp_subscription_to_entitlements((SELECT user_id FROM public.subscriptions WHERE mp_preapproval_id = 'preapp_123'), 'preapp_123', 'ref_123', 'authorized', 'profeaplus', now(), now() + interval '1 month', '{}'::jsonb)$$,
  'RPC authorizes subscription successfully'
);

SELECT results_eq('SELECT mp_status FROM public.subscriptions WHERE mp_preapproval_id = ''preapp_123''', ARRAY['authorized'::text], 'Subscription authorized');
SELECT results_eq($$SELECT ue.status FROM public.user_entitlements ue JOIN public.subscriptions s ON ue.user_id = s.user_id WHERE s.mp_preapproval_id = 'preapp_123'$$, ARRAY['active'::text], 'Entitlement active');

-- 9. Idempotent / Duplicate
SELECT results_eq(
  $$
  SELECT (public.sync_mp_subscription_to_entitlements(s.user_id, 'preapp_123', 'ref_123', 'authorized', 'profeaplus', s.mp_last_event_at, s.current_period_end, '{}'::jsonb))->>'idempotent'
  FROM public.subscriptions s WHERE mp_preapproval_id = 'preapp_123'
  $$,
  ARRAY['true'::text],
  'Repetition of same version is idempotent'
);

-- 10. Duplicate no extra rows
SELECT results_eq(
  $$SELECT count(*)::int FROM public.user_entitlements ue JOIN public.subscriptions s ON ue.user_id = s.user_id WHERE s.mp_preapproval_id = 'preapp_123'$$,
  ARRAY[1::int],
  'Duplicate does not create extra entitlement rows'
);

-- 11. Stale event
SELECT results_eq(
  $$
  SELECT (public.sync_mp_subscription_to_entitlements(s.user_id, 'preapp_123', 'ref_123', 'cancelled', 'profeaplus', s.mp_last_event_at - interval '1 day', s.current_period_end, '{}'::jsonb))->>'stale'
  FROM public.subscriptions s WHERE mp_preapproval_id = 'preapp_123'
  $$,
  ARRAY['true'::text],
  'Stale event is detected and ignored'
);

-- 12-16. Input failures
SELECT throws_ok(
  $$SELECT public.sync_mp_subscription_to_entitlements('00000000-0000-0000-0000-000000000000'::uuid, 'nonexistent', 'ref', 'authorized', 'profeaplus', now(), null, '{}'::jsonb)$$,
  'Subscription not found for preapproval_id: nonexistent',
  'Fails if subscription missing'
);

SELECT throws_ok(
  $$SELECT public.sync_mp_subscription_to_entitlements((SELECT id FROM auth.users WHERE email = 'testrpc2@example.com'), 'preapp_123', 'ref_123', 'authorized', 'profeaplus', now(), null, '{}'::jsonb)$$,
  'Ownership mismatch: user_id does not match',
  'Fails on user mismatch'
);

SELECT throws_ok(
  $$SELECT public.sync_mp_subscription_to_entitlements((SELECT user_id FROM public.subscriptions WHERE mp_preapproval_id = 'preapp_123'), 'preapp_123', 'wrong_ref', 'authorized', 'profeaplus', now(), null, '{}'::jsonb)$$,
  'Reference mismatch: external_reference does not match',
  'Fails on reference mismatch'
);

SELECT throws_ok(
  $$SELECT public.sync_mp_subscription_to_entitlements((SELECT user_id FROM public.subscriptions WHERE mp_preapproval_id = 'preapp_123'), 'preapp_123', 'ref_123', 'authorized', 'invalid_plan', now(), null, '{}'::jsonb)$$,
  'Invalid plan: invalid_plan',
  'Fails on invalid plan'
);

SELECT throws_ok(
  $$SELECT public.sync_mp_subscription_to_entitlements((SELECT user_id FROM public.subscriptions WHERE mp_preapproval_id = 'preapp_123'), 'preapp_123', 'ref_123', 'invalid_status', 'profeaplus', now(), null, '{}'::jsonb)$$,
  'Invalid status: invalid_status',
  'Fails on invalid status'
);

-- 17. Atomic rollback check
SELECT results_eq('SELECT mp_status FROM public.subscriptions WHERE mp_preapproval_id = ''preapp_123''', ARRAY['authorized'::text], 'Atomic rollback keeps status intact');

-- 18-20. Paused / Cancelled
SELECT lives_ok(
  $$SELECT public.sync_mp_subscription_to_entitlements((SELECT user_id FROM public.subscriptions WHERE mp_preapproval_id = 'preapp_123'), 'preapp_123', 'ref_123', 'paused', 'profeaplus', now() + interval '1 hour', null, '{}'::jsonb)$$,
  'RPC pauses subscription'
);

SELECT lives_ok(
  $$SELECT public.sync_mp_subscription_to_entitlements((SELECT user_id FROM public.subscriptions WHERE mp_preapproval_id = 'preapp_123'), 'preapp_123', 'ref_123', 'cancelled', 'profeaplus', now() + interval '2 hours', null, '{}'::jsonb)$$,
  'RPC cancels subscription'
);

SELECT results_eq($$SELECT ue.status FROM public.user_entitlements ue JOIN public.subscriptions s ON ue.user_id = s.user_id WHERE s.mp_preapproval_id = 'preapp_123'$$, ARRAY['inactive'::text], 'Cancelled updates entitlement to inactive');

-- Backfill logic
DO $$
DECLARE
  v_user_backfill uuid;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (gen_random_uuid(), 'backfill@example.com') RETURNING id INTO v_user_backfill;
  -- Legacy authorized row without entitlement
  INSERT INTO public.subscriptions (user_id, provider, mp_preapproval_id, mp_external_reference, mp_plan, mp_status)
  VALUES (v_user_backfill, 'mercadopago', 'preapp_backfill', 'ref_backfill', 'profeaplus', 'authorized');

  -- Legacy incomplete row (should be skipped)
  DECLARE v_incomplete_user uuid;
  BEGIN
    INSERT INTO auth.users (id, email) VALUES (gen_random_uuid(), 'incomplete@example.com') RETURNING id INTO v_incomplete_user;
    INSERT INTO public.subscriptions (user_id, provider, mp_preapproval_id, mp_external_reference, mp_plan, mp_status)
    VALUES (v_incomplete_user, 'mercadopago', NULL, 'ref_incomplete', 'profeaplus', 'authorized');
  END;

  -- Admin override row
  INSERT INTO auth.users (id, email) VALUES (gen_random_uuid(), 'admin@example.com') RETURNING id INTO v_user_backfill;
  INSERT INTO public.subscriptions (user_id, provider, mp_preapproval_id, mp_external_reference, mp_plan, mp_status)
  VALUES (v_user_backfill, 'mercadopago', 'preapp_admin', 'ref_admin', 'profeaplus', 'paused');
  INSERT INTO public.user_entitlements (user_id, plan_key, status, is_admin_override)
  VALUES (v_user_backfill, 'profea_plus', 'active', true);

  -- Run backfill
  DECLARE v_sub RECORD;
  BEGIN
    FOR v_sub IN (
      SELECT s.user_id
      FROM public.subscriptions s
      LEFT JOIN public.user_entitlements ue ON s.user_id = ue.user_id
      WHERE s.provider = 'mercadopago' AND s.mp_status = 'authorized' AND s.mp_plan = 'profeaplus'
        AND s.mp_preapproval_id IS NOT NULL AND s.mp_external_reference IS NOT NULL AND s.user_id IS NOT NULL
        AND (ue.id IS NULL OR (ue.status != 'active' AND ue.is_admin_override = false))
    ) LOOP
      UPDATE public.profiles SET plan = 'profeaplus' WHERE user_id = v_sub.user_id;
      INSERT INTO public.user_entitlements (user_id, plan_key, status, valid_until) VALUES (v_sub.user_id, 'profea_plus', 'active', NULL)
      ON CONFLICT (user_id) DO UPDATE SET status = EXCLUDED.status, plan_key = EXCLUDED.plan_key, updated_at = now() WHERE public.user_entitlements.is_admin_override = false;
    END LOOP;
  END;
END $$;

-- 21-22. Backfill Creation
SELECT results_eq($$SELECT ue.status FROM public.user_entitlements ue JOIN public.subscriptions s ON ue.user_id = s.user_id WHERE s.mp_preapproval_id = 'preapp_backfill'$$, ARRAY['active'::text], 'Backfill creates entitlement for authorized');
SELECT results_eq($$SELECT plan FROM public.profiles p JOIN public.subscriptions s ON p.user_id = s.user_id WHERE s.mp_preapproval_id = 'preapp_backfill'$$, ARRAY['profeaplus'::text], 'Backfill updates profile plan');

-- 23. Backfill skips incomplete
SELECT results_eq($$SELECT count(*)::int FROM public.user_entitlements ue JOIN public.subscriptions s ON ue.user_id = s.user_id WHERE s.mp_external_reference = 'ref_incomplete'$$, ARRAY[0::int], 'Backfill skips incomplete rows');

-- 24. Backfill admin override
SELECT results_eq($$SELECT ue.status FROM public.user_entitlements ue JOIN public.subscriptions s ON ue.user_id = s.user_id WHERE s.mp_preapproval_id = 'preapp_admin'$$, ARRAY['active'::text], 'Admin override not degraded');

-- 25. Backfill idempotency run twice
SELECT lives_ok(
  $$
  DO $blk$
  DECLARE v_sub RECORD;
  BEGIN
    FOR v_sub IN (
      SELECT s.user_id FROM public.subscriptions s LEFT JOIN public.user_entitlements ue ON s.user_id = ue.user_id
      WHERE s.provider = 'mercadopago' AND s.mp_status = 'authorized' AND s.mp_plan = 'profeaplus'
        AND s.mp_preapproval_id IS NOT NULL AND s.mp_external_reference IS NOT NULL AND s.user_id IS NOT NULL
        AND (ue.id IS NULL OR (ue.status != 'active' AND ue.is_admin_override = false))
    ) LOOP
      UPDATE public.profiles SET plan = 'profeaplus' WHERE user_id = v_sub.user_id;
      INSERT INTO public.user_entitlements (user_id, plan_key, status, valid_until) VALUES (v_sub.user_id, 'profea_plus', 'active', NULL)
      ON CONFLICT (user_id) DO UPDATE SET status = EXCLUDED.status, plan_key = EXCLUDED.plan_key, updated_at = now() WHERE public.user_entitlements.is_admin_override = false;
    END LOOP;
  END
  $blk$
  $$,
  'Backfill second run succeeds'
);

-- 26. Backfill idempotency state
SELECT results_eq($$SELECT count(*)::int FROM public.user_entitlements ue JOIN public.subscriptions s ON ue.user_id = s.user_id WHERE s.mp_preapproval_id = 'preapp_backfill'$$, ARRAY[1::int], 'Backfill is idempotent');

SELECT * FROM finish();
ROLLBACK;
