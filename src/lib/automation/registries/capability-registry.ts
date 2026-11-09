/**
 * PROFE A+ — Capability Registry
 * Per Prompt Maestro v18 §136
 * Self-describing registry of all flow engine capabilities.
 * Each capability declares: identifier, input, output, permission,
 * tenant, risk, side effect, retry, idempotency, preview, AI dependency,
 * integration dependency, audit.
 */

import type {
  ActionType,
  CapabilityRegistryEntry,
  RiskTier,
} from '../types';

/**
 * Complete capability registry for all automation actions.
 * Covers MF01-12, RF01-14, HERO01-03 action types.
 */
export const CAPABILITY_REGISTRY: Record<string, CapabilityRegistryEntry> = {
  // ── Communication Capabilities ──────────────────────────────

  'communication.draft_course_message': {
    capability_id: 'communication.draft_course_message',
    display_name: 'Borrador mensaje al curso',
    description: 'Generates a draft course message using course context and templates. MF01/MF02/MF07.',
    input_schema: {
      type: 'object',
      properties: {
        course_id: { type: 'string' },
        template_id: { type: 'string' },
        context_data: { type: 'object' },
        channel: { type: 'string', enum: ['platform', 'email', 'whatsapp', 'app'] },
      },
      required: ['course_id'],
    },
    output_schema: {
      type: 'object',
      properties: {
        draft_content: { type: 'string' },
        recipients: { type: 'array' },
        channel: { type: 'string' },
        attachments: { type: 'array' },
      },
    },
    required_permissions: ['messages.create', 'courses.read'],
    tenant_scoped: true,
    risk_tier: 'R1',
    side_effects: [
      { type: 'DB_MUTATION', reversible: true, description: 'Creates draft message record' },
    ],
    retry_policy: { max_attempts: 2, backoff_strategy: 'EXPONENTIAL', base_delay_ms: 1000, max_delay_ms: 10000 },
    idempotency_supported: true,
    preview_supported: true,
    ai_dependency: true,
    integration_dependency: null,
    audit_required: true,
    action_type: 'communication.draft_course_message',
    action_version: '2.0.0',
  },

  'communication.draft_guardian_message': {
    capability_id: 'communication.draft_guardian_message',
    display_name: 'Borrador mensaje a familias',
    description: 'Generates a draft family/guardian message. Requires teacher approval before sending. MF05.',
    input_schema: {
      type: 'object',
      properties: {
        student_ids: { type: 'array' },
        template_id: { type: 'string' },
        reason: { type: 'string' },
      },
      required: ['student_ids'],
    },
    output_schema: {
      type: 'object',
      properties: {
        draft_content: { type: 'string' },
        recipients: { type: 'array' },
        requires_consent: { type: 'boolean' },
      },
    },
    required_permissions: ['messages.create', 'students.read', 'guardians.contact'],
    tenant_scoped: true,
    risk_tier: 'R2',
    side_effects: [
      { type: 'DB_MUTATION', reversible: true, description: 'Creates draft guardian message' },
    ],
    retry_policy: { max_attempts: 2, backoff_strategy: 'EXPONENTIAL', base_delay_ms: 1000, max_delay_ms: 10000 },
    idempotency_supported: true,
    preview_supported: true,
    ai_dependency: true,
    integration_dependency: null,
    audit_required: true,
    action_type: 'communication.draft_guardian_message',
    action_version: '2.0.0',
  },

  'communication.draft_family_notification': {
    capability_id: 'communication.draft_family_notification',
    display_name: 'Notificación a familias',
    description: 'Drafts family notification for low performance, absence, etc. RF05. Requires governance.',
    input_schema: {
      type: 'object',
      properties: {
        student_ids: { type: 'array' },
        alert_type: { type: 'string' },
        context: { type: 'object' },
      },
      required: ['student_ids', 'alert_type'],
    },
    output_schema: {
      type: 'object',
      properties: {
        draft_content: { type: 'string' },
        recipients: { type: 'array' },
        urgency: { type: 'string' },
      },
    },
    required_permissions: ['messages.create', 'students.read', 'guardians.contact'],
    tenant_scoped: true,
    risk_tier: 'R2',
    side_effects: [
      { type: 'DB_MUTATION', reversible: true, description: 'Creates draft notification' },
    ],
    retry_policy: { max_attempts: 2, backoff_strategy: 'EXPONENTIAL', base_delay_ms: 1000, max_delay_ms: 10000 },
    idempotency_supported: true,
    preview_supported: true,
    ai_dependency: true,
    integration_dependency: null,
    audit_required: true,
    action_type: 'communication.draft_family_notification',
    action_version: '2.0.0',
  },

  'communication.send_reminder': {
    capability_id: 'communication.send_reminder',
    display_name: 'Enviar recordatorio',
    description: 'Sends a reminder about pending tasks/dates. MF04. Subject to consent, quiet hours, frequency caps.',
    input_schema: {
      type: 'object',
      properties: {
        target_ids: { type: 'array' },
        reminder_type: { type: 'string' },
        deadline: { type: 'string' },
      },
      required: ['target_ids', 'reminder_type'],
    },
    output_schema: {
      type: 'object',
      properties: {
        sent_count: { type: 'number' },
        skipped_quiet_hours: { type: 'number' },
        skipped_opt_out: { type: 'number' },
      },
    },
    required_permissions: ['messages.send', 'students.read'],
    tenant_scoped: true,
    risk_tier: 'R1',
    side_effects: [
      { type: 'NOTIFICATION', reversible: false, description: 'Sends reminder notification' },
      { type: 'DB_MUTATION', reversible: true, description: 'Records delivery status' },
    ],
    retry_policy: { max_attempts: 3, backoff_strategy: 'EXPONENTIAL', base_delay_ms: 2000, max_delay_ms: 30000 },
    idempotency_supported: true,
    preview_supported: true,
    ai_dependency: false,
    integration_dependency: null,
    audit_required: true,
    action_type: 'communication.send_reminder',
    action_version: '2.0.0',
  },

  // ── Assessment & Feedback Capabilities ──────────────────────

  'assessment.generate_feedback': {
    capability_id: 'assessment.generate_feedback',
    display_name: 'Generar feedback',
    description: 'Generates individual/group feedback from corrected assessment. MF03/RF06. Teacher reviews before sharing.',
    input_schema: {
      type: 'object',
      properties: {
        evaluation_id: { type: 'string' },
        feedback_type: { type: 'string', enum: ['individual', 'group', 'both'] },
      },
      required: ['evaluation_id'],
    },
    output_schema: {
      type: 'object',
      properties: {
        individual_feedback: { type: 'array' },
        group_feedback: { type: 'string' },
        common_errors: { type: 'array' },
        reinforcement_suggestions: { type: 'array' },
      },
    },
    required_permissions: ['evaluations.read', 'feedback.create'],
    tenant_scoped: true,
    risk_tier: 'R1',
    side_effects: [
      { type: 'DB_MUTATION', reversible: true, description: 'Creates draft feedback records' },
      { type: 'AI_CALL', reversible: true, description: 'AI generates feedback content' },
    ],
    retry_policy: { max_attempts: 2, backoff_strategy: 'EXPONENTIAL', base_delay_ms: 1000, max_delay_ms: 10000 },
    idempotency_supported: true,
    preview_supported: true,
    ai_dependency: true,
    integration_dependency: null,
    audit_required: true,
    action_type: 'assessment.generate_feedback',
    action_version: '2.0.0',
  },

  // ── Alert & Risk Capabilities ───────────────────────────────

  'alert.create_teacher_alert': {
    capability_id: 'alert.create_teacher_alert',
    display_name: 'Alerta docente',
    description: 'Creates an alert for the teacher. MF05.',
    input_schema: {
      type: 'object',
      properties: {
        alert_type: { type: 'string' },
        student_ids: { type: 'array' },
        message: { type: 'string' },
        severity: { type: 'string', enum: ['info', 'warning', 'critical'] },
      },
      required: ['alert_type', 'message'],
    },
    output_schema: {
      type: 'object',
      properties: { alert_id: { type: 'string' } },
    },
    required_permissions: ['alerts.create'],
    tenant_scoped: true,
    risk_tier: 'R0',
    side_effects: [
      { type: 'DB_MUTATION', reversible: true, description: 'Creates alert record' },
    ],
    retry_policy: { max_attempts: 3, backoff_strategy: 'FIXED', base_delay_ms: 500, max_delay_ms: 5000 },
    idempotency_supported: true,
    preview_supported: false,
    ai_dependency: false,
    integration_dependency: null,
    audit_required: true,
    action_type: 'alert.create_teacher_alert',
    action_version: '1.0.0',
  },

  'alert.create_risk_alert': {
    capability_id: 'alert.create_risk_alert',
    display_name: 'Alerta de riesgo',
    description: 'Creates a multi-factor risk alert. MF09: combines low_performance + absence + pending_tasks.',
    input_schema: {
      type: 'object',
      properties: {
        student_id: { type: 'string' },
        risk_factors: { type: 'array' },
        risk_score: { type: 'number' },
        contributing_signals: {
          type: 'object',
          properties: {
            low_performance: { type: 'boolean' },
            absences: { type: 'number' },
            pending_tasks: { type: 'number' },
          },
        },
      },
      required: ['student_id', 'risk_factors'],
    },
    output_schema: {
      type: 'object',
      properties: {
        alert_id: { type: 'string' },
        intervention_plan_draft: { type: 'string' },
      },
    },
    required_permissions: ['alerts.create', 'students.read', 'evaluations.read'],
    tenant_scoped: true,
    risk_tier: 'R1',
    side_effects: [
      { type: 'DB_MUTATION', reversible: true, description: 'Creates risk alert with intervention plan draft' },
    ],
    retry_policy: { max_attempts: 2, backoff_strategy: 'EXPONENTIAL', base_delay_ms: 1000, max_delay_ms: 10000 },
    idempotency_supported: true,
    preview_supported: true,
    ai_dependency: true,
    integration_dependency: null,
    audit_required: true,
    action_type: 'alert.create_risk_alert',
    action_version: '2.0.0',
  },

  // ── Planning & Preparation Capabilities ─────────────────────

  'planning.generate_weekly_package': {
    capability_id: 'planning.generate_weekly_package',
    display_name: 'Paquete semanal',
    description: 'Generates weekly planning package with materials, checklist, and reminders. RF02.',
    input_schema: {
      type: 'object',
      properties: {
        monthly_plan_id: { type: 'string' },
        week_number: { type: 'number' },
      },
      required: ['monthly_plan_id', 'week_number'],
    },
    output_schema: {
      type: 'object',
      properties: {
        weekly_activities: { type: 'array' },
        materials: { type: 'array' },
        checklist: { type: 'array' },
      },
    },
    required_permissions: ['planning.read', 'planning.write'],
    tenant_scoped: true,
    risk_tier: 'R1',
    side_effects: [
      { type: 'DB_MUTATION', reversible: true, description: 'Creates weekly package draft' },
      { type: 'AI_CALL', reversible: true, description: 'AI generates activity content' },
    ],
    retry_policy: { max_attempts: 2, backoff_strategy: 'EXPONENTIAL', base_delay_ms: 1000, max_delay_ms: 10000 },
    idempotency_supported: true,
    preview_supported: true,
    ai_dependency: true,
    integration_dependency: null,
    audit_required: true,
    action_type: 'planning.generate_weekly_package',
    action_version: '2.0.0',
  },

  'test_prep.generate_preparation_material': {
    capability_id: 'test_prep.generate_preparation_material',
    display_name: 'Material de preparación',
    description: 'Generates study material from syllabus/test objectives. MF01.',
    input_schema: {
      type: 'object',
      properties: {
        test_prep_id: { type: 'string' },
        syllabus_data: { type: 'object' },
      },
      required: ['test_prep_id'],
    },
    output_schema: {
      type: 'object',
      properties: {
        material_content: { type: 'string' },
        resource_links: { type: 'array' },
      },
    },
    required_permissions: ['test_prep.read', 'resources.create'],
    tenant_scoped: true,
    risk_tier: 'R1',
    side_effects: [
      { type: 'DB_MUTATION', reversible: true, description: 'Creates preparation material draft' },
      { type: 'AI_CALL', reversible: true, description: 'AI generates study material' },
    ],
    retry_policy: { max_attempts: 2, backoff_strategy: 'EXPONENTIAL', base_delay_ms: 1000, max_delay_ms: 10000 },
    idempotency_supported: true,
    preview_supported: true,
    ai_dependency: true,
    integration_dependency: null,
    audit_required: true,
    action_type: 'test_prep.generate_preparation_material',
    action_version: '2.0.0',
  },

  // ── Reinforcement ───────────────────────────────────────────

  'reinforcement.draft_exercises': {
    capability_id: 'reinforcement.draft_exercises',
    display_name: 'Ejercicios de refuerzo',
    description: 'Drafts reinforcement exercises based on assessment results and identified gaps.',
    input_schema: {
      type: 'object',
      properties: {
        evaluation_id: { type: 'string' },
        student_ids: { type: 'array' },
        focus_areas: { type: 'array' },
      },
      required: ['evaluation_id'],
    },
    output_schema: {
      type: 'object',
      properties: {
        exercises: { type: 'array' },
        difficulty_level: { type: 'string' },
      },
    },
    required_permissions: ['reinforcement.create', 'evaluations.read'],
    tenant_scoped: true,
    risk_tier: 'R1',
    side_effects: [
      { type: 'DB_MUTATION', reversible: true, description: 'Creates draft exercises' },
      { type: 'AI_CALL', reversible: true, description: 'AI generates exercises' },
    ],
    retry_policy: { max_attempts: 2, backoff_strategy: 'EXPONENTIAL', base_delay_ms: 1000, max_delay_ms: 10000 },
    idempotency_supported: true,
    preview_supported: true,
    ai_dependency: true,
    integration_dependency: null,
    audit_required: true,
    action_type: 'reinforcement.draft_exercises',
    action_version: '1.0.0',
  },

  // ── Report & Evidence Capabilities ──────────────────────────

  'report.generate_unit_report': {
    capability_id: 'report.generate_unit_report',
    display_name: 'Informe de unidad',
    description: 'Generates end-of-unit report with evaluations, attendance, activities, next steps. MF08.',
    input_schema: {
      type: 'object',
      properties: {
        course_id: { type: 'string' },
        unit_id: { type: 'string' },
      },
      required: ['course_id'],
    },
    output_schema: {
      type: 'object',
      properties: {
        report_content: { type: 'string' },
        summary: { type: 'object' },
        next_steps: { type: 'array' },
      },
    },
    required_permissions: ['reports.create', 'evaluations.read', 'courses.read'],
    tenant_scoped: true,
    risk_tier: 'R1',
    side_effects: [
      { type: 'DB_MUTATION', reversible: true, description: 'Creates unit report draft' },
      { type: 'AI_CALL', reversible: true, description: 'AI generates report content' },
    ],
    retry_policy: { max_attempts: 2, backoff_strategy: 'EXPONENTIAL', base_delay_ms: 1000, max_delay_ms: 10000 },
    idempotency_supported: true,
    preview_supported: true,
    ai_dependency: true,
    integration_dependency: null,
    audit_required: true,
    action_type: 'report.generate_unit_report',
    action_version: '2.0.0',
  },

  'report.generate_evidence_report': {
    capability_id: 'report.generate_evidence_report',
    display_name: 'Informe de evidencia',
    description: 'Compiles evidence into monthly/quarterly report with export. RF08.',
    input_schema: {
      type: 'object',
      properties: {
        course_id: { type: 'string' },
        period: { type: 'string', enum: ['monthly', 'quarterly'] },
      },
      required: ['course_id', 'period'],
    },
    output_schema: {
      type: 'object',
      properties: {
        report_content: { type: 'string' },
        evidence_items: { type: 'array' },
        export_ready: { type: 'boolean' },
      },
    },
    required_permissions: ['reports.create', 'evidence.read'],
    tenant_scoped: true,
    risk_tier: 'R1',
    side_effects: [
      { type: 'DB_MUTATION', reversible: true, description: 'Creates evidence report' },
      { type: 'AI_CALL', reversible: true, description: 'AI compiles evidence' },
    ],
    retry_policy: { max_attempts: 2, backoff_strategy: 'EXPONENTIAL', base_delay_ms: 1000, max_delay_ms: 10000 },
    idempotency_supported: true,
    preview_supported: true,
    ai_dependency: true,
    integration_dependency: null,
    audit_required: true,
    action_type: 'report.generate_evidence_report',
    action_version: '2.0.0',
  },

  // ── Meeting & Coordination Capabilities ─────────────────────

  'meeting.generate_summary': {
    capability_id: 'meeting.generate_summary',
    display_name: 'Resumen de reunión',
    description: 'Generates meeting summary draft. RF07. Teacher validates — never invents agreements.',
    input_schema: {
      type: 'object',
      properties: {
        meeting_id: { type: 'string' },
        notes: { type: 'string' },
      },
      required: ['meeting_id'],
    },
    output_schema: {
      type: 'object',
      properties: {
        summary_draft: { type: 'string' },
        agreements: { type: 'array' },
        follow_up_actions: { type: 'array' },
      },
    },
    required_permissions: ['meetings.read', 'meetings.write'],
    tenant_scoped: true,
    risk_tier: 'R1',
    side_effects: [
      { type: 'DB_MUTATION', reversible: true, description: 'Creates meeting summary draft' },
      { type: 'AI_CALL', reversible: true, description: 'AI generates summary' },
    ],
    retry_policy: { max_attempts: 2, backoff_strategy: 'EXPONENTIAL', base_delay_ms: 1000, max_delay_ms: 10000 },
    idempotency_supported: true,
    preview_supported: true,
    ai_dependency: true,
    integration_dependency: null,
    audit_required: true,
    action_type: 'meeting.generate_summary',
    action_version: '2.0.0',
  },

  'meeting.schedule_followup': {
    capability_id: 'meeting.schedule_followup',
    display_name: 'Agendar seguimiento',
    description: 'Schedules follow-up actions from meeting agreements. MF12.',
    input_schema: {
      type: 'object',
      properties: {
        meeting_id: { type: 'string' },
        follow_up_items: { type: 'array' },
      },
      required: ['meeting_id'],
    },
    output_schema: {
      type: 'object',
      properties: {
        scheduled_tasks: { type: 'array' },
        reminders_set: { type: 'number' },
      },
    },
    required_permissions: ['tasks.create', 'meetings.read'],
    tenant_scoped: true,
    risk_tier: 'R0',
    side_effects: [
      { type: 'DB_MUTATION', reversible: true, description: 'Creates follow-up tasks' },
    ],
    retry_policy: { max_attempts: 3, backoff_strategy: 'FIXED', base_delay_ms: 500, max_delay_ms: 5000 },
    idempotency_supported: true,
    preview_supported: false,
    ai_dependency: false,
    integration_dependency: null,
    audit_required: true,
    action_type: 'meeting.schedule_followup',
    action_version: '2.0.0',
  },

  // ── Wellbeing & Inclusion ───────────────────────────────────

  'wellbeing.create_referral': {
    capability_id: 'wellbeing.create_referral',
    display_name: 'Derivación al equipo de apoyo',
    description: 'Creates a referral to the support team. MF10. Protects privacy. No clinical/psychological diagnosis.',
    input_schema: {
      type: 'object',
      properties: {
        student_id: { type: 'string' },
        concern_type: { type: 'string' },
        notes: { type: 'string' },
      },
      required: ['student_id', 'concern_type'],
    },
    output_schema: {
      type: 'object',
      properties: {
        referral_id: { type: 'string' },
        assigned_to: { type: 'string' },
      },
    },
    required_permissions: ['wellbeing.create', 'students.read'],
    tenant_scoped: true,
    risk_tier: 'R2',
    side_effects: [
      { type: 'DB_MUTATION', reversible: true, description: 'Creates referral record with privacy protection' },
    ],
    retry_policy: { max_attempts: 2, backoff_strategy: 'EXPONENTIAL', base_delay_ms: 1000, max_delay_ms: 10000 },
    idempotency_supported: true,
    preview_supported: true,
    ai_dependency: false,
    integration_dependency: null,
    audit_required: true,
    action_type: 'wellbeing.create_referral',
    action_version: '2.0.0',
  },

  'adaptation.generate_differentiated': {
    capability_id: 'adaptation.generate_differentiated',
    display_name: 'Materiales diferenciados',
    description: 'Generates differentiated materials for inclusion/NEE. RF10. Never infers disability.',
    input_schema: {
      type: 'object',
      properties: {
        resource_id: { type: 'string' },
        adaptation_type: { type: 'string' },
        student_needs: { type: 'object' },
      },
      required: ['resource_id', 'adaptation_type'],
    },
    output_schema: {
      type: 'object',
      properties: {
        adapted_content: { type: 'string' },
        adaptation_notes: { type: 'string' },
      },
    },
    required_permissions: ['resources.create', 'students.read'],
    tenant_scoped: true,
    risk_tier: 'R1',
    side_effects: [
      { type: 'DB_MUTATION', reversible: true, description: 'Creates adapted material draft' },
      { type: 'AI_CALL', reversible: true, description: 'AI generates adapted content' },
    ],
    retry_policy: { max_attempts: 2, backoff_strategy: 'EXPONENTIAL', base_delay_ms: 1000, max_delay_ms: 10000 },
    idempotency_supported: true,
    preview_supported: true,
    ai_dependency: true,
    integration_dependency: null,
    audit_required: true,
    action_type: 'adaptation.generate_differentiated',
    action_version: '2.0.0',
  },

  // ── Resource & Export Capabilities ──────────────────────────

  'resource.publish_to_library': {
    capability_id: 'resource.publish_to_library',
    display_name: 'Publicar en biblioteca',
    description: 'Publishes approved material to course/internal library. MF11.',
    input_schema: {
      type: 'object',
      properties: {
        resource_id: { type: 'string' },
        visibility: { type: 'string', enum: ['course', 'institution', 'personal'] },
        permissions: { type: 'object' },
      },
      required: ['resource_id'],
    },
    output_schema: {
      type: 'object',
      properties: {
        published: { type: 'boolean' },
        library_id: { type: 'string' },
      },
    },
    required_permissions: ['resources.publish'],
    tenant_scoped: true,
    risk_tier: 'R0',
    side_effects: [
      { type: 'DB_MUTATION', reversible: true, description: 'Updates resource visibility' },
    ],
    retry_policy: { max_attempts: 3, backoff_strategy: 'FIXED', base_delay_ms: 500, max_delay_ms: 5000 },
    idempotency_supported: true,
    preview_supported: false,
    ai_dependency: false,
    integration_dependency: null,
    audit_required: true,
    action_type: 'resource.publish_to_library',
    action_version: '2.0.0',
  },

  'export.generate_signed_pdf_download': {
    capability_id: 'export.generate_signed_pdf_download',
    display_name: 'Exportar PDF',
    description: 'Generates a signed PDF download for reports, assessments, or evidence.',
    input_schema: {
      type: 'object',
      properties: {
        source_type: { type: 'string' },
        source_id: { type: 'string' },
      },
      required: ['source_type', 'source_id'],
    },
    output_schema: {
      type: 'object',
      properties: {
        download_url: { type: 'string' },
        expires_at: { type: 'string' },
      },
    },
    required_permissions: ['exports.create'],
    tenant_scoped: true,
    risk_tier: 'R0',
    side_effects: [
      { type: 'FILE_GENERATION', reversible: true, description: 'Generates temporary PDF file' },
    ],
    retry_policy: { max_attempts: 2, backoff_strategy: 'EXPONENTIAL', base_delay_ms: 1000, max_delay_ms: 10000 },
    idempotency_supported: true,
    preview_supported: false,
    ai_dependency: false,
    integration_dependency: null,
    audit_required: true,
    action_type: 'export.generate_signed_pdf_download',
    action_version: '1.0.0',
  },

  'export.generate_secure_link': {
    capability_id: 'export.generate_secure_link',
    display_name: 'Enlace seguro',
    description: 'Generates a secure, time-limited link for sharing resources/materials. MF01.',
    input_schema: {
      type: 'object',
      properties: {
        resource_id: { type: 'string' },
        expiry_hours: { type: 'number' },
      },
      required: ['resource_id'],
    },
    output_schema: {
      type: 'object',
      properties: {
        secure_url: { type: 'string' },
        expires_at: { type: 'string' },
        access_token: { type: 'string' },
      },
    },
    required_permissions: ['exports.create', 'resources.read'],
    tenant_scoped: true,
    risk_tier: 'R0',
    side_effects: [
      { type: 'DB_MUTATION', reversible: true, description: 'Creates secure link record' },
    ],
    retry_policy: { max_attempts: 3, backoff_strategy: 'FIXED', base_delay_ms: 500, max_delay_ms: 5000 },
    idempotency_supported: true,
    preview_supported: false,
    ai_dependency: false,
    integration_dependency: null,
    audit_required: true,
    action_type: 'export.generate_secure_link',
    action_version: '2.0.0',
  },

  // ── Task Capabilities ──────────────────────────────────────

  'task.create_teacher_task': {
    capability_id: 'task.create_teacher_task',
    display_name: 'Crear tarea docente',
    description: 'Creates a teacher task for follow-up, review, or action.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        description: { type: 'string' },
        due_date: { type: 'string' },
        priority: { type: 'string', enum: ['low', 'medium', 'high'] },
      },
      required: ['title'],
    },
    output_schema: {
      type: 'object',
      properties: { task_id: { type: 'string' } },
    },
    required_permissions: ['tasks.create'],
    tenant_scoped: true,
    risk_tier: 'R0',
    side_effects: [
      { type: 'DB_MUTATION', reversible: true, description: 'Creates task record' },
    ],
    retry_policy: { max_attempts: 3, backoff_strategy: 'FIXED', base_delay_ms: 500, max_delay_ms: 5000 },
    idempotency_supported: true,
    preview_supported: false,
    ai_dependency: false,
    integration_dependency: null,
    audit_required: true,
    action_type: 'task.create_teacher_task',
    action_version: '1.0.0',
  },

  // ── Test Prep Capabilities ──────────────────────────────────

  'test_prep.generate_formative_quiz': {
    capability_id: 'test_prep.generate_formative_quiz',
    display_name: 'Quiz formativo',
    description: 'Generates a formative quiz from assessment objectives.',
    input_schema: {
      type: 'object',
      properties: {
        objectives: { type: 'array' },
        question_count: { type: 'number' },
        difficulty: { type: 'string' },
      },
      required: ['objectives'],
    },
    output_schema: {
      type: 'object',
      properties: {
        questions: { type: 'array' },
        answer_key: { type: 'object' },
      },
    },
    required_permissions: ['test_prep.create'],
    tenant_scoped: true,
    risk_tier: 'R1',
    side_effects: [
      { type: 'DB_MUTATION', reversible: true, description: 'Creates quiz draft' },
      { type: 'AI_CALL', reversible: true, description: 'AI generates questions' },
    ],
    retry_policy: { max_attempts: 2, backoff_strategy: 'EXPONENTIAL', base_delay_ms: 1000, max_delay_ms: 10000 },
    idempotency_supported: true,
    preview_supported: true,
    ai_dependency: true,
    integration_dependency: null,
    audit_required: true,
    action_type: 'test_prep.generate_formative_quiz',
    action_version: '1.0.0',
  },
};

/**
 * Lookup a capability by action type.
 */
export function getCapability(actionType: ActionType): CapabilityRegistryEntry | undefined {
  return CAPABILITY_REGISTRY[actionType];
}

/**
 * Get all capabilities at or below a given risk tier.
 */
export function getCapabilitiesByMaxRisk(maxRisk: RiskTier): CapabilityRegistryEntry[] {
  const riskOrder: Record<RiskTier, number> = { R0: 0, R1: 1, R2: 2, R3: 3 };
  const maxLevel = riskOrder[maxRisk];
  return Object.values(CAPABILITY_REGISTRY).filter(
    (cap) => riskOrder[cap.risk_tier] <= maxLevel
  );
}

/**
 * Check if a capability requires AI (for safe-off compliance).
 */
export function requiresAI(actionType: ActionType): boolean {
  const cap = CAPABILITY_REGISTRY[actionType];
  return cap?.ai_dependency ?? false;
}

/**
 * Check if preview is supported for a capability.
 */
export function supportsPreview(actionType: ActionType): boolean {
  const cap = CAPABILITY_REGISTRY[actionType];
  return cap?.preview_supported ?? false;
}
