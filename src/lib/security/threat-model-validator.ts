/**
 * PROFE A+ — Threat Model Validator Service
 * Per Prompt Maestro v18 §156, REUSE_MAP #12 (Priority: P1)
 *
 * Implements threat modeling and security validation services:
 * - Risk score calculation (impact x likelihood matrix)
 * - Mitigation control coverage and residual risk calculation
 * - Security review gatekeeper (blocks on OPEN HIGH/CRITICAL findings)
 * - Canonical threat vectors and controls verification
 *
 * Sources:
 *   SRC15: Technical/operational/legal risks (§81-§86)
 *   SRC16: Future threats (§87-§92)
 *   SRC10: Critical analysis and solutions (§45-§50)
 */

import type {
  ThreatVector,
  ThreatImpact,
  ThreatLikelihood,
  MitigationControl,
  SecurityReviewRequirement,
  SecurityFinding,
} from './threat-model-types';

const IMPACT_SCORES: Record<ThreatImpact, number> = {
  NEGLIGIBLE: 1,
  LOW: 2,
  MEDIUM: 3,
  HIGH: 4,
  SEVERE: 5,
};

const LIKELIHOOD_SCORES: Record<ThreatLikelihood, number> = {
  RARE: 1,
  UNLIKELY: 2,
  POSSIBLE: 3,
  LIKELY: 4,
  ALMOST_CERTAIN: 5,
};

/**
 * Computes numeric risk score (1-25) and risk level tier.
 */
export function calculateRiskLevel(
  impact: ThreatImpact,
  likelihood: ThreatLikelihood
): { score: number; risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' } {
  const i = IMPACT_SCORES[impact] ?? 1;
  const l = LIKELIHOOD_SCORES[likelihood] ?? 1;
  const score = i * l;

  let risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' = 'LOW';
  if (score >= 16) {
    risk_level = 'CRITICAL';
  } else if (score >= 10) {
    risk_level = 'HIGH';
  } else if (score >= 5) {
    risk_level = 'MEDIUM';
  } else {
    risk_level = 'LOW';
  }

  return { score, risk_level };
}

/**
 * Evaluates whether all mitigation controls specified in a threat vector
 * are implemented and calculates residual risk level.
 */
export function evaluateMitigationCoverage(
  vector: ThreatVector,
  availableControls: MitigationControl[]
): {
  covered: boolean;
  active_controls: MitigationControl[];
  missing_controls: string[];
  residual_risk: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
} {
  const controlMap = new Map(availableControls.map((c) => [c.control_id, c]));
  const activeControls: MitigationControl[] = [];
  const missingControls: string[] = [];

  for (const cid of vector.mitigation_ids) {
    const control = controlMap.get(cid);
    if (control && control.status === 'IMPLEMENTED') {
      activeControls.push(control);
    } else {
      missingControls.push(cid);
    }
  }

  const covered = missingControls.length === 0 && activeControls.length > 0;

  // Determine residual risk
  let residual_risk = vector.risk_level;
  if (covered) {
    // Effective mitigations reduce risk level
    const highEffectiveness = activeControls.some((c) => c.effectiveness === 'HIGH');
    if (highEffectiveness) {
      residual_risk = vector.risk_level === 'CRITICAL' ? 'MEDIUM' : 'LOW';
    } else {
      residual_risk = vector.risk_level === 'CRITICAL' ? 'HIGH' : 'MEDIUM';
    }
  }

  return {
    covered,
    active_controls: activeControls,
    missing_controls: missingControls,
    residual_risk,
  };
}

/**
 * Evaluates whether a security review requirement is satisfied.
 * Invariant: HIGH or CRITICAL findings with status OPEN block approval.
 */
export function evaluateSecurityReview(requirement: SecurityReviewRequirement): {
  can_pass: boolean;
  blocking_findings: SecurityFinding[];
  passed_findings: SecurityFinding[];
} {
  const blocking: SecurityFinding[] = [];
  const passed: SecurityFinding[] = [];

  for (const finding of requirement.findings) {
    const isHighOrCritical = finding.severity === 'HIGH' || finding.severity === 'CRITICAL';
    if (isHighOrCritical && finding.status === 'OPEN') {
      blocking.push(finding);
    } else {
      passed.push(finding);
    }
  }

  const can_pass = blocking.length === 0;

  return {
    can_pass,
    blocking_findings: blocking,
    passed_findings: passed,
  };
}
