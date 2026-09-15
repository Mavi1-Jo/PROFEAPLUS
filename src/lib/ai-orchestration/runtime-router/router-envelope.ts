/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-V4)
 * Canonical Product Route Decision Envelope Authority
 *
 * Exposes the typed request envelope for Product routing decisions.
 * Invariant: ROUTER_REQUIRES_RAW_PROMPT_FOR_DECISION = False.
 * Invariant: ROUTE_DECISION_ENVELOPE_COUNTRY_REQUIRED = True.
 */

export { buildProductRouteDecisionEnvelope } from "./operation-coverage";
export type { RouteDecisionInputEnvelope } from "./types";
