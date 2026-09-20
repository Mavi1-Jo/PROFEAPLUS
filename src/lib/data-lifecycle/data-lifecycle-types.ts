/**
 * PROFE A+ — Data Lifecycle Types
 * Per Prompt Maestro v18 §165
 * REUSE_MAP #13 (Priority: P1)
 *
 * Defines the type contracts for data lifecycle management:
 * - Data classification and sensitivity
 * - Retention policies
 * - Deletion and anonymization
 * - Data subject rights (ARCO/Chile Law readiness)
 *
 * Sources:
 *   SRC15.RISK.PRIVACY: Student/family data, consent, traceability, minors PII
 *   SRC20.DATA.DETAIL: Data model, RLS, policies, tenant isolation, secure storage
 *   §165: Data lifecycle management requirements
 *
 * REUSE_MAP#14 (Chile Law 21.719 readiness) extends these types.
 *
 * Frozen Architecture Reference: A00V15R1
 */

// ─────────────────────────────────────────────────────────────
// Data Classification
// ─────────────────────────────────────────────────────────────

/**
 * Data sensitivity classification.
 */
export type DataSensitivity =
  | 'PUBLIC'           // Non-sensitive, publicly visible
  | 'INTERNAL'         // Internal to institution, not sensitive
  | 'CONFIDENTIAL'     // Sensitive, access-controlled
  | 'PII'              // Personally identifiable information
  | 'MINOR_PII'        // PII of a minor — highest protection
  | 'HEALTH_DATA'      // Health/wellbeing data — special category
  ;

/**
 * Data classification record for a specific data element.
 */
export interface DataClassification {
  readonly table_name: string;
  readonly column_name: string;
  readonly sensitivity: DataSensitivity;
  /** Whether this field requires encryption at rest */
  readonly encrypt_at_rest: boolean;
  /** Whether this field should be masked in logs */
  readonly mask_in_logs: boolean;
  /** Whether this field should be redacted in AI context */
  readonly redact_for_ai: boolean;
  /** Retention policy for this field */
  readonly retention_policy: string;
  /** Legal basis for processing (GDPR/Chile Law style) */
  readonly legal_basis: LegalBasis;
}

/**
 * Legal basis for data processing.
 */
export type LegalBasis =
  | 'CONSENT'                   // Explicit consent from data subject
  | 'CONTRACTUAL_NECESSITY'     // Necessary for service delivery
  | 'LEGITIMATE_INTEREST'       // Legitimate interest (with balancing test)
  | 'LEGAL_OBLIGATION'          // Required by law
  | 'PUBLIC_INTEREST'           // Public interest (educational)
  | 'VITAL_INTEREST'            // Protection of vital interests
  ;

// ─────────────────────────────────────────────────────────────
// Retention Policies
// ─────────────────────────────────────────────────────────────

/**
 * Data retention policy.
 */
export interface RetentionPolicy {
  readonly policy_id: string;
  readonly name: string;
  readonly description: string;
  /** Data categories this policy applies to */
  readonly applies_to: DataCategory[];
  /** Retention duration */
  readonly retention_duration: RetentionDuration;
  /** What happens when retention expires */
  readonly on_expiry: RetentionAction;
  /** Whether this policy is overridable by institution */
  readonly institution_overridable: boolean;
  /** Minimum retention (cannot be shortened below this) */
  readonly minimum_retention_days: number;
}

/**
 * Data categories for retention policies.
 */
export type DataCategory =
  | 'USER_PROFILE'              // Teacher/admin profiles
  | 'STUDENT_RECORD'            // Student academic records
  | 'ASSESSMENT_DATA'           // Grades, scores, rubrics
  | 'COMMUNICATION_LOG'         // Messages, notifications
  | 'AI_INTERACTION'            // AI prompts, responses, traces
  | 'AUDIT_LOG'                 // Audit trail entries
  | 'FLOW_EXECUTION'            // Automation execution records
  | 'SESSION_DATA'              // Login sessions, auth events
  | 'ATTACHMENT'                // Uploaded files (C06 EPHEMERAL)
  | 'ANALYTICS_EVENT'           // Usage analytics
  ;

