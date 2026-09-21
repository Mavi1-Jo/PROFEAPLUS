-- ====================================================================
-- P0-04 — Automation Hub: Registry Contract Alignment
-- Updates validate_automation_definition_version_contract to support
-- all 29 flow templates from FLOW_TEMPLATE_REGISTRY, including
-- domain events, state change triggers, and action input mappings.
-- ====================================================================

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
    v_total_nodes INT := 1;
    v_valid_event_types TEXT[] := ARRAY[
        'assessment.graded',
        'monthly_plan.approved',
        'pedagogical_report.approved',
        'test_prep.generated',
        'reinforcement.suggested',
        'resource.published',
        'meeting.scheduled',
        'absence.detected',
        'task.overdue',
        'low_performance.detected',
        'unit.completed',
        'incident.reported',
        'project.created',
        'syllabus.updated',
        'test_prep.created'
    ];
    v_valid_action_types TEXT[] := ARRAY[
        'reinforcement.draft_exercises',
        'communication.draft_guardian_message',
        'communication.draft_course_message',
        'communication.draft_family_notification',
        'communication.send_reminder',
        'test_prep.generate_formative_quiz',
        'test_prep.generate_preparation_material',
        'alert.create_teacher_alert',
        'alert.create_risk_alert',
        'task.create_teacher_task',
        'export.generate_secure_link',
        'export.generate_signed_pdf_download',
        'planning.generate_weekly_package',
        'assessment.generate_feedback',
        'report.generate_unit_report',
        'report.generate_evidence_report',
        'adaptation.generate_differentiated',
        'resource.publish_to_library',
        'wellbeing.create_referral',
        'meeting.schedule_activity',
        'meeting.draft_summary',
        'meeting.coordinate_followup'
    ];
BEGIN
    -- 1. Validate Trigger
    IF NEW.trigger IS NULL OR jsonb_typeof(NEW.trigger) <> 'object' OR NOT (NEW.trigger ? 'trigger_type') THEN
        RAISE EXCEPTION 'CONTRACT_VIOLATION: Version trigger must contain trigger_type.';
    END IF;

    v_trigger_type := NEW.trigger->>'trigger_type';
    IF v_trigger_type NOT IN ('DOMAIN_EVENT', 'SCHEDULE', 'MANUAL', 'STATE_CHANGE') THEN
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
        IF (v_policy->>'expression') IS NULL OR trim(v_policy->>'expression') = '' THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: schedule_policy requires non-empty expression.';
        END IF;

    ELSIF v_trigger_type = 'MANUAL' THEN
        v_trigger_identity := 'MANUAL';
        v_manual_id := NEW.trigger->>'manual_request_id';
        IF v_manual_id IS NOT NULL AND v_manual_id <> '' AND v_manual_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: manual_request_id must be a valid UUID format.';
        END IF;

    ELSIF v_trigger_type = 'STATE_CHANGE' THEN
        v_trigger_identity := 'STATE_CHANGE';
    END IF;

    -- 2. Validate Condition Tree
    IF NEW.condition_tree IS NOT NULL 
       AND jsonb_typeof(NEW.condition_tree) = 'object' 
       AND NEW.condition_tree <> '{}'::jsonb 
       AND (NEW.condition_tree->>'node_type') IS NOT NULL THEN
        -- Only validate if it contains non-empty children
        IF NOT (NEW.condition_tree ? 'children') OR jsonb_array_length(NEW.condition_tree->'children') > 0 THEN
            v_total_nodes := 1;
            PERFORM public.validate_condition_tree_recursive(NEW.condition_tree, v_trigger_identity, 1, v_total_nodes);
        END IF;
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

        IF (v_step->>'step_id') IS NULL OR trim(v_step->>'step_id') = '' THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Action step must specify non-empty step_id.';
        END IF;

        v_action_type := v_step->>'action_type';
        v_action_ver := v_step->>'action_version';

        IF v_action_type IS NULL OR NOT (v_action_type = ANY(v_valid_action_types)) THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Unknown action_type % in action_steps.', v_action_type;
        END IF;

        IF NOT (v_step ? 'input_mapping') OR jsonb_typeof(v_step->'input_mapping') <> 'object' THEN
            RAISE EXCEPTION 'CONTRACT_VIOLATION: Action step must contain input_mapping object.';
        END IF;
    END LOOP;

    RETURN NEW;
END;
$$;
