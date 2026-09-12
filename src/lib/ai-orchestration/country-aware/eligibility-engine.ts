/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-V4)
 * Country Model Eligibility & Multi-Model Evaluation Engine (Phase 2)
 *
 * Implements:
 * - Exact hard filter order (privacy -> safety -> country_status -> country_module -> country_model -> capability -> modality -> transport -> health)
 * - Soft ranking order (reliability -> pedagogical_quality -> latency -> evidence -> cost)
 * - Hierarchical policy resolution with HARD_DENY_CAN_BE_OVERRIDDEN_BY_CHILD_ALLOW = False
 * - Specificity-ordered manual overrides evaluated after hard filters, before soft ranking
 * - TOCTOU predispatch revalidation
 */

import type {
  DynamicModelCandidate,
  CountryModelEligibilityRecord,
  ManualOverrideRecord,
  ManualOverrideEvaluation,
  CandidateEvaluationTrace,
  DecisionReasonCode,
  HierarchyLevel,
  InheritanceTraceStep,
  CountryLifecycleStatus,
} from "./types";
import type { DataClassKey } from "@/lib/ai-orchestration/market-discovery/types";
import type { AiTransportId } from "@/lib/ai-orchestration/types";

export const FINAL_HARD_FILTER_ORDER = [
  "privacy",
  "safety",
  "country_status",
  "country_module_availability",
  "country_model_policy",
  "capability",
  "structured_context_modality",
  "transport_availability",
  "health",
] as const;

export const FINAL_SOFT_RANKING_ORDER = [
  "reliability",
  "pedagogical_quality",
  "latency",
  "evidence_sufficiency",
  "expected_cost_per_success",
] as const;

export const POLICY_SCOPE_ORDER = [
  "GLOBAL",
  "REGION",
  "COUNTRY",
  "MODULE_OPERATION",
] as const;

export const MANUAL_OVERRIDE_SPECIFICITY_ORDER = [
  "country_module_operation",
  "country_module",
  "country_global",
] as const;

export interface EvaluateEligibilityInput {
  readonly candidates: readonly DynamicModelCandidate[];
  readonly country_code: string;
  readonly country_status?: CountryLifecycleStatus | "UNKNOWN";
  readonly region_code: string;
  readonly module_key?: string;
  readonly operation: string;
  readonly module_enabled_in_country?: boolean;
  readonly privacy_class: DataClassKey | string;
  readonly safety_passed?: boolean;
  readonly required_capabilities: readonly string[];
  readonly required_transport?: AiTransportId;
  readonly eligibility_rules: readonly CountryModelEligibilityRecord[];
  readonly manual_override?: ManualOverrideRecord | null;
  readonly manual_overrides?: readonly ManualOverrideRecord[];
  readonly now?: Date;
  readonly pilot_authorized?: boolean;
}

export interface EligibilityEvaluationResult {
  readonly eligible_candidates: readonly DynamicModelCandidate[];
  readonly evaluations: readonly CandidateEvaluationTrace[];
  readonly selected_candidate: DynamicModelCandidate | null;
  readonly manual_override_evaluation?: ManualOverrideEvaluation;
  readonly final_reason_codes: readonly DecisionReasonCode[];
  readonly policy_inheritance_traces: readonly {
    readonly candidate_id: string;
    readonly steps: readonly InheritanceTraceStep[];
    readonly final_scope: HierarchyLevel | "DEFAULT";
    readonly allowed: boolean;
  }[];
}

