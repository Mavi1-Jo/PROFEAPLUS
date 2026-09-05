-- ====================================================================
-- MIGRATION: 20260904000000_ae1_p0_automation_engine_foundation.sql
-- PURPOSE: Product Automation Engine V1 (AE1-P0) Foundation Tables & Security Model
-- GUARANTEES:
-- 1. Exact 6 Product tables per frozen A00V15R1 architecture.
-- 2. Strict relational integrity, foreign keys, and immutability invariants.
-- 3. Row-Level Security (RLS) enabled on all 6 tables with fail-closed owner isolation.
-- 4. Outbox atomic lease/claim semantics with FOR UPDATE SKIP LOCKED.
-- 5. Physical immutability for definition versions across all roles (auth + service_role).
-- 6. Explicit Least-Privilege DML grants for authenticated/service_role and revocation from anon.
-- 7. SECURITY DEFINER RPC execution revoked from PUBLIC, anon, authenticated; granted ONLY to service_role with explicit search_path.
-- ====================================================================

-- 1. Table: automation_definitions
CREATE TABLE IF NOT EXISTS public.automation_definitions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ownership_scope TEXT NOT NULL,
    teacher_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'ENABLED', 'PAUSED', 'DISABLED', 'ARCHIVED')),
    current_version_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_automation_def_id_teacher UNIQUE (id, teacher_id),
    CONSTRAINT chk_automation_def_enabled_has_version CHECK (
        status <> 'ENABLED' OR current_version_id IS NOT NULL
    )
);

-- 2. Table: automation_definition_versions
CREATE TABLE IF NOT EXISTS public.automation_definition_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    definition_id UUID NOT NULL REFERENCES public.automation_definitions(id) ON DELETE CASCADE,
    version_number INT NOT NULL CHECK (version_number >= 1),
    template_id TEXT,
    template_version TEXT,
    template_registry_version TEXT,
    trigger JSONB NOT NULL,
    condition_tree JSONB NOT NULL,
    action_steps JSONB NOT NULL,
    approval_preference TEXT NOT NULL DEFAULT 'ALWAYS_HUMAN_APPROVAL' CHECK (
        approval_preference IN ('AUTO_ALLOWED', 'POLICY_OPTIONAL', 'ALWAYS_HUMAN_APPROVAL')
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL REFERENCES auth.users(id),
    CONSTRAINT uq_def_version_number UNIQUE (definition_id, version_number),
    CONSTRAINT uq_def_ver_def_and_id UNIQUE (definition_id, id)
);

-- Relational integrity: definition.current_version_id MUST belong to the SAME definition
ALTER TABLE public.automation_definitions
    DROP CONSTRAINT IF EXISTS fk_automation_def_current_version;
ALTER TABLE public.automation_definitions
    ADD CONSTRAINT fk_automation_def_current_version
    FOREIGN KEY (id, current_version_id)
    REFERENCES public.automation_definition_versions(definition_id, id)
    ON DELETE SET NULL;

