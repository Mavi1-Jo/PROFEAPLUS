/**
 * PROFE A+ — Early Warning Multi-Factor Types
 * Per Prompt Maestro v18 §180
 * REUSE_MAP #11 (Priority: P1)
 *
 * Defines the type contracts for multi-factor early warning:
 * - Signal sources (performance, attendance, engagement, behavioral)
 * - Multi-factor risk scoring (MF09 combined signals)
 * - Threshold configuration
 * - Intervention tracking
 *
 * Sources:
 *   SRC02.MF09: Combined risk alert (multi-factor)
 *   SRC02.MF05: Intervention: low performance + absences + pending tasks
 *   §180: MF09 uses COMBINED multi-factor signal, not single-factor
 *   SRC10.SOL.MISUSE: Policies, traceability, ethics
 *
 * PROHIBITION: No clinical/psychological diagnosis (R3)
 *
 * Frozen Architecture Reference: A00V15R1
 */

// ─────────────────────────────────────────────────────────────
// Signal Sources
// ─────────────────────────────────────────────────────────────

/**
 * Risk signal source types.
 * Each represents one dimension of student risk assessment.
 */
export type RiskSignalSource =
  | 'ACADEMIC_PERFORMANCE'    // Grades, scores, assessment results
  | 'ATTENDANCE'              // Absences, tardiness, patterns
  | 'TASK_COMPLETION'         // Homework, assignments, deliverables
  | 'ENGAGEMENT'              // Platform interaction, class participation
  | 'BEHAVIORAL'              // Conduct records, observations
  | 'COMMUNICATION'           // Family communication history
  ;

/**
 * Individual risk signal — one data point from one source.
 */
export interface RiskSignal {
  readonly signal_id: string;
  readonly student_id: string;
  readonly course_id: string;
  readonly source: RiskSignalSource;
  /** Normalized value (0–100 scale, higher = more concerning) */
  readonly risk_value: number;
  /** Raw data that generated this signal */
  readonly raw_data: RiskSignalData;
  /** When this signal was observed */
  readonly observed_at: string;
  /** Time window this signal covers */
  readonly window_start: string;
  readonly window_end: string;
}

/**
 * Raw data behind a risk signal (varies by source).
 */
export interface RiskSignalData {
  /** For ACADEMIC_PERFORMANCE */
  readonly scores?: number[];
  readonly average_score?: number;
  readonly consecutive_low_count?: number;
  /** For ATTENDANCE */
  readonly total_absences?: number;
  readonly consecutive_absences?: number;
  readonly absence_rate_percent?: number;
  /** For TASK_COMPLETION */
  readonly pending_tasks?: number;
  readonly overdue_tasks?: number;
  readonly completion_rate_percent?: number;
  /** For ENGAGEMENT */
  readonly days_since_last_activity?: number;
  readonly interaction_count?: number;
  /** For BEHAVIORAL */
  readonly incident_count?: number;
  readonly referral_count?: number;
}

// ─────────────────────────────────────────────────────────────
// Multi-Factor Risk Score
// ─────────────────────────────────────────────────────────────

/**
 * Multi-factor risk composite score.
 * §180: MF09 uses COMBINED multi-factor signal, NOT single-factor.
 */
export interface MultiFactorRiskScore {
  readonly score_id: string;
  readonly student_id: string;
  readonly course_id: string;
  readonly tenant_id: string;
  /** Composite risk score (0–100, higher = higher risk) */
  readonly composite_score: number;
  /** Risk level classification */
  readonly risk_level: RiskLevel;
  /** Individual signal scores contributing to composite */
  readonly signal_scores: SignalContribution[];
  /** How many distinct signal sources flagged this student */
  readonly flagged_sources_count: number;
  /** Minimum required flagged sources for alert generation */
  readonly min_sources_for_alert: number;
  /** Whether this score exceeds the alert threshold */
  readonly exceeds_threshold: boolean;
  /** Computed at */
  readonly computed_at: string;
  /** Valid until (risk scores expire and must be recomputed) */
  readonly valid_until: string;
}

/**
 * Risk level classification.
 */
export type RiskLevel =
  | 'LOW'          // 0–25: No concern
  | 'MODERATE'     // 26–50: Monitor
  | 'HIGH'         // 51–75: Intervention recommended
  | 'CRITICAL'     // 76–100: Urgent intervention
  ;

/**
 * Individual signal's contribution to composite score.
 */
