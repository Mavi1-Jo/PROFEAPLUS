/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-V4)
 * Country Model Eligibility & Multi-Model Evaluation Engine
 *
 * Implements hierarchical policy resolution (GLOBAL -> REGION -> COUNTRY -> OPERATION),
 * hard-deny removal, manual override precedence guards, and provider-neutral scoring.
 */

import type {
  DynamicModelCandidate,
  CountryModelEligibilityRecord,
  ManualOverrideRecord,
  ManualOverrideEvaluation,
  CandidateEvaluationTrace,
  DecisionReasonCode,
  HierarchyLevel,
} from "./types";
import type { DataClassKey } from "@/lib/ai-orchestration/market-discovery/types";
import type { AiTransportId } from "@/lib/ai-orchestration/types";

export interface EvaluateEligibilityInput {
  readonly candidates: readonly DynamicModelCandidate[];
  readonly country_code: string;
  readonly region_code: string;
  readonly operation: string;
  readonly privacy_class: DataClassKey | string;
  readonly required_capabilities: readonly string[];
  readonly required_transport?: AiTransportId;
  readonly eligibility_rules: readonly CountryModelEligibilityRecord[];
  readonly manual_override?: ManualOverrideRecord | null;
}

export interface EligibilityEvaluationResult {
  readonly eligible_candidates: readonly DynamicModelCandidate[];
  readonly evaluations: readonly CandidateEvaluationTrace[];
  readonly manual_override_evaluation?: ManualOverrideEvaluation;
  readonly final_reason_codes: readonly DecisionReasonCode[];
}

/**
 * Resolves hierarchical eligibility for a candidate model.
 * Precedence (most specific wins):
 * 1. OPERATION level: "CL::style.generate"
 * 2. COUNTRY level: "CL"
 * 3. REGION level: "LATAM"
 * 4. GLOBAL level: "GLOBAL"
 *
 * An explicit hard deny (`allowed = false`) at any valid level removes the candidate.
 */
export function resolveModelCountryRule(
  candidate: DynamicModelCandidate,
  countryCode: string,
  regionCode: string,
  operation: string,
  rules: readonly CountryModelEligibilityRecord[]
): {
  allowed: boolean;
  reason_code: DecisionReasonCode;
  matched_hierarchy: HierarchyLevel | "DEFAULT";
} {
  const normCountry = countryCode.toUpperCase();
  const normRegion = regionCode.toUpperCase();
  const opScope = `${normCountry}::${operation}`;

  // 1. OPERATION level
  const opRule = rules.find(
    (r) =>
      r.hierarchy_level === "OPERATION" &&
      r.scope_key === opScope &&
      r.provider === candidate.provider &&
      r.provider_model_id === candidate.provider_model_id
  );
  if (opRule) {
    return {
      allowed: opRule.allowed,
      reason_code: (opRule.reason_code as DecisionReasonCode) || "COUNTRY_NOT_ALLOWED",
      matched_hierarchy: "OPERATION",
    };
  }

  // 2. COUNTRY level
  const countryRule = rules.find(
    (r) =>
      r.hierarchy_level === "COUNTRY" &&
      r.scope_key === normCountry &&
      r.provider === candidate.provider &&
      r.provider_model_id === candidate.provider_model_id
  );
  if (countryRule) {
    return {
      allowed: countryRule.allowed,
      reason_code: (countryRule.reason_code as DecisionReasonCode) || "COUNTRY_NOT_ALLOWED",
      matched_hierarchy: "COUNTRY",
    };
  }

  // 3. REGION level
  const regionRule = rules.find(
    (r) =>
      r.hierarchy_level === "REGION" &&
      r.scope_key === normRegion &&
      r.provider === candidate.provider &&
      r.provider_model_id === candidate.provider_model_id
  );
  if (regionRule) {
    return {
      allowed: regionRule.allowed,
      reason_code: (regionRule.reason_code as DecisionReasonCode) || "COUNTRY_POLICY_INHERITED",
      matched_hierarchy: "REGION",
    };
  }

  // 4. GLOBAL level
  const globalRule = rules.find(
    (r) =>
      r.hierarchy_level === "GLOBAL" &&
      r.scope_key === "GLOBAL" &&
      r.provider === candidate.provider &&
      r.provider_model_id === candidate.provider_model_id
  );
  if (globalRule) {
    return {
      allowed: globalRule.allowed,
      reason_code: (globalRule.reason_code as DecisionReasonCode) || "COUNTRY_POLICY_INHERITED",
      matched_hierarchy: "GLOBAL",
    };
  }

  // Default: If country is ACTIVE and no explicit restriction exists, inherit default platform eligibility
  return {
    allowed: true,
    reason_code: "COUNTRY_POLICY_INHERITED",
    matched_hierarchy: "DEFAULT",
  };
}

/**
 * Core Multi-Model Eligibility Evaluator:
 * Evaluates candidate models against country, privacy, capability, and health filters.
 * Reconciles manual overrides with absolute priority to safety and hard country policies.
 */
