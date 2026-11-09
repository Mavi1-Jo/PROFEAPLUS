/**
 * PROFE A+ — Chile Law 21.719 Data Protection Readiness Types
 * Per Prompt Maestro v18 §168
 * REUSE_MAP #14 (Priority: P2)
 *
 * Formalizes type contracts for Chilean Personal Data Protection Law (Ley 21.719):
 * - Guiding principles and statutory obligations
 * - Special category processing: Minors (NNA - Niños, Niñas y Adolescentes)
 * - Rights of data subjects: ARCOP (Acceso, Rectificación, Cancelación, Oposición, Portabilidad, Bloqueo)
 * - Consent models: Parental representation vs progressive autonomy (14-18)
 * - Security breach notifications (Agencia de Protección de Datos Personales)
 * - Data Protection Impact Assessments (DPIA / EIPD) for educational AI
 * - Register of Processing Activities (RAT / ROPA)
 * - International data transfers and institutional DPO contracts
 *
 * Extends: src/lib/data-lifecycle/data-lifecycle-types.ts
 * Architecture Reference: A00V15R1
 */

import type {
  DataSensitivity,
  LegalBasis,
  DataRight,
  RequestStatus,
  DataCategory
} from './data-lifecycle-types';

// ─────────────────────────────────────────────────────────────
// Law 21.719 Statutory Principles & Compliance
// ─────────────────────────────────────────────────────────────

/**
 * Statutory principles enshrined in Chile Law 21.719 (Art. 3).
 */
export type ChileLawPrinciple =
  | 'LICITUD_Y_LEALTAD'          // Lawfulness and fairness
  | 'FINALIDAD'                  // Purpose limitation: strictly educational/administrative
  | 'PROPORCIONALIDAD'           // Data minimization: strictly necessary data
  | 'CALIDAD_Y_EXACTITUD'        // Accuracy and currency of educational data
  | 'SEGURIDAD'                  // Technical and organizational security safeguards
  | 'RESPONSABILIDAD_PROACTIVA'  // Accountability: provable compliance
  | 'TRANSPARENCIA_E_INFORMACION'// Clear, accessible transparency for families & teachers
  | 'CONFIDENCIALIDAD'           // Duty of secrecy by educational staff and processors
  ;

/**
 * Compliance audit entry for Law 21.719 principle verification.
 */
export interface ChileLawPrincipleCheck {
  readonly principle: ChileLawPrinciple;
  readonly compliant: boolean;
  readonly evidence_reference: string;
  readonly audited_at: string;
  readonly notes?: string;
}

// ─────────────────────────────────────────────────────────────
// Protection of Minors (NNA — Niños, Niñas y Adolescentes)
// ─────────────────────────────────────────────────────────────

/**
 * Age brackets defined under Chilean legal framework for minors.
 */
export type MinorAgeBracket =
  | 'UNDER_14'         // Requiere representación legal estricta de padres o tutores
  | 'BETWEEN_14_AND_18'// Autonomía progresiva: consentimiento propio o co-autorizado
  | 'ADULT_STUDENT'    // 18+ años: titular pleno
  ;

/**
 * Parental consent and representation record under Law 21.719.
 */
export interface ParentalConsentRecord {
  readonly consent_id: string;
  readonly tenant_id: string;
  readonly student_id: string;
  readonly age_bracket: MinorAgeBracket;
  /** Legal guardian identification (masked/hashed in non-admin contexts) */
  readonly guardian_id: string;
  readonly guardian_relationship: 'PADRE' | 'MADRE' | 'TUTOR_LEGAL' | 'APODERADO_INSTITUCIONAL';
  readonly purpose: 'EDUCATIONAL_CORE' | 'AI_ASSISTANCE' | 'PORTFOLIO_SHARING' | 'COMMUNICATIONS';
  readonly granted_at: string;
  readonly expires_at?: string;
  readonly status: 'ACTIVE' | 'REVOKED' | 'EXPIRED' | 'PENDING_VERIFICATION';
  readonly verification_method: 'DIGITAL_SIGNATURE' | 'SCHOOL_ENROLLMENT_DOCUMENT' | 'PORTAL_AUTH';
  /** Verification hash preventing tampering */
  readonly integrity_hash: string;
}

/**
 * Child Best Interest (Interés Superior de la Niñez) evaluation record.
 */
export interface ChildBestInterestAssessment {
  readonly assessment_id: string;
  readonly feature_or_processing: string;
  readonly benefit_to_student: string;
  readonly privacy_risk_mitigated: boolean;
  readonly profiling_prohibited: boolean; // Law 21.719 limits predictive profiling of minors
  readonly autonomous_decision_prohibited: boolean; // Direct automated decisions without human teacher barred
  readonly reviewed_by: string;
  readonly approved_at: string;
}

// ─────────────────────────────────────────────────────────────
// Extended ARCOP Rights (Chile Law 21.719)
// ─────────────────────────────────────────────────────────────

/**
 * Chilean statutory rights including Bloqueo (Temporary suspension).
 */
export type ChileARCOPRight =
  | DataRight
  | 'BLOQUEO'             // Temporal suspension while accuracy/legality is contested
  | 'OPOSICION_PERFILADO' // Specific right to oppose educational automated profiling
  | 'SUPRESION'           // Supresión / Eliminación (Ley 21.719 terminología)
  ;