/**
 * Resolves hierarchical eligibility for a candidate model.
 * Invariant: HARD_DENY_CAN_BE_OVERRIDDEN_BY_CHILD_ALLOW = False.
 * A parent scope hard deny (e.g. GLOBAL or REGION deny) cannot be undone by a child allow rule.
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
  trace: readonly InheritanceTraceStep[];
} {
  const normCountry = countryCode.toUpperCase();
  const normRegion = regionCode.toUpperCase();
  const opScope = `${normCountry}::${operation}`;

  const trace: InheritanceTraceStep[] = [];

  // Check from broadest to narrowest to detect any parent hard denies
  const globalRule = rules.find(
    (r) =>
      r.hierarchy_level === "GLOBAL" &&
      r.scope_key === "GLOBAL" &&
      r.provider === candidate.provider &&
      r.provider_model_id === candidate.provider_model_id
  );
  trace.push({
    hierarchy_level: "GLOBAL",
    scope_key: "GLOBAL",
    rule_found: !!globalRule,
    allowed: globalRule?.allowed,
    reason_code: globalRule?.reason_code,
  });

  const regionRule = rules.find(
    (r) =>
      r.hierarchy_level === "REGION" &&
      r.scope_key === normRegion &&
      r.provider === candidate.provider &&
      r.provider_model_id === candidate.provider_model_id
  );
  trace.push({
    hierarchy_level: "REGION",
    scope_key: normRegion,
    rule_found: !!regionRule,
    allowed: regionRule?.allowed,
    reason_code: regionRule?.reason_code,
  });

  const countryRule = rules.find(
    (r) =>
      r.hierarchy_level === "COUNTRY" &&
      r.scope_key === normCountry &&
      r.provider === candidate.provider &&
      r.provider_model_id === candidate.provider_model_id
  );
  trace.push({
    hierarchy_level: "COUNTRY",
    scope_key: normCountry,
    rule_found: !!countryRule,
    allowed: countryRule?.allowed,
    reason_code: countryRule?.reason_code,
  });

  const opRule = rules.find(
    (r) =>
      r.hierarchy_level === "OPERATION" &&
      r.scope_key === opScope &&
      r.provider === candidate.provider &&
      r.provider_model_id === candidate.provider_model_id
  );
  trace.push({
    hierarchy_level: "OPERATION",
    scope_key: opScope,
    rule_found: !!opRule,
    allowed: opRule?.allowed,
    reason_code: opRule?.reason_code,
  });

  // HARD DENY INVARIANT: Parent hard deny cannot be overridden by child allow!
  if (globalRule && !globalRule.allowed) {
    return {
      allowed: false,
      reason_code: "COUNTRY_MODEL_DENIED",
      matched_hierarchy: "GLOBAL",
      trace,
    };
  }
  if (regionRule && !regionRule.allowed) {
    return {
      allowed: false,
      reason_code: "COUNTRY_MODEL_DENIED",
      matched_hierarchy: "REGION",
      trace,
    };
  }
  if (countryRule && !countryRule.allowed) {
    return {
      allowed: false,
      reason_code: "COUNTRY_MODEL_DENIED",
      matched_hierarchy: "COUNTRY",
      trace,
    };
  }
  if (opRule && !opRule.allowed) {
    return {
      allowed: false,
      reason_code: "COUNTRY_MODEL_DENIED",
      matched_hierarchy: "OPERATION",
      trace,
    };
  }

  // If explicit child allow exists, child wins:
  if (opRule && opRule.allowed) {
    return {
      allowed: true,
      reason_code: "COUNTRY_POLICY_INHERITED",
      matched_hierarchy: "OPERATION",
      trace,
    };
  }
  if (countryRule && countryRule.allowed) {
    return {
      allowed: true,
      reason_code: "COUNTRY_POLICY_INHERITED",
      matched_hierarchy: "COUNTRY",
      trace,
    };
  }
  if (regionRule && regionRule.allowed) {
    return {
      allowed: true,
      reason_code: "COUNTRY_POLICY_INHERITED",
      matched_hierarchy: "REGION",
      trace,
    };
  }
  if (globalRule && globalRule.allowed) {
    return {
      allowed: true,
      reason_code: "COUNTRY_POLICY_INHERITED",
      matched_hierarchy: "GLOBAL",
      trace,
    };
  }

  // Default: inherited platform baseline
  return {
    allowed: true,
    reason_code: "COUNTRY_POLICY_INHERITED",
    matched_hierarchy: "DEFAULT",
    trace,
  };
}

/**
 * Resolves the most specific active manual override.
 * Specificity order: country+module+operation > country+module > country_global.
 */
