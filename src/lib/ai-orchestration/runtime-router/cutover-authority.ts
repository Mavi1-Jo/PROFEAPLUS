/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-MP11)
 * Controlled Runtime Router Cutover Harness & Authority Boundary
 *
 * Enforces:
 * - Exactly ONE internal execution authority mode (LEGACY_OR_SHADOW vs AIORCH_AUTHORITY_LOCAL_ONLY)
 * - Absolute Production/Staging Firewall: authoritative execution strictly forbidden in production/staging
 * - No user-controlled authority overrides (teachers/students/query params/visible modes cannot toggle authority)
 * - Reuse of canonical EffectiveRouteResolver & MP10 canonical snapshot
 * - Pre-dispatch executability gate (candidate, model, provider, transport, physical adapter, privacy, capability)
 * - Physical adapter verification (default "google_gemini/direct_provider")
 * - Single provider dispatch: legacy=0, aiorch=1, total=1 in authoritative mode
 * - Fail-closed on unresolved/stale/ineligible/nonexecutable route (no silent legacy rescue)
 * - Route decision vs execution identity assertion
 * - Immediate in-memory rollback switch
 */

import type { RouteDecisionResult, RouteEndpointSummary } from "./types";
import type { RuntimeRoutingSnapshot } from "./snapshot-store";
import { createHealthTargetKey } from "@/lib/ai-orchestration/health/types";
import {
  hasGatewayTestHandler,
  getGatewayModelSlugForCanonicalModel,
} from "@/lib/ai-orchestration/vercel-ai-gateway-transport";

export type RuntimeExecutionAuthority =
  | "LEGACY_OR_SHADOW"
  | "AIORCH_AUTHORITY_LOCAL_ONLY"
  | "AIORCH_AUTHORITY";

export const DEFAULT_RUNTIME_EXECUTION_AUTHORITY: RuntimeExecutionAuthority = "LEGACY_OR_SHADOW";

export const RUNTIME_EXECUTION_AUTHORITY_MODES: readonly RuntimeExecutionAuthority[] = [
  "LEGACY_OR_SHADOW",
  "AIORCH_AUTHORITY_LOCAL_ONLY",
] as const;

export const PHYSICAL_RUNTIME_ADAPTERS: readonly string[] = [
  "google_gemini/direct_provider",
] as const;

export type AiorchCutoverErrorCode =
  | "AIORCH_ROUTE_UNRESOLVED"
  | "AIORCH_ROUTE_INELIGIBLE"
  | "AIORCH_ROUTE_NONEXECUTABLE"
  | "AIORCH_SAFE_TERMINAL"
  | "AIORCH_SNAPSHOT_TIMEOUT"
  | "AIORCH_ROUTE_EXECUTION_MISMATCH"
  | "AIORCH_FIREWALL_VIOLATION"
  | "AIORCH_KILL_SWITCH_ACTIVE"
  | "AIORCH_DISPATCH_REVOKED"
  | "AIORCH_ECONOMIC_DENIAL"
  | "AIORCH_BUDGET_EXHAUSTED"
  | "AIORCH_BUDGET_GUARD_ERROR"
  | "AIORCH_COUNTRY_BLOCKED"
  | "AIORCH_COUNTRY_INACTIVE"
  | "AIORCH_MODULE_DISABLED_IN_COUNTRY";

export class AiorchCutoverError extends Error {
  readonly code: AiorchCutoverErrorCode;
  readonly details?: Record<string, unknown>;

  constructor(code: AiorchCutoverErrorCode, message: string, details?: Record<string, unknown>) {
    super(`[${code}] ${message}`);
    this.name = "AiorchCutoverError";
    this.code = code;
    this.details = details;
  }
}

/**
 * Production and staging environment detection firewall.
 * Invariant: PRODUCTION_CAN_ENABLE_AI_ORCH_AUTHORITY = False
 * Invariant: STAGING_CAN_ENABLE_AI_ORCH_AUTHORITY = False
 */
export function isProductionOrStagingEnvironment(): boolean {
  const nodeEnv = (process.env.NODE_ENV || "").toLowerCase();
  const vercelEnv = (process.env.VERCEL_ENV || "").toLowerCase();
  const appEnv = (process.env.NEXT_PUBLIC_APP_ENV || process.env.APP_ENV || "").toLowerCase();

  if (nodeEnv === "production" || vercelEnv === "production" || vercelEnv === "staging" || vercelEnv === "preview") {
    return true;
  }
  if (appEnv === "production" || appEnv === "staging") {
    return true;
  }
  return false;
}