/**
 * Retention duration specification.
 */
export interface RetentionDuration {
  readonly value: number;
  readonly unit: 'DAYS' | 'MONTHS' | 'YEARS' | 'INDEFINITE' | 'UNTIL_ACCOUNT_DELETION';
  /** Whether duration counts from creation or last access */
  readonly from: 'CREATION' | 'LAST_ACCESS' | 'ACCOUNT_DELETION' | 'ACADEMIC_YEAR_END';
}

/**
 * Action to take when retention expires.
 */
export type RetentionAction =
  | 'DELETE'              // Hard delete
  | 'ANONYMIZE'           // Remove PII, keep aggregate data
  | 'ARCHIVE'             // Move to cold storage
  | 'REVIEW'              // Flag for manual review before action
  ;

// ─────────────────────────────────────────────────────────────
// Data Subject Rights
// ─────────────────────────────────────────────────────────────

/**
 * Data subject rights request.
 * Prepares for ARCO rights (Access, Rectification, Cancellation, Opposition).
 */
export interface DataSubjectRequest {
  readonly request_id: string;
  readonly tenant_id: string;
  readonly requester_id: string;
  /** Type of right being exercised */
  readonly right_type: DataRight;
  /** Status of the request */
  readonly status: RequestStatus;
  /** Scope of the request */
  readonly scope: DataRequestScope;
  /** Verification of identity */
  readonly identity_verified: boolean;
  /** Response deadline */
  readonly deadline: string;
  /** Actual response date */
  readonly responded_at?: string;
  readonly created_at: string;
  readonly updated_at: string;
}

/**
 * Data rights that can be exercised.
 */
export type DataRight =
  | 'ACCESS'          // Right to access personal data
  | 'RECTIFICATION'   // Right to correct inaccurate data
  | 'DELETION'        // Right to erasure / cancellation
  | 'PORTABILITY'     // Right to data portability
  | 'OPPOSITION'      // Right to oppose processing
  | 'RESTRICTION'     // Right to restrict processing
  ;

/**
 * Request processing status.
 */
export type RequestStatus =
  | 'RECEIVED'        // Request received, identity verification pending
  | 'VERIFIED'        // Identity verified, processing
  | 'IN_PROGRESS'     // Being processed
  | 'COMPLETED'       // Request fulfilled
  | 'PARTIALLY_COMPLETED' // Partially fulfilled (some data exempt)
  | 'DENIED'          // Request denied (with reason)
  ;

/**
 * Scope of a data subject request.
 */
export interface DataRequestScope {
  /** Specific data categories requested */
  readonly categories?: DataCategory[];
  /** Date range */
  readonly date_range?: {
    readonly start: string;
    readonly end: string;
  };
  /** Whether to include data from third-party integrations */
  readonly include_integrations: boolean;
  /** Whether to include AI interaction data */
  readonly include_ai_data: boolean;
}

// ─────────────────────────────────────────────────────────────
// Anonymization
// ─────────────────────────────────────────────────────────────

/**
 * Anonymization strategy for a data field.
 */
export interface AnonymizationStrategy {
  readonly field: string;
  readonly method: AnonymizationMethod;
  /** Whether the anonymization is reversible (pseudonymization) */
  readonly reversible: boolean;
  /** Key reference if pseudonymization (key stored separately) */
  readonly key_ref?: string;
}

/**
 * Anonymization methods.
 */
export type AnonymizationMethod =
  | 'DELETION'        // Remove the field entirely
  | 'HASH'            // One-way hash
  | 'PSEUDONYMIZE'    // Replace with consistent pseudonym
  | 'GENERALIZE'      // Replace with broader category (e.g., age→age_range)
  | 'MASK'            // Partial masking (e.g., email → j***@gmail.com)
  | 'NOISE'           // Add statistical noise (for aggregate data)
  ;
