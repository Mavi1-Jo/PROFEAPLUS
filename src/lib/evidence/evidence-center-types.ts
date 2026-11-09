/**
 * PROFE A+ — Evidence Center Types
 * Per Prompt Maestro v18 §182
 * REUSE_MAP #8 (Priority: P1)
 *
 * Defines the type contracts for the Evidence Center module:
 * - Portfolios (student, course, teacher)
 * - Evidence items and collections
 * - Progress tracking and alerts
 * - Secure export and sharing
 * - Multi-audience views (teacher, UTP, family)
 *
 * Sources:
 *   SRC06.C08: Evidence Center: portfolios, progress, alerts, meetings,
 *              teachers, UTP, families, reports, secure export
 *   SRC06.C08.VALUE: Evidencia lista para decisiones
 *   SRC05.RF06.SEQ: Corrected → Feedback → Recovery resources → New evidence
 *   SRC05.RF08.SEQ: Evidence → Monthly/quarterly report → Export
 *   SRC07.ADD.08: Evidence Center (strategic recommendation)
 *
 * Frozen Architecture Reference: A00V15R1
 */

// ─────────────────────────────────────────────────────────────
// Evidence Items
// ─────────────────────────────────────────────────────────────

/**
 * Types of evidence that can be collected in the Evidence Center.
 */
export type EvidenceType =
  | 'ASSESSMENT_RESULT'     // Grade, score, rubric evaluation
  | 'FORMATIVE_OBSERVATION' // Teacher observation note
  | 'STUDENT_WORK'          // Submitted work sample
  | 'FEEDBACK_RECORD'       // Feedback given to student
  | 'REINFORCEMENT_LOG'     // Reinforcement activity completed
  | 'ATTENDANCE_RECORD'     // Attendance data
  | 'INTERVENTION_LOG'      // Early intervention record
  | 'MEETING_NOTES'         // Parent/teacher meeting notes
  | 'BEHAVIORAL_NOTE'       // Behavioral observation
  | 'ACHIEVEMENT'           // Achievement or milestone
  | 'FLOW_EXECUTION'        // Automated flow output relevant to student
  ;

/**
 * Evidence item — the atomic unit of the Evidence Center.
 * Each item is a piece of evidence about a student's progress.
 */
export interface EvidenceItem {
  readonly evidence_id: string;
  readonly tenant_id: string;
  readonly student_id: string;
  readonly course_id: string;
  readonly teacher_id: string;
  readonly evidence_type: EvidenceType;
  /** Human-readable title */
  readonly title: string;
  /** Structured content (varies by type) */
  readonly content: EvidenceContent;
  /** Curriculum alignment (which OAs/skills this evidence relates to) */
  readonly curriculum_alignment?: {
    readonly oa_ids: string[];
    readonly skill_ids: string[];
    readonly indicator_ids: string[];
  };
  /** Source reference (assessment ID, flow execution ID, etc.) */
  readonly source_ref?: {
    readonly source_type: string;
    readonly source_id: string;
  };
  /** Privacy classification */
  readonly privacy_level: EvidencePrivacyLevel;
  /** Who can view this evidence */
  readonly visibility: EvidenceVisibility;
  /** Attachments (secure references, not inline data) */
  readonly attachments: EvidenceAttachment[];
  readonly created_at: string;
  readonly updated_at: string;
}

/**
 * Evidence content — structured data depending on evidence type.
 */
export interface EvidenceContent {
  /** Score or grade (for assessment results) */
  readonly score?: number;
  readonly max_score?: number;
  readonly percentage?: number;
  /** Achievement level (for indicator-based evidence) */
  readonly achievement_level?: 'INITIAL' | 'DEVELOPING' | 'ACHIEVED' | 'EXCEEDED';
  /** Narrative text (for observations, notes) */
  readonly narrative?: string;
  /** Structured data (type-specific) */
  readonly metadata?: Record<string, unknown>;
}

/**
 * Privacy level for evidence items.
 * Determines who can access and what PII protections apply.
 */
export type EvidencePrivacyLevel =
  | 'STANDARD'           // Normal academic evidence — teacher, UTP, admin
  | 'SENSITIVE'          // Behavioral, wellbeing — restricted access
  | 'CONFIDENTIAL'       // Referral, intervention — need-to-know only
  ;

/**
 * Visibility settings for evidence items.
 */
export interface EvidenceVisibility {
  readonly teacher: boolean;
  readonly utp: boolean;
  readonly leadership: boolean;
  readonly family: boolean;
  readonly student: boolean;
}

/**
 * Secure attachment reference for evidence items.
 * Actual files are stored in secure storage; this is a reference only.
 */
export interface EvidenceAttachment {
  readonly attachment_id: string;
  readonly filename: string;
  readonly mime_type: string;
  readonly size_bytes: number;
  /** Secure storage reference (not a public URL) */
  readonly storage_ref: string;
  /** Whether this attachment has been scanned/validated */
  readonly validated: boolean;
}

// ─────────────────────────────────────────────────────────────
// Portfolios
// ─────────────────────────────────────────────────────────────

/**
 * Student portfolio — a collection of evidence for a specific student.
 */
