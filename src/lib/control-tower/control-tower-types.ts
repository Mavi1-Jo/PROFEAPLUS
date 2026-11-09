/**
 * PROFE A+ — Control Tower Types
 * Per Prompt Maestro v18 §201–202
 * REUSE_MAP #10 (Priority: P1)
 *
 * Defines the type contracts for institutional oversight:
 * - Role-based dashboards
 * - Adoption and usage tracking
 * - Budget and cost monitoring
 * - Audit and compliance
 * - School/network metrics
 *
 * Sources:
 *   SRC06.C10: Control Tower: adoption, usage, time saved, risk, costs,
 *              roles, permissions, audit, budgets, school/network metrics
 *   SRC06.C10.VALUE: Compra institucional justificable
 *   SRC08.SP: Security, roles, audit, compliance readiness, measurable adoption
 *
 * Frozen Architecture Reference: A00V15R1
 */

// ─────────────────────────────────────────────────────────────
// Control Tower Roles
// ─────────────────────────────────────────────────────────────

/**
 * Control Tower access roles.
 */
export type ControlTowerRole =
  | 'TEACHER'          // Own metrics only
  | 'UTP'              // School academic overview
  | 'DIRECTOR'         // School leadership full view
  | 'NETWORK_ADMIN'    // Multi-school network view
  | 'PLATFORM_ADMIN'   // Platform-wide (internal only)
  ;

/**
 * Control Tower panel — a configurable view within the Control Tower.
 */
export interface ControlTowerPanel {
  readonly panel_id: string;
  readonly name: string;
  readonly description: string;
  /** Minimum role required to access this panel */
  readonly minimum_role: ControlTowerRole;
  /** Metrics displayed */
  readonly metrics: ControlTowerMetric[];
  /** Whether this panel shows individual teacher data */
  readonly shows_individual_data: boolean;
  /** Whether this panel shows student PII */
  readonly shows_student_pii: boolean;
}

// ─────────────────────────────────────────────────────────────
// Metrics
// ─────────────────────────────────────────────────────────────

/**
 * Control Tower metric — a single measurable data point.
 */
export interface ControlTowerMetric {
  readonly metric_id: string;
  readonly name: string;
  readonly category: MetricCategory;
  readonly value_type: 'NUMBER' | 'PERCENTAGE' | 'CURRENCY' | 'DURATION' | 'RATIO';
  /** Current value */
  readonly current_value: number;
  /** Previous period value (for comparison) */
  readonly previous_value?: number;
  /** Change direction */
  readonly trend?: 'UP' | 'DOWN' | 'STABLE';
  /** Whether this metric should be highlighted */
  readonly alert_threshold?: number;
  readonly measured_at: string;
}

/**
 * Metric categories for Control Tower organization.
 */
export type MetricCategory =
  | 'ADOPTION'           // User activation, login frequency, onboarding completion
  | 'USAGE'              // Module usage, feature interactions, flow executions
  | 'TIME_SAVINGS'       // Time saved per teacher (evidence-based, no invented hours)
  | 'RISK'               // Students at risk, alerts unacknowledged, overdue tasks
  | 'COST'               // AI usage cost, subscription status, budget utilization
  | 'QUALITY'            // Content quality, HITL intervention rate, error rate
  | 'COMPLIANCE'         // Audit completion, policy adherence, consent coverage
  | 'COMMUNICATION'      // Messages sent, delivery rate, acknowledgement rate
  ;

// ─────────────────────────────────────────────────────────────
// Budget and Cost Monitoring
// ─────────────────────────────────────────────────────────────

/**
 * Budget tracking for institutional oversight.
 */
export interface BudgetRecord {
  readonly budget_id: string;
  readonly tenant_id: string;
  /** Budget category */
  readonly category: 'AI_USAGE' | 'SUBSCRIPTION' | 'INTEGRATION' | 'SUPPORT';
  /** Allocated budget amount (in plan currency) */
  readonly allocated_amount: number;
  /** Consumed amount */
  readonly consumed_amount: number;
  /** Budget period */
  readonly period_start: string;
  readonly period_end: string;
  /** Alert threshold percentage (e.g., 80 = alert at 80% consumed) */
  readonly alert_threshold_percent: number;
  /** Whether alert has been triggered */
  readonly alert_triggered: boolean;
}

// ─────────────────────────────────────────────────────────────
// Audit and Compliance
// ─────────────────────────────────────────────────────────────

/**
 * Audit log entry for Control Tower.
 */
export interface ControlTowerAuditEntry {
  readonly audit_id: string;
  readonly tenant_id: string;
  readonly actor_id: string;
  readonly actor_role: ControlTowerRole;
  readonly action: ControlTowerAuditAction;
  readonly target_type: string;
  readonly target_id: string;
  readonly detail: string;
  readonly timestamp: string;
  /** IP address (hashed for privacy) */
  readonly ip_hash?: string;
}

/**
 * Auditable actions in Control Tower.
 */
export type ControlTowerAuditAction =
  | 'VIEWED_DASHBOARD'
  | 'EXPORTED_REPORT'
  | 'CHANGED_SETTINGS'
  | 'CHANGED_ROLE'
  | 'CHANGED_PERMISSIONS'
  | 'VIEWED_STUDENT_DATA'
  | 'VIEWED_TEACHER_DATA'
  | 'ACKNOWLEDGED_ALERT'
  | 'BUDGET_ADJUSTED'
  ;

// ─────────────────────────────────────────────────────────────
// School/Network Metrics
// ─────────────────────────────────────────────────────────────

/**
 * School-level aggregate metrics for network administrators.
 */
export interface SchoolMetrics {
  readonly school_id: string;
  readonly school_name: string;
  readonly tenant_id: string;
  /** Teachers */
  readonly total_teachers: number;
  readonly active_teachers: number;
  /** Students */
  readonly total_students: number;
  readonly active_students: number;
  /** Usage */
  readonly total_flows_executed: number;
  readonly total_messages_sent: number;
  readonly total_assessments_graded: number;
  /** Estimated time savings (evidence-based only) */
  readonly estimated_hours_saved?: number;
  /** Period */
  readonly period: string;
  readonly measured_at: string;
}
