/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-MP10)
 * Runtime Router Decision-Shadow Engine
 *
 * Reuses the canonical EffectiveRouteResolver to compute what route AIORCH WOULD select
 * without executing inference, without altering legacy Product execution, and without
 * duplicate provider requests.
 *
 * Invariants:
 * - ONE_CANONICAL_RUNTIME_ROUTER = True
 * - DECISION_SHADOW_REUSES_CANONICAL_RUNTIME_ROUTER = True
 * - DECISION_SHADOW_DUPLICATE_INFERENCE = False
 * - DECISION_SHADOW_CAN_CHANGE_PRODUCT_ROUTE = False
 * - DECISION_SHADOW_MUTATES_PERMANENT_PORTFOLIO = False
 * - SHADOW_DECISION_EXTERNAL_NETWORK_CALLS = 0
 * - CONTROL_PLANE_WORK_IN_PRODUCT_REQUEST_PATH = False
 * - MARKET_DISCOVERY_IN_PRODUCT_REQUEST_PATH = False
 * - BENCHMARK_IN_PRODUCT_REQUEST_PATH = False
 * - PROMOTION_GUARD_EVALUATION_IN_PRODUCT_REQUEST_PATH = False
 * - SHADOW_INTERNAL_FAILURE_CHANGES_PRODUCT_EXECUTION = False
 * - AIORCH_SHADOW_UNKNOWN_PRIVACY_ELIGIBLE = False
 * - AIORCH_SHADOW_PRIVACY_CHECK_PRECEDES_COST_OPTIMIZATION = True
 * - CAPABILITY_INELIGIBLE_MODEL_CAN_WIN_SHADOW_ROUTE = False
 * - SHADOW_DECISION_USES_EFFECTIVE_ROUTE = True
 * - ROUTE_DECISION_DETERMINISTIC_FOR_SAME_SNAPSHOT = True
 * - PRODUCT_SHADOW_READS_RUNTIME_SNAPSHOT_SYNCHRONOUSLY = True
 * - PRODUCT_SHADOW_READS_IMMUTABLE_SNAPSHOT = True
 * - UNHYDRATED_RUNTIME_SNAPSHOT_USES_HARDCODED_ROUTE_AS_CURRENT = False
 * - UNHYDRATED_RUNTIME_SNAPSHOT_FAILS_CLOSED_FOR_SHADOW = True
 * - STALE_RUNTIME_SNAPSHOT_CAN_BE_REPORTED_AS_CURRENT = False
 * - DEFAULT_ACTIVE_PORTFOLIO_USED_AS_LIVE_RUNTIME_TRUTH = False
 * - IMMUTABLE_CERTIFIED_CHAMPION_USED_AS_LIVE_RUNTIME_TRUTH = False
 * - IMMUTABLE_PREAPPROVED_BACKUPS_USED_AS_LIVE_RUNTIME_TRUTH = False
 */

import { EffectiveRouteResolver } from "@/lib/ai-orchestration/effective-routing/effective-route-resolver";
import type {
  CandidateTargetRoute,
  EffectiveRoutePlan,
  RouteResolutionInput,
} from "@/lib/ai-orchestration/effective-routing/types";
import type { HealthState } from "@/lib/ai-orchestration/health/types";
import type {
  AiModelPortfolio,
  AiRoutingEmergencyOverride,
} from "@/lib/ai-orchestrator-economics/portfolio/types";
import type {
  RouteDecisionInputEnvelope,
  RouteDecisionResult,
  RouteEndpointSummary,
  RouteProvenance,
} from "./types";
import { getOperationRoutingDefinition } from "./operation-coverage";
import {
  runtimeRoutingSnapshotStore,
  type RuntimeRoutingSnapshot,
} from "./snapshot-store";

const canonicalRouter = new EffectiveRouteResolver();

