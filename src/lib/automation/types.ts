/**
 * PROFE A+ — Automation Engine V2 Types & Contracts
 * Extended per Prompt Maestro v18 §128-129, §136-137, §202
 * Preserves all V1 types; adds STATE_CHANGE triggers, risk tiers,
 * capability registry, flow templates, and flow health.
 * Frozen V1 Reference: A00V15R1
 */

export type AutomationDefinitionStatus =
  | 'DRAFT'
  | 'ENABLED'
  | 'PAUSED'
  | 'DISABLED'
  | 'ARCHIVED';

export type TriggerType = 'DOMAIN_EVENT' | 'SCHEDULE' | 'MANUAL' | 'STATE_CHANGE';

export type DomainEventType =
  | 'assessment.graded'
  | 'monthly_plan.approved'
  | 'pedagogical_report.approved'
  | 'test_prep.generated'
  | 'test_prep.created'       // SRC17 trigger: "prueba creada"
  | 'reinforcement.suggested'
  | 'resource.published'       // MF11 resource publication
  | 'meeting.scheduled'        // MF12 meeting/activity
  | 'absence.detected'         // MF06 absence detection
  | 'task.overdue'             // MF04 overdue task
  | 'low_performance.detected' // MF05/RF05 low performance
  | 'unit.completed'           // MF08 fin de unidad
  | 'incident.reported'        // MF10 convivencia incident
  | 'project.created'          // RF12 crear proyecto
  | 'syllabus.updated';        // RF01 create/update syllabus

export interface DomainEventTrigger {
  trigger_type: 'DOMAIN_EVENT';
  event_type: DomainEventType;
}

export interface SchedulePolicy {
  expression: string;
  timezone: string;
  dst_semantics: 'WALL_CLOCK_TIME' | 'UTC_OFFSET';
  missed_run_policy: 'SKIP_MISSED_RUNS' | 'CATCH_UP_LATEST';
  overlap_policy: 'DISCARD_NEW' | 'ENQUEUE';
  occurrence_identity_strategy: 'SCHEDULED_TIME_BUCKET' | 'SEQUENCE_TICK';
}

export interface ScheduleTrigger {
  trigger_type: 'SCHEDULE';
  schedule_policy: SchedulePolicy;
}

export interface ManualTrigger {
  trigger_type: 'MANUAL';
  manual_request_id: string;
}

/**
 * STATE_CHANGE trigger per SRC17 §128: "cambio de estado"
 * Fires when a tracked entity transitions between states.
 */
export interface StateChangePolicy {
  entity_type: string;  // e.g., 'assessment', 'task', 'submission', 'flow_run'
  from_status: string | null;  // null = any
  to_status: string;
  debounce_ms?: number;
}

export interface StateChangeTrigger {
  trigger_type: 'STATE_CHANGE';
  state_change_policy: StateChangePolicy;
}

export type Trigger = DomainEventTrigger | ScheduleTrigger | ManualTrigger | StateChangeTrigger;

/**
 * SRC17 §128 — Builder language trigger families.
 * Required: entity/event created (prueba creada), date/time (fecha),
 * state/status change (cambio de estado), user-approved, periodic/scheduled,
 * institutional rule, relevant domain events.
 */
export type TriggerFamily =
  | 'ENTITY_EVENT_CREATED'   // prueba creada
  | 'DATE_TIME'              // fecha
  | 'STATE_STATUS_CHANGE'    // cambio de estado
  | 'USER_APPROVED_ACTION'
  | 'PERIODIC_SCHEDULED'
  | 'INSTITUTIONAL_RULE'
  | 'DOMAIN_EVENT';

export type ConditionNodeType = 'GROUP' | 'LEAF';
export type ConditionGroupOperator = 'AND' | 'OR';
export type ConditionLeafOperator =
  | 'equals'
  | 'not_equals'
  | 'greater_than'
  | 'less_than'
  | 'greater_than_or_equal'
  | 'less_than_or_equal'
  | 'contains'
  | 'in'
  | 'not_in';

export type ConditionFieldRef =
  | 'event.score_percentage'
  | 'event.score'
  | 'event.rubric_id'
  | 'event.month'
  | 'event.year'
  | 'event.report_type'
  | 'event.subject'
  | 'signal.consecutive_low_scores'
  | 'signal.objective_failure_rate'
  | 'planning.missing_evaluations_count'
  | 'student.grade_level'
  | 'course.subject_name'
  | 'teacher.auto_draft_opt_in'
  | 'guardian.contact_status'
  | 'report.period_name';