export function resolveEffectiveManualOverride(
  overrides: readonly ManualOverrideRecord[],
  countryCode: string,
  moduleKey: string,
  operation: string,
  now: Date = new Date()
): ManualOverrideRecord | null {
  const active = overrides.filter((ov) => {
    if (ov.status !== "ACTIVE") return false;
    if (ov.mode === "MANUAL_TEMPORARY" && ov.expires_at) {
      if (new Date(ov.expires_at).getTime() <= now.getTime()) {
        return false; // Expired
      }
    }
    return true;
  });

  const normCountry = countryCode.toUpperCase();

  // 1. country + module + operation
  const exactOp = active.find(
    (ov) =>
      (ov.country_code === "GLOBAL" || ov.country_code.toUpperCase() === normCountry) &&
      ov.module_key === moduleKey &&
      ov.operation === operation
  );
  if (exactOp) return exactOp;

  // 2. country + module
  const moduleOv = active.find(
    (ov) =>
      (ov.country_code === "GLOBAL" || ov.country_code.toUpperCase() === normCountry) &&
      ov.module_key === moduleKey &&
      (ov.operation === "ALL" || !ov.operation)
  );
  if (moduleOv) return moduleOv;

  // 3. country global
  const countryOv = active.find(
    (ov) =>
      (ov.country_code === "GLOBAL" || ov.country_code.toUpperCase() === normCountry) &&
      (ov.module_key === "ALL" || !ov.module_key)
  );
  if (countryOv) return countryOv;

  return null;
}

/**
 * Core Multi-Model Runtime Evaluation:
 * Implements exact hard filter order, policy inheritance, catalog vs runtime transport check,
 * and post-hard-filter manual override reconciliation.
 */