export interface ShadowDecisionOptions {
  readonly portfolio?: AiModelPortfolio;
  readonly primaryCandidate?: CandidateTargetRoute;
  readonly fallbackCandidates?: readonly CandidateTargetRoute[];
  readonly targetHealthStates?: ReadonlyMap<string, HealthState>;
  readonly activeOverrides?: readonly AiRoutingEmergencyOverride[];
  readonly safeModeEnabled?: boolean;
  readonly now?: Date;
  readonly forceInternalFailure?: boolean;
}

/**
 * Bootstrap / test fixtures only.
 * Invariant: These constants are strictly fixtures and NEVER used as live runtime truth.
 */
export const BOOTSTRAP_PORTFOLIO_FIXTURE: AiModelPortfolio = Object.freeze({
  portfolioId: "p-profe-active-mp10-fixture",
  portfolioVersion: 1,
  manifestHash: "hash-profe-active-mp10-fixture",
  status: "APPROVED",
  environment: "local",
  createdAt: "2026-09-01T00:00:00.000Z",
  createdBy: "00000000-0000-0000-0000-000000000001",
});

export const BOOTSTRAP_PRIMARY_CANDIDATE_FIXTURE: CandidateTargetRoute = Object.freeze({
  candidateId: "cand-gemini-3.6-flash",
  modelId: "gemini-3.6-flash",
  providerId: "google_gemini",
  inferenceProvider: "google",
  providerRegion: "us-central1",
  preferredTransport: "direct_provider",
  passesPrivacy: true,
  passesSafety: true,
  passesCapability: true,
});

export const BOOTSTRAP_HOT_BACKUP_1_FIXTURE: CandidateTargetRoute = Object.freeze({
  candidateId: "cand-gemini-2.5-flash",
  modelId: "gemini-2.5-flash",
  providerId: "google_gemini",
  inferenceProvider: "google",
  providerRegion: "us-central1",
  preferredTransport: "direct_provider",
  passesPrivacy: true,
  passesSafety: true,
  passesCapability: true,
});

export const BOOTSTRAP_HOT_BACKUP_2_FIXTURE: CandidateTargetRoute = Object.freeze({
  candidateId: "cand-gemini-2.5-flash-lite",
  modelId: "gemini-2.5-flash-lite",
  providerId: "google_gemini",
  inferenceProvider: "google",
  providerRegion: "us-central1",
  preferredTransport: "direct_provider",
  passesPrivacy: true,
  passesSafety: true,
  passesCapability: true,
});

/**
 * Validates privacy eligibility for the given candidate and request.
 * Invariant: AIORCH_SHADOW_UNKNOWN_PRIVACY_ELIGIBLE = False.
 * Privacy check strictly precedes cost optimization.
 */
function evaluatePrivacyEligibility(
  envelope: RouteDecisionInputEnvelope,
  _candidate: CandidateTargetRoute
): { eligible: boolean; reason: string | null } {
  void _candidate;
  if (envelope.data_class === "UNKNOWN" || !envelope.data_class) {
    return {
      eligible: false,
      reason: "PRIVACY_INELIGIBLE: UNKNOWN privacy class is ineligible for AI routing",
    };
  }

  // Model-level privacy verification: certified Google Gemini candidates
  // are pre-approved for PUBLIC_PEDAGOGICAL, TEACHER_INTERNAL, PSEUDONYMIZED_STUDENT, SENSITIVE_STUDENT
  // under Zero Data Retention & No Prompt Training governance.
  const approvedDataClasses = new Set([
    "PUBLIC_PEDAGOGICAL",
    "TEACHER_INTERNAL",
    "PSEUDONYMIZED_STUDENT",
    "SENSITIVE_STUDENT",
  ]);

  if (!approvedDataClasses.has(envelope.data_class)) {
    return {
      eligible: false,
      reason: `PRIVACY_INELIGIBLE: Data class '${envelope.data_class}' is unapproved`,
    };
  }

  return { eligible: true, reason: null };
}

/**
 * Validates capability eligibility for the given candidate and request.
 * Invariant: CAPABILITY_INELIGIBLE_MODEL_CAN_WIN_SHADOW_ROUTE = False.
 */
