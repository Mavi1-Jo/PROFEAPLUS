/**
 * PROFE A+ — Student Mode Types
 * Per Prompt Maestro v18 §194
 * REUSE_MAP #16 (Priority: FUTURE_READY)
 *
 * Defines the type contracts for Student Mode (future student-facing portal):
 * - Student profile view (alias-safe, student-privacy compliant)
 * - Assigned tasks and due date tracking
 * - Teacher-approved feedback view (HITL invariant: no unreviewed AI output)
 * - Formative self-assessments and metacognitive reflection
 * - Student evidence collection and portfolio showcase
 * - Learning resources and study material access
 * - Safety restrictions: student-safe AI boundary, no unguided answer generation
 *
 * Sources:
 *   §194: Student Mode specifications and security boundaries
 *   SRC06.C08: Evidence Center student portfolio
 *   SRC15.RISK.PRIVACY: Strict minors PII minimization
 *
 * Frozen Architecture Reference: A00V15R1
 */

// ─────────────────────────────────────────────────────────────
// Student Portal Profile & Session
// ─────────────────────────────────────────────────────────────

/**
 * Privacy-safe student portal view profile.
 */
export interface StudentPortalProfile {
  readonly student_id: string;
  readonly tenant_id: string;
  /** Masked or alias representation per student-privacy framework */
  readonly display_name: string;
  readonly grade_level: string;
  readonly course_id: string;
  readonly course_name: string;
  readonly academic_year: number;
  readonly avatar_seed?: string;
  readonly preferred_theme?: 'SYSTEM' | 'LIGHT' | 'CONTRAST';
}

// ─────────────────────────────────────────────────────────────
// Student Tasks & Assignments View
// ─────────────────────────────────────────────────────────────

/**
 * Status of a student task from the student perspective.
 */
export type StudentTaskStatus =
  | 'PENDING'       // Assigned, not yet started
  | 'IN_PROGRESS'   // Draft response saved
  | 'SUBMITTED'     // Submitted for teacher evaluation
  | 'GRADED'        // Graded and published by teacher
  | 'OVERDUE'       // Due date passed without submission
  ;

/**
 * Task item presented to the student.
 */
export interface StudentTaskView {
  readonly task_id: string;
  readonly title: string;
  readonly subject: string;
  readonly description: string;
  readonly due_date: string;
  readonly status: StudentTaskStatus;
  readonly allow_late_submission: boolean;
  readonly max_score?: number;
  readonly submission_requirements: {
    readonly format: 'TEXT' | 'FILE_ATTACHMENT' | 'MULTIPLE_CHOICE' | 'ONLINE_FORM';
    readonly max_attachments?: number;
    readonly allowed_file_types?: string[];
  };
  /** Teacher-provided learning resources attached to this task */
  readonly attached_resource_ids: readonly string[];
}

/**
 * Student task submission payload.
 */
export interface StudentSubmission {
  readonly submission_id: string;
  readonly task_id: string;
  readonly student_id: string;
  readonly submitted_at: string;
  readonly content_text?: string;
  readonly attachment_urls: readonly string[];
  readonly self_assessment_notes?: string;
}

// ─────────────────────────────────────────────────────────────
// Feedback & Grades View (Human Teacher Approved Only)
// ─────────────────────────────────────────────────────────────

/**
 * Approved feedback item displayed to the student.
 * Invariant: AI feedback must be approved by the teacher before showing here.
 */
export interface StudentFeedbackView {
  readonly feedback_id: string;
  readonly task_id: string;
  readonly teacher_id: string;
  readonly qualitative_feedback: string;
  readonly score?: number;
  readonly score_max?: number;
  readonly rubric_scores?: ReadonlyArray<{
    readonly criterion_name: string;
    readonly level_achieved: string;
    readonly points: number;
  }>;
  readonly strengths: readonly string[];
  readonly areas_for_growth: readonly string[];
  readonly published_at: string;
  readonly acknowledged_by_student: boolean;
}

// ─────────────────────────────────────────────────────────────
// Formative Reflection & Self-Assessment
// ─────────────────────────────────────────────────────────────

/**
 * Formative self-reflection submitted by student.
 */
export interface StudentSelfReflection {
  readonly reflection_id: string;
  readonly student_id: string;
  readonly task_id?: string;
  readonly confidence_level: 1 | 2 | 3 | 4 | 5;
  readonly what_i_learned: string;
  readonly questions_i_have: string;
  readonly created_at: string;
}

// ─────────────────────────────────────────────────────────────
// Student Evidence & Portfolio View
// ─────────────────────────────────────────────────────────────

/**
 * Student evidence showcase item.
 */
export interface StudentEvidenceShowcaseItem {
  readonly item_id: string;
  readonly student_id: string;
  readonly title: string;
  readonly subject: string;
  readonly learning_objective_ref?: string;
  readonly artifact_type: 'WRITING' | 'PROJECT' | 'EVALUATION' | 'AUDIO_VIDEO';
  readonly teacher_commendation?: string;
  readonly date_achieved: string;
}

// ─────────────────────────────────────────────────────────────
// Student Safety Guardrails
// ─────────────────────────────────────────────────────────────

/**
 * Guardrail policy preventing unauthorized AI usage by students.
 */
export interface StudentSafetyPolicy {
  readonly direct_generative_ai_enabled: false; // Invariant: students cannot directly query raw LLM
  readonly guided_comprehension_assistance_enabled: boolean;
  readonly profanity_and_safety_filtering: true;
  readonly time_window_access?: {
    readonly allowed_start_hour: number;
    readonly allowed_end_hour: number;
  };
}