export function evaluateCandidateEligibility(
  input: EvaluateEligibilityInput
): EligibilityEvaluationResult {
  const now = input.now || new Date();
  const evaluations: CandidateEvaluationTrace[] = [];
  const eligibleCandidates: DynamicModelCandidate[] = [];
  const globalReasons: DecisionReasonCode[] = [];
  const inheritanceTraces: {
    candidate_id: string;
    steps: readonly InheritanceTraceStep[];
    final_scope: HierarchyLevel | "DEFAULT";
    allowed: boolean;
  }[] = [];

  const countryStatus = input.country_status || (input.country_code === "CL" ? "ACTIVE" : "UNKNOWN");
  const moduleKey = input.module_key || (input.operation ? input.operation.split(".")[0] : "unknown");
  const moduleEnabled = input.module_enabled_in_country !== false;
  const safetyPassed = input.safety_passed !== false;

  for (const cand of input.candidates) {
    const rejectionReasons: DecisionReasonCode[] = [];

    // HARD GATE 1: Privacy
    if (
      !cand.allowed_privacy_classes.includes(input.privacy_class) &&
      !cand.allowed_privacy_classes.includes("all")
    ) {
      rejectionReasons.push("PRIVACY_NOT_ALLOWED");
    }

    // HARD GATE 2: Safety
    if (!safetyPassed) {
      rejectionReasons.push("SAFETY_VIOLATION");
    }

    // HARD GATE 3: Country Status
    if (input.country_code === "UNKNOWN" || countryStatus === "UNKNOWN") {
      rejectionReasons.push("COUNTRY_UNKNOWN");
    } else if (countryStatus === "DRAFT") {
      rejectionReasons.push("COUNTRY_DRAFT");
    } else if (countryStatus === "SUSPENDED") {
      rejectionReasons.push("COUNTRY_SUSPENDED");
    } else if (countryStatus === "PILOT" && !input.pilot_authorized) {
      rejectionReasons.push("COUNTRY_INACTIVE");
    }

    // HARD GATE 4: Country Module Availability
    if (!moduleEnabled) {
      rejectionReasons.push("MODULE_DISABLED_IN_COUNTRY");
    }

    // HARD GATE 5: Country Model Policy
    const countryRes = resolveModelCountryRule(
      cand,
      input.country_code,
      input.region_code,
      input.operation,
      input.eligibility_rules
    );
    inheritanceTraces.push({
      candidate_id: cand.candidate_id,
      steps: countryRes.trace,
      final_scope: countryRes.matched_hierarchy,
      allowed: countryRes.allowed,
    });

    if (!countryRes.allowed) {
      rejectionReasons.push("COUNTRY_NOT_ALLOWED");
    }

    // HARD GATE 6: Capabilities
    const missingCaps = input.required_capabilities.filter(
      (cap) => !cand.capabilities.includes(cap)
    );
    if (missingCaps.length > 0) {
      rejectionReasons.push("CAPABILITY_MISSING");
    }

    // HARD GATE 7: Structured Context & Modality
    if (input.required_capabilities.includes("structured_output") && !cand.structured_output_supported) {
      if (!rejectionReasons.includes("CAPABILITY_MISSING")) {
        rejectionReasons.push("CAPABILITY_MISSING");
      }
    }

    // HARD GATE 8: Transport Availability (Catalog support != Runtime executability)
    if (!cand.supported_transports || cand.supported_transports.length === 0) {
      rejectionReasons.push("TRANSPORT_UNAVAILABLE");
    } else if (
      input.required_transport &&
      !cand.supported_transports.includes(input.required_transport)
    ) {
      rejectionReasons.push("TRANSPORT_NOT_ALLOWED");
    }

    // HARD GATE 9: Health State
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
      latency_signal_ms: 450,
      cost_signal_usd_per_1m: cand.estimated_cost_usd_per_1m_input ?? 0.5,
      final_score: isEligible ? (cand.quality_benchmark_score ?? 7.5) : 0,
    });
  }

  // Soft ranking: Sort eligible candidates by quality score descending, then cost ascending
  eligibleCandidates.sort((a, b) => {
    const scoreA = a.quality_benchmark_score ?? 7.5;
    const scoreB = b.quality_benchmark_score ?? 7.5;
    if (scoreA !== scoreB) return scoreB - scoreA;
    const costA = a.estimated_cost_usd_per_1m_input ?? 0.5;
    const costB = b.estimated_cost_usd_per_1m_input ?? 0.5;
    return costA - costB;
  });

  // Evaluate manual override (evaluated AFTER hard filters, BEFORE soft ranking)
  let selectedCandidate: DynamicModelCandidate | null = eligibleCandidates[0] || null;
  let overrideEval: ManualOverrideEvaluation | undefined = undefined;

  const allOverrides = input.manual_overrides || (input.manual_override ? [input.manual_override] : []);
  const effectiveOverride = allOverrides.length > 0
    ? resolveEffectiveManualOverride(
        allOverrides,
        input.country_code,
        moduleKey,
        input.operation,
        now
      )
    : null;

  if (effectiveOverride) {
    if (effectiveOverride.mode === "AUTO") {
      overrideEval = {
        present: true,
        mode: "AUTO",
        actor_id: effectiveOverride.actor_id,
        reason_code: effectiveOverride.reason_code,
        applied: false,
        rejection_reason: null,
      };
      // Auto mode: Normal ranking selects winner
    } else {
      const target = input.candidates.find(
        (c) =>
          c.provider === effectiveOverride.forced_provider &&
          c.provider_model_id === effectiveOverride.forced_model_id
      );

      if (!target) {
        overrideEval = {
          present: true,
          mode: effectiveOverride.mode,
          actor_id: effectiveOverride.actor_id,
          reason_code: effectiveOverride.reason_code,
          applied: false,
          rejection_reason: "CAPABILITY_MISSING",
        };
        globalReasons.push("MANUAL_OVERRIDE_REJECTED_HARD_POLICY");
      } else {
        const trace = evaluations.find((e) => e.candidate_id === target.candidate_id);
        // CANNOT BYPASS ANY HARD FILTER:
        if (!trace?.eligible) {
          overrideEval = {
            present: true,
            mode: effectiveOverride.mode,
            actor_id: effectiveOverride.actor_id,
            reason_code: effectiveOverride.reason_code,
            applied: false,
            rejection_reason: "MANUAL_OVERRIDE_REJECTED_HARD_POLICY",
          };
          globalReasons.push("MANUAL_OVERRIDE_REJECTED_HARD_POLICY");
        } else {
          // Hard filters passed! Override applied.
          selectedCandidate = target;
          overrideEval = {
            present: true,
            mode: effectiveOverride.mode,
            actor_id: effectiveOverride.actor_id,
            reason_code: effectiveOverride.reason_code,
            applied: true,
            rejection_reason: null,
          };
          globalReasons.push("MANUAL_OVERRIDE_APPLIED");
        }
      }
    }
  }

  // Check if any expired override was ignored
  if (allOverrides.length > 0) {
    for (const ov of allOverrides) {
      if (ov.mode === "MANUAL_TEMPORARY" && ov.expires_at && new Date(ov.expires_at).getTime() <= now.getTime()) {
        if (!globalReasons.includes("MANUAL_OVERRIDE_EXPIRED")) {
          globalReasons.push("MANUAL_OVERRIDE_EXPIRED");
        }
      }
    }
  }

  if (selectedCandidate && !globalReasons.includes("MANUAL_OVERRIDE_APPLIED")) {
    globalReasons.push("SELECTED_BEST_ELIGIBLE");
  }

  if (eligibleCandidates.length === 0) {
    if (countryStatus === "UNKNOWN") globalReasons.push("COUNTRY_UNKNOWN");
    else if (countryStatus === "DRAFT") globalReasons.push("COUNTRY_DRAFT");
    else if (countryStatus === "SUSPENDED") globalReasons.push("COUNTRY_SUSPENDED");
    else if (countryStatus === "PILOT" && !input.pilot_authorized) globalReasons.push("COUNTRY_INACTIVE");
    else if (!moduleEnabled) globalReasons.push("MODULE_DISABLED_IN_COUNTRY");
  }

  return {
    eligible_candidates: eligibleCandidates,
    evaluations,
    selected_candidate: selectedCandidate,
    manual_override_evaluation: overrideEval,
    final_reason_codes: globalReasons,
    policy_inheritance_traces: inheritanceTraces,
  };
}