export interface ConditionGroupNode {
  node_type: 'GROUP';
  operator: ConditionGroupOperator;
  children: ConditionNode[];
}

export interface ConditionLeafNode {
  node_type: 'LEAF';
  field_ref: ConditionFieldRef;
  operator: ConditionLeafOperator;
  value: unknown;
}

export type ConditionNode = ConditionGroupNode | ConditionLeafNode;

export type ActionTypeV1 =
  | 'reinforcement.draft_exercises'
  | 'communication.draft_guardian_message'
  | 'test_prep.generate_formative_quiz'
  | 'alert.create_teacher_alert'
  | 'task.create_teacher_task'
  | 'export.generate_signed_pdf_download';

export type ActionTypeV2 =
  | 'communication.draft_course_message'     // MF01/MF02/MF07 course communication
  | 'communication.draft_family_notification' // MF05/RF05 family notification
  | 'communication.send_reminder'             // MF04 reminders
  | 'test_prep.generate_preparation_material'  // MF01 preparation material
  | 'alert.create_risk_alert'                  // MF09 risk alert
  | 'report.generate_unit_report'              // MF08 unit report
  | 'report.generate_evidence_report'          // RF08 evidence/portfolio report
  | 'resource.publish_to_library'              // MF11 resource publication
  | 'meeting.generate_summary'                 // RF07 meeting summary (borrador)
  | 'meeting.schedule_followup'                // MF12 meeting follow-up
  | 'planning.generate_weekly_package'          // RF02 weekly planning
  | 'assessment.generate_feedback'              // MF03/RF06 feedback
  | 'wellbeing.create_referral'                 // MF10 derivación
  | 'adaptation.generate_differentiated'        // RF10 NEE adaptation
  | 'export.generate_secure_link';              // MF01 secure link

export type ActionType = ActionTypeV1 | ActionTypeV2;

export type ActionLifecycleStatus = 'ACTIVE_V1' | 'ACTIVE_V2' | 'DEFERRED_V1' | 'DEFERRED_V2';

export type ApprovalPreference =
  | 'AUTO_ALLOWED'
  | 'POLICY_OPTIONAL'
  | 'ALWAYS_HUMAN_APPROVAL';

export interface ActionStepDefinition {
  step_id: string;
  action_type: ActionType;
  action_version: string;
  input_mapping: Record<string, unknown>;
  approval_preference?: ApprovalPreference;
  on_failure?: 'HALT' | 'CONTINUE' | 'RETRY';
}