// In-memory process-local authority switch
let activeExecutionAuthority: RuntimeExecutionAuthority = DEFAULT_RUNTIME_EXECUTION_AUTHORITY;

/**
 * Returns current runtime execution authority.
 * Invariant: If running in production or staging, ALWAYS returns LEGACY_OR_SHADOW.
 */
export function getRuntimeExecutionAuthority(): RuntimeExecutionAuthority {
  if (isProductionOrStagingEnvironment()) {
    return DEFAULT_RUNTIME_EXECUTION_AUTHORITY;
  }
  return activeExecutionAuthority;
}

/**
 * Sets runtime execution authority for local development / testing.
 * Invariant: Throws firewall violation if called in production or staging with authoritative mode.
 */
export function setRuntimeExecutionAuthority(authority: RuntimeExecutionAuthority): void {
  if (authority === "AIORCH_AUTHORITY_LOCAL_ONLY" && isProductionOrStagingEnvironment()) {
    throw new AiorchCutoverError(
      "AIORCH_FIREWALL_VIOLATION",
      "Authoritative AIORCH routing cannot be enabled in production or staging environments."
    );
  }
  activeExecutionAuthority = authority;
}

/**
 * Resets execution authority to default legacy/shadow mode.
 */
export function resetRuntimeExecutionAuthority(): void {
  activeExecutionAuthority = DEFAULT_RUNTIME_EXECUTION_AUTHORITY;
}

// ---------------------------------------------------------------------------
// Test Fake Adapter Registry (for local deterministic testing)
// ---------------------------------------------------------------------------

export type CustomAdapterHandler = (input: {
  readonly model: string;
  readonly provider: string;
  readonly transport: string;
  readonly contents: readonly unknown[];
  readonly config: Record<string, unknown>;
}) => Promise<{
  readonly text: string;
  readonly usageMetadata?: {
    readonly promptTokenCount?: number;
    readonly candidatesTokenCount?: number;
    readonly cachedContentTokenCount?: number;
    readonly thoughtsTokenCount?: number;
  };
}>;

const customAdapterHandlers = new Map<string, CustomAdapterHandler>();

export function registerCustomAdapterHandler(
  provider: string,
  handler: CustomAdapterHandler
): void {
  customAdapterHandlers.set(provider, handler);
}

export function unregisterCustomAdapterHandler(provider: string): void {
  customAdapterHandlers.delete(provider);
}

export function clearCustomAdapterHandlers(): void {
  customAdapterHandlers.clear();
}

export function hasPhysicalOrRegisteredAdapter(provider: string, transport: string): boolean {
  if (provider === "google_gemini" && transport === "direct_provider") {
    return true;
  }
  if (transport === "vercel_ai_gateway") {
    return (
      hasGatewayTestHandler() ||
      customAdapterHandlers.has(provider) ||
      customAdapterHandlers.has(`${provider}/${transport}`)
    );
  }
  return customAdapterHandlers.has(provider) || customAdapterHandlers.has(`${provider}/${transport}`);
}

export function getCustomAdapterHandler(
  provider: string,
  transport: string
): CustomAdapterHandler | null {
  return customAdapterHandlers.get(`${provider}/${transport}`) || customAdapterHandlers.get(provider) || null;
}

// ---------------------------------------------------------------------------
// Executability Gate & Route Verification
// ---------------------------------------------------------------------------

export interface RouteExecutabilityResult {
  readonly ok: boolean;
  readonly error?: AiorchCutoverError;
}

/**
 * Verifies that a chosen route decision is physically executable.
 * Invariant: NONEXECUTABLE_ROUTE_CAN_REACH_PROVIDER_CALL = False
 */