-- 3. Table: automation_events (Durable Transactional Outbox)
CREATE TABLE IF NOT EXISTS public.automation_events (
    event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type TEXT NOT NULL,
    event_version TEXT NOT NULL DEFAULT '1.0.0',
    schema_version TEXT NOT NULL DEFAULT '1.0.0',
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    producer TEXT NOT NULL,
    actor JSONB NOT NULL DEFAULT '{}'::jsonb,
    ownership_scope TEXT NOT NULL,
    teacher_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    aggregate_type TEXT NOT NULL,
    aggregate_id TEXT NOT NULL,
    reference_ids JSONB NOT NULL DEFAULT '{}'::jsonb,
    minimal_facts JSONB NOT NULL DEFAULT '{}'::jsonb,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    causation_id TEXT,
    correlation_id TEXT NOT NULL,
    origin_automation_execution_id UUID,
    automation_depth INT NOT NULL DEFAULT 0 CHECK (automation_depth >= 0),
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (
        status IN ('PENDING', 'PROCESSING', 'DELIVERED', 'FAILED', 'DEAD_LETTER')
    ),
    attempt_count INT NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    leased_at TIMESTAMPTZ,
    leased_by TEXT,
    lease_expires_at TIMESTAMPTZ,
    lease_token TEXT,
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Table: automation_executions
CREATE TABLE IF NOT EXISTS public.automation_executions (
    execution_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    definition_id UUID NOT NULL REFERENCES public.automation_definitions(id) ON DELETE CASCADE,
    definition_version_id UUID NOT NULL,
    trigger_identity TEXT NOT NULL,
    ownership_scope TEXT NOT NULL,
    teacher_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (
        status IN (
            'QUEUED', 'PREPARING', 'WAITING_APPROVAL', 'APPROVED',
            'COMMITTING', 'COMPLETED', 'REJECTED', 'RETRY_PENDING',
            'FAILED', 'CANCELLED'
        )
    ),
    current_step INT NOT NULL DEFAULT 0 CHECK (current_step >= 0),
    attempt_count INT NOT NULL DEFAULT 1 CHECK (attempt_count >= 1),
    idempotency_key TEXT NOT NULL,
    causation_id TEXT,
    correlation_id TEXT NOT NULL,
    failure_classification TEXT CHECK (
        failure_classification IS NULL OR failure_classification IN (
            'TRANSIENT_RETRYABLE', 'FATAL_NON_RETRYABLE',
            'APPROVAL_REJECTED', 'RECURSION_LIMIT_EXCEEDED'
        )
    ),
    failure_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    CONSTRAINT uq_execution_teacher_idempotency UNIQUE (teacher_id, idempotency_key),
    CONSTRAINT uq_executions_exec_teacher_def_ver UNIQUE (execution_id, teacher_id, definition_version_id),
    CONSTRAINT fk_execution_definition_version
        FOREIGN KEY (definition_id, definition_version_id)
        REFERENCES public.automation_definition_versions(definition_id, id)
        ON DELETE CASCADE
);

-- 5. Table: automation_execution_steps
CREATE TABLE IF NOT EXISTS public.automation_execution_steps (
    execution_step_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    execution_id UUID NOT NULL REFERENCES public.automation_executions(execution_id) ON DELETE CASCADE,
    step_id TEXT NOT NULL,
    action_type TEXT NOT NULL,
    action_version TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (
        status IN (
            'PENDING', 'PREPARED', 'WAITING_APPROVAL',
            'COMMITTING', 'COMPLETED', 'FAILED', 'SKIPPED'
        )
    ),
    attempt INT NOT NULL DEFAULT 1 CHECK (attempt >= 1),
    input_hash TEXT NOT NULL,
    context_hash TEXT NOT NULL,
    proposal_payload JSONB,
    proposal_hash TEXT,
    approval_id UUID,
    commit_result JSONB,
    failure_metadata JSONB,
    receipt_payload JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at TIMESTAMPTZ,
    CONSTRAINT uq_step_attempt UNIQUE (execution_id, step_id, attempt),
    CONSTRAINT uq_steps_exec_step_id UNIQUE (execution_id, execution_step_id)
);

-- 6. Table: automation_approvals
CREATE TABLE IF NOT EXISTS public.automation_approvals (
    approval_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    execution_id UUID NOT NULL,
    execution_step_id UUID NOT NULL,
    definition_version_id UUID NOT NULL,
    action_type TEXT NOT NULL,
    action_version TEXT NOT NULL,
    proposal_hash TEXT NOT NULL,
    context_hash TEXT NOT NULL,
    teacher_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'PENDING_TEACHER_REVIEW' CHECK (
        status IN (
            'PENDING_TEACHER_REVIEW', 'APPROVED', 'REJECTED',
            'EXPIRED', 'INVALIDATED_BY_PROPOSAL_DRIFT'
        )
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL,
    resolved_at TIMESTAMPTZ,
    CONSTRAINT uq_approvals_exec_step_appr UNIQUE (execution_id, execution_step_id, approval_id),
    CONSTRAINT fk_approval_execution_step
        FOREIGN KEY (execution_id, execution_step_id)
        REFERENCES public.automation_execution_steps(execution_id, execution_step_id)
        ON DELETE CASCADE,
    CONSTRAINT fk_approval_execution_teacher_ver
        FOREIGN KEY (execution_id, teacher_id, definition_version_id)
        REFERENCES public.automation_executions(execution_id, teacher_id, definition_version_id)
        ON DELETE CASCADE
);

-- Relational integrity: step.approval_id MUST attach approval from the EXACT same execution and step
ALTER TABLE public.automation_execution_steps
    DROP CONSTRAINT IF EXISTS fk_execution_step_approval;
ALTER TABLE public.automation_execution_steps
    ADD CONSTRAINT fk_execution_step_approval
    FOREIGN KEY (execution_id, execution_step_id, approval_id)
    REFERENCES public.automation_approvals(execution_id, execution_step_id, approval_id)
    ON DELETE SET NULL;

-- ====================================================================
-- PHYSICAL IMMUTABILITY FOR DEFINITION VERSIONS (ALL ROLES)
-- ====================================================================

CREATE OR REPLACE FUNCTION public.reject_automation_definition_version_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    RAISE EXCEPTION 'IMMUTABLE_RECORD: automation_definition_versions rows are strictly immutable and cannot be updated.';
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_def_version_update ON public.automation_definition_versions;
CREATE TRIGGER trg_prevent_def_version_update
    BEFORE UPDATE ON public.automation_definition_versions
    FOR EACH ROW
    EXECUTE FUNCTION public.reject_automation_definition_version_update();

-- ====================================================================
-- DIRECT WRITE CONTRACT VALIDATION GUARD (FAIL-CLOSED)
-- ====================================================================

CREATE OR REPLACE FUNCTION public.validate_condition_tree_recursive(
    p_node JSONB,
    p_trigger_identity TEXT,
    p_depth INT DEFAULT 1,
    p_current_node_count INT DEFAULT 1
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_node_type TEXT;
    v_field_ref TEXT;
    v_operator TEXT;
    v_val JSONB;
    v_val_type TEXT;
    v_key TEXT;
    v_child JSONB;
    v_elem JSONB;
    v_running_count INT := p_current_node_count;
    v_field_type TEXT;
    v_allowed_ops TEXT[];
    v_allowed_triggers TEXT[];
BEGIN
    IF p_node IS NULL OR jsonb_typeof(p_node) <> 'object' THEN
        RAISE EXCEPTION 'CONTRACT_VIOLATION: Condition node must be a valid JSON object.';
    END IF;

    IF p_depth > 3 THEN
        RAISE EXCEPTION 'CONTRACT_VIOLATION: Condition tree depth exceeds maximum allowed depth of 3.';
    END IF;

    IF v_running_count > 10 THEN
        RAISE EXCEPTION 'CONTRACT_VIOLATION: Condition tree total nodes exceeds maximum allowed limit of 10.';
    END IF;

    v_node_type := p_node->>'node_type';

    IF v_node_type = 'GROUP' THEN
        -- Check additional properties on GROUP node
        FOR v_key IN SELECT jsonb_object_keys(p_node)
        LOOP
            IF v_key NOT IN ('node_type', 'operator', 'children') THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: Additional property % is not allowed in GROUP condition node.', v_key;
            END IF;
        END LOOP;

        IF p_node->>'operator' NOT IN ('AND', 'OR') THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Group operator must be AND or OR.';
        END IF;

        IF jsonb_typeof(p_node->'children') <> 'array' OR jsonb_array_length(p_node->'children') = 0 THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Group must have non-empty children array.';
        END IF;

        FOR v_child IN SELECT * FROM jsonb_array_elements(p_node->'children')
        LOOP
            v_running_count := v_running_count + 1;
            IF v_running_count > 10 THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: Condition tree total nodes exceeds maximum allowed limit of 10.';
            END IF;
            v_running_count := public.validate_condition_tree_recursive(v_child, p_trigger_identity, p_depth + 1, v_running_count);
        END LOOP;

    ELSIF v_node_type = 'LEAF' THEN
        -- Check additional properties on LEAF node
        FOR v_key IN SELECT jsonb_object_keys(p_node)
        LOOP
            IF v_key NOT IN ('node_type', 'field_ref', 'operator', 'value') THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: Additional property % is not allowed in LEAF condition node.', v_key;
            END IF;
        END LOOP;

        v_field_ref := p_node->>'field_ref';
        IF v_field_ref IS NULL THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Leaf node must specify field_ref.';
        END IF;

        v_operator := p_node->>'operator';
        IF v_operator IS NULL THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Leaf node must specify operator.';
        END IF;

        IF NOT (p_node ? 'value') OR p_node->'value' IS NULL OR jsonb_typeof(p_node->'value') = 'null' THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Condition leaf node must specify non-null value.';
        END IF;

        v_val := p_node->'value';
        v_val_type := jsonb_typeof(v_val);

        -- Exact 15-Field Registry Definition
        IF v_field_ref = 'event.score_percentage' THEN
            v_field_type := 'number';
            v_allowed_ops := ARRAY['equals', 'not_equals', 'greater_than', 'less_than', 'greater_than_or_equal', 'less_than_or_equal'];
            v_allowed_triggers := ARRAY['assessment.graded'];
        ELSIF v_field_ref = 'event.score' THEN
            v_field_type := 'number';
            v_allowed_ops := ARRAY['equals', 'not_equals', 'greater_than', 'less_than', 'greater_than_or_equal', 'less_than_or_equal'];
            v_allowed_triggers := ARRAY['assessment.graded'];
        ELSIF v_field_ref = 'event.rubric_id' THEN
            v_field_type := 'string';
            v_allowed_ops := ARRAY['equals', 'not_equals', 'in', 'not_in'];
            v_allowed_triggers := ARRAY['assessment.graded'];
        ELSIF v_field_ref = 'event.month' THEN
            v_field_type := 'number';
            v_allowed_ops := ARRAY['equals', 'not_equals', 'greater_than', 'less_than', 'in'];
            v_allowed_triggers := ARRAY['monthly_plan.approved'];
        ELSIF v_field_ref = 'event.year' THEN
            v_field_type := 'number';
            v_allowed_ops := ARRAY['equals', 'not_equals', 'greater_than', 'less_than'];
            v_allowed_triggers := ARRAY['monthly_plan.approved'];
        ELSIF v_field_ref = 'event.report_type' THEN
            v_field_type := 'string';
            v_allowed_ops := ARRAY['equals', 'not_equals', 'in'];
            v_allowed_triggers := ARRAY['pedagogical_report.approved'];
        ELSIF v_field_ref = 'event.subject' THEN
            v_field_type := 'string';
            v_allowed_ops := ARRAY['equals', 'not_equals', 'contains', 'in'];
            v_allowed_triggers := ARRAY['test_prep.generated'];
        ELSIF v_field_ref = 'signal.consecutive_low_scores' THEN
            v_field_type := 'number';
            v_allowed_ops := ARRAY['greater_than', 'greater_than_or_equal', 'equals'];
            v_allowed_triggers := ARRAY['assessment.graded'];
        ELSIF v_field_ref = 'signal.objective_failure_rate' THEN
            v_field_type := 'number';
            v_allowed_ops := ARRAY['greater_than', 'greater_than_or_equal'];
            v_allowed_triggers := ARRAY['assessment.graded'];
        ELSIF v_field_ref = 'planning.missing_evaluations_count' THEN
            v_field_type := 'number';
            v_allowed_ops := ARRAY['greater_than', 'greater_than_or_equal', 'equals'];
            v_allowed_triggers := ARRAY['SCHEDULE'];
        ELSIF v_field_ref = 'student.grade_level' THEN
            v_field_type := 'string';
            v_allowed_ops := ARRAY['equals', 'not_equals', 'in'];
            v_allowed_triggers := ARRAY['assessment.graded', 'SCHEDULE', 'MANUAL'];
        ELSIF v_field_ref = 'course.subject_name' THEN
            v_field_type := 'string';
            v_allowed_ops := ARRAY['equals', 'not_equals', 'contains'];
            v_allowed_triggers := ARRAY['assessment.graded', 'monthly_plan.approved', 'SCHEDULE', 'MANUAL'];
        ELSIF v_field_ref = 'teacher.auto_draft_opt_in' THEN
            v_field_type := 'boolean';
            v_allowed_ops := ARRAY['equals'];
            v_allowed_triggers := ARRAY['assessment.graded', 'SCHEDULE', 'MANUAL'];
        ELSIF v_field_ref = 'guardian.contact_status' THEN
            v_field_type := 'string';
            v_allowed_ops := ARRAY['equals', 'not_equals'];
            v_allowed_triggers := ARRAY['assessment.graded', 'MANUAL'];
        ELSIF v_field_ref = 'report.period_name' THEN
            v_field_type := 'string';
            v_allowed_ops := ARRAY['equals', 'not_equals', 'in'];
            v_allowed_triggers := ARRAY['pedagogical_report.approved', 'MANUAL'];
        ELSE
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Unknown condition field_ref %.', v_field_ref;
        END IF;

        -- 1. Validate operator is allowed for this specific field
        IF NOT (v_operator = ANY(v_allowed_ops)) THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Operator % is not allowed for field %.', v_operator, v_field_ref;
        END IF;

        -- 2. Validate trigger applicability
        IF NOT (p_trigger_identity = ANY(v_allowed_triggers)) THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Field % is not applicable to trigger %.', v_field_ref, p_trigger_identity;
        END IF;

        -- 3. Validate value type compatibility
        IF v_operator IN ('in', 'not_in') THEN
            IF v_val_type <> 'array' OR jsonb_array_length(v_val) = 0 THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: Operator % for field % requires a non-empty array value.', v_operator, v_field_ref;
            END IF;
            FOR v_elem IN SELECT * FROM jsonb_array_elements(v_val)
            LOOP
                IF jsonb_typeof(v_elem) <> v_field_type THEN
                    RAISE EXCEPTION 'CONTRACT_VIOLATION: Array element type mismatch for field %. Expected %, received %.', v_field_ref, v_field_type, jsonb_typeof(v_elem);
                END IF;
            END LOOP;
        ELSE
            IF v_val_type <> v_field_type THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: Value type mismatch for field %. Expected %, received %.', v_field_ref, v_field_type, v_val_type;
            END IF;
        END IF;

    ELSE
        RAISE EXCEPTION 'CONTRACT_VIOLATION: Invalid condition node_type %.', v_node_type;
    END IF;

    RETURN v_running_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_automation_definition_version_contract()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_step JSONB;
    v_key TEXT;
    v_action_type TEXT;
    v_action_ver TEXT;
    v_trigger_type TEXT;
    v_event_type TEXT;
    v_trigger_identity TEXT;
    v_policy JSONB;
    v_manual_id TEXT;
    v_mapping JSONB;
    v_total_nodes INT := 1;
    v_valid_event_types TEXT[] := ARRAY[
        'assessment.graded',
        'monthly_plan.approved',
        'pedagogical_report.approved',
        'test_prep.generated',
        'reinforcement.suggested'
    ];
    v_valid_action_types TEXT[] := ARRAY[
        'reinforcement.draft_exercises',
        'communication.draft_guardian_message',
        'test_prep.generate_formative_quiz',
        'alert.create_teacher_alert',
        'task.create_teacher_task'
    ];
BEGIN
    -- 1. Validate Trigger
    IF NEW.trigger IS NULL OR jsonb_typeof(NEW.trigger) <> 'object' OR NOT (NEW.trigger ? 'trigger_type') THEN
        RAISE EXCEPTION 'CONTRACT_VIOLATION: Version trigger must contain trigger_type.';
    END IF;

    v_trigger_type := NEW.trigger->>'trigger_type';
    IF v_trigger_type NOT IN ('DOMAIN_EVENT', 'SCHEDULE', 'MANUAL') THEN
        RAISE EXCEPTION 'CONTRACT_VIOLATION: Invalid trigger_type %.', v_trigger_type;
    END IF;

    IF v_trigger_type = 'DOMAIN_EVENT' THEN
        FOR v_key IN SELECT jsonb_object_keys(NEW.trigger)
        LOOP
            IF v_key NOT IN ('trigger_type', 'event_type') THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: Additional property % is not allowed in DOMAIN_EVENT trigger.', v_key;
            END IF;
        END LOOP;

        v_event_type := NEW.trigger->>'event_type';
        IF v_event_type IS NULL OR NOT (v_event_type = ANY(v_valid_event_types)) THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Invalid domain event_type %.', v_event_type;
        END IF;
        v_trigger_identity := v_event_type;

    ELSIF v_trigger_type = 'SCHEDULE' THEN
        FOR v_key IN SELECT jsonb_object_keys(NEW.trigger)
        LOOP
            IF v_key NOT IN ('trigger_type', 'schedule_policy') THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: Additional property % is not allowed in SCHEDULE trigger.', v_key;
            END IF;
        END LOOP;

        v_trigger_identity := 'SCHEDULE';
        IF NOT (NEW.trigger ? 'schedule_policy') OR jsonb_typeof(NEW.trigger->'schedule_policy') <> 'object' THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: SCHEDULE trigger requires valid schedule_policy object.';
        END IF;

        v_policy := NEW.trigger->'schedule_policy';
        FOR v_key IN SELECT jsonb_object_keys(v_policy)
        LOOP
            IF v_key NOT IN ('expression', 'timezone', 'dst_semantics', 'missed_run_policy', 'overlap_policy', 'occurrence_identity_strategy') THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: Additional property % is not allowed in schedule_policy.', v_key;
            END IF;
        END LOOP;

        IF (v_policy->>'expression') IS NULL OR trim(v_policy->>'expression') = '' THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: schedule_policy requires non-empty expression.';
        END IF;
        IF (v_policy->>'timezone') IS NULL OR trim(v_policy->>'timezone') = '' THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: schedule_policy requires non-empty timezone.';
        END IF;
        IF (v_policy->>'dst_semantics') IS NULL OR (v_policy->>'dst_semantics') NOT IN ('WALL_CLOCK_TIME', 'UTC_OFFSET') THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Invalid dst_semantics in schedule_policy.';
        END IF;
        IF (v_policy->>'missed_run_policy') IS NULL OR (v_policy->>'missed_run_policy') NOT IN ('SKIP_MISSED_RUNS', 'CATCH_UP_LATEST') THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Invalid missed_run_policy in schedule_policy.';
        END IF;
        IF (v_policy->>'overlap_policy') IS NULL OR (v_policy->>'overlap_policy') NOT IN ('DISCARD_NEW', 'ENQUEUE') THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Invalid overlap_policy in schedule_policy.';
        END IF;
        IF (v_policy->>'occurrence_identity_strategy') IS NULL OR (v_policy->>'occurrence_identity_strategy') NOT IN ('SCHEDULED_TIME_BUCKET', 'SEQUENCE_TICK') THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Invalid occurrence_identity_strategy in schedule_policy.';
        END IF;

    ELSIF v_trigger_type = 'MANUAL' THEN
        FOR v_key IN SELECT jsonb_object_keys(NEW.trigger)
        LOOP
            IF v_key NOT IN ('trigger_type', 'manual_request_id') THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: Additional property % is not allowed in MANUAL trigger.', v_key;
            END IF;
        END LOOP;

        v_trigger_identity := 'MANUAL';
        v_manual_id := NEW.trigger->>'manual_request_id';
        IF v_manual_id IS NULL OR v_manual_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: manual_request_id must be a valid UUID format.';
        END IF;
    END IF;

    -- 2. Validate Condition Tree
    IF NEW.condition_tree IS NOT NULL AND jsonb_typeof(NEW.condition_tree) = 'object' AND NEW.condition_tree <> '{}'::jsonb THEN
        v_total_nodes := 1;
        PERFORM public.validate_condition_tree_recursive(NEW.condition_tree, v_trigger_identity, 1, v_total_nodes);
    END IF;

    -- 3. Validate Action Steps
    IF jsonb_typeof(NEW.action_steps) <> 'array' OR jsonb_array_length(NEW.action_steps) = 0 THEN
        RAISE EXCEPTION 'CONTRACT_VIOLATION: action_steps must be a non-empty array.';
    END IF;

    FOR v_step IN SELECT * FROM jsonb_array_elements(NEW.action_steps)
    LOOP
        IF jsonb_typeof(v_step) <> 'object' THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Action step must be a JSON object.';
        END IF;

        FOR v_key IN SELECT jsonb_object_keys(v_step)
        LOOP
            IF v_key NOT IN ('step_id', 'action_type', 'action_version', 'input_mapping', 'approval_preference', 'on_failure') THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: Additional property % is not allowed in action step.', v_key;
            END IF;
        END LOOP;

        IF (v_step->>'step_id') IS NULL OR trim(v_step->>'step_id') = '' THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Action step must specify non-empty step_id.';
        END IF;

        v_action_type := v_step->>'action_type';
        v_action_ver := v_step->>'action_version';

        IF v_action_type = 'export.generate_signed_pdf_download' THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Action export.generate_signed_pdf_download is DEFERRED_V1 and cannot be persisted in active versions.';
        END IF;
        IF v_action_type IS NULL OR NOT (v_action_type = ANY(v_valid_action_types)) THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Unknown action_type % in action_steps.', v_action_type;
        END IF;
        IF v_action_ver IS NULL OR v_action_ver <> '1.0.0' THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Action version % is unsupported. Expected 1.0.0.', v_action_ver;
        END IF;

        IF (v_step ? 'approval_preference') AND (v_step->>'approval_preference') NOT IN ('AUTO_ALLOWED', 'POLICY_OPTIONAL', 'ALWAYS_HUMAN_APPROVAL') THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Invalid approval_preference in action step.';
        END IF;
        IF (v_step ? 'on_failure') AND (v_step->>'on_failure') NOT IN ('HALT', 'CONTINUE', 'RETRY') THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Invalid on_failure in action step.';
        END IF;

        IF NOT (v_step ? 'input_mapping') OR jsonb_typeof(v_step->'input_mapping') <> 'object' THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Action step must contain input_mapping object.';
        END IF;

        v_mapping := v_step->'input_mapping';

        -- Validate input_mapping against exact frozen schema for each action
        IF v_action_type = 'reinforcement.draft_exercises' THEN
            FOR v_key IN SELECT jsonb_object_keys(v_mapping)
            LOOP
                IF v_key NOT IN ('student_id', 'objective_id') THEN
                    RAISE EXCEPTION 'CONTRACT_VIOLATION: Additional property % in input_mapping for reinforcement.draft_exercises.', v_key;
                END IF;
            END LOOP;
            IF NOT (v_mapping ? 'student_id') OR jsonb_typeof(v_mapping->'student_id') <> 'string' THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: reinforcement.draft_exercises requires string student_id.';
            END IF;
            IF NOT (v_mapping ? 'objective_id') OR jsonb_typeof(v_mapping->'objective_id') <> 'string' THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: reinforcement.draft_exercises requires string objective_id.';
            END IF;

        ELSIF v_action_type = 'communication.draft_guardian_message' THEN
            FOR v_key IN SELECT jsonb_object_keys(v_mapping)
            LOOP
                IF v_key NOT IN ('student_id', 'topic') THEN
                    RAISE EXCEPTION 'CONTRACT_VIOLATION: Additional property % in input_mapping for communication.draft_guardian_message.', v_key;
                END IF;
            END LOOP;
            IF NOT (v_mapping ? 'student_id') OR jsonb_typeof(v_mapping->'student_id') <> 'string' THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: communication.draft_guardian_message requires string student_id.';
            END IF;
            IF NOT (v_mapping ? 'topic') OR jsonb_typeof(v_mapping->'topic') <> 'string' THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: communication.draft_guardian_message requires string topic.';
            END IF;

        ELSIF v_action_type = 'test_prep.generate_formative_quiz' THEN
            FOR v_key IN SELECT jsonb_object_keys(v_mapping)
            LOOP
                IF v_key NOT IN ('course_id', 'topic') THEN
                    RAISE EXCEPTION 'CONTRACT_VIOLATION: Additional property % in input_mapping for test_prep.generate_formative_quiz.', v_key;
                END IF;
            END LOOP;
            IF NOT (v_mapping ? 'course_id') OR jsonb_typeof(v_mapping->'course_id') <> 'string' THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: test_prep.generate_formative_quiz requires string course_id.';
            END IF;
            IF NOT (v_mapping ? 'topic') OR jsonb_typeof(v_mapping->'topic') <> 'string' THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: test_prep.generate_formative_quiz requires string topic.';
            END IF;

        ELSIF v_action_type = 'alert.create_teacher_alert' THEN
            FOR v_key IN SELECT jsonb_object_keys(v_mapping)
            LOOP
                IF v_key NOT IN ('title', 'message', 'severity') THEN
                    RAISE EXCEPTION 'CONTRACT_VIOLATION: Additional property % in input_mapping for alert.create_teacher_alert.', v_key;
                END IF;
            END LOOP;
            IF NOT (v_mapping ? 'title') OR jsonb_typeof(v_mapping->'title') <> 'string' THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: alert.create_teacher_alert requires string title.';
            END IF;
            IF NOT (v_mapping ? 'message') OR jsonb_typeof(v_mapping->'message') <> 'string' THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: alert.create_teacher_alert requires string message.';
            END IF;
            IF (v_mapping ? 'severity') AND jsonb_typeof(v_mapping->'severity') <> 'string' THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: alert.create_teacher_alert severity must be a string.';
            END IF;

        ELSIF v_action_type = 'task.create_teacher_task' THEN
            FOR v_key IN SELECT jsonb_object_keys(v_mapping)
            LOOP
                IF v_key NOT IN ('task_text', 'due_date') THEN
                    RAISE EXCEPTION 'CONTRACT_VIOLATION: Additional property % in input_mapping for task.create_teacher_task.', v_key;
                END IF;
            END LOOP;
            IF NOT (v_mapping ? 'task_text') OR jsonb_typeof(v_mapping->'task_text') <> 'string' THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: task.create_teacher_task requires string task_text.';
            END IF;
            IF (v_mapping ? 'due_date') AND jsonb_typeof(v_mapping->'due_date') <> 'string' THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: task.create_teacher_task due_date must be a string.';
            END IF;
        END IF;
    END LOOP;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_def_version_contract ON public.automation_definition_versions;
CREATE TRIGGER trg_validate_def_version_contract
    BEFORE INSERT ON public.automation_definition_versions
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_automation_definition_version_contract();

-- ====================================================================
-- ATOMIC POSTGRESQL OUTBOX OPERATIONS (SECURITY DEFINER / SERVICE_ROLE ONLY)
-- ====================================================================

CREATE OR REPLACE FUNCTION public.claim_automation_outbox_event(
    p_worker_id TEXT,
    p_lease_duration_seconds INT DEFAULT 60
)
RETURNS TABLE (
    event_id UUID,
    event_type TEXT,
    event_version TEXT,
    schema_version TEXT,
    occurred_at TIMESTAMPTZ,
    producer TEXT,
    actor JSONB,
    ownership_scope TEXT,
    teacher_id UUID,
    aggregate_type TEXT,
    aggregate_id TEXT,
    reference_ids JSONB,
    minimal_facts JSONB,
    metadata JSONB,
    causation_id TEXT,
    correlation_id TEXT,
    origin_automation_execution_id UUID,
    automation_depth INT,
    status TEXT,
    attempt_count INT,
    leased_at TIMESTAMPTZ,
    leased_by TEXT,
    lease_expires_at TIMESTAMPTZ,
    next_attempt_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    lease_token TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_event_id UUID;
    v_now TIMESTAMPTZ := clock_timestamp();
    v_lease_expires TIMESTAMPTZ := v_now + (p_lease_duration_seconds || ' seconds')::INTERVAL;
    v_lease_token TEXT;
BEGIN
    IF p_worker_id IS NULL OR trim(p_worker_id) = '' THEN
        RAISE EXCEPTION 'MANDATORY_WORKER_ID: p_worker_id is required to claim outbox event.';
    END IF;

    SELECT e.event_id INTO v_event_id
    FROM public.automation_events e
    WHERE (
        (e.status = 'PENDING' AND e.next_attempt_at <= v_now)
        OR
        (e.status = 'PROCESSING' AND e.lease_expires_at < v_now)
    )
    ORDER BY e.next_attempt_at ASC, e.created_at ASC
    LIMIT 1
    FOR UPDATE SKIP LOCKED;

    IF v_event_id IS NULL THEN
        RETURN;
    END IF;

    v_lease_token := p_worker_id || ':' || gen_random_uuid()::text;

    RETURN QUERY
    UPDATE public.automation_events e
    SET
        status = 'PROCESSING',
        attempt_count = e.attempt_count + 1,
        leased_at = v_now,
        leased_by = p_worker_id,
        lease_expires_at = v_lease_expires,
        lease_token = v_lease_token,
        updated_at = v_now
    WHERE e.event_id = v_event_id
    RETURNING
        e.event_id,
        e.event_type,
        e.event_version,
        e.schema_version,
        e.occurred_at,
        e.producer,
        e.actor,
        e.ownership_scope,
        e.teacher_id,
        e.aggregate_type,
        e.aggregate_id,
        e.reference_ids,
        e.minimal_facts,
        e.metadata,
        e.causation_id,
        e.correlation_id,
        e.origin_automation_execution_id,
        e.automation_depth,
        e.status,
        e.attempt_count,
        e.leased_at,
        e.leased_by,
        e.lease_expires_at,
        e.next_attempt_at,
        e.created_at,
        e.updated_at,
        e.lease_token;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_automation_outbox_event(
    p_event_id UUID,
    p_worker_id TEXT,
    p_lease_token TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_updated_count INT;
BEGIN
    IF p_lease_token IS NULL OR trim(p_lease_token) = '' THEN
        RAISE EXCEPTION 'MANDATORY_LEASE_IDENTITY: p_lease_token is required to complete outbox event.';
    END IF;

    IF p_worker_id IS NULL OR trim(p_worker_id) = '' THEN
        RAISE EXCEPTION 'MANDATORY_WORKER_ID: p_worker_id is required to complete outbox event.';
    END IF;

    UPDATE public.automation_events
    SET
        status = 'DELIVERED',
        lease_expires_at = NULL,
        leased_by = NULL,
        lease_token = NULL,
        updated_at = clock_timestamp()
    WHERE event_id = p_event_id
      AND status = 'PROCESSING'
      AND leased_by = p_worker_id
      AND lease_token = p_lease_token;

    GET DIAGNOSTICS v_updated_count = ROW_COUNT;
    RETURN v_updated_count > 0;
END;
$$;

CREATE OR REPLACE FUNCTION public.fail_automation_outbox_event(
    p_event_id UUID,
    p_worker_id TEXT,
    p_lease_token TEXT,
    p_max_attempts INT DEFAULT 5,
    p_backoff_seconds INT DEFAULT 5
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_updated_count INT;
BEGIN
    IF p_lease_token IS NULL OR trim(p_lease_token) = '' THEN
        RAISE EXCEPTION 'MANDATORY_LEASE_IDENTITY: p_lease_token is required to fail outbox event.';
    END IF;

    IF p_worker_id IS NULL OR trim(p_worker_id) = '' THEN
        RAISE EXCEPTION 'MANDATORY_WORKER_ID: p_worker_id is required to fail outbox event.';
    END IF;

    UPDATE public.automation_events
    SET
        status = CASE WHEN attempt_count >= p_max_attempts THEN 'DEAD_LETTER' ELSE 'PENDING' END,
        lease_expires_at = NULL,
        leased_by = NULL,
        lease_token = NULL,
        next_attempt_at = CASE
            WHEN attempt_count >= p_max_attempts THEN next_attempt_at
            ELSE clock_timestamp() + (p_backoff_seconds * attempt_count || ' seconds')::INTERVAL
        END,
        updated_at = clock_timestamp()
    WHERE event_id = p_event_id
      AND status = 'PROCESSING'
      AND leased_by = p_worker_id
      AND lease_token = p_lease_token;

    GET DIAGNOSTICS v_updated_count = ROW_COUNT;
    RETURN v_updated_count > 0;
END;
$$;

-- ====================================================================
-- REVOKE FUNCTION EXECUTION FROM PUBLIC, ANON, AUTHENTICATED
-- GRANT EXECUTE TO service_role ONLY
-- ====================================================================

REVOKE ALL ON FUNCTION public.claim_automation_outbox_event(TEXT, INT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_automation_outbox_event(TEXT, INT) FROM anon;
REVOKE ALL ON FUNCTION public.claim_automation_outbox_event(TEXT, INT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.claim_automation_outbox_event(TEXT, INT) TO service_role;

REVOKE ALL ON FUNCTION public.complete_automation_outbox_event(UUID, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.complete_automation_outbox_event(UUID, TEXT, TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.complete_automation_outbox_event(UUID, TEXT, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.complete_automation_outbox_event(UUID, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.fail_automation_outbox_event(UUID, TEXT, TEXT, INT, INT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fail_automation_outbox_event(UUID, TEXT, TEXT, INT, INT) FROM anon;
REVOKE ALL ON FUNCTION public.fail_automation_outbox_event(UUID, TEXT, TEXT, INT, INT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.fail_automation_outbox_event(UUID, TEXT, TEXT, INT, INT) TO service_role;

-- ====================================================================
-- INDEXES FOR PERFORMANCE, OUTBOX CLAIM & IDEMPOTENCY
-- ====================================================================

-- automation_definitions
CREATE INDEX IF NOT EXISTS idx_automation_definitions_teacher_id ON public.automation_definitions(teacher_id);
CREATE INDEX IF NOT EXISTS idx_automation_definitions_status ON public.automation_definitions(status);

-- automation_definition_versions
CREATE INDEX IF NOT EXISTS idx_automation_def_versions_def_id ON public.automation_definition_versions(definition_id);

-- automation_events (Outbox claim queue index)
CREATE INDEX IF NOT EXISTS idx_automation_events_outbox_claim ON public.automation_events(status, next_attempt_at)
    WHERE status IN ('PENDING', 'PROCESSING');
CREATE INDEX IF NOT EXISTS idx_automation_events_teacher_id ON public.automation_events(teacher_id);
CREATE INDEX IF NOT EXISTS idx_automation_events_correlation ON public.automation_events(correlation_id);

-- automation_executions
CREATE INDEX IF NOT EXISTS idx_automation_executions_teacher_id ON public.automation_executions(teacher_id);
CREATE INDEX IF NOT EXISTS idx_automation_executions_def_id ON public.automation_executions(definition_id);
CREATE INDEX IF NOT EXISTS idx_automation_executions_status ON public.automation_executions(status);
CREATE INDEX IF NOT EXISTS idx_automation_executions_correlation ON public.automation_executions(correlation_id);

-- automation_execution_steps
CREATE INDEX IF NOT EXISTS idx_automation_steps_execution_id ON public.automation_execution_steps(execution_id);
CREATE INDEX IF NOT EXISTS idx_automation_steps_status ON public.automation_execution_steps(status);
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_or_completed_step_commit ON public.automation_execution_steps(execution_id, step_id)
    WHERE status IN ('COMMITTING', 'COMPLETED');

-- automation_approvals
CREATE INDEX IF NOT EXISTS idx_automation_approvals_teacher_status ON public.automation_approvals(teacher_id, status);
CREATE INDEX IF NOT EXISTS idx_automation_approvals_execution_id ON public.automation_approvals(execution_id);

-- ====================================================================
-- ROW-LEVEL SECURITY (RLS) POLICIES — FAIL CLOSED
-- ====================================================================

ALTER TABLE public.automation_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_definition_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_execution_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_approvals ENABLE ROW LEVEL SECURITY;

-- 1. automation_definitions RLS
DROP POLICY IF EXISTS "auto_def_select_own" ON public.automation_definitions;
DROP POLICY IF EXISTS "auto_def_insert_own" ON public.automation_definitions;
DROP POLICY IF EXISTS "auto_def_update_own" ON public.automation_definitions;
DROP POLICY IF EXISTS "auto_def_delete_own" ON public.automation_definitions;

CREATE POLICY "auto_def_select_own" ON public.automation_definitions
    FOR SELECT USING (auth.uid() = teacher_id);

CREATE POLICY "auto_def_insert_own" ON public.automation_definitions
    FOR INSERT WITH CHECK (auth.uid() = teacher_id);

CREATE POLICY "auto_def_update_own" ON public.automation_definitions
    FOR UPDATE USING (auth.uid() = teacher_id) WITH CHECK (auth.uid() = teacher_id);

CREATE POLICY "auto_def_delete_own" ON public.automation_definitions
    FOR DELETE USING (auth.uid() = teacher_id);

-- 2. automation_definition_versions RLS
DROP POLICY IF EXISTS "auto_def_ver_select_own" ON public.automation_definition_versions;
DROP POLICY IF EXISTS "auto_def_ver_insert_own" ON public.automation_definition_versions;
DROP POLICY IF EXISTS "auto_def_ver_update_own" ON public.automation_definition_versions;
DROP POLICY IF EXISTS "auto_def_ver_delete_own" ON public.automation_definition_versions;

CREATE POLICY "auto_def_ver_select_own" ON public.automation_definition_versions
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.automation_definitions d
            WHERE d.id = automation_definition_versions.definition_id
              AND d.teacher_id = auth.uid()
        )
    );

CREATE POLICY "auto_def_ver_insert_own" ON public.automation_definition_versions
    FOR INSERT WITH CHECK (
        auth.uid() = created_by AND
        EXISTS (
            SELECT 1 FROM public.automation_definitions d
            WHERE d.id = automation_definition_versions.definition_id
              AND d.teacher_id = auth.uid()
        )
    );

CREATE POLICY "auto_def_ver_update_own" ON public.automation_definition_versions
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM public.automation_definitions d
            WHERE d.id = automation_definition_versions.definition_id
              AND d.teacher_id = auth.uid()
        )
    ) WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.automation_definitions d
            WHERE d.id = automation_definition_versions.definition_id
              AND d.teacher_id = auth.uid()
        )
    );

CREATE POLICY "auto_def_ver_delete_own" ON public.automation_definition_versions
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM public.automation_definitions d
            WHERE d.id = automation_definition_versions.definition_id
              AND d.teacher_id = auth.uid()
        )
    );

-- 3. automation_events RLS
DROP POLICY IF EXISTS "auto_events_select_own" ON public.automation_events;
DROP POLICY IF EXISTS "auto_events_insert_own" ON public.automation_events;
DROP POLICY IF EXISTS "auto_events_update_own" ON public.automation_events;
DROP POLICY IF EXISTS "auto_events_delete_own" ON public.automation_events;

CREATE POLICY "auto_events_select_own" ON public.automation_events
    FOR SELECT USING (auth.uid() = teacher_id);

CREATE POLICY "auto_events_insert_own" ON public.automation_events
    FOR INSERT WITH CHECK (auth.uid() = teacher_id);

CREATE POLICY "auto_events_update_own" ON public.automation_events
    FOR UPDATE USING (auth.uid() = teacher_id) WITH CHECK (auth.uid() = teacher_id);

CREATE POLICY "auto_events_delete_own" ON public.automation_events
    FOR DELETE USING (auth.uid() = teacher_id);

-- 4. automation_executions RLS
DROP POLICY IF EXISTS "auto_exec_select_own" ON public.automation_executions;
DROP POLICY IF EXISTS "auto_exec_insert_own" ON public.automation_executions;
DROP POLICY IF EXISTS "auto_exec_update_own" ON public.automation_executions;
DROP POLICY IF EXISTS "auto_exec_delete_own" ON public.automation_executions;

CREATE POLICY "auto_exec_select_own" ON public.automation_executions
    FOR SELECT USING (auth.uid() = teacher_id);

CREATE POLICY "auto_exec_insert_own" ON public.automation_executions
    FOR INSERT WITH CHECK (
        auth.uid() = teacher_id AND
        EXISTS (
            SELECT 1 FROM public.automation_definitions d
            WHERE d.id = automation_executions.definition_id
              AND d.teacher_id = auth.uid()
        ) AND
        EXISTS (
            SELECT 1 FROM public.automation_definition_versions v
            WHERE v.id = automation_executions.definition_version_id
              AND v.definition_id = automation_executions.definition_id
        )
    );

CREATE POLICY "auto_exec_update_own" ON public.automation_executions
    FOR UPDATE USING (auth.uid() = teacher_id) WITH CHECK (auth.uid() = teacher_id);

CREATE POLICY "auto_exec_delete_own" ON public.automation_executions
    FOR DELETE USING (auth.uid() = teacher_id);

-- 5. automation_execution_steps RLS
DROP POLICY IF EXISTS "auto_steps_select_own" ON public.automation_execution_steps;
DROP POLICY IF EXISTS "auto_steps_insert_own" ON public.automation_execution_steps;
DROP POLICY IF EXISTS "auto_steps_update_own" ON public.automation_execution_steps;
DROP POLICY IF EXISTS "auto_steps_delete_own" ON public.automation_execution_steps;

CREATE POLICY "auto_steps_select_own" ON public.automation_execution_steps
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.automation_executions e
            WHERE e.execution_id = automation_execution_steps.execution_id
              AND e.teacher_id = auth.uid()
        )
    );

CREATE POLICY "auto_steps_insert_own" ON public.automation_execution_steps
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.automation_executions e
            WHERE e.execution_id = automation_execution_steps.execution_id
              AND e.teacher_id = auth.uid()
        )
    );

CREATE POLICY "auto_steps_update_own" ON public.automation_execution_steps
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM public.automation_executions e
            WHERE e.execution_id = automation_execution_steps.execution_id
              AND e.teacher_id = auth.uid()
        )
    ) WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.automation_executions e
            WHERE e.execution_id = automation_execution_steps.execution_id
              AND e.teacher_id = auth.uid()
        )
    );

