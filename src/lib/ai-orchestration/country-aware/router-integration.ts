/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-V4)
 * Canonical Router Country-Aware Integration
 *
 * Plugs the country-aware eligibility engine, manual overrides, and reconstructible
 * decision explanations into the single canonical AIORCH decision path.
 *
 * Invariants:
 * - ONE_CANONICAL_RUNTIME_ROUTER = True
 * - PARALLEL_COUNTRY_ROUTER_CREATED = False
 * - COUNTRY_POLICY_INTEGRATED_INTO_CANONICAL_ROUTER = True
 * - SAFE_OFF_EXECUTION_SEMANTICS_CHANGED = False
 * - AUTHORITATIVE_EXECUTION_REQUIRES_COUNTRY_ELIGIBILITY = True
 * - PREDISPATCH_COUNTRY_REVALIDATION_REQUIRED = True
 * - PREDISPATCH_OVERRIDE_REVALIDATION_REQUIRED = True
 */

import {
  resolveCanonicalCountry,
  deriveModuleKeyFromOperation,
  isOperationEnabledInCountry,
  type ResolveCanonicalCountryInput,
} from "./country-registry";
import {
  evaluateCandidateEligibility,
  revalidatePredispatchEligibility,
  type EvaluateEligibilityInput,
  type EligibilityEvaluationResult,
} from "./eligibility-engine";
import {
  buildDecisionExplanation,
  type BuildDecisionExplanationInput,
} from "./decision-explanation";
import type {
  DynamicModelCandidate,
  CountryModelEligibilityRecord,
  CountryModuleConfigRecord,
  ManualOverrideRecord,
  DecisionExplanationRecord,
} from "./types";
import type { DataClassKey } from "@/lib/ai-orchestration/market-discovery/types";
import type { AiTransportId } from "@/lib/ai-orchestration/types";
import type { RouteDecisionInputEnvelope } from "@/lib/ai-orchestration/runtime-router/types";

export interface CountryAwareDecisionOptions {
  readonly countryInput?: ResolveCanonicalCountryInput;
  readonly candidates: readonly DynamicModelCandidate[];
  readonly eligibilityRules?: readonly CountryModelEligibilityRecord[];
  readonly moduleConfigs?: readonly CountryModuleConfigRecord[];
  readonly manualOverrides?: readonly ManualOverrideRecord[];
  readonly now?: Date;
  readonly pilotAuthorized?: boolean;
}

export interface CountryAwareDecisionResult {
  readonly selectedCandidate: DynamicModelCandidate | null;
  readonly selectedRouteIdentity: string | null;
  readonly countryResolution: ReturnType<typeof resolveCanonicalCountry>;
  readonly eligibilityResult: EligibilityEvaluationResult;
  readonly explanation: DecisionExplanationRecord;
  readonly wouldBlockAuthoritativeExecution: boolean;
  readonly revalidatePredispatch: () => { valid: boolean; reason?: string };
}

/**
 * Evaluates a route decision through the country-aware multi-model pipeline.
 */
export function evaluateCountryAwareRouteDecision(
  envelope: Omit<RouteDecisionInputEnvelope, "data_class"> & {
    data_class?: DataClassKey | "UNKNOWN" | string;
    country_code?: string;
    account_country?: string;
  },
  options: CountryAwareDecisionOptions
): CountryAwareDecisionResult {
  const now = options.now || new Date();
  const operation = envelope.operation_id;
  const moduleKey = deriveModuleKeyFromOperation(operation);

  // 1. Resolve canonical country
  const countryRes = resolveCanonicalCountry({
    explicitCountry: envelope.country_code || options.countryInput?.explicitCountry,
    accountCountry: envelope.account_country || options.countryInput?.accountCountry,
    tenantCountry: options.countryInput?.tenantCountry,
    allowDefaultMarketConfig: options.countryInput?.allowDefaultMarketConfig ?? (envelope.country_code === undefined),
  });

  // 2. Check module availability in country
  const moduleCheck = isOperationEnabledInCountry(
    countryRes.country_code,
    moduleKey,
    operation,
    options.moduleConfigs || []
  );

  // 3. Evaluate multi-model candidate eligibility
  const eligibilityInput: EvaluateEligibilityInput = {
    candidates: options.candidates,
    country_code: countryRes.country_code,
    country_status: countryRes.country_status,
    region_code: "LATAM",
    module_key: moduleKey,
    operation,
    module_enabled_in_country: moduleCheck.enabled,
    privacy_class: envelope.data_class || "public_curricular",
    safety_passed: true,
    required_capabilities: envelope.required_capabilities || ["text"],
    eligibility_rules: options.eligibilityRules || [],
    manual_overrides: options.manualOverrides || [],
    now,
    pilot_authorized: options.pilotAuthorized,
  };

  const eligibilityResult = evaluateCandidateEligibility(eligibilityInput);
  const selected = eligibilityResult.selected_candidate;

  const selectedRouteIdentity = selected
    ? `${selected.provider}::${selected.provider_model_id}::${selected.supported_transports[0] || "direct_provider"}`
    : null;

  // 4. Build complete reconstructible decision explanation (No Black Box)
  const explanationInput: BuildDecisionExplanationInput = {
    environment: envelope.environment,
    country_code: countryRes.country_code,
    region_code: "LATAM",
    country_policy_version: countryRes.policy_version,
    module_key: moduleKey,
    operation,
    task_class: envelope.logical_role || "standard",
    step_role: envelope.logical_role || "generator",
    privacy_class: envelope.data_class || "public_curricular",
    required_capabilities: envelope.required_capabilities || ["text"],
    candidates_before_filter_count: options.candidates.length,
    candidate_evaluations: eligibilityResult.evaluations,
    manual_override_evaluation: eligibilityResult.manual_override_evaluation,
    selected_candidate_id: selected ? selected.candidate_id : null,
    selected_model: selected ? selected.provider_model_id : "none",
    selected_provider: selected ? selected.provider : "none",
    selected_transport: (selected?.supported_transports[0] as AiTransportId) || "direct_provider",
    selected_route_identity: selectedRouteIdentity || "none",
    backup_routes: eligibilityResult.eligible_candidates.slice(1).map((c) => ({
      provider: c.provider,
      model: c.provider_model_id,
      transport: c.supported_transports[0] || "direct_provider",
      route_identity: `${c.provider}::${c.provider_model_id}::${c.supported_transports[0] || "direct_provider"}`,
    })),
    final_reason_codes: eligibilityResult.final_reason_codes,
    policy_version: 1,
  };

  const explanation = buildDecisionExplanation(explanationInput);

  const wouldBlock = selected === null;

  return {
    selectedCandidate: selected,
    selectedRouteIdentity,
    countryResolution: countryRes,
    eligibilityResult,
    explanation,
    wouldBlockAuthoritativeExecution: wouldBlock,
    revalidatePredispatch: () => {
      if (!selected) {
        return { valid: false, reason: "No eligible candidate selected" };
      }
      return revalidatePredispatchEligibility({
        selectedCandidate: selected,
        country_code: countryRes.country_code,
        country_status: countryRes.country_status,
        module_key: moduleKey,
        operation,
        module_enabled_in_country: moduleCheck.enabled,
        eligibility_rules: options.eligibilityRules || [],
        manual_override: eligibilityResult.manual_override_evaluation?.applied
          ? options.manualOverrides?.[0] || null
          : null,
        now: new Date(),
      });
    },
  };
}