export function evaluateCandidateEligibility(
  input: EvaluateEligibilityInput
): EligibilityEvaluationResult {
  const evaluations: CandidateEvaluationTrace[] = [];
  const eligibleCandidates: DynamicModelCandidate[] = [];
  const globalReasons: DecisionReasonCode[] = [];

  for (const cand of input.candidates) {
    const rejectionReasons: DecisionReasonCode[] = [];

    // 1. Country & Jurisdiction Filter (HARD GATE)
    const countryRes = resolveModelCountryRule(
      cand,
      input.country_code,
      input.region_code,
      input.operation,
      input.eligibility_rules
    );

    if (!countryRes.allowed) {
      rejectionReasons.push("COUNTRY_NOT_ALLOWED");
    }

    // 2. Data Privacy & Legal Sensitivity Filter (HARD GATE)
    if (
      !cand.allowed_privacy_classes.includes(input.privacy_class) &&
      !cand.allowed_privacy_classes.includes("all")
    ) {
      rejectionReasons.push("PRIVACY_NOT_ALLOWED");
    }

    // 3. Technical Capabilities Filter
    const missingCaps = input.required_capabilities.filter(
      (cap) => !cand.capabilities.includes(cap)
    );
    if (missingCaps.length > 0) {
      rejectionReasons.push("CAPABILITY_MISSING");
    }

    // 4. Transport Filter
    if (
      input.required_transport &&
      !cand.supported_transports.includes(input.required_transport)
    ) {
      rejectionReasons.push("TRANSPORT_NOT_ALLOWED");
    }

    // 5. Health State Filter
    if (cand.health_status === "UNHEALTHY") {
      rejectionReasons.push("MODEL_UNHEALTHY");
    }

    const isEligible = rejectionReasons.length === 0;
    if (isEligible) {
      eligibleCandidates.push(cand);
    }

    evaluations.push({
      candidate_id: cand.candidate_id,
      provider: cand.provider,
      model_id: cand.provider_model_id,
      owner: cand.owner,
      transports_considered: cand.supported_transports,
      eligible: isEligible,
      rejection_reasons: rejectionReasons,
      health_status: cand.health_status || "HEALTHY",
      evidence_state: cand.quality_benchmark_score !== undefined ? "SUFFICIENT" : "ESTIMATED",
      quality_signal: cand.quality_benchmark_score ?? 7.5,
      cost_signal_usd_per_1m: cand.estimated_cost_usd_per_1m_input ?? 0.5,
      final_score: isEligible ? (cand.quality_benchmark_score ?? 7.5) : 0,
    });
  }

  // Reconcile Manual Override (if present)
  let overrideEval: ManualOverrideEvaluation | undefined = undefined;
  if (input.manual_override && input.manual_override.status === "ACTIVE") {
    const mo = input.manual_override;
    const targetCand = input.candidates.find(
      (c) =>
        c.provider === mo.forced_provider &&
        c.provider_model_id === mo.forced_model_id
    );

    if (!targetCand) {
      overrideEval = {
        present: true,
        mode: mo.mode,
        actor_id: mo.actor_id,
        reason_code: mo.reason_code,
        applied: false,
        rejection_reason: "CAPABILITY_MISSING",
      };
    } else {
      // INVARIANT: Manual override CANNOT bypass country hard deny, privacy, or safety!
      const candTrace = evaluations.find((e) => e.candidate_id === targetCand.candidate_id);
      if (candTrace?.rejection_reasons.includes("COUNTRY_NOT_ALLOWED")) {
        overrideEval = {
          present: true,
          mode: mo.mode,
          actor_id: mo.actor_id,
          reason_code: mo.reason_code,
          applied: false,
          rejection_reason: "MANUAL_OVERRIDE_REJECTED_HARD_POLICY",
        };
        globalReasons.push("MANUAL_OVERRIDE_REJECTED_HARD_POLICY");
      } else if (candTrace?.rejection_reasons.includes("PRIVACY_NOT_ALLOWED")) {
        overrideEval = {
          present: true,
          mode: mo.mode,
          actor_id: mo.actor_id,
          reason_code: mo.reason_code,
          applied: false,
          rejection_reason: "MANUAL_OVERRIDE_REJECTED_HARD_POLICY",
        };
        globalReasons.push("MANUAL_OVERRIDE_REJECTED_HARD_POLICY");
      } else {
        overrideEval = {
          present: true,
          mode: mo.mode,
          actor_id: mo.actor_id,
          reason_code: mo.reason_code,
          applied: true,
          rejection_reason: null,
        };
        globalReasons.push("MANUAL_OVERRIDE_APPLIED");
      }
    }
  }

  if (eligibleCandidates.length > 0 && !globalReasons.includes("MANUAL_OVERRIDE_APPLIED")) {
    globalReasons.push("SELECTED_BEST_ELIGIBLE");
  }

  return {
    eligible_candidates: eligibleCandidates,
    evaluations,
    manual_override_evaluation: overrideEval,
    final_reason_codes: globalReasons,
  };
}

/**
 * Preserves Vercel AI Gateway same-model authority boundary:
 * Vercel AI Gateway may route the SAME model family across permitted inference providers,
 * but cross-model fallback is strictly rejected.
 */
export function validateGatewayCrossModelFallback(
  selectedModelId: string,
  gatewayRoutedModelId: string
): { allowed: boolean; reason?: string } {
  if (selectedModelId !== gatewayRoutedModelId) {
    return {
      allowed: false,
      reason: `Vercel AI Gateway cross-model autonomous fallback from ${selectedModelId} to ${gatewayRoutedModelId} is strictly forbidden`,
    };
  }
  return { allowed: true };
}