export interface SignalContribution {
  readonly source: RiskSignalSource;
  /** Weight of this source in composite (0–1) */
  readonly weight: number;
  /** Normalized score for this source (0–100) */
  readonly score: number;
  /** Weighted contribution (weight * score) */
  readonly weighted_score: number;
  /** Whether this source alone exceeds its individual threshold */
  readonly exceeds_source_threshold: boolean;
  /** Most recent signal data */
  readonly latest_signal: RiskSignal;
}

// ─────────────────────────────────────────────────────────────
// Threshold Configuration
// ─────────────────────────────────────────────────────────────

/**
 * Threshold configuration for risk scoring.
 * Configurable per institution.
 */
export interface RiskThresholdConfig {
  readonly tenant_id: string;
  /** Composite score threshold for generating alerts */
  readonly alert_threshold: number;
  /** Minimum number of signal sources that must flag for alert */
  readonly min_flagged_sources: number;
  /** Per-source weights (must sum to 1.0) */
  readonly source_weights: Record<RiskSignalSource, number>;
  /** Per-source individual thresholds */
  readonly source_thresholds: Record<RiskSignalSource, number>;
  /** How often to recompute risk scores */
  readonly recompute_cadence: 'DAILY' | 'WEEKLY' | 'ON_EVENT';
  /** Risk score validity window in hours */
  readonly score_validity_hours: number;
  readonly updated_at: string;
  readonly updated_by: string;
}

/**
 * Default threshold configuration.
 */
export const DEFAULT_RISK_THRESHOLD_CONFIG: Omit<RiskThresholdConfig, 'tenant_id' | 'updated_at' | 'updated_by'> = {
  alert_threshold: 60,
  min_flagged_sources: 2,
  source_weights: {
    ACADEMIC_PERFORMANCE: 0.30,
    ATTENDANCE: 0.25,
    TASK_COMPLETION: 0.20,
    ENGAGEMENT: 0.10,
    BEHAVIORAL: 0.10,
    COMMUNICATION: 0.05,
  },
  source_thresholds: {
    ACADEMIC_PERFORMANCE: 60,
    ATTENDANCE: 50,
    TASK_COMPLETION: 60,
    ENGAGEMENT: 70,
    BEHAVIORAL: 50,
    COMMUNICATION: 80,
  },
  recompute_cadence: 'ON_EVENT',
  score_validity_hours: 168,
};

// ─────────────────────────────────────────────────────────────
// Intervention Tracking
// ─────────────────────────────────────────────────────────────

/**
 * Intervention record linked to a risk score.
 */
export interface RiskIntervention {
  readonly intervention_id: string;
  readonly risk_score_id: string;
  readonly student_id: string;
  readonly course_id: string;
  readonly tenant_id: string;
  readonly intervention_type: InterventionType;
  readonly status: InterventionStatus;
  /** Teacher who created/owns this intervention */
  readonly created_by: string;
  /** Description of planned intervention */
  readonly plan: string;
  /** Milestones to track */
  readonly milestones: InterventionMilestone[];
  /** Family communication linked (if any) */
  readonly family_communication_id?: string;
  /** Wellbeing referral linked (if any) */
  readonly referral_id?: string;
  readonly created_at: string;
  readonly updated_at: string;
  readonly resolved_at?: string;
}

/**
 * Types of interventions.
 */
export type InterventionType =
  | 'ACADEMIC_SUPPORT'       // Extra help, tutoring, reinforcement
  | 'FAMILY_ENGAGEMENT'      // Family communication and involvement
  | 'BEHAVIORAL_PLAN'        // Conduct improvement plan
  | 'WELLBEING_REFERRAL'     // Referral to wellbeing professional
  | 'ATTENDANCE_PLAN'        // Attendance improvement plan
  | 'COMBINED'               // Multi-dimensional intervention
  ;

/**
 * Intervention status lifecycle.
 */
export type InterventionStatus =
  | 'PLANNED'         // Created, not yet started
  | 'IN_PROGRESS'     // Active intervention
  | 'MONITORING'      // Intervention completed, monitoring results
  | 'RESOLVED'        // Risk resolved, intervention closed
  | 'ESCALATED'       // Escalated to higher authority
  ;

/**
 * Intervention milestone for progress tracking.
 */
export interface InterventionMilestone {
  readonly milestone_id: string;
  readonly description: string;
  readonly target_date: string;
  readonly completed: boolean;
  readonly completed_at?: string;
  readonly notes?: string;
}
