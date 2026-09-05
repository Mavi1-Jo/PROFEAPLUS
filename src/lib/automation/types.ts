/**
 * PROFE A+ — Automation Engine V1 Types & Contracts
 * Frozen Architecture Reference: A00V15R1
 */

export type AutomationDefinitionStatus =
  | 'DRAFT'
  | 'ENABLED'
  | 'PAUSED'
  | 'DISABLED'
  | 'ARCHIVED';

export type TriggerType = 'DOMAIN_EVENT' | 'SCHEDULE' | 'MANUAL';

export type DomainEventType =
  | 'assessment.graded'
  | 'monthly_plan.approved'
  | 'pedagogical_report.approved'
  | 'test_prep.generated'
  | 'reinforcement.suggested';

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

export type Trigger = DomainEventTrigger | ScheduleTrigger | ManualTrigger;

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

export type ActionType =
  | 'reinforcement.draft_exercises'
  | 'communication.draft_guardian_message'
  | 'test_prep.generate_formative_quiz'
  | 'alert.create_teacher_alert'
  | 'task.create_teacher_task'
  | 'export.generate_signed_pdf_download';

export type ActionLifecycleStatus = 'ACTIVE_V1' | 'DEFERRED_V1';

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
