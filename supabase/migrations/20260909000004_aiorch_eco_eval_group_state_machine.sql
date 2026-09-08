-- PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO)
-- Migration: 20260909000004_aiorch_eco_eval_group_state_machine.sql
--
-- Objective:
-- 1. Redefine prevent_p2_eval_group_mutation() trigger to enforce canonical evaluation group lifecycle:
--    - PENDING -> RUNNING (allowed)
--    - RUNNING -> COMPLETED, FAILED (allowed)
--    - COMPLETED -> COMPARABLE, INVALIDATED (allowed with immutable evidence invariant)
--    - COMPARABLE -> any (DENIED - terminal immutable)
--    - INVALIDATED -> any (DENIED - terminal immutable)
--    - FAILED -> any (DENIED - terminal immutable)
--    - Any reverse transitions (COMPLETED -> RUNNING, etc.) are strictly DENIED.
-- 2. Preserve strict row immutability on evaluation groups (evidence identity fields cannot mutate).
-- 3. Prohibit deletes on evaluation groups.

CREATE OR REPLACE FUNCTION public.prevent_p2_eval_group_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  -- 1. Strict DELETE Prohibition
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'IMMUTABLE_ROW_ERROR: Deletes are strictly prohibited on evaluation groups table %', TG_TABLE_NAME
      USING ERRCODE = '23505';
  END IF;

  -- 2. Terminal State Immutability (COMPARABLE, INVALIDATED, FAILED cannot be mutated)
  IF TG_OP = 'UPDATE' AND OLD.status IN ('COMPARABLE', 'INVALIDATED', 'FAILED') THEN
    RAISE EXCEPTION 'IMMUTABLE_ROW_ERROR: Terminal evaluation groups (%) cannot be mutated on table %', OLD.status, TG_TABLE_NAME
      USING ERRCODE = '23505';
  END IF;

  -- 3. Lifecycle Transition Restrictions from COMPLETED
  IF TG_OP = 'UPDATE' AND OLD.status = 'COMPLETED' THEN
    -- Only allow transition to COMPARABLE or INVALIDATED
    IF NEW.status NOT IN ('COMPARABLE', 'INVALIDATED') THEN
      RAISE EXCEPTION 'INVALID_STATE_TRANSITION: Evaluation group in COMPLETED state cannot transition to % on table %', NEW.status, TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;

    -- Strict Evidence Immutability Check: Evidence identity and execution provenance must NOT change
    IF (OLD.evaluation_group_id IS DISTINCT FROM NEW.evaluation_group_id) OR
       (OLD.suite_id IS DISTINCT FROM NEW.suite_id) OR
       (OLD.suite_version IS DISTINCT FROM NEW.suite_version) OR
       (OLD.suite_snapshot_hash IS DISTINCT FROM NEW.suite_snapshot_hash) OR
       (OLD.policy_version IS DISTINCT FROM NEW.policy_version) OR
       (OLD.policy_snapshot_hash IS DISTINCT FROM NEW.policy_snapshot_hash) OR
       (OLD.expected_run_count IS DISTINCT FROM NEW.expected_run_count) OR
       (OLD.expected_case_result_count IS DISTINCT FROM NEW.expected_case_result_count) OR
       (OLD.authorization_metadata IS DISTINCT FROM NEW.authorization_metadata) OR
       (OLD.created_at IS DISTINCT FROM NEW.created_at) THEN
      RAISE EXCEPTION 'IMMUTABLE_ROW_ERROR: Evidence identity fields cannot be mutated during adjudication on table %', TG_TABLE_NAME
        USING ERRCODE = '23505';
    END IF;
  END IF;

  -- 4. Lifecycle Transition Restrictions from RUNNING
  IF TG_OP = 'UPDATE' AND OLD.status = 'RUNNING' THEN
    IF NEW.status NOT IN ('RUNNING', 'COMPLETED', 'FAILED') THEN
      RAISE EXCEPTION 'INVALID_STATE_TRANSITION: Evaluation group in RUNNING state cannot transition to % on table %', NEW.status, TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;
  END IF;

  -- 5. Lifecycle Transition Restrictions from PENDING
  IF TG_OP = 'UPDATE' AND OLD.status = 'PENDING' THEN
    IF NEW.status NOT IN ('PENDING', 'RUNNING', 'FAILED') THEN
      RAISE EXCEPTION 'INVALID_STATE_TRANSITION: Evaluation group in PENDING state cannot transition to % on table %', NEW.status, TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
