-- Migration: 20260926040000_automation_approval_atomic_rpc.sql
-- Description: P2-10 Atomic Automation Approval State Machine (R6 / R6.1)
-- Enforces:
-- 1. Exactly-one resolution wins (first decision transitions approval + execution atomically).
-- 2. Pre-resolution execution status must be WAITING_APPROVAL.
-- 3. Execution transition must affect exactly 1 row; otherwise exception is raised and approval rolls back.
-- 4. Subsequent/opposite/late/expired calls cannot mutate automation_executions.
-- 5. Teacher ownership derived strictly from auth.uid().
-- 6. Single PostgreSQL transaction guarantees rollback if execution update fails.
-- 7. Execution authority restricted exclusively to authenticated teachers.

CREATE OR REPLACE FUNCTION public.profea_resolve_automation_approval(
    p_approval_id UUID,
    p_decision TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_teacher_id UUID;
    v_execution_id UUID;
    v_decision TEXT;
    v_approval_rows INT;
    v_execution_rows INT;
BEGIN
    -- 1. Authenticated caller check (auth.uid() must be present)
    v_teacher_id := auth.uid();
    IF v_teacher_id IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED: Authentication required to resolve automation approval';
    END IF;

    -- 2. Validate decision input: strictly APPROVED or REJECTED
    v_decision := trim(p_decision);
    IF v_decision IS NULL OR v_decision NOT IN ('APPROVED', 'REJECTED') THEN
        RAISE EXCEPTION 'INVALID_DECISION: Decision must be either APPROVED or REJECTED';
    END IF;

    -- 3. Winning approval transition
    -- Conditioned strictly on approval_id, teacher ownership, status = PENDING_TEACHER_REVIEW, and unexpired
    UPDATE public.automation_approvals
    SET
        status = v_decision,
        resolved_at = now()
    WHERE
        approval_id = p_approval_id
        AND teacher_id = v_teacher_id
        AND status = 'PENDING_TEACHER_REVIEW'
        AND expires_at > now()
    RETURNING execution_id INTO v_execution_id;

    GET DIAGNOSTICS v_approval_rows = ROW_COUNT;

    -- 4. Invariant: If approval did not transition, automation_executions MUST NOT be mutated
    IF v_approval_rows = 0 OR v_execution_id IS NULL THEN
        RETURN jsonb_build_object(
            'success', false,
            'reason', 'NOT_RESOLVABLE',
            'approval_id', p_approval_id
        );
    END IF;

    -- 5. Atomic execution status update bound ONLY to the execution_id returned from the winning approval
    -- Must verify status = 'WAITING_APPROVAL' and affected rows = exactly 1
    UPDATE public.automation_executions
    SET
        status = v_decision
    WHERE
        execution_id = v_execution_id
        AND teacher_id = v_teacher_id
        AND status = 'WAITING_APPROVAL';

    GET DIAGNOSTICS v_execution_rows = ROW_COUNT;

    -- 6. Invariant: Exactly one execution row must transition.
    -- If execution update affects anything other than 1 row (0 or unexpected cardinality),
    -- RAISE exception to force PostgreSQL function transaction rollback of preceding approval update.
    IF v_execution_rows <> 1 THEN
        RAISE EXCEPTION 'AUTOMATION_EXECUTION_TRANSITION_FAILED';
    END IF;

    -- 7. Success returned ONLY after both approval_rows = 1 AND execution_rows = 1
    RETURN jsonb_build_object(
        'success', true,
        'approval_id', p_approval_id,
        'execution_id', v_execution_id,
        'status', v_decision
    );
END;
$$;

-- Explicit privilege configuration
REVOKE ALL ON FUNCTION public.profea_resolve_automation_approval(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.profea_resolve_automation_approval(UUID, TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.profea_resolve_automation_approval(UUID, TEXT) FROM service_role;
GRANT EXECUTE ON FUNCTION public.profea_resolve_automation_approval(UUID, TEXT) TO authenticated;

COMMENT ON FUNCTION public.profea_resolve_automation_approval(UUID, TEXT) IS
'R6.1: Atomic resolution of pending automation approvals (P2-10). Enforces exactly-one winning approval transition, WAITING_APPROVAL execution state with exactly-one transition or complete rollback, authenticated teacher ownership, unexpired predicate.';