export interface AutomationDefinition {
  id: string;
  ownership_scope: string;
  teacher_id: string;
  name: string;
  description?: string | null;
  status: AutomationDefinitionStatus;
  current_version_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AutomationDefinitionVersion {
  id: string;
  definition_id: string;
  version_number: number;
  template_id?: string | null;
  template_version?: string | null;
  template_registry_version?: string | null;
  trigger: Trigger;
  condition_tree: ConditionNode;
  action_steps: ActionStepDefinition[];
  approval_preference: ApprovalPreference;
  created_at: string;
  created_by: string;
}

export type OutboxEventStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'DELIVERED'
  | 'FAILED'
  | 'DEAD_LETTER';

export interface AutomationEventEnvelope {
  event_id: string;
  event_type: string;
  event_version: string;
  schema_version: string;
  occurred_at: string;
  producer: string;
  actor?: string;
  ownership_scope: string;
  aggregate_type: string;
  aggregate_id: string;
  reference_ids: Record<string, string>;
  minimal_facts: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  causation_id: string | null;
  correlation_id: string;
  origin_automation_execution_id: string | null;
  automation_depth: number;
}

export interface AutomationOutboxRecord extends AutomationEventEnvelope {
  teacher_id: string;
  status: OutboxEventStatus;
  attempt_count: number;
  leased_at?: string | null;
  leased_by?: string | null;
  lease_expires_at?: string | null;
  lease_token?: string | null;
  next_attempt_at: string;
  created_at: string;
  updated_at: string;
}

export type ExecutionStatus =
  | 'QUEUED'
  | 'PREPARING'
  | 'WAITING_APPROVAL'
  | 'APPROVED'
  | 'COMMITTING'
  | 'COMPLETED'
  | 'REJECTED'
  | 'RETRY_PENDING'
  | 'FAILED'
  | 'CANCELLED';

export type FailureClassification =
  | 'TRANSIENT_RETRYABLE'
  | 'FATAL_NON_RETRYABLE'
  | 'APPROVAL_REJECTED'
  | 'RECURSION_LIMIT_EXCEEDED';

export interface AutomationExecution {
  execution_id: string;
  definition_id: string;
  definition_version_id: string;
  trigger_identity: string;
  ownership_scope: string;
  teacher_id: string;
  status: ExecutionStatus;
  current_step: number;
  attempt_count: number;
  idempotency_key: string;
  causation_id?: string | null;
  correlation_id: string;
  failure_classification?: FailureClassification | null;
  failure_reason?: string | null;
  created_at: string;
  started_at?: string | null;
  completed_at?: string | null;
}

export type ExecutionStepStatus =
  | 'PENDING'
  | 'PREPARED'
  | 'WAITING_APPROVAL'
  | 'COMMITTING'
  | 'COMPLETED'
  | 'FAILED'
  | 'SKIPPED';

export interface ReceiptPayload {
  receipt_version: string;
  execution_id: string;
  execution_step_id: string;
  definition_version_id: string;
  action_type: string;
  action_version: string;
  input_hash: string;
  context_hash: string;
  proposal_hash?: string | null;
  approval_id?: string | null;
  result_hash: string;
  attempt: number;
  timestamp: string;
  previous_receipt_sha256?: string | null;
}

export interface AutomationExecutionStep {
  execution_step_id: string;
  execution_id: string;
  step_id: string;
  action_type: string;
  action_version: string;
  status: ExecutionStepStatus;
  attempt: number;
  input_hash: string;
  context_hash: string;
  proposal_payload?: Record<string, unknown> | null;
  proposal_hash?: string | null;
  approval_id?: string | null;
  commit_result?: Record<string, unknown> | null;
  failure_metadata?: Record<string, unknown> | null;
  receipt_payload?: ReceiptPayload | null;
  created_at: string;
  completed_at?: string | null;
}

export type ApprovalStatus =
  | 'PENDING_TEACHER_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'INVALIDATED_BY_PROPOSAL_DRIFT';

export interface AutomationApproval {
  approval_id: string;
  execution_id: string;
  execution_step_id: string;
  definition_version_id: string;
  action_type: string;
  action_version: string;
  proposal_hash: string;
  context_hash: string;
  teacher_id: string;
  status: ApprovalStatus;
  created_at: string;
  expires_at: string;
  resolved_at?: string | null;
}

export interface AutomationExecutionPrincipal {
  ownership_scope: string;
  teacher_id: string;
  actor_user_id?: string;
  definition_id: string;
  definition_version_id: string;
  execution_id: string;
  trigger_source: string;
  authorization_policy_version: string;
}

// ─────────────────────────────────────────────────
// V2 Extensions: Risk Tiers, Capability Registry,
// Flow Templates, Flow Health (Prompt Maestro v18)
// ─────────────────────────────────────────────────

/**
 * §137 — Risk Tiers
 * R0: safe analysis/organization/suggestion
 * R1: reversible automation
 * R2: mandatory human approval
 * R3: prohibited autonomous action
 */
export type RiskTier = 'R0' | 'R1' | 'R2' | 'R3';

/**
 * R3 — Prohibited autonomous actions:
 * final sanctions, expulsion, promotion, irreversible final grade,
 * clinical/psych diagnosis, final disciplinary decision.
 */
export const R3_PROHIBITED_ACTIONS: readonly string[] = [
  'final_sanction',
  'expulsion',
  'promotion_decision',
  'irreversible_final_grade',
  'clinical_diagnosis',
  'psychological_diagnosis',
  'final_disciplinary_decision',
] as const;

/**
 * §136 — Capability Registry Entry
 * Each capability is self-describing with all metadata needed
 * for the flow engine, builder, and audit system.
 */
export interface CapabilityRegistryEntry {
  capability_id: string;
  display_name: string;
  description: string;
  input_schema: Record<string, unknown>;
  output_schema: Record<string, unknown>;
  required_permissions: string[];
  tenant_scoped: boolean;
  risk_tier: RiskTier;
  side_effects: CapabilitySideEffect[];
  retry_policy: RetryPolicy;
  idempotency_supported: boolean;
  preview_supported: boolean;
  ai_dependency: boolean;
  integration_dependency: string | null;
  audit_required: boolean;
  action_type: ActionType;
  action_version: string;
}

export interface CapabilitySideEffect {
  type: 'DB_MUTATION' | 'EXTERNAL_API' | 'NOTIFICATION' | 'FILE_GENERATION' | 'AI_CALL';
  reversible: boolean;
  description: string;
}

export interface RetryPolicy {
  max_attempts: number;
  backoff_strategy: 'FIXED' | 'EXPONENTIAL';
  base_delay_ms: number;
  max_delay_ms: number;
}

/**
 * §129 — Flow Template
 * Reusable, versioned definition for MF01-12, RF01-14, HERO01-03.
 */
export interface FlowTemplate {
  template_id: string;
  template_version: string;
  name: string;
  description: string;
  source_flow_id: string;  // e.g., 'MF01', 'RF05', 'HERO02'
  source_classification: FlowClassification;
  trigger_family: TriggerFamily;
  trigger_config: Trigger;
  condition_tree: ConditionNode;
  action_steps: ActionStepDefinition[];
  approval_preference: ApprovalPreference;
  default_ready: boolean;  // true for RF01-RF08 default, false for RF09-RF14 customizable
  risk_tier: RiskTier;
  expected_outcome: string;
  governance_notes: string;
  hero_flow: boolean;  // true for HERO01-03
  tags: string[];
  created_at: string;
  updated_at: string;
}

export type FlowClassification =
  | 'MANDATORY_FLOW'        // MF01-MF12
  | 'DEFAULT_RESEARCH_FLOW' // RF01-RF08
  | 'CUSTOMIZABLE_FLOW'     // RF09-RF14
  | 'HERO_FLOW'             // HERO01-03
  | 'CUSTOM_TEACHER_FLOW'
  | 'CUSTOM_INSTITUTION_FLOW';

/**
 * §126 — Flow Hub Sections
 */
export type FlowHubSection =
  | 'PARA_TI'          // Personalized recommendations
  | 'FLUJOS_LISTOS'    // Ready templates
  | 'MIS_FLUJOS'       // Teacher's own flows
  | 'APROBACIONES'     // Pending approvals
  | 'HISTORIAL'        // Execution history
  | 'CREAR'            // Flow creation
  | 'INTEGRACIONES';   // Integration bindings

/**
 * §127 — Progressive Builder Levels
 */
export type BuilderLevel =
  | 'READY_TEMPLATE'        // 1. Pick and use
  | 'GUIDED_CONFIGURATION'  // 2. Guided setup
  | 'SEQUENCE_EDITING'      // 3. Edit steps
  | 'ADVANCED_BUILDER';     // 4. Full builder

/**
 * §128 — Builder Language Primitives
 * CUANDO / SI / ENTONCES / DESPUÉS / PEDIR APROBACIÓN
 */
export type BuilderPrimitive =
  | 'TRIGGER'       // CUANDO
  | 'CONDITION'     // SI
  | 'ACTION'        // ENTONCES
  | 'WAIT'          // esperar
  | 'APPROVAL'      // PEDIR APROBACIÓN
  | 'BRANCH'        // bifurcación
  | 'INTEGRATION'   // integración
  | 'SCHEDULE'      // programar
  | 'VARIABLES';    // variables

/**
 * §202 — Flow Health States
 */
export type FlowHealthStatus =
  | 'ACTIVE'
  | 'PAUSED'
  | 'BLOCKED'
  | 'DEGRADED'
  | 'FAILED';

export interface FlowHealthRecord {
  definition_id: string;
  status: FlowHealthStatus;
  last_success_at: string | null;
  next_run_at: string | null;
  last_error: string | null;
  retry_count: number;
  owner_id: string;
  dependency_status: Record<string, 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE'>;
  approvals_pending: number;
  recovery_action: string | null;
}

/**
 * §134 — Failure Model
 */
export type FlowFailureType =
  | 'FAILED_STEP'
  | 'FAILED_EXECUTION'
  | 'PARTIALLY_COMPLETED'
  | 'MANUAL_REVIEW_REQUIRED'
  | 'COMPENSATION_REQUIRED';

/**
 * §138 — Step-Level Authorization
 * Evaluated at every execution step.
 */
export interface StepAuthorization {
  actor: string;
  effective_actor: string;
  tenant: string;
  membership: string;
  role: string;
  resource: string;
  action: string;
  scope: string;
  capability: string;
}
