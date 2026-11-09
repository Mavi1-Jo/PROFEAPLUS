-- ====================================================================
-- P0-04 — Automation Hub: Registry Contract Alignment (Hardened)
-- Updates validate_automation_definition_version_contract to support
-- all 29 flow templates from FLOW_TEMPLATE_REGISTRY, preserving full
-- fail-closed contract parity with Migration 70.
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
    v_mapping JSONB;
    v_total_nodes INT := 1;
    v_valid_event_types TEXT[] := ARRAY[
        'assessment.graded',
        'monthly_plan.approved',
        'pedagogical_report.approved',
        'test_prep.generated',
        'reinforcement.suggested',
        'resource.published',
        'meeting.scheduled',
        'test_prep.created',
        'task.overdue',
        'low_performance.detected',
        'absence.detected',
        'unit.completed',
        'incident.reported',
        'syllabus.updated',
        'project.created'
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
        'meeting.generate_summary',
        'meeting.schedule_followup',
        'meeting.coordinate_followup'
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
    IF NEW.condition_tree IS NOT NULL 
       AND jsonb_typeof(NEW.condition_tree) = 'object' 
       AND NEW.condition_tree <> '{}'::jsonb THEN
        -- If it is an empty group { node_type: 'GROUP', children: [] }, validate its structure fail-closed
        IF (NEW.condition_tree->>'node_type') = 'GROUP' AND (NEW.condition_tree ? 'children') AND jsonb_array_length(NEW.condition_tree->'children') = 0 THEN
            FOR v_key IN SELECT jsonb_object_keys(NEW.condition_tree)
            LOOP
                IF v_key NOT IN ('node_type', 'operator', 'children') THEN
                    RAISE EXCEPTION 'CONTRACT_VIOLATION: Additional property % is not allowed in GROUP condition node.', v_key;
                END IF;
            END LOOP;
            IF (NEW.condition_tree->>'operator') NOT IN ('AND', 'OR') THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: Group operator must be AND or OR.';
            END IF;
        ELSE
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

        IF v_action_type = 'communication.draft_course_message' THEN
            IF v_action_ver IS NULL OR v_action_ver NOT IN ('1.0.0', '2.0.0') THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: Action version % is unsupported for communication.draft_course_message. Expected 1.0.0 or 2.0.0.', v_action_ver;
            END IF;
        ELSE
            IF v_action_ver IS NULL OR v_action_ver <> '1.0.0' THEN
                RAISE EXCEPTION 'CONTRACT_VIOLATION: Action version % is unsupported. Expected 1.0.0.', v_action_ver;
            END IF;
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
