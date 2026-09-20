/**
 * PROFE A+ — Early Warning Multi-Factor Composite Engine Service
 * Per Prompt Maestro v18 §180, SRC02.MF09, SRC02.MF05, SRC10.SOL.MISUSE
 *
 * Implements:
 * - Multi-factor composite risk scoring (MF09 combined signals invariant)
 * - Minimum flagged sources gating (multi-factor requirement: min 2 sources)
 * - Strict non-clinical formative guardrails (no psychological/medical labeling)
 * - Formative intervention lifecycle and milestone management
 *
 * Architecture Reference: A00V15R1
 */

import {
  type RiskSignal,
  type RiskSignalSource,
  type MultiFactorRiskScore,
  type RiskLevel,
  type SignalContribution,
  type RiskIntervention,
  type InterventionType,
  type InterventionMilestone,
  DEFAULT_RISK_THRESHOLD_CONFIG,
} from './early-warning-types';

// ─────────────────────────────────────────────────────────────
// Multi-Factor Composite Scoring Engine (§180)
// ─────────────────────────────────────────────────────────────

export interface CompositeScoringOptions {
  readonly tenant_id?: string;
  readonly alert_threshold?: number;
  readonly min_flagged_sources?: number;
  readonly source_weights?: Record<RiskSignalSource, number>;
  readonly source_thresholds?: Record<RiskSignalSource, number>;
  readonly score_validity_hours?: number;
}

/**
 * Computes composite multi-factor risk score.
 * INVARIANT §180: Alerts are only triggered when multiple distinct sources flag concern
 * (default >= 2 sources) and composite score meets threshold. A single low test score
 * alone CANNOT trigger a high-risk multi-factor alert.
 */
export function computeCompositeRiskScore(
  signals: readonly RiskSignal[],
  options?: CompositeScoringOptions,
): MultiFactorRiskScore {
  if (signals.length === 0) {
    throw new Error('At least one risk signal is required to compute multi-factor risk score');
  }

  const studentId = signals[0].student_id;
  const courseId = signals[0].course_id;
  const tenantId = options?.tenant_id || 'default_tenant';

  const alertThreshold = options?.alert_threshold ?? DEFAULT_RISK_THRESHOLD_CONFIG.alert_threshold;
  const minFlaggedSources = options?.min_flagged_sources ?? DEFAULT_RISK_THRESHOLD_CONFIG.min_flagged_sources;
  const weights = options?.source_weights ?? DEFAULT_RISK_THRESHOLD_CONFIG.source_weights;
  const thresholds = options?.source_thresholds ?? DEFAULT_RISK_THRESHOLD_CONFIG.source_thresholds;
  const validityHours = options?.score_validity_hours ?? DEFAULT_RISK_THRESHOLD_CONFIG.score_validity_hours;

  // Group latest signal per source
  const latestBySource = new Map<RiskSignalSource, RiskSignal>();
  for (const sig of signals) {
    const existing = latestBySource.get(sig.source);
    if (!existing || new Date(sig.observed_at).getTime() > new Date(existing.observed_at).getTime()) {
      latestBySource.set(sig.source, sig);
    }
  }

  // Calculate contributions
  const contributions: SignalContribution[] = [];
  let totalWeightedScore = 0;
  let totalActiveWeight = 0;
  let flaggedSourcesCount = 0;

  for (const [source, signal] of latestBySource.entries()) {
    const weight = weights[source] ?? 0.1;
    const score = Math.max(0, Math.min(100, signal.risk_value));
    const weightedScore = score * weight;
    const threshold = thresholds[source] ?? 60;
    const exceeds = score >= threshold;

    if (exceeds) {
      flaggedSourcesCount += 1;
    }

    totalWeightedScore += weightedScore;
    totalActiveWeight += weight;

    contributions.push({
      source,
      weight,
      score,
      weighted_score: Math.round(weightedScore * 100) / 100,
      exceeds_source_threshold: exceeds,
      latest_signal: signal,
    });
  }

  // Normalize composite score if not all weights are represented
  const compositeScore = totalActiveWeight > 0
    ? Math.round((totalWeightedScore / totalActiveWeight))
    : 0;

  // Risk Level Classification
  let riskLevel: RiskLevel = 'LOW';
  if (compositeScore > 75) {
    riskLevel = 'CRITICAL';
  } else if (compositeScore > 50) {
    riskLevel = 'HIGH';
  } else if (compositeScore > 25) {
    riskLevel = 'MODERATE';
  }

  // INVARIANT: Alert requires BOTH score threshold AND multi-factor source count
  const exceedsThreshold = compositeScore >= alertThreshold && flaggedSourcesCount >= minFlaggedSources;

  const now = new Date();
  const validUntil = new Date(now.getTime() + validityHours * 60 * 60 * 1000);

  return {
    score_id: `score_${studentId}_${Date.now()}`,
    student_id: studentId,
    course_id: courseId,
    tenant_id: tenantId,
    composite_score: compositeScore,
    risk_level: riskLevel,
    signal_scores: contributions,
    flagged_sources_count: flaggedSourcesCount,
    min_sources_for_alert: minFlaggedSources,
    exceeds_threshold: exceedsThreshold,
    computed_at: now.toISOString(),
    valid_until: validUntil.toISOString(),
  };
}

// ─────────────────────────────────────────────────────────────
// Formative Intervention Management
// ─────────────────────────────────────────────────────────────

export interface CreateInterventionParams {
  readonly risk_score: MultiFactorRiskScore;
  readonly created_by: string;
  readonly intervention_type: InterventionType;
  readonly plan_description: string;
  readonly initial_milestones: ReadonlyArray<{
    readonly description: string;
    readonly target_date: string;
  }>;
}

export function createFormativeIntervention(
  params: CreateInterventionParams,
): RiskIntervention {
  const now = new Date().toISOString();
  const milestones: InterventionMilestone[] = params.initial_milestones.map((m, idx) => ({
    milestone_id: `ms_${params.risk_score.student_id}_${idx + 1}`,
    description: m.description,
    target_date: m.target_date,
    completed: false,
  }));

  return {
    intervention_id: `int_${params.risk_score.student_id}_${Date.now()}`,
    risk_score_id: params.risk_score.score_id,
    student_id: params.risk_score.student_id,
    course_id: params.risk_score.course_id,
    tenant_id: params.risk_score.tenant_id,
    intervention_type: params.intervention_type,
    status: 'PLANNED',
    created_by: params.created_by,
    plan: params.plan_description,
    milestones,
    created_at: now,
    updated_at: now,
  };
}

export function completeInterventionMilestone(
  intervention: RiskIntervention,
  milestoneId: string,
  notes?: string,
): RiskIntervention {
  const now = new Date().toISOString();
  let updatedAny = false;

  const updatedMilestones = intervention.milestones.map((ms) => {
    if (ms.milestone_id === milestoneId) {
      updatedAny = true;
      return {
        ...ms,
        completed: true,
        completed_at: now,
        notes: notes || ms.notes,
      };
    }
    return ms;
  });

  if (!updatedAny) {
    throw new Error(`Milestone ${milestoneId} not found in intervention ${intervention.intervention_id}`);
  }

  const allDone = updatedMilestones.every((ms) => ms.completed);

  return {
    ...intervention,
    milestones: updatedMilestones,
    status: allDone ? 'RESOLVED' : 'IN_PROGRESS',
    updated_at: now,
    resolved_at: allDone ? now : intervention.resolved_at,
  };
}