export interface StudentPortfolio {
  readonly portfolio_id: string;
  readonly tenant_id: string;
  readonly student_id: string;
  readonly course_id: string;
  readonly academic_year: number;
  /** Semester or period */
  readonly period?: string;
  /** Summary statistics (computed, not stored) */
  readonly summary: PortfolioSummary;
  /** Evidence item IDs in this portfolio */
  readonly evidence_ids: string[];
  /** Portfolio status */
  readonly status: 'ACTIVE' | 'ARCHIVED' | 'EXPORTED';
  readonly created_at: string;
  readonly updated_at: string;
}

/**
 * Computed portfolio summary statistics.
 */
export interface PortfolioSummary {
  /** Total evidence items */
  readonly total_items: number;
  /** Items by type */
  readonly items_by_type: Record<EvidenceType, number>;
  /** Average score (across assessment results) */
  readonly average_score?: number;
  /** Most recent evidence date */
  readonly last_evidence_at?: string;
  /** OAs with evidence */
  readonly oa_coverage_count: number;
  /** OAs without evidence */
  readonly oa_gap_count: number;
  /** Progress trend */
  readonly trend: ProgressTrend;
}

/**
 * Progress trend direction.
 */
export type ProgressTrend =
  | 'IMPROVING'         // Positive trajectory
  | 'STABLE'            // No significant change
  | 'DECLINING'         // Negative trajectory
  | 'INSUFFICIENT_DATA' // Not enough data points
  ;

// ─────────────────────────────────────────────────────────────
// Progress Alerts
// ─────────────────────────────────────────────────────────────

/**
 * Evidence-based progress alert.
 * Generated when portfolio data meets alert conditions.
 */
export interface ProgressAlert {
  readonly alert_id: string;
  readonly tenant_id: string;
  readonly student_id: string;
  readonly course_id: string;
  readonly alert_type: ProgressAlertType;
  readonly severity: 'INFO' | 'WARNING' | 'CRITICAL';
  readonly title: string;
  readonly description: string;
  /** Evidence items that triggered this alert */
  readonly triggering_evidence_ids: string[];
  /** Whether teacher has acknowledged this alert */
  readonly acknowledged: boolean;
  readonly acknowledged_at?: string;
  readonly acknowledged_by?: string;
  /** Whether an intervention has been created */
  readonly intervention_created: boolean;
  readonly created_at: string;
}

/**
 * Types of progress alerts.
 */
export type ProgressAlertType =
  | 'DECLINING_PERFORMANCE'    // Scores trending down
  | 'ATTENDANCE_CONCERN'       // Attendance below threshold
  | 'MISSING_EVIDENCE'         // No evidence for required OAs
  | 'ASSESSMENT_GAP'           // No assessments in configured period
  | 'SKILL_DEFICIT'            // Specific skill consistently low
  | 'POSITIVE_BREAKTHROUGH'    // Significant improvement (celebrate!)
  ;

// ─────────────────────────────────────────────────────────────
// Multi-Audience Views
// ─────────────────────────────────────────────────────────────

/**
 * View configuration for different audiences.
 * SRC06.C08: teachers, UTP, families
 */
export interface EvidenceView {
  readonly view_type: EvidenceViewAudience;
  /** Fields visible in this view */
  readonly visible_fields: string[];
  /** Evidence types visible */
  readonly visible_evidence_types: EvidenceType[];
  /** Privacy levels accessible */
  readonly accessible_privacy_levels: EvidencePrivacyLevel[];
  /** Whether aggregate statistics are shown */
  readonly show_aggregates: boolean;
  /** Whether individual evidence items are shown */
  readonly show_individual_items: boolean;
}

/**
 * Audience types for evidence views.
 */
export type EvidenceViewAudience =
  | 'TEACHER'          // Full view — all evidence types
  | 'UTP'              // Academic overview — no behavioral details
  | 'LEADERSHIP'       // Aggregate metrics — no individual student PII
  | 'FAMILY'           // Student-specific — academic only, filtered
  | 'STUDENT'          // Own portfolio — age-appropriate, curated
  ;

// ─────────────────────────────────────────────────────────────
// Secure Export
// ─────────────────────────────────────────────────────────────

/**
 * Export request for evidence data.
 * SRC06.C08: secure export
 */
export interface EvidenceExportRequest {
  readonly export_id: string;
  readonly tenant_id: string;
  readonly requester_id: string;
  readonly requester_role: string;
  /** What to export */
  readonly scope: EvidenceExportScope;
  /** Export format */
  readonly format: 'PDF' | 'DOCX' | 'CSV' | 'JSON';
  /** Privacy filter — only evidence at or below this level */
  readonly max_privacy_level: EvidencePrivacyLevel;
  /** Export status */
  readonly status: 'PENDING' | 'GENERATING' | 'READY' | 'EXPIRED' | 'FAILED';
  /** Secure download link (expiring) */
  readonly download_url?: string;
  readonly expires_at?: string;
  readonly created_at: string;
}

/**
 * Scope of an evidence export.
 */
export interface EvidenceExportScope {
  readonly scope_type: 'STUDENT' | 'COURSE' | 'SUBJECT' | 'PERIOD';
  readonly student_ids?: string[];
  readonly course_ids?: string[];
  readonly date_range?: {
    readonly start: string;
    readonly end: string;
  };
  readonly evidence_types?: EvidenceType[];
}
