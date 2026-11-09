/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-MP10)
 * Parity Classifier: Actual Product Route vs AIORCH Shadow Effective Route
 *
 * Classifies the difference between:
 * 1. Legacy Product execution route (what actually ran)
 * 2. AIORCH shadow effective route (what AIORCH would select at cutover)
 *
 * Outcomes:
 * - EXACT_MATCH
 * - MODEL_MATCH_PROVIDER_POLICY_DIFF
 * - MODEL_DIFF
 * - TRANSPORT_DIFF
 * - SHADOW_INELIGIBLE
 * - SHADOW_UNRESOLVED
 */

import type { LegacyActualRouteCapture, ParityClassification, RouteDecisionResult } from "./types";

/**
 * Compares actual legacy product route against shadow effective route.
 */
export function classifyParity(
  shadowDecision: RouteDecisionResult,
  legacyActual: LegacyActualRouteCapture
): ParityClassification {
  if (shadowDecision.route_provenance === "SHADOW_UNRESOLVED") {
    return "SHADOW_UNRESOLVED";
  }

  if (shadowDecision.would_block_at_cutover) {
    return "SHADOW_INELIGIBLE";
  }

  const shadowRoute = shadowDecision.effective_route;
  const sameModel = shadowRoute.model.toLowerCase() === legacyActual.canonical_model.toLowerCase();
  const sameProvider = shadowRoute.provider.toLowerCase() === legacyActual.owner_provider.toLowerCase();
  const sameTransport = shadowRoute.transport === legacyActual.transport;

  if (sameModel && sameProvider && sameTransport) {
    return "EXACT_MATCH";
  }

  if (sameModel && sameProvider && !sameTransport) {
    return "TRANSPORT_DIFF";
  }

  if (sameModel && !sameProvider) {
    return "MODEL_MATCH_PROVIDER_POLICY_DIFF";
  }

  return "MODEL_DIFF";
}