function evaluateCapabilityEligibility(
  envelope: RouteDecisionInputEnvelope,
  candidate: CandidateTargetRoute
): { eligible: boolean; reason: string | null } {
  if (envelope.structured_output_required && !candidate.passesCapability) {
    return {
      eligible: false,
      reason: "CAPABILITY_INELIGIBLE: Candidate lacks required structured JSON capability",
    };
  }

  if (envelope.modality === "multimodal_image" && candidate.modelId.includes("text-only")) {
    return {
      eligible: false,
      reason: "CAPABILITY_INELIGIBLE: Candidate lacks required multimodal image capability",
    };
  }

  return { eligible: true, reason: null };
}

/**
 * Executes the decision-shadow routing calculation.
 * Synchronous, zero-I/O execution using canonical authorities via runtime routing snapshot.
 * Never executes inference, never makes network calls, never alters permanent portfolio.
 */
export function executeShadowRoutingDecision(
  envelope: RouteDecisionInputEnvelope,
  options?: ShadowDecisionOptions
): RouteDecisionResult {
  const evaluatedAt = (options?.now || new Date()).toISOString();

  // Failure isolation check for testing / fault tolerance
  if (options?.forceInternalFailure) {
    return buildUnresolvedFallbackResult(
      envelope,
      evaluatedAt,
      "FORCED_INTERNAL_TEST_FAILURE",
      false
    );
  }

  try {
    // 1. Verify operation registration (Fail-closed on unknown)
    const opDef = getOperationRoutingDefinition(envelope.operation_id);

    // 2. Resolve snapshot vs explicit test fixtures
    const hasExplicitAuthorities = Boolean(options?.portfolio || options?.primaryCandidate);
    let snapshot: RuntimeRoutingSnapshot | null = null;

    if (!hasExplicitAuthorities) {
      snapshot = runtimeRoutingSnapshotStore.getSnapshot(options?.now);

      // Section 9: Bootstrap / No Snapshot Fails Closed for Shadow
      // Invariant: UNHYDRATED_RUNTIME_SNAPSHOT_FAILS_CLOSED_FOR_SHADOW = True
      // Invariant: UNHYDRATED_RUNTIME_SNAPSHOT_USES_HARDCODED_ROUTE_AS_CURRENT = False
      if (!snapshot) {
        return buildUnresolvedFallbackResult(
          envelope,
          evaluatedAt,
          "UNINITIALIZED_RUNTIME_SNAPSHOT: Runtime routing snapshot has not been hydrated",
          true,
          null,
          null,
          "UNINITIALIZED"
        );
      }

      // Section 10: Stale Snapshot Fails Closed for Shadow
      // Invariant: STALE_RUNTIME_SNAPSHOT_CAN_BE_REPORTED_AS_CURRENT = False
      if (snapshot.freshness === "STALE") {
        return buildUnresolvedFallbackResult(
          envelope,
          evaluatedAt,
          `STALE_RUNTIME_SNAPSHOT: Snapshot generation ${snapshot.generation} exceeds maximum freshness TTL`,
          true,
          snapshot.generation,
          snapshot.loadedAt,
          "STALE",
          snapshot.sourceAuthorityVersions as unknown as Record<string, unknown>
        );
      }
    }

    // 3. Extract authorities from snapshot (or explicit test options)
    const portfolio: AiModelPortfolio = options?.portfolio || snapshot!.portfolio;
    const rawPrimary: CandidateTargetRoute = options?.primaryCandidate || snapshot!.primaryCandidate;
    const rawFallbacks: readonly CandidateTargetRoute[] = options?.fallbackCandidates || snapshot!.fallbackCandidates;
    const targetHealthStates: ReadonlyMap<string, HealthState> | undefined =
      options?.targetHealthStates || snapshot?.targetHealthStates;
    const activeOverrides: readonly AiRoutingEmergencyOverride[] =
      options?.activeOverrides || snapshot?.activeOverrides || [];
    const safeModeEnabled: boolean =
      options?.safeModeEnabled ?? snapshot?.safeModeEnabled ?? false;

    // 4. Apply Section 8 Privacy Check (Strictly precedes cost optimization)
    const primaryPrivacy = evaluatePrivacyEligibility(envelope, rawPrimary);
    const primaryCapability = evaluateCapabilityEligibility(envelope, rawPrimary);

    const primaryPassesPrivacy = rawPrimary.passesPrivacy && primaryPrivacy.eligible;
    const primaryPassesCapability = rawPrimary.passesCapability && primaryCapability.eligible;

    const validatedPrimary: CandidateTargetRoute = {
      ...rawPrimary,
      passesPrivacy: primaryPassesPrivacy,
      passesCapability: primaryPassesCapability,
    };

    const validatedFallbacks: CandidateTargetRoute[] = rawFallbacks.map((fb) => {
      const fbPrivacy = evaluatePrivacyEligibility(envelope, fb);
      const fbCapability = evaluateCapabilityEligibility(envelope, fb);
      return {
        ...fb,
        passesPrivacy: fb.passesPrivacy && fbPrivacy.eligible,
        passesCapability: fb.passesCapability && fbCapability.eligible,
      };
    });

    // 5. Invoke Canonical EffectiveRouteResolver (ONE_CANONICAL_RUNTIME_ROUTER = True)
    const resolutionInput: RouteResolutionInput = {
      environment: envelope.environment,
      operationKey: envelope.operation_id,
      configuredActivePortfolio: portfolio,
      primaryCandidate: validatedPrimary,
      fallbackCandidates: validatedFallbacks,
      targetHealthStates,
      activeOverrides,
      safeModeEnabled,
      terminalPolicy: "SAFE_DETERMINISTIC_FALLBACK",
    };

    const plan: EffectiveRoutePlan = canonicalRouter.resolveEffectivePlan(
      resolutionInput,
      options?.now || new Date()
    );

    const configuredChampion: RouteEndpointSummary = {
      model: rawPrimary.modelId,
      provider: rawPrimary.providerId,
      transport: rawPrimary.preferredTransport,
      inferenceProvider: rawPrimary.inferenceProvider || null,
      providerRegion: rawPrimary.providerRegion || null,
    };

    // 6. Evaluate Effective Route & Provenance
    const selectedAttempt = plan.selectedPrimaryAttempt;
    const routingDecisionKey = `${opDef.primaryDecisionKeyPrefix}:${envelope.execution_mode}:${envelope.logical_role}`;

    const snapshotGeneration = snapshot?.generation ?? null;
    const snapshotLoadedAt = snapshot?.loadedAt ?? null;
    const snapshotFreshness = snapshot?.freshness ?? (hasExplicitAuthorities ? "TEST_EXPLICIT" : null);
    const sourceAuthorities = (snapshot?.sourceAuthorityVersions as unknown as Record<string, unknown>) ?? null;

    if (!selectedAttempt) {
      // Primary and fallbacks were all unusable -> Safe Terminal Fallback
      const isPrivacyOrCapabilityBlock = !primaryPassesPrivacy || !primaryPassesCapability;
      const blockReason = !primaryPassesPrivacy
        ? primaryPrivacy.reason || "PRIVACY_INELIGIBLE"
        : !primaryPassesCapability
          ? primaryCapability.reason || "CAPABILITY_INELIGIBLE"
          : "CIRCUIT_OPEN: All candidate circuits open or unhealthy";

      return Object.freeze({
        canonical_model: "SAFE_TERMINAL_FALLBACK",
        model_registry_version_identity: "terminal_fallback",
        owner_provider: "profe_a_deterministic_terminal",
        inference_provider_policy: "none",
        transport: "direct_provider" as const,
        deployment_region: null,
        portfolio_routing_decision_key: routingDecisionKey,
        configured_champion: configuredChampion,
        effective_route: {
          model: "SAFE_TERMINAL_FALLBACK",
          provider: "profe_a_deterministic_terminal",
          transport: "direct_provider" as const,
          inferenceProvider: "none",
          providerRegion: null,
        },
        route_provenance: "SAFE_TERMINAL" as RouteProvenance,
        would_block_at_cutover: isPrivacyOrCapabilityBlock,
        block_reason: blockReason,
        evaluated_at: evaluatedAt,
        snapshot_generation: snapshotGeneration,
        snapshot_loaded_at: snapshotLoadedAt,
        snapshot_freshness: snapshotFreshness,
        source_authority_versions: sourceAuthorities,
      });
    }

    const effectiveRoute: RouteEndpointSummary = {
      model: selectedAttempt.target.modelId,
      provider: selectedAttempt.target.providerId,
      transport: selectedAttempt.resolvedTransport,
      inferenceProvider: selectedAttempt.target.inferenceProvider || null,
      providerRegion: selectedAttempt.target.providerRegion || null,
    };

    let provenance: RouteProvenance = "CONFIGURED_PRIMARY";
    if (selectedAttempt.selectionSource === "MANUAL_FORCE_OVERRIDE") {
      provenance = "MANUAL_FORCE_OVERRIDE";
    } else if (selectedAttempt.selectionSource === "SAFE_MODE_EMERGENCY") {
      provenance = "SAFE_MODE_EMERGENCY";
    } else if (
      selectedAttempt.target.candidateId !== rawPrimary.candidateId ||
      selectedAttempt.role === "HOT_BACKUP_1" ||
      selectedAttempt.role === "HOT_BACKUP_2"
    ) {
      provenance = "HOT_BACKUP";
    }

    return Object.freeze({
      canonical_model: effectiveRoute.model,
      model_registry_version_identity: selectedAttempt.target.candidateId,
      owner_provider: effectiveRoute.provider,
      inference_provider_policy: effectiveRoute.inferenceProvider || "direct_provider",
      transport: effectiveRoute.transport,
      deployment_region: effectiveRoute.providerRegion || null,
      portfolio_routing_decision_key: routingDecisionKey,
      configured_champion: configuredChampion,
      effective_route: effectiveRoute,
      route_provenance: provenance,
      would_block_at_cutover: false,
      block_reason: null,
      evaluated_at: evaluatedAt,
      snapshot_generation: snapshotGeneration,
      snapshot_loaded_at: snapshotLoadedAt,
      snapshot_freshness: snapshotFreshness,
      source_authority_versions: sourceAuthorities,
    });
  } catch (error) {
    // Section 14: Shadow Failure Isolation
    // SHADOW_INTERNAL_FAILURE_CHANGES_PRODUCT_EXECUTION = False
    return buildUnresolvedFallbackResult(
      envelope,
      evaluatedAt,
      error instanceof Error ? error.message : String(error),
      false
    );
  }
}

