-- =====================================================================
-- PROFE A+ — AIORCH MASTER PLAN V3
-- MP08: OPERATIONAL CONTROL-PLANE SCHEDULER FOUNDATION
--       DISTRIBUTED LEASES, FENCING TOKENS, DURABLE RUN LEDGER,
--       BUDGET RESERVATION & CHANGE-IMPACT SCHEDULING
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. AI Control Plane Job Runs Ledger
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_control_plane_job_runs (
  run_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  environment text NOT NULL DEFAULT 'local',
  job_class text NOT NULL,
  job_key text NOT NULL,
  idempotency_key text NOT NULL,
  policy_version int NOT NULL DEFAULT 1,
  scheduled_for timestamptz NOT NULL,
  eligible_at timestamptz NOT NULL,
  claimed_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  status text NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN (
    'SCHEDULED',
    'DUE',
    'CLAIMED',
    'RUNNING',
    'SUCCEEDED',
    'FAILED_RETRYABLE',
    'FAILED_TERMINAL',
    'SKIPPED_DISABLED',
    'SKIPPED_BUDGET',
    'SKIPPED_SAFE_MODE',
    'SKIPPED_NOT_DUE',
    'STALE_LEASE'
  )),
  attempt int NOT NULL DEFAULT 1,
  max_attempts int NOT NULL DEFAULT 3,
  worker_id text,
  fencing_token bigint,
  skip_reason_code text,
  failure_reason_code text,
  error_message text,
  result_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT uq_ai_control_plane_job_runs_idempotency UNIQUE (environment, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_ai_control_plane_job_runs_lookup
  ON public.ai_control_plane_job_runs (environment, job_class, status, eligible_at);

-- ---------------------------------------------------------------------
-- 2. AI Control Plane Distributed Job Leases & Fencing Authority
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_control_plane_job_leases (
  lease_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  environment text NOT NULL DEFAULT 'local',
  job_class text NOT NULL,
  job_key text NOT NULL,
  worker_id text NOT NULL,
  fencing_token bigint NOT NULL DEFAULT 1,
  leased_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  lease_expires_at timestamptz NOT NULL,
  current_run_id uuid REFERENCES public.ai_control_plane_job_runs(run_id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT uq_ai_control_plane_job_leases_scope UNIQUE (environment, job_class, job_key)
);

CREATE INDEX IF NOT EXISTS idx_ai_control_plane_job_leases_expiry
  ON public.ai_control_plane_job_leases (environment, lease_expires_at);

-- ---------------------------------------------------------------------
-- 3. AI Control Plane Budget Reservations (Race-Safe Cost Circuit Breaker)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_control_plane_budget_reservations (
  reservation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  environment text NOT NULL DEFAULT 'local',
  run_id uuid REFERENCES public.ai_control_plane_job_runs(run_id) ON DELETE CASCADE,
  worker_id text NOT NULL,
  amount_usd numeric(10, 6) NOT NULL CHECK (amount_usd >= 0),
  status text NOT NULL DEFAULT 'RESERVED' CHECK (status IN ('RESERVED', 'DISPATCHED', 'SETTLED', 'COMMITTED', 'RELEASED')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_ai_control_plane_budget_res_active
  ON public.ai_control_plane_budget_reservations (environment, status, expires_at);

-- ---------------------------------------------------------------------
-- 4. Atomic Job Lease Acquisition RPC
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.acquire_control_plane_job_lease_rpc(
  p_environment text,
  p_job_class text,
  p_job_key text,
  p_worker_id text,
  p_lease_ttl_seconds int,
  p_run_id uuid
)
RETURNS TABLE(
  acquired boolean,
  fencing_token bigint,
  lease_expires_at timestamptz,
  rejection_reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_ttl int := coalesce(p_lease_ttl_seconds, 60);
  v_expires timestamptz := v_now + (v_ttl || ' seconds')::interval;
  v_existing public.ai_control_plane_job_leases%ROWTYPE;
  v_new_token bigint;
BEGIN
  -- Serialize acquisition attempts on the exact scope using a transactional advisory lock
  PERFORM pg_advisory_xact_lock(hashtext(p_environment || ':' || p_job_class || ':' || p_job_key));

  -- Lock or insert lease record atomically
  SELECT *
    INTO v_existing
    FROM public.ai_control_plane_job_leases
   WHERE environment = p_environment
     AND job_class = p_job_class
     AND job_key = p_job_key
     FOR UPDATE;

  IF NOT FOUND THEN
    -- First time acquisition
    v_new_token := 1;
    INSERT INTO public.ai_control_plane_job_leases (
      environment,
      job_class,
      job_key,
      worker_id,
      fencing_token,
      leased_at,
      lease_expires_at,
      current_run_id,
      updated_at
    ) VALUES (
      p_environment,
      p_job_class,
      p_job_key,
      p_worker_id,
      v_new_token,
      v_now,
      v_expires,
      p_run_id,
      v_now
    );

    RETURN QUERY SELECT true, v_new_token, v_expires, NULL::text;
    RETURN;
  END IF;

  -- Existing lease: check if currently held by another worker and unexpired
  IF v_existing.lease_expires_at > v_now AND v_existing.worker_id <> p_worker_id THEN
    -- Active lease held by another worker: reject
    RETURN QUERY SELECT false, v_existing.fencing_token, v_existing.lease_expires_at, 'LEASE_HELD_BY_ANOTHER_WORKER'::text;
    RETURN;
  END IF;

  -- Lease is either expired or held by same worker: advance monotonic fencing token
  v_new_token := v_existing.fencing_token + 1;

  UPDATE public.ai_control_plane_job_leases
     SET worker_id = p_worker_id,
         fencing_token = v_new_token,
         leased_at = v_now,
         lease_expires_at = v_expires,
         current_run_id = p_run_id,
         updated_at = v_now
   WHERE lease_id = v_existing.lease_id;

  RETURN QUERY SELECT true, v_new_token, v_expires, NULL::text;
END;
$$;

-- ---------------------------------------------------------------------
-- 5. Atomic Job Run Completion with Fencing Verification RPC
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.complete_control_plane_job_run_rpc(
  p_run_id uuid,
  p_worker_id text,
  p_fencing_token bigint,
  p_status text,
  p_result_metadata jsonb DEFAULT '{}'::jsonb,
  p_failure_reason text DEFAULT NULL,
  p_error_message text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_run public.ai_control_plane_job_runs%ROWTYPE;
  v_lease public.ai_control_plane_job_leases%ROWTYPE;
BEGIN
  -- 1. Load run record
  SELECT *
    INTO v_run
    FROM public.ai_control_plane_job_runs
   WHERE run_id = p_run_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'RUN_NOT_FOUND: run_id % does not exist.', p_run_id;
  END IF;

  -- 2. Verify lease & fencing token
  SELECT *
    INTO v_lease
    FROM public.ai_control_plane_job_leases
   WHERE environment = v_run.environment
     AND job_class = v_run.job_class
     AND job_key = v_run.job_key
     FOR UPDATE;

  IF FOUND THEN
    -- Enforce monotonic fencing token match
    IF v_lease.fencing_token <> p_fencing_token THEN
      RAISE EXCEPTION 'STALE_FENCING_TOKEN: caller provided fencing token % but current lease token is %.',
        p_fencing_token, v_lease.fencing_token;
    END IF;

    IF v_lease.worker_id <> p_worker_id THEN
      RAISE EXCEPTION 'LEASE_WORKER_MISMATCH: worker % does not hold lease owned by %.',
        p_worker_id, v_lease.worker_id;
    END IF;

    -- Clear lease upon terminal completion
    UPDATE public.ai_control_plane_job_leases
       SET lease_expires_at = v_now,
           current_run_id = NULL,
           updated_at = v_now
     WHERE lease_id = v_lease.lease_id;
  END IF;

  -- 3. Update run ledger
  UPDATE public.ai_control_plane_job_runs
     SET status = p_status,
         completed_at = v_now,
         result_metadata = coalesce(p_result_metadata, '{}'::jsonb),
         failure_reason_code = p_failure_reason,
         error_message = p_error_message,
         updated_at = v_now
   WHERE run_id = p_run_id;

  RETURN true;
END;
$$;

-- ---------------------------------------------------------------------
-- 6. Atomic Budget Reservation RPC
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reserve_control_plane_budget_rpc(
  p_environment text,
  p_worker_id text,
  p_run_id uuid,
  p_amount_usd numeric,
  p_reservation_ttl_seconds int DEFAULT 120
)
RETURNS TABLE(
  reserved boolean,
  reservation_id uuid,
  remaining_budget_usd numeric,
  rejection_reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_month_start timestamptz := date_trunc('month', v_now);
  v_ttl int := coalesce(p_reservation_ttl_seconds, 120);
  v_expires timestamptz := v_now + (v_ttl || ' seconds')::interval;
  v_monthly_budget numeric := NULL;
  v_recorded_spend numeric := 0;
  v_active_reservations numeric := 0;
  v_available numeric := 0;
  v_res_id uuid;
BEGIN
  -- If amount is 0, zero-cost job is unconditionally allowed
  IF p_amount_usd <= 0 THEN
    RETURN QUERY SELECT true, NULL::uuid, 999999.000000::numeric, NULL::text;
    RETURN;
  END IF;

  -- Serialize reservation attempts on the exact environment using a transactional advisory lock
  PERFORM pg_advisory_xact_lock(hashtext('budget_reservation:' || p_environment));

  -- 1. Read budget policy row with lock
  SELECT monthly_budget_usd
    INTO v_monthly_budget
    FROM public.ai_self_budget_policies
   WHERE environment = p_environment
     FOR UPDATE;

  IF NOT FOUND THEN
    IF p_environment = 'local' THEN
      v_monthly_budget := 5.000000; -- Canonical Development fallback
    ELSE
      -- Production / Staging fail-closed if unbudgeted
      RETURN QUERY SELECT false, NULL::uuid, 0.000000::numeric, 'UNCONFIGURED_BUDGET_POLICY'::text;
      RETURN;
    END IF;
  END IF;

  -- 2. Sum recorded spend in current month
  SELECT coalesce(sum(normalized_usd_amount), 0)
    INTO v_recorded_spend
    FROM public.ai_internal_cost_events
   WHERE environment = p_environment
     AND occurred_at >= v_month_start;

  -- 3. Sum active unexpired reservations, in-flight dispatched exposure, and unreconciled settled/committed exposure
  SELECT coalesce(sum(r.amount_usd), 0)
    INTO v_active_reservations
    FROM public.ai_control_plane_budget_reservations r
   WHERE r.environment = p_environment
     AND (
       -- (A) Pre-dispatch: unexpired held capacity
       (r.status = 'RESERVED' AND r.expires_at > v_now)
       OR
       -- (B) Post-dispatch: irreversible in-flight work (never freed by TTL!)
       (r.status = 'DISPATCHED')
       OR
       -- (C) Settled/committed without an actual cost event in ai_internal_cost_events (avoids dropping exposure)
       ((r.status = 'SETTLED' OR r.status = 'COMMITTED') AND NOT EXISTS (
          SELECT 1 FROM public.ai_internal_cost_events e
           WHERE e.environment = p_environment
             AND e.occurred_at >= v_month_start
             AND (e.operation_ref = ('reservation:' || r.reservation_id::text)
                  OR e.operation_ref = ('run:' || r.run_id::text))
       ))
     );

  -- 4. Calculate available budget
  v_available := v_monthly_budget - (v_recorded_spend + v_active_reservations);

  IF v_available < p_amount_usd THEN
    RETURN QUERY SELECT false, NULL::uuid, greatest(0, v_available), 'BUDGET_EXHAUSTED'::text;
    RETURN;
  END IF;

  -- 5. Insert active reservation
  v_res_id := gen_random_uuid();
  INSERT INTO public.ai_control_plane_budget_reservations (
    reservation_id,
    environment,
    run_id,
    worker_id,
    amount_usd,
    status,
    expires_at,
    created_at,
    updated_at
  ) VALUES (
    v_res_id,
    p_environment,
    p_run_id,
    p_worker_id,
    p_amount_usd,
    'RESERVED',
    v_expires,
    v_now,
    v_now
  );

  RETURN QUERY SELECT true, v_res_id, (v_available - p_amount_usd), NULL::text;
END;
$$;

-- ---------------------------------------------------------------------
-- 6b. Atomic Irreversible Budget Dispatch RPC
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.dispatch_control_plane_budget_rpc(
  p_reservation_id uuid,
  p_worker_id text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_res public.ai_control_plane_budget_reservations%ROWTYPE;
BEGIN
  -- Load reservation with row lock
  SELECT *
    INTO v_res
    FROM public.ai_control_plane_budget_reservations
   WHERE reservation_id = p_reservation_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'RESERVATION_NOT_FOUND: %', p_reservation_id;
  END IF;

  IF v_res.worker_id <> p_worker_id THEN
    RAISE EXCEPTION 'RESERVATION_WORKER_MISMATCH: worker % does not own reservation %', p_worker_id, v_res.worker_id;
  END IF;

  IF v_res.status <> 'RESERVED' THEN
    RAISE EXCEPTION 'INVALID_RESERVATION_STATUS: expected RESERVED, got %', v_res.status;
  END IF;

  -- Fail-safe: pre-dispatch expired reservation cannot cross irreversible boundary
  IF v_res.expires_at <= v_now THEN
    RAISE EXCEPTION 'RESERVATION_EXPIRED_BEFORE_DISPATCH: reservation % expired at %', p_reservation_id, v_res.expires_at;
  END IF;

  -- Irreversibly transition to DISPATCHED: non-expiring budget-accounted exposure
  UPDATE public.ai_control_plane_budget_reservations
     SET status = 'DISPATCHED',
         updated_at = v_now
   WHERE reservation_id = p_reservation_id;

  RETURN true;
END;
$$;

-- ---------------------------------------------------------------------
-- 7. Atomic Budget Reservation Settlement / Release RPC
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.release_control_plane_budget_rpc(
  p_reservation_id uuid,
  p_commit boolean DEFAULT false,
  p_actual_cost_usd numeric DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_new_status text := CASE WHEN p_commit THEN 'SETTLED' ELSE 'RELEASED' END;
  v_res public.ai_control_plane_budget_reservations%ROWTYPE;
  v_final_amount numeric;
BEGIN
  SELECT *
    INTO v_res
    FROM public.ai_control_plane_budget_reservations
   WHERE reservation_id = p_reservation_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  v_final_amount := v_res.amount_usd;
  IF p_commit AND p_actual_cost_usd IS NOT NULL AND p_actual_cost_usd >= 0 THEN
    v_final_amount := p_actual_cost_usd;
  END IF;

  UPDATE public.ai_control_plane_budget_reservations
     SET status = v_new_status,
         amount_usd = v_final_amount,
         updated_at = v_now
   WHERE reservation_id = p_reservation_id
     AND status IN ('RESERVED', 'DISPATCHED');

  RETURN FOUND;
END;
$$;

-- ---------------------------------------------------------------------
-- 8. Security Hardening & Least-Privilege Role Revocations
-- ---------------------------------------------------------------------
ALTER TABLE public.ai_control_plane_job_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_control_plane_job_leases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_control_plane_budget_reservations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.ai_control_plane_job_runs FROM PUBLIC;
REVOKE ALL ON public.ai_control_plane_job_runs FROM anon;
REVOKE ALL ON public.ai_control_plane_job_runs FROM authenticated;
GRANT ALL ON public.ai_control_plane_job_runs TO service_role;

REVOKE ALL ON public.ai_control_plane_job_leases FROM PUBLIC;
REVOKE ALL ON public.ai_control_plane_job_leases FROM anon;
REVOKE ALL ON public.ai_control_plane_job_leases FROM authenticated;
GRANT ALL ON public.ai_control_plane_job_leases TO service_role;

REVOKE ALL ON public.ai_control_plane_budget_reservations FROM PUBLIC;
REVOKE ALL ON public.ai_control_plane_budget_reservations FROM anon;
REVOKE ALL ON public.ai_control_plane_budget_reservations FROM authenticated;
GRANT ALL ON public.ai_control_plane_budget_reservations TO service_role;

REVOKE EXECUTE ON FUNCTION public.acquire_control_plane_job_lease_rpc FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.acquire_control_plane_job_lease_rpc FROM anon;
REVOKE EXECUTE ON FUNCTION public.acquire_control_plane_job_lease_rpc FROM authenticated;
GRANT EXECUTE ON FUNCTION public.acquire_control_plane_job_lease_rpc TO service_role;

REVOKE EXECUTE ON FUNCTION public.complete_control_plane_job_run_rpc FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.complete_control_plane_job_run_rpc FROM anon;
REVOKE EXECUTE ON FUNCTION public.complete_control_plane_job_run_rpc FROM authenticated;
GRANT EXECUTE ON FUNCTION public.complete_control_plane_job_run_rpc TO service_role;

REVOKE EXECUTE ON FUNCTION public.reserve_control_plane_budget_rpc FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.reserve_control_plane_budget_rpc FROM anon;
REVOKE EXECUTE ON FUNCTION public.reserve_control_plane_budget_rpc FROM authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_control_plane_budget_rpc TO service_role;

REVOKE EXECUTE ON FUNCTION public.dispatch_control_plane_budget_rpc FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.dispatch_control_plane_budget_rpc FROM anon;
REVOKE EXECUTE ON FUNCTION public.dispatch_control_plane_budget_rpc FROM authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_control_plane_budget_rpc TO service_role;

REVOKE EXECUTE ON FUNCTION public.release_control_plane_budget_rpc FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.release_control_plane_budget_rpc FROM anon;
REVOKE EXECUTE ON FUNCTION public.release_control_plane_budget_rpc FROM authenticated;
GRANT EXECUTE ON FUNCTION public.release_control_plane_budget_rpc TO service_role;
