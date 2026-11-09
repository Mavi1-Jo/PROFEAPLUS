/**
 * PROFE A+ — Family Mode Types
 * Per Prompt Maestro v18 §195
 * REUSE_MAP #17 (Priority: FUTURE_READY)
 *
 * Defines the type contracts for Family Mode (future guardian/family portal):
 * - Guardian profile & multi-student relationship management
 * - Academic monitoring dashboard (published grades, attendance, milestones)
 * - School communication channel (teacher meetings/citaciones, official notices)
 * - Consent & statutory legal authorizations center (field trips, data consent)
 * - Justifications & absence notes (medical, personal)
 * - Non-stigmatizing formative support alerts
 * - Family notification preferences & quiet hours
 *
 * Sources:
 *   §195: Family Mode specifications and guardian engagement
 *   SRC01.CO.01: Communications with families
 *   SRC15.RISK.PRIVACY: Parental rights & minors data governance
 *
 * Frozen Architecture Reference: A00V15R1
 */

// ─────────────────────────────────────────────────────────────
// Guardian Profile & Multi-Student Association
// ─────────────────────────────────────────────────────────────

/**
 * Guardian role in relation to the student.
 */
export type GuardianRole =
  | 'APODERADO_TITULAR'       // Primary legal guardian
  | 'APODERADO_SUPLENTE'      // Secondary/substitute guardian
  | 'PADRE'
  | 'MADRE'
  | 'TUTOR_LEGAL'
  ;

/**
 * Family portal guardian profile.
 */
export interface GuardianProfile {
  readonly guardian_id: string;
  readonly tenant_id: string;
  readonly full_name: string;
  readonly email: string;
  readonly phone_number: string;
  readonly preferred_channel: 'EMAIL' | 'WHATSAPP' | 'APP_NOTIFICATION';
  readonly quiet_hours?: {
    readonly enabled: boolean;
    readonly start_time: string; // e.g. "20:00"
    readonly end_time: string;   // e.g. "08:00"
  };
  readonly linked_students: ReadonlyArray<GuardianStudentLink>;
}

/**
 * Association between a guardian and an enrolled student.
 */
export interface GuardianStudentLink {
  readonly student_id: string;
  readonly student_display_name: string;
  readonly relationship: GuardianRole;
  readonly school_name: string;
  readonly grade_level: string;
  readonly is_primary_contact: boolean;
  readonly verified_by_school: boolean;
  readonly linked_at: string;
}

// ─────────────────────────────────────────────────────────────
// Academic Overview for Guardians
// ─────────────────────────────────────────────────────────────

/**
 * Summary card of a student's academic progress visible to family.
 */
export interface FamilyStudentAcademicSummary {
  readonly student_id: string;
  readonly period_name: string;
  readonly overall_attendance_percentage: number;
  readonly completed_evaluations_count: number;
  readonly pending_evaluations_count: number;
  readonly subject_summaries: ReadonlyArray<{
    readonly subject_name: string;
    readonly teacher_name: string;
    readonly latest_published_grade?: number;
    readonly attendance_percentage: number;
    readonly formative_status: 'EXCELENTE' | 'ADECUADO' | 'REQUIERE_APOYO';
  }>;
}

// ─────────────────────────────────────────────────────────────
// School Communications & Citaciones
// ─────────────────────────────────────────────────────────────

/**
 * Meeting invitation or citation sent by school to guardian.
 */
export interface SchoolCitation {
  readonly citation_id: string;
  readonly tenant_id: string;
  readonly student_id: string;
  readonly requested_by_staff: string;
  readonly role_of_staff: 'DOCENTE_JEFE' | 'DOCENTE_ASIGNATURA' | 'ORIENTADOR' | 'DIRECTIVO';
  readonly meeting_topic: string;
  readonly meeting_type: 'PRESENCIAL' | 'VIRTUAL';
  readonly scheduled_at: string;
  readonly location_or_link?: string;
  readonly status: 'INVITED' | 'CONFIRMED' | 'RESCHEDULED' | 'CANCELLED' | 'COMPLETED';
  readonly guardian_response_notes?: string;
  readonly created_at: string;
}

/**
 * Absence justification submitted by guardian to school.
 */
export interface AbsenceJustification {
  readonly justification_id: string;
  readonly student_id: string;
  readonly guardian_id: string;
  readonly date_from: string;
  readonly date_to: string;
  readonly reason_category: 'MEDICA' | 'FAMILIAR' | 'TRAMITE' | 'OTRO';
  readonly description: string;
  readonly medical_certificate_url?: string;
  readonly status: 'SUBMITTED' | 'APPROVED_BY_INSPECTOR' | 'REJECTED';
  readonly reviewed_by?: string;
  readonly reviewed_at?: string;
}

// ─────────────────────────────────────────────────────────────
// Authorizations & Legal Consent Center
// ─────────────────────────────────────────────────────────────

/**
 * School activity authorization request (e.g. salida pedagógica).
 */
export interface SchoolAuthorizationRequest {
  readonly authorization_id: string;
  readonly tenant_id: string;
  readonly student_id: string;
  readonly title: string;
  readonly description: string;
  readonly activity_date: string;
  readonly departure_time?: string;
  readonly return_time?: string;
  readonly destination?: string;
  readonly cost_to_family: number; // 0 if free
  readonly transport_details?: string;
  readonly deadline_to_respond: string;
  readonly status: 'PENDING' | 'AUTHORIZED' | 'DECLINED' | 'EXPIRED';
  readonly guardian_decision_at?: string;
  readonly guardian_digital_signature_hash?: string;
}

// ─────────────────────────────────────────────────────────────
// Formative Support Alerts
// ─────────────────────────────────────────────────────────────

/**
 * Constructive, non-stigmatizing early support notice for family.
 */
export interface FamilySupportNotice {
  readonly notice_id: string;
  readonly student_id: string;
  readonly subject: string;
  readonly teacher_observation: string;
  readonly recommended_action_at_home: string;
  readonly support_resources_provided: readonly string[];
  readonly issued_at: string;
  readonly acknowledged: boolean;
}
