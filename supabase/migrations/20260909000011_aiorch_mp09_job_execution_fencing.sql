-- =====================================================================
-- PROFE A+ — AIORCH MASTER PLAN V3
-- MP09 — GOVERNED CONTROL-PLANE JOB EXECUTION LAYER
-- MIGRATION: 20260909000011_aiorch_mp09_job_execution_fencing.sql
--
-- Adds database-level fencing token and active leaseholder validation
-- to dispatch_control_plane_budget_rpc to prevent a stale worker from
-- transitioning a reservation to DISPATCHED after lease reclamation.
-- =====================================================================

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
  v_run public.ai_control_plane_job_runs%ROWTYPE;
  v_lease public.ai_control_plane_job_leases%ROWTYPE;
BEGIN
  -- 1. Load reservation with row lock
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

  -- 2. Fail-safe: pre-dispatch expired reservation cannot cross irreversible boundary
  IF v_res.expires_at <= v_now THEN
    RAISE EXCEPTION 'RESERVATION_EXPIRED_BEFORE_DISPATCH: reservation % expired at %', p_reservation_id, v_res.expires_at;
  END IF;

  -- 3. Invariant: Stale worker or reclaimed lease cannot mark reservation DISPATCHED
  IF v_res.run_id IS NOT NULL THEN
    SELECT *
      INTO v_run
      FROM public.ai_control_plane_job_runs
     WHERE run_id = v_res.run_id;

    IF FOUND THEN
      SELECT *
        INTO v_lease
        FROM public.ai_control_plane_job_leases
       WHERE environment = v_run.environment
         AND job_class = v_run.job_class
         AND job_key = v_run.job_key;

      IF FOUND THEN
        IF v_lease.worker_id <> p_worker_id THEN
          RAISE EXCEPTION 'STALE_LEASE: worker % is no longer current leaseholder (held by %)', p_worker_id, v_lease.worker_id;
        END IF;

        IF v_run.fencing_token IS NOT NULL AND v_lease.fencing_token > v_run.fencing_token THEN
          RAISE EXCEPTION 'STALE_FENCING_TOKEN: run token % superseded by lease token %', v_run.fencing_token, v_lease.fencing_token;
        END IF;
      END IF;
    END IF;
  END IF;

  -- 4. Irreversibly transition to DISPATCHED: non-expiring budget-accounted exposure
  UPDATE public.ai_control_plane_budget_reservations
     SET status = 'DISPATCHED',
         updated_at = v_now
   WHERE reservation_id = p_reservation_id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.dispatch_control_plane_budget_rpc(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_control_plane_budget_rpc(uuid, text) TO service_role;