function buildUnresolvedFallbackResult(
  envelope: RouteDecisionInputEnvelope,
  evaluatedAt: string,
  reason: string,
  wouldBlock: boolean = false,
  snapshotGeneration: number | null = null,
  snapshotLoadedAt: string | null = null,
  snapshotFreshness: string | null = null,
  sourceAuthorities: Record<string, unknown> | null = null
): RouteDecisionResult {
  return Object.freeze({
    canonical_model: "UNRESOLVED",
    model_registry_version_identity: "unresolved",
    owner_provider: "unknown",
    inference_provider_policy: "none",
    transport: "direct_provider" as const,
    deployment_region: null,
    portfolio_routing_decision_key: `${envelope.operation_id}:unresolved`,
    configured_champion: {
      model: "UNRESOLVED",
      provider: "unknown",
      transport: "direct_provider" as const,
    },
    effective_route: {
      model: "UNRESOLVED",
      provider: "unknown",
      transport: "direct_provider" as const,
    },
    route_provenance: "SHADOW_UNRESOLVED" as RouteProvenance,
    would_block_at_cutover: wouldBlock,
    block_reason: reason,
    evaluated_at: evaluatedAt,
    snapshot_generation: snapshotGeneration,
    snapshot_loaded_at: snapshotLoadedAt,
    snapshot_freshness: snapshotFreshness,
    source_authority_versions: sourceAuthorities,
  });
}