/**
 * Formal ARCOP petition tracking under Chilean regulatory deadlines.
 * Law 21.719 establishes a statutory baseline of 30 calendar days to respond (prorrogable por hasta 30 días adicionales).
 */
export interface ChileARCOPPetition {
  readonly petition_id: string;
  readonly tenant_id: string;
  readonly requester_type: 'ESTUDIANTE' | 'APODERADO' | 'DOCENTE' | 'PERSONAL_COLEGIO';
  readonly requester_id: string;
  readonly right_exercised: ChileARCOPRight;
  readonly statutory_deadline_calendar_days: 30;
  /** @deprecated Kept for backwards compatibility */
  readonly statutory_deadline_business_days?: 15;
  readonly received_at: string;
  readonly deadline_at: string;
  readonly status: RequestStatus;
  readonly resolution?: {
    readonly resolved_at: string;
    readonly outcome: 'ACCEPTED' | 'REJECTED_LEGAL_GROUNDS' | 'PARTIALLY_ACCEPTED';
    readonly legal_ground?: string;
    readonly action_summary: string;
  };
  /** Notification to the Chilean Data Protection Agency if contested */
  readonly escalated_to_agency: boolean;
  readonly agency_case_number?: string;
}

// ─────────────────────────────────────────────────────────────
// Security Breach Notifications (Agencia de Protección de Datos)
// ─────────────────────────────────────────────────────────────

/**
 * Severity level of personal data security breach.
 */
export type BreachRiskLevel =
  | 'LOW'       // Sin impacto verosímil en derechos de titulares
  | 'MEDIUM'    // Impacto moderado sin datos sensibles de menores
  | 'HIGH'      // Afectación potencial de datos PII de menores o credenciales
  | 'CRITICAL'  // Acceso no autorizado masivo a datos confidenciales/salud/NNA
  ;

/**
 * Statutory breach notification record for Law 21.719.
 * High/critical incidents require reporting to Agencia sin dilaciones indebidas.
 */
export interface ChileSecurityBreachNotification {
  readonly incident_id: string;
  readonly tenant_id: string;
  readonly detected_at: string;
  readonly breach_type: 'CONFIDENTIALITY' | 'INTEGRITY' | 'AVAILABILITY';
  readonly risk_level: BreachRiskLevel;
  readonly affected_categories: DataCategory[];
  readonly estimated_affected_subjects: number;
  readonly includes_minors: boolean;
  /** Mandatory notification to Agency sin dilaciones indebidas when HIGH/CRITICAL */
  readonly requires_agency_notification: boolean;
  readonly agency_notified_at?: string;
  readonly agency_acknowledgement_id?: string;
  /** Direct communication to data subjects if high risk to their rights */
  readonly requires_subject_notification: boolean;
  readonly subjects_notified_at?: string;
  readonly containment_actions: string[];
  readonly root_cause: string;
  readonly status: 'CONTAINED' | 'UNDER_INVESTIGATION' | 'REPORTED' | 'CLOSED';
}

// ─────────────────────────────────────────────────────────────
// Register of Processing Activities (RAT / ROPA - Art. 28)
// ─────────────────────────────────────────────────────────────

/**
 * Register of Processing Activities (Registro de Actividades de Tratamiento).
 */
export interface ChileProcessingActivityRecord {
  readonly activity_id: string;
  readonly tenant_id: string;
  readonly activity_name: string;
  readonly educational_purpose: string;
  readonly legal_basis: LegalBasis;
  readonly data_categories: DataCategory[];
  readonly sensitivities_involved: DataSensitivity[];
  readonly involves_minors: boolean;
  readonly retention_schedule_id: string;
  readonly technical_security_measures: string[];
  readonly recipients: string[]; // Internal roles or authorized processors
  readonly international_transfer: boolean;
  readonly transfer_destination_country?: string;
  readonly updated_at: string;
}

// ─────────────────────────────────────────────────────────────
// Educational AI Impact Assessment (EIPD / DPIA)
// ─────────────────────────────────────────────────────────────

/**
 * Data Protection Impact Assessment tailored for AI usage in K-12 education.
 */
export interface ChileEducationalAIAssessment {
  readonly assessment_id: string;
  readonly tenant_id: string;
  readonly ai_feature_name: string; // e.g. "Generación de rúbricas", "Feedback pedagógico"
  readonly model_family: string;
  readonly pii_redaction_verified: boolean;
  readonly prompt_storage_policy: 'EPHEMERAL' | 'TENANT_ISOLATED_SECURE';
  readonly human_in_the_loop_mandatory: true; // Invariant: AI is only draft/support
  readonly automated_grading_stand_alone: false; // Invariant: no autonomous grade without teacher
  readonly residual_risk_level: 'LOW' | 'MEDIUM';
  readonly dpo_approved: boolean;
  readonly approved_at: string;
}

// ─────────────────────────────────────────────────────────────
// Data Protection Officer (DPO / Delegado de Protección)
// ─────────────────────────────────────────────────────────────

/**
 * Institutional DPO designation record.
 */
export interface ChileDPODesignation {
  readonly tenant_id: string;
  readonly dpo_name: string;
  readonly dpo_email: string;
  readonly dpo_phone?: string;
  readonly appointed_at: string;
  readonly registered_with_agency: boolean;
  readonly agency_registry_code?: string;
  readonly status: 'ACTIVE' | 'TEMPORARY' | 'EXTERNAL_COUNSEL';
}
