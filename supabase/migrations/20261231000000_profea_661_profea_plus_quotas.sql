-- PROFEA-661: cupos de Profe A+ (decision del Owner, 2026-12-31).
-- Modelo principal: 50 usos por dia y 150 por semana. Modelo economico: 150 por semana.
-- Planificacion y pruebas cuentan 3 usos; el resto 1. Gratis y admin no cambian.
-- CREATE OR REPLACE conserva propietario y permisos de la funcion.

CREATE OR REPLACE FUNCTION public.profea_check_and_reserve_ai_usage(
  p_user_id uuid,
  p_idempotency_key text,
  p_operation text,
  p_task_class text,
  p_requested_tier text,
  p_task_weight integer,
  p_is_heavy boolean,
  p_metadata jsonb DEFAULT '{}'::jsonb,
  p_reservation_id uuid DEFAULT gen_random_uuid()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_existing RECORD;
  v_entitlement RECORD;
  v_plan_key text := 'free';
  v_cooldown RECORD;
  v_start_of_day timestamptz;
  v_start_of_week timestamptz;
  v_adv_daily integer := 0;
  v_adv_weekly integer := 0;
  v_std_daily integer := 0;
  v_std_weekly integer := 0;
  v_bas_daily integer := 0;
  v_bas_weekly integer := 0;
  v_hvy_daily integer := 0;
  v_hvy_weekly integer := 0;
  
  -- Limits
  v_lim_adv_daily integer;
  v_lim_adv_weekly integer;
  v_lim_std_daily integer;
  v_lim_std_weekly integer;
  v_lim_bas_daily integer;
  v_lim_bas_weekly integer;
  v_lim_hvy_daily integer;
  v_lim_hvy_weekly integer;

  v_applied_tier text;
  v_is_degraded boolean := false;
  v_is_blocked boolean := false;
  v_block_reason text := null;
  v_weight integer := GREATEST(1, COALESCE(p_task_weight, 1));
BEGIN
  -- 0. Validate required arguments
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'p_user_id cannot be null';
  END IF;
  IF p_idempotency_key IS NULL OR length(btrim(p_idempotency_key)) < 8 THEN
    RAISE EXCEPTION 'p_idempotency_key must be at least 8 characters';
  END IF;

  -- 1. Transactional advisory lock on user_id to serialize concurrent reservations for the same user
  -- Guaranteed to work even when user has zero existing rows in ai_usage_events table
  PERFORM pg_advisory_xact_lock(hashtext('ai_quota_' || p_user_id::text));

  -- 2. Check existing idempotency key for this user
  SELECT id, status, was_blocked, task_weight
  INTO v_existing
  FROM public.ai_usage_events
  WHERE user_id = p_user_id AND idempotency_key = p_idempotency_key;

  IF FOUND THEN
    IF v_existing.status = 'consumed' THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'ALREADY_CONSUMED',
        'message', 'Esta solicitud ya fue procesada anteriormente.',
        'idempotent', true,
        'event_id', v_existing.id
      );
    ELSIF v_existing.status = 'reserved' THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'ALREADY_IN_PROGRESS',
        'message', 'Esta solicitud ya se encuentra en procesamiento.',
        'idempotent', true,
        'event_id', v_existing.id
      );
    ELSIF v_existing.was_blocked THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'ALREADY_BLOCKED',
        'message', 'Esta solicitud fue bloqueada anteriormente por cuota excedida.',
        'idempotent', true,
        'event_id', v_existing.id
      );
    ELSE
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'DUPLICATE_IDEMPOTENCY_KEY',
        'message', 'Esta solicitud no puede ser procesada nuevamente con la misma clave.',
        'idempotent', true,
        'event_id', v_existing.id
      );
    END IF;
  END IF;

  -- 3. Resolve user plan key from user_entitlements
  SELECT plan_key, status, is_admin_override
  INTO v_entitlement
  FROM public.user_entitlements
  WHERE user_id = p_user_id;

  IF FOUND THEN
    IF v_entitlement.is_admin_override OR v_entitlement.plan_key = 'admin' THEN
      v_plan_key := 'admin';
    ELSIF v_entitlement.plan_key = 'profea_plus' AND v_entitlement.status = 'active' THEN
      v_plan_key := 'profea_plus';
    ELSE
      v_plan_key := 'free';
    END IF;
  ELSE
    v_plan_key := 'free';
  END IF;

  -- PROFEA-661 (decision del Owner 2026-12-31): en Profe A+ un uso cuenta 1,
  -- salvo planificacion y pruebas que cuentan 3; el modo Avanzado lo duplica.
  IF v_plan_key = 'profea_plus' THEN
    v_weight := (CASE
        WHEN p_operation LIKE 'monthly\_planning%' OR p_operation LIKE 'test\_prep%' THEN 3
        ELSE 1
      END) * GREATEST(1, COALESCE((p_metadata->>'internal_mode_weight')::integer, 1));
  END IF;

  -- 4. Set plan limits
  IF v_plan_key = 'admin' THEN
    v_lim_adv_daily := 999;  v_lim_adv_weekly := 9999;
    v_lim_std_daily := 999;  v_lim_std_weekly := 9999;
    v_lim_bas_daily := 999;  v_lim_bas_weekly := 9999;
    v_lim_hvy_daily := 999;  v_lim_hvy_weekly := 9999;
  ELSIF v_plan_key = 'profea_plus' THEN
    -- PROFEA-661: avanzado y estandar comparten un solo tope (modelo principal).
    v_lim_adv_daily := 50;   v_lim_adv_weekly := 150;
    v_lim_std_daily := 50;   v_lim_std_weekly := 150;
    v_lim_bas_daily := 250;  v_lim_bas_weekly := 150;
    v_lim_hvy_daily := 8;    v_lim_hvy_weekly := 30;
  ELSE -- free
    v_lim_adv_daily := 0;    v_lim_adv_weekly := 0;
    v_lim_std_daily := 5;    v_lim_std_weekly := 25;
    v_lim_bas_daily := 20;   v_lim_bas_weekly := 80;
    v_lim_hvy_daily := 0;    v_lim_hvy_weekly := 0;
  END IF;

  -- 5. Check cooldown for heavy tasks
  IF p_is_heavy THEN
    SELECT id, cooldown_until
    INTO v_cooldown
    FROM public.feature_cooldowns
    WHERE user_id = p_user_id
      AND feature_key = p_task_class
      AND cooldown_until > now();

    IF FOUND THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'HEAVY_COOLDOWN_ACTIVE',
        'message', 'Esta función usa IA avanzada y estará disponible nuevamente en unas horas.',
        'cooldown_until', v_cooldown.cooldown_until
      );
    END IF;
  END IF;

  -- 6. Aggregate current usage for the week
  v_start_of_day := date_trunc('day', now());
  v_start_of_week := date_trunc('week', now());

  SELECT 
    COALESCE(SUM(CASE WHEN applied_tier = 'advanced' AND created_at >= v_start_of_day THEN task_weight ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN applied_tier = 'advanced' THEN task_weight ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN applied_tier = 'standard' AND created_at >= v_start_of_day THEN task_weight ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN applied_tier = 'standard' THEN task_weight ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN applied_tier = 'basic' AND created_at >= v_start_of_day THEN task_weight ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN applied_tier = 'basic' THEN task_weight ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN task_class IN ('heavy_planning_monthly', 'heavy_planning_weekly') AND created_at >= v_start_of_day THEN task_weight ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN task_class IN ('heavy_planning_monthly', 'heavy_planning_weekly') THEN task_weight ELSE 0 END), 0)
  INTO
    v_adv_daily, v_adv_weekly,
    v_std_daily, v_std_weekly,
    v_bas_daily, v_bas_weekly,
    v_hvy_daily, v_hvy_weekly
  FROM public.ai_usage_events
  WHERE user_id = p_user_id
    AND created_at >= v_start_of_week
    AND was_blocked = false
    AND status NOT IN ('failed', 'blocked');

  IF v_plan_key = 'profea_plus' THEN
    v_adv_daily := v_adv_daily + v_std_daily;
    v_adv_weekly := v_adv_weekly + v_std_weekly;
    v_std_daily := v_adv_daily;
    v_std_weekly := v_adv_weekly;
  END IF;

  -- 7. Check quota and decide tier
  v_applied_tier := COALESCE(p_requested_tier, 'standard');

  IF p_is_heavy AND (v_hvy_daily + v_weight > v_lim_hvy_daily OR v_hvy_weekly + v_weight > v_lim_hvy_weekly) THEN
    v_is_blocked := true;
    v_block_reason := 'HEAVY_LIMIT_REACHED';
  ELSIF v_applied_tier = 'advanced' THEN
    IF v_adv_daily + v_weight <= v_lim_adv_daily AND v_adv_weekly + v_weight <= v_lim_adv_weekly THEN
      -- Allowed as advanced
      v_applied_tier := 'advanced';
    ELSIF NOT p_is_heavy AND v_std_daily + v_weight <= v_lim_std_daily AND v_std_weekly + v_weight <= v_lim_std_weekly THEN
      -- Degrade to standard
      v_applied_tier := 'standard';
      v_is_degraded := true;
    ELSIF NOT p_is_heavy AND v_bas_daily + v_weight <= v_lim_bas_daily AND v_bas_weekly + v_weight <= v_lim_bas_weekly THEN
      -- Degrade to basic
      v_applied_tier := 'basic';
      v_is_degraded := true;
    ELSE
      v_is_blocked := true;
      v_block_reason := 'ALL_TIERS_EXHAUSTED';
    END IF;
  ELSIF v_applied_tier = 'standard' THEN
    IF v_std_daily + v_weight <= v_lim_std_daily AND v_std_weekly + v_weight <= v_lim_std_weekly THEN
      v_applied_tier := 'standard';
    ELSIF NOT p_is_heavy AND v_bas_daily + v_weight <= v_lim_bas_daily AND v_bas_weekly + v_weight <= v_lim_bas_weekly THEN
      v_applied_tier := 'basic';
      v_is_degraded := true;
    ELSE
      v_is_blocked := true;
      v_block_reason := 'STANDARD_LIMIT_REACHED';
    END IF;
  ELSE -- basic
    IF v_bas_daily + v_weight <= v_lim_bas_daily AND v_bas_weekly + v_weight <= v_lim_bas_weekly THEN
      v_applied_tier := 'basic';
    ELSE
      v_is_blocked := true;
      v_block_reason := 'BASIC_LIMIT_REACHED';
    END IF;
  END IF;

  -- 8. If blocked, record blocked event atomically and activate cooldown if heavy
  IF v_is_blocked THEN
    IF p_is_heavy THEN
      INSERT INTO public.feature_cooldowns (user_id, feature_key, reason, cooldown_until)
      VALUES (p_user_id, p_task_class, 'heavy_limit_reached', now() + interval '4 hours')
      ON CONFLICT (user_id, feature_key) DO UPDATE
      SET cooldown_until = EXCLUDED.cooldown_until, reason = EXCLUDED.reason;
    END IF;

    INSERT INTO public.ai_usage_events (
      id, user_id, idempotency_key, operation, task_class, model_tier, requested_tier,
      applied_tier, task_weight, was_degraded, was_blocked, block_reason, status, metadata
    ) VALUES (
      COALESCE(p_reservation_id, gen_random_uuid()), p_user_id, p_idempotency_key, p_operation, p_task_class,
      COALESCE(p_requested_tier, 'standard'), COALESCE(p_requested_tier, 'standard'),
      v_applied_tier, v_weight, v_is_degraded, true, v_block_reason, 'blocked',
      COALESCE(p_metadata, '{}'::jsonb) || jsonb_build_object('blocked_at', now()::text)
    );

    IF p_is_heavy THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', v_block_reason,
        'message', 'Esta función usa IA avanzada y estará disponible nuevamente en unas horas.',
        'was_blocked', true
      );
    ELSE
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', v_block_reason,
        'message', 'Alcanzaste el límite de IA avanzada por ahora. Puedes seguir usando funciones simples con IA estándar.',
        'was_blocked', true
      );
    END IF;
  END IF;

  -- 9. If allowed, record durable reservation atomically in ai_usage_events
  INSERT INTO public.ai_usage_events (
    id, user_id, idempotency_key, operation, task_class, model_tier, requested_tier,
    applied_tier, task_weight, was_degraded, was_blocked, block_reason, status, reserved_at, metadata
  ) VALUES (
    COALESCE(p_reservation_id, gen_random_uuid()), p_user_id, p_idempotency_key, p_operation, p_task_class,
    COALESCE(p_requested_tier, 'standard'), COALESCE(p_requested_tier, 'standard'),
    v_applied_tier, v_weight, v_is_degraded, false, null, 'reserved', now(),
    COALESCE(p_metadata, '{}'::jsonb) || jsonb_build_object('reserved_at', now()::text)
  );

  RETURN jsonb_build_object(
    'allowed', true,
    'reservation_id', COALESCE(p_reservation_id, gen_random_uuid()),
    'applied_tier', v_applied_tier,
    'is_degraded', v_is_degraded,
    'task_weight', v_weight,
    'plan_key', v_plan_key
  );
END;
$$;

-- Secure the RPC function