export function validateRouteExecutability(
  decision: RouteDecisionResult,
  snapshot?: RuntimeRoutingSnapshot | null
): RouteExecutabilityResult {
  if (!decision) {
    return {
      ok: false,
      error: new AiorchCutoverError("AIORCH_ROUTE_UNRESOLVED", "Route decision is null or undefined"),
    };
  }

  // 1. Check if decision is unresolved
  if (decision.route_provenance === "SHADOW_UNRESOLVED") {
    return {
      ok: false,
      error: new AiorchCutoverError(
        "AIORCH_ROUTE_UNRESOLVED",
        decision.block_reason || "Route resolution failed to determine an effective candidate"
      ),
    };
  }

  // 2. Check if decision is SAFE_TERMINAL
  if (decision.route_provenance === "SAFE_TERMINAL") {
    return {
      ok: false,
      error: new AiorchCutoverError(
        "AIORCH_SAFE_TERMINAL",
        decision.block_reason || "All primary and fallback routes degraded to safe terminal state"
      ),
    };
  }

  // 3. Check cutover blocking flags
  if (decision.would_block_at_cutover) {
    const reason = decision.block_reason || "Route is ineligible for cutover";
    if (reason.includes("PRIVACY") || reason.includes("privacy")) {
      return {
        ok: false,
        error: new AiorchCutoverError("AIORCH_ROUTE_INELIGIBLE", reason, { reasonCategory: "PRIVACY" }),
      };
    }
    if (reason.includes("CAPABILITY") || reason.includes("capability") || reason.includes("MODALITY")) {
      return {
        ok: false,
        error: new AiorchCutoverError("AIORCH_ROUTE_INELIGIBLE", reason, { reasonCategory: "CAPABILITY" }),
      };
    }
    return {
      ok: false,
      error: new AiorchCutoverError("AIORCH_ROUTE_INELIGIBLE", reason),
    };
  }

  // 4. Check physical adapter availability & Gateway transport constraints
  const effective = decision.effective_route;
  if (!effective) {
    return {
      ok: false,
      error: new AiorchCutoverError("AIORCH_ROUTE_UNRESOLVED", "Effective route is missing in decision result"),
    };
  }

  if (effective.transport === "vercel_ai_gateway") {
    if (isProductionOrStagingEnvironment()) {
      return {
        ok: false,
        error: new AiorchCutoverError(
          "AIORCH_FIREWALL_VIOLATION",
          "Vercel AI Gateway transport is strictly forbidden in production and staging."
        ),
      };
    }
    try {
      getGatewayModelSlugForCanonicalModel(effective.model);
    } catch {
      return {
        ok: false,
        error: new AiorchCutoverError(
          "AIORCH_ROUTE_NONEXECUTABLE",
          `Canonical model '${effective.model}' does not have a registered Gateway slug. Fails closed.`
        ),
      };
    }
  }

  const hasAdapter = hasPhysicalOrRegisteredAdapter(effective.provider, effective.transport);
  if (!hasAdapter) {
    return {
      ok: false,
      error: new AiorchCutoverError(
        "AIORCH_ROUTE_NONEXECUTABLE",
        `No physical adapter available for provider '${effective.provider}' with transport '${effective.transport}'`,
        { provider: effective.provider, transport: effective.transport }
      ),
    };
  }

  // 5. Check snapshot health state if snapshot provided
  if (snapshot) {
    const env = snapshot.portfolio?.environment || "local";
    const targetKey = createHealthTargetKey({
      environment: env,
      scopeType: "MODEL",
      scopeKey: effective.model,
      inferenceProvider: effective.inferenceProvider || undefined,
      transport: effective.transport,
    });
    const legacyKey = `${effective.model}/${effective.provider}`;
    const health = snapshot.targetHealthStates.get(targetKey) || snapshot.targetHealthStates.get(legacyKey);
    if (health === "CIRCUIT_OPEN" && decision.route_provenance !== "HOT_BACKUP") {
      return {
        ok: false,
        error: new AiorchCutoverError(
          "AIORCH_ROUTE_NONEXECUTABLE",
          `Target route ${targetKey} circuit is open and no backup was selected`
        ),
      };
    }
  }

  return { ok: true };
}

/**
 * Asserts that the executed dispatch parameters match the AIORCH selected route exactly.
 * Invariant: ROUTE_DECISION_EXECUTION_MISMATCH_CAN_DISPATCH = False
 */
export function assertRouteExecutionIdentity(
  decision: RouteDecisionResult,
  target: RouteEndpointSummary
): void {
  const effective = decision.effective_route;
  if (
    effective.model !== target.model ||
    effective.provider !== target.provider ||
    effective.transport !== target.transport
  ) {
    throw new AiorchCutoverError(
      "AIORCH_ROUTE_EXECUTION_MISMATCH",
      `Dispatched target route (${target.provider}/${target.model}/${target.transport}) does not match AIORCH selected route (${effective.provider}/${effective.model}/${effective.transport})`
    );
  }
}