CREATE POLICY "auto_steps_delete_own" ON public.automation_execution_steps
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM public.automation_executions e
            WHERE e.execution_id = automation_execution_steps.execution_id
              AND e.teacher_id = auth.uid()
        )
    );

-- 6. automation_approvals RLS
DROP POLICY IF EXISTS "auto_appr_select_own" ON public.automation_approvals;
DROP POLICY IF EXISTS "auto_appr_insert_own" ON public.automation_approvals;
DROP POLICY IF EXISTS "auto_appr_update_own" ON public.automation_approvals;
DROP POLICY IF EXISTS "auto_appr_delete_own" ON public.automation_approvals;

CREATE POLICY "auto_appr_select_own" ON public.automation_approvals
    FOR SELECT USING (auth.uid() = teacher_id);

CREATE POLICY "auto_appr_insert_own" ON public.automation_approvals
    FOR INSERT WITH CHECK (
        auth.uid() = teacher_id AND
        EXISTS (
            SELECT 1 FROM public.automation_executions e
            WHERE e.execution_id = automation_approvals.execution_id
              AND e.teacher_id = auth.uid()
        )
    );

CREATE POLICY "auto_appr_update_own" ON public.automation_approvals
    FOR UPDATE USING (auth.uid() = teacher_id) WITH CHECK (auth.uid() = teacher_id);

CREATE POLICY "auto_appr_delete_own" ON public.automation_approvals
    FOR DELETE USING (auth.uid() = teacher_id);

-- ====================================================================
-- EXPLICIT LEAST-PRIVILEGE GRANTS
-- ====================================================================

-- 1. Revoke all from anon
REVOKE ALL ON TABLE
    public.automation_definitions,
    public.automation_definition_versions,
    public.automation_events,
    public.automation_executions,
    public.automation_execution_steps,
    public.automation_approvals
FROM anon;

-- 2. Grant DML to authenticated and service_role
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    public.automation_definitions,
    public.automation_definition_versions,
    public.automation_events,
    public.automation_executions,
    public.automation_execution_steps,
    public.automation_approvals
TO authenticated, service_role;