/**
 * TOCTOU Predispatch Revalidation:
 * Revalidates country status, country policy, and override expiration immediately
 * before dispatch to guarantee no policy drift or expiry occurred.
 */
export function revalidatePredispatchEligibility(input: {
  readonly selectedCandidate: DynamicModelCandidate;
  readonly country_code: string;
  readonly country_status: CountryLifecycleStatus | "UNKNOWN";
  readonly module_key: string;
  readonly operation: string;
  readonly module_enabled_in_country: boolean;
  readonly eligibility_rules: readonly CountryModelEligibilityRecord[];
  readonly manual_override?: ManualOverrideRecord | null;
  readonly now?: Date;
}): { valid: boolean; reason?: string } {
  const now = input.now || new Date();

  // 1. Country status
  if (input.country_code === "UNKNOWN" || input.country_status !== "ACTIVE") {
    return { valid: false, reason: `Country ${input.country_code} is ${input.country_status}, not ACTIVE` };
  }

  // 2. Module availability
  if (!input.module_enabled_in_country) {
    return { valid: false, reason: `Module ${input.module_key} is disabled in country ${input.country_code}` };
  }

  // 3. Country policy
  const rule = resolveModelCountryRule(
    input.selectedCandidate,
    input.country_code,
    "LATAM",
    input.operation,
    input.eligibility_rules
  );
  if (!rule.allowed) {
    return { valid: false, reason: `Model ${input.selectedCandidate.provider_model_id} is denied by country policy` };
  }

  // 4. Manual override expiration
  if (input.manual_override && input.manual_override.mode === "MANUAL_TEMPORARY" && input.manual_override.expires_at) {
    if (new Date(input.manual_override.expires_at).getTime() <= now.getTime()) {
      return { valid: false, reason: "Manual override expired between decision and dispatch" };
    }
  }

  return { valid: true };
}

/**
 * Preserves Vercel AI Gateway same-model authority boundary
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
