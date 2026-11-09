/**
 * PROFE A+ — Threat Model Types
 * Per Prompt Maestro v18 §156
 * REUSE_MAP #12 (Priority: P1)
 *
 * Formalizes the threat model as type contracts:
 * - Threat categories and vectors
 * - Risk assessment framework
 * - Mitigation controls
 * - Security review requirements
 *
 * Sources:
 *   SRC15: Technical/operational/legal risks (§81–§86)
 *   SRC16: Future threats (§87–§92)
 *   SRC10: Critical analysis and solutions (§45–§50)
 *
 * Frozen Architecture Reference: A00V15R1
 */

// ─────────────────────────────────────────────────────────────
// Threat Categories
// ─────────────────────────────────────────────────────────────

/**
 * Threat categories from SRC15 and SRC16.
 */
export type ThreatCategory =
  | 'THIRD_PARTY_DEPENDENCY'     // SRC15.RISK.THIRD: AI, messaging, infra
  | 'AI_QUALITY'                 // SRC15.RISK.QUALITY: hallucination, inconsistency
  | 'PRIVACY_DATA'               // SRC15.RISK.PRIVACY: student/family data
  | 'INTEGRATION_FAILURE'        // SRC15.RISK.INTEGRATION: API changes, failures
  | 'OPERATIONS'                 // SRC15.RISK.OPS: compounded errors, support
  | 'SCALE_CUSTOMIZATION'        // SRC15.RISK.SCALE: country/curriculum debt
  | 'COMPETITIVE'                // SRC16.THREAT.COMP: Big Tech verticalization
  | 'FLOW_COMPLEXITY'            // SRC16.THREAT.BUILDER: debugging, power-user bias
  | 'PEDAGOGICAL_TRUST'          // SRC16.THREAT.PED: superficial content, errors
  | 'PLATFORM_IRRELEVANCE'       // SRC16.THREAT.IRREL: no killer cases, no saving
  | 'ACADEMIC_MISUSE'            // SRC10.RISK.MISUSE: cheating, non-educational use
  ;

/**
 * Threat vector — specific attack or failure path.
 */
export interface ThreatVector {
  readonly vector_id: string;
  readonly category: ThreatCategory;
  readonly name: string;
  readonly description: string;
  /** Impact if realized */
  readonly impact: ThreatImpact;
  /** Likelihood assessment */
  readonly likelihood: ThreatLikelihood;
  /** Overall risk level (impact × likelihood) */
  readonly risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  /** Applicable mitigations */
  readonly mitigation_ids: string[];
  /** Source reference in the ledger */
  readonly source_ref: string;
  /** Last reviewed */
  readonly reviewed_at: string;
}

/**
 * Threat impact assessment.
 */
export type ThreatImpact =
  | 'NEGLIGIBLE'    // Minor inconvenience
  | 'LOW'           // Limited impact, easily recovered
  | 'MEDIUM'        // Significant impact, recovery possible
  | 'HIGH'          // Major impact, difficult recovery
  | 'SEVERE'        // Critical impact, potential data loss or legal issue
  ;

/**
 * Threat likelihood assessment.
 */
export type ThreatLikelihood =
  | 'RARE'          // Very unlikely
  | 'UNLIKELY'      // Could happen but improbable
  | 'POSSIBLE'      // Reasonable possibility
  | 'LIKELY'        // Expected to happen at some point
  | 'ALMOST_CERTAIN' // Will happen without mitigation
  ;

// ─────────────────────────────────────────────────────────────
// Mitigation Controls
// ─────────────────────────────────────────────────────────────

/**
 * Mitigation control — a measure to reduce or eliminate a threat.
 */
export interface MitigationControl {
  readonly control_id: string;
  readonly name: string;
  readonly description: string;
  readonly control_type: ControlType;
  /** Implementation status */
  readonly status: ControlStatus;
  /** Effectiveness assessment */
  readonly effectiveness: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
  /** Where this control is implemented */
  readonly implementation_layer: ImplementationLayer;
  /** Evidence of implementation */
  readonly evidence_refs: string[];
  /** Threat vectors this control mitigates */
  readonly mitigates_vectors: string[];
}

/**
 * Control type classification.
 */
export type ControlType =
  | 'PREVENTIVE'     // Prevents the threat from occurring
  | 'DETECTIVE'      // Detects the threat when it occurs
  | 'CORRECTIVE'     // Corrects/recovers after threat occurs
  | 'COMPENSATING'   // Provides alternative protection
  ;

/**
 * Control implementation status.
 */
export type ControlStatus =
  | 'IMPLEMENTED'    // Active and verified
  | 'PARTIAL'        // Partially implemented
  | 'PLANNED'        // Not yet implemented
  | 'NOT_APPLICABLE' // Not relevant in current context
  ;

/**
 * Implementation layer where control operates.
 */
export type ImplementationLayer =
  | 'APPLICATION'    // App code, server actions
  | 'DATABASE'       // RLS, policies, constraints
  | 'INFRASTRUCTURE' // Network, hosting, CDN
  | 'AI_PIPELINE'    // AIORCH, AulaGuard, Data Safety
  | 'PROCESS'        // Human processes, governance, review
  | 'POLICY'         // Written policies, legal agreements
  ;

// ─────────────────────────────────────────────────────────────
// Security Review
// ─────────────────────────────────────────────────────────────

/**
 * Security review requirement — when changes touch security-sensitive areas.
 */
export interface SecurityReviewRequirement {
  readonly review_id: string;
  readonly trigger: string;
  readonly required_for: string[];
  readonly reviewer_role: string;
  readonly status: 'PENDING' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED';
  readonly findings: SecurityFinding[];
  readonly created_at: string;
  readonly resolved_at?: string;
}

/**
 * Individual security finding.
 */
export interface SecurityFinding {
  readonly finding_id: string;
  readonly severity: 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  readonly description: string;
  readonly recommendation: string;
  readonly status: 'OPEN' | 'ACCEPTED' | 'MITIGATED' | 'FALSE_POSITIVE';
}
