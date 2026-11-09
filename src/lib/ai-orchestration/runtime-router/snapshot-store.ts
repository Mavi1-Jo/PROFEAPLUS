/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-MP10)
 * Runtime Routing Snapshot Store & Out-Of-Band Hydration Engine
 *
 * Provides a bounded, versioned, immutable process-local snapshot of canonical
 * routing authorities (MP03 Portfolio, MP04 Health, MP03 Emergency Overrides)
 * for zero-I/O synchronous reads in the Product inference critical path.
 *
 * Invariants:
 * - ONE_CANONICAL_RUNTIME_ROUTING_SNAPSHOT_STORE = True
 * - RUNTIME_SNAPSHOT_REFRESH_OUT_OF_BAND = True
 * - RUNTIME_SNAPSHOT_REFRESH_USES_CANONICAL_AUTHORITIES = True
 * - PRODUCT_SHADOW_READS_RUNTIME_SNAPSHOT_SYNCHRONOUSLY = True
 * - PRODUCT_SHADOW_READS_IMMUTABLE_SNAPSHOT = True
 * - RUNTIME_SNAPSHOT_PUBLICATION_ATOMIC = True
 * - OLDER_REFRESH_CAN_OVERWRITE_NEWER_RUNTIME_SNAPSHOT = False
 * - RUNTIME_SNAPSHOT_FRESHNESS_EXPLICIT = True
 * - STALE_RUNTIME_SNAPSHOT_CAN_BE_REPORTED_AS_CURRENT = False
 * - UNHYDRATED_RUNTIME_SNAPSHOT_USES_HARDCODED_ROUTE_AS_CURRENT = False
 * - UNHYDRATED_RUNTIME_SNAPSHOT_FAILS_CLOSED_FOR_SHADOW = True
 * - DEFAULT_ACTIVE_PORTFOLIO_USED_AS_LIVE_RUNTIME_TRUTH = False
 * - FAILED_REFRESH_CORRUPTS_CURRENT_SNAPSHOT = False
 * - REFRESH_FAILURE_BREAKS_PRODUCT = False
 * - FRESH_SHADOW_REQUEST_DB_QUERIES = 0
 * - COLD_OR_STALE_SHADOW_REQUEST_DB_QUERIES_MAX = 1
 * - SHADOW_REQUEST_PATH_EXTERNAL_NETWORK_REQUESTS = 0
 * - SHADOW_REQUEST_PATH_MUTATIONS = 0
 * - SHADOW_REQUEST_PATH_AWAITS_REFRESH = False
 * - PRIMARY_CANDIDATE_IS_HARDCODED_CERTIFIED_CONSTANT = False
 * - PRIMARY_CANDIDATE_MATERIALIZED_FROM_CANONICAL_ID = True
 * - FALLBACK_CANDIDATES_HARDCODED = False
 * - FALLBACK_CANDIDATES_MATERIALIZED_FROM_CANONICAL_ASSIGNMENT = True
 * - UNKNOWN_ACTIVE_CANDIDATE_SUBSTITUTES_CERTIFIED_GEMINI = False
 * - UNKNOWN_ACTIVE_CANDIDATE_FAILS_CLOSED = True
 * - RUNTIME_SNAPSHOT_COLD_REFRESH_SINGLE_FLIGHT = True
 * - DUPLICATE_CONCURRENT_REFRESH_DB_CALLS_ALLOWED = False
 * - RUNTIME_SNAPSHOT_LOAD_HAS_HARD_TIMEOUT = True
 * - RUNTIME_SNAPSHOT_LOAD_TIMEOUT_BREAKS_PRODUCT = False
 * - RUNTIME_SNAPSHOT_LOAD_TIMEOUT_CAN_HANG_PRODUCT_INDEFINITELY = False
 * - RUNTIME_SNAPSHOT_REFRESH_FAILURE_RETRY_OWNER = PRODUCT_TRAFFIC_BOUNDED_REFRESH
 * - RUNTIME_SNAPSHOT_REFRESH_FAILURE_RETRY_POLICY = BOUNDED_BACKOFF
 * - FAILED_REFRESH_CAN_LEAVE_ACTIVE_PROCESS_STALE_FOREVER = False
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AiModelPortfolio,
  AiRoutingEmergencyOverride,
  PortfolioEnvironment,
} from "@/lib/ai-orchestrator-economics/portfolio/types";
import { PortfolioRepository } from "@/lib/ai-orchestrator-economics/portfolio/portfolio-repository";
import type { HealthState } from "@/lib/ai-orchestration/health/types";
import { HealthRepository } from "@/lib/ai-orchestration/health/health-repository";
import type { HealthSnapshotCache } from "@/lib/ai-orchestration/health/health-snapshot-cache";
import type { CandidateTargetRoute } from "@/lib/ai-orchestration/effective-routing/types";
import { createServiceClient } from "@/lib/supabase/service";

export type RuntimeRoutingSnapshotFreshness = "FRESH" | "STALE" | "UNINITIALIZED";

export interface RuntimeRoutingSnapshotSourceAuthorities {
  readonly portfolioAuthority: string;
  readonly portfolioId: string;
  readonly portfolioVersion: number;
  readonly portfolioEnvironment: string;
  readonly assignmentId?: string | null;
  readonly assignmentVersion?: number | null;
  readonly healthAuthority: string;
  readonly healthLoadedAt: string;
  readonly overridesAuthority: string;
  readonly overridesCount: number;
  readonly safeModeAuthority: string;
  readonly runtimeStateUpdatedAt?: string | null;
}

export interface RuntimeRoutingSnapshot {
  readonly generation: number;
  readonly loadedAt: string;
  readonly expiresAt: string;
  readonly freshness: RuntimeRoutingSnapshotFreshness;
  readonly portfolio: AiModelPortfolio;
  readonly primaryCandidate: CandidateTargetRoute;
  readonly fallbackCandidates: readonly CandidateTargetRoute[];
  readonly targetHealthStates: ReadonlyMap<string, HealthState>;
  readonly activeOverrides: readonly AiRoutingEmergencyOverride[];
  readonly safeModeEnabled: boolean;
  readonly sourceAuthorityVersions: RuntimeRoutingSnapshotSourceAuthorities;
}

/**
 * Certified fixture candidate definitions for Profe A+ unit test baselines.
 * Invariant: These constants are strictly fixtures and NEVER used as live operational truth.
 */
export const CERTIFIED_PRIMARY_CHAMPION_CANDIDATE: CandidateTargetRoute = Object.freeze({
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

export const CERTIFIED_HOT_BACKUP_1_CANDIDATE: CandidateTargetRoute = Object.freeze({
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

export const CERTIFIED_HOT_BACKUP_2_CANDIDATE: CandidateTargetRoute = Object.freeze({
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

const DEFAULT_FRESHNESS_TTL_MS = 60_000; // 60 seconds bounded staleness
const DEFAULT_TIMEOUT_MS = 1_500; // 1500ms hard bounded budget for shadow snapshot read
const DEFAULT_FAILURE_BACKOFF_MS = 5_000; // 5 seconds backoff between failed hydration attempts

/**
 * Process-local singleton store for runtime routing snapshots.
 * Product critical path performs only synchronous, non-blocking reads.
 */
export class RuntimeRoutingSnapshotStore {
  private currentSnapshot: RuntimeRoutingSnapshot | null = null;
  private maxStaleMs: number = DEFAULT_FRESHNESS_TTL_MS;

  /**
   * Synchronous, pure read of the current runtime snapshot.
   * Invariants:
   * - PRODUCT_SHADOW_READS_RUNTIME_SNAPSHOT_SYNCHRONOUSLY = True
   * - PRODUCT_SHADOW_READS_IMMUTABLE_SNAPSHOT = True
   * - FRESH_SHADOW_REQUEST_DB_QUERIES = 0
   */
  getSnapshot(now?: Date | number): RuntimeRoutingSnapshot | null {
    const snap = this.currentSnapshot;
    if (!snap) {
      return null;
    }

    const currentTime = typeof now === "number" ? now : (now ? now.getTime() : Date.now());
    const loadedTime = new Date(snap.loadedAt).getTime();
    const age = currentTime - loadedTime;

    if (age > this.maxStaleMs) {
      // Snapshot is stale: explicitly tag freshness as STALE
      return Object.freeze({
        ...snap,
        freshness: "STALE" as const,
      });
    }

    return snap;
  }

  /**
   * Atomically publishes a newly hydrated snapshot.
   * Invariants:
   * - RUNTIME_SNAPSHOT_PUBLICATION_ATOMIC = True
   * - OLDER_REFRESH_CAN_OVERWRITE_NEWER_RUNTIME_SNAPSHOT = False
   */
  publishSnapshot(newSnapshot: RuntimeRoutingSnapshot): boolean {
    const current = this.currentSnapshot;

    // Reject out-of-order refreshes (CAS generation check)
    if (current && newSnapshot.generation <= current.generation) {
      return false;
    }

    // Atomic reference swap
    this.currentSnapshot = Object.freeze(newSnapshot);
    return true;
  }

  /**
   * Resets snapshot store to uninitialized state (for testing / restart).
   */
  clearSnapshot(): void {
    this.currentSnapshot = null;
  }

  /**
   * Configures max staleness TTL in milliseconds (for testing).
   */
  setMaxStaleMs(ttlMs: number): void {
    this.maxStaleMs = ttlMs;
  }

  getMaxStaleMs(): number {
    return this.maxStaleMs;
  }

  getCurrentGeneration(): number {
    return this.currentSnapshot?.generation ?? 0;
  }
}

/**
 * Singleton instance.
 * Invariant: ONE_CANONICAL_RUNTIME_ROUTING_SNAPSHOT_STORE = True.
 */
export const runtimeRoutingSnapshotStore = new RuntimeRoutingSnapshotStore();

export interface RefreshRuntimeRoutingSnapshotOptions {
  readonly environment?: PortfolioEnvironment;
  readonly client?: SupabaseClient;
  readonly portfolioRepo?: PortfolioRepository;
  readonly healthRepo?: HealthRepository;
  readonly healthCache?: HealthSnapshotCache;
  readonly now?: Date;
  readonly generation?: number;
  readonly explicitPortfolio?: AiModelPortfolio;
  readonly explicitPrimaryCandidate?: CandidateTargetRoute;
  readonly explicitFallbackCandidates?: readonly CandidateTargetRoute[];
  readonly explicitHealthStates?: ReadonlyMap<string, HealthState>;
  readonly explicitOverrides?: readonly AiRoutingEmergencyOverride[];
  readonly explicitSafeModeEnabled?: boolean;
}

/**
 * Single-flight and backoff state for process-local data-plane loader.
 */
let inFlightRefreshPromise: Promise<RuntimeRoutingSnapshot> | null = null;
let lastFailureTimestamp: number = 0;
let configuredTimeoutMs: number = DEFAULT_TIMEOUT_MS;
let configuredFailureBackoffMs: number = DEFAULT_FAILURE_BACKOFF_MS;

export function resetSnapshotRefreshFailureState(): void {
  lastFailureTimestamp = 0;
  inFlightRefreshPromise = null;
}

export function getLastSnapshotRefreshFailureTimestamp(): number {
  return lastFailureTimestamp;
}

export function setSnapshotRefreshTimeoutMs(ms: number): void {
  configuredTimeoutMs = ms;
}

export function setSnapshotRefreshBackoffMs(ms: number): void {
  configuredFailureBackoffMs = ms;
}

export function getInFlightRefreshPromise(): Promise<RuntimeRoutingSnapshot> | null {
  return inFlightRefreshPromise;
}

/**
 * Out-of-band entry point to hydrate or refresh the process-local runtime routing snapshot.
 * Queries canonical authorities (MP03, MP04) via the transactionally coherent RPC
 * get_runtime_routing_snapshot_rpc outside the Product request critical path.
 *
 * Invariants:
 * - RUNTIME_SNAPSHOT_REFRESH_OUT_OF_BAND = True
 * - RUNTIME_SNAPSHOT_REFRESH_USES_CANONICAL_AUTHORITIES = True
 * - SNAPSHOT_CANONICAL_SOURCE_READ_COHERENT = True
 * - PORTFOLIO_AND_ASSIGNMENTS_READ_CONSISTENTLY = True
 * - SOURCE_CHANGE_DURING_REFRESH_CAN_PUBLISH_MIXED_CANONICAL_STATE = False
 * - PRIMARY_CANDIDATE_IS_HARDCODED_CERTIFIED_CONSTANT = False
 * - PRIMARY_CANDIDATE_MATERIALIZED_FROM_CANONICAL_ID = True
 * - FALLBACK_CANDIDATES_HARDCODED = False
 * - FALLBACK_CANDIDATES_MATERIALIZED_FROM_CANONICAL_ASSIGNMENT = True
 * - UNKNOWN_ACTIVE_CANDIDATE_SUBSTITUTES_CERTIFIED_GEMINI = False
 * - UNKNOWN_ACTIVE_CANDIDATE_FAILS_CLOSED = True
 * - RUNTIME_SNAPSHOT_REFRESH_PERFORMS_PROVIDER_CALLS = False
 * - RUNTIME_SNAPSHOT_REFRESH_PERFORMS_MARKET_DISCOVERY = False
 * - RUNTIME_SNAPSHOT_REFRESH_PERFORMS_BENCHMARK = False
 * - FAILED_REFRESH_CORRUPTS_CURRENT_SNAPSHOT = False
 * - REFRESH_FAILURE_BREAKS_PRODUCT = False
 */
export async function refreshRuntimeRoutingSnapshot(
  options?: RefreshRuntimeRoutingSnapshotOptions
): Promise<RuntimeRoutingSnapshot> {
  const atTime = options?.now || new Date();
  const environment: PortfolioEnvironment = options?.environment || "local";

  // Check if explicit mock authorities were provided (unit testing mode)
  const hasExplicitMockAuthorities = Boolean(
    options?.explicitPrimaryCandidate ||
    options?.explicitFallbackCandidates ||
    options?.explicitPortfolio ||
    options?.portfolioRepo ||
    options?.healthRepo ||
    options?.healthCache
  );

  let portfolio: AiModelPortfolio;
  let primaryCandidate: CandidateTargetRoute;
  let fallbackCandidates: readonly CandidateTargetRoute[];
  let activeOverrides: readonly AiRoutingEmergencyOverride[] = [];
  const healthStatesMap = new Map<string, HealthState>();
  let safeModeEnabled = options?.explicitSafeModeEnabled ?? false;
  let sourceAuthorityVersions: RuntimeRoutingSnapshotSourceAuthorities;

  // Branch 1: Mocked unit test mode with injected authorities or fixtures
  if (hasExplicitMockAuthorities) {
    if (options?.explicitPortfolio) {
      portfolio = options.explicitPortfolio;
    } else if (options?.portfolioRepo) {
      try {
        const configuredState = await options.portfolioRepo.getConfiguredRoutingState(environment);
        if (!configuredState?.activePortfolio) {
          throw new Error(`CANONICAL_PORTFOLIO_NOT_FOUND: No active portfolio configured for environment '${environment}'`);
        }
        portfolio = configuredState.activePortfolio;
        safeModeEnabled = options?.explicitSafeModeEnabled ?? (await options.portfolioRepo.getEffectiveRoutingControlState(environment, atTime))?.safeModeActive ?? false;
      } catch (err) {
        throw new Error(`CANONICAL_HYDRATION_FAILED: Failed to load portfolio from authority: ${err instanceof Error ? err.message : String(err)}`);
      }
    } else {
      portfolio = Object.freeze({
        portfolioId: "p-mp10-default-fixture",
        portfolioVersion: 1,
        manifestHash: "hash-default-fixture",
        status: "APPROVED",
        environment,
        createdAt: atTime.toISOString(),
        createdBy: "00000000-0000-0000-0000-000000000001",
      });
    }

    // In mock test mode, allow certified candidate fixture if caller did not provide explicit candidate
    primaryCandidate = options?.explicitPrimaryCandidate || CERTIFIED_PRIMARY_CHAMPION_CANDIDATE;
    fallbackCandidates = options?.explicitFallbackCandidates || [
      CERTIFIED_HOT_BACKUP_1_CANDIDATE,
      CERTIFIED_HOT_BACKUP_2_CANDIDATE,
    ];

    if (options?.explicitOverrides) {
      activeOverrides = options.explicitOverrides;
    } else if (options?.portfolioRepo) {
      try {
        activeOverrides = await options.portfolioRepo.getActiveEmergencyOverrides(environment, atTime);
      } catch {
        activeOverrides = [];
      }
    }

    if (options?.explicitHealthStates) {
      for (const [k, v] of options.explicitHealthStates.entries()) {
        healthStatesMap.set(k, v);
      }
    } else if (options?.healthCache) {
      const cachedSnapshot = options.healthCache.getLastKnownSnapshot();
      for (const [k, rec] of cachedSnapshot.entries()) {
        healthStatesMap.set(k, rec.healthState);
      }
    } else if (options?.healthRepo) {
      try {
        const records = await options.healthRepo.getAllHealthStates(environment);
        for (const rec of records) {
          healthStatesMap.set(rec.targetKey, rec.healthState);
        }
      } catch {
        // health repo unreachable
      }
    }

    sourceAuthorityVersions = Object.freeze({
      portfolioAuthority: options?.portfolioRepo ? "MP03_PORTFOLIO_REPOSITORY" : "EXPLICIT_TEST_FIXTURE",
      portfolioId: portfolio.portfolioId,
      portfolioVersion: portfolio.portfolioVersion,
      portfolioEnvironment: portfolio.environment,
      assignmentId: "test-assignment",
      assignmentVersion: 1,
      healthAuthority: options?.healthCache
        ? "MP04_HEALTH_SNAPSHOT_CACHE"
        : options?.healthRepo
          ? "MP04_HEALTH_REPOSITORY"
          : "TEST_HEALTH_AUTHORITY",
      healthLoadedAt: atTime.toISOString(),
      overridesAuthority: options?.portfolioRepo
        ? "MP03_PORTFOLIO_REPOSITORY_OVERRIDES"
        : "TEST_OVERRIDES_AUTHORITY",
      overridesCount: activeOverrides.length,
      safeModeAuthority: "TEST_SAFE_MODE_AUTHORITY",
      runtimeStateUpdatedAt: atTime.toISOString(),
    });
  } else {
    // Branch 2: CANONICAL TRANSACTIONALLY COHERENT DATA-PLANE RPC (Default operational path)
    let client: SupabaseClient;
    try {
      client = options?.client || createServiceClient();
    } catch (clientErr) {
      throw new Error(`CANONICAL_HYDRATION_FAILED: Failed to create database client: ${clientErr instanceof Error ? clientErr.message : String(clientErr)}`);
    }

    let rpcData: Record<string, unknown> | null = null;
    let rpcError: { message?: string } | null = null;
    try {
      const resp = await client.rpc("get_runtime_routing_snapshot_rpc", {
        p_environment: environment,
        p_as_of: atTime.toISOString(),
      });
      rpcData = (resp.data as Record<string, unknown>) ?? null;
      rpcError = resp.error;
    } catch (err) {
      throw new Error(`CANONICAL_HYDRATION_FAILED: RPC invocation error: ${err instanceof Error ? err.message : String(err)}`);
    }

    if (rpcError) {
      throw new Error(`CANONICAL_HYDRATION_FAILED: RPC failed with database error: ${rpcError.message}`);
    }

    if (!rpcData || typeof rpcData !== "object") {
      throw new Error(`CANONICAL_HYDRATION_FAILED: RPC returned empty or invalid response`);
    }

    // Check RPC status
    if (rpcData.status === "UNKNOWN_CANDIDATE_ERROR") {
      // Invariant: UNKNOWN_ACTIVE_CANDIDATE_SUBSTITUTES_CERTIFIED_GEMINI = False
      // Invariant: UNKNOWN_ACTIVE_CANDIDATE_FAILS_CLOSED = True
      throw new Error(`CANONICAL_HYDRATION_FAILED: UNKNOWN_CANDIDATE_ERROR: ${String(rpcData.reason)}`);
    }

    if (rpcData.status !== "SUCCESS") {
      throw new Error(`CANONICAL_HYDRATION_FAILED: RPC returned non-success status: ${String(rpcData.status)} - ${String(rpcData.reason)}`);
    }

    // Materialize portfolio
    const portfolioRaw = rpcData.portfolio as Record<string, unknown>;
    portfolio = Object.freeze({
      portfolioId: String(portfolioRaw.portfolioId),
      portfolioVersion: Number(portfolioRaw.portfolioVersion),
      manifestHash: String(portfolioRaw.manifestHash),
      status: portfolioRaw.status as AiModelPortfolio["status"],
      environment: portfolioRaw.environment as AiModelPortfolio["environment"],
      createdAt: String(portfolioRaw.createdAt),
      createdBy: String(portfolioRaw.createdBy),
      approvedAt: portfolioRaw.approvedAt ? String(portfolioRaw.approvedAt) : undefined,
      approvedBy: portfolioRaw.approvedBy ? String(portfolioRaw.approvedBy) : undefined,
      sourceEvaluationGroupId: (portfolioRaw.sourceEvaluationGroupId as string | null) ?? null,
      sourceRecommendationId: (portfolioRaw.sourceRecommendationId as string | null) ?? null,
      manifestSnapshot: (portfolioRaw.manifestSnapshot as Record<string, unknown> | null) ?? null,
    });

    // Materialize Primary Candidate Dynamically (Section 10)
    // Invariant: PRIMARY_CANDIDATE_IS_HARDCODED_CERTIFIED_CONSTANT = False
    // Invariant: PRIMARY_CANDIDATE_MATERIALIZED_FROM_CANONICAL_ID = True
    if (!rpcData.primary_candidate || typeof rpcData.primary_candidate !== "object") {
      throw new Error(`CANONICAL_HYDRATION_FAILED: RPC returned no valid primary candidate in portfolio`);
    }

    const rawPrimary = rpcData.primary_candidate as Record<string, unknown>;
    primaryCandidate = Object.freeze({
      candidateId: String(rawPrimary.candidateId),
      modelId: String(rawPrimary.modelId),
      providerId: String(rawPrimary.providerId),
      inferenceProvider: (rawPrimary.inferenceProvider as string | undefined) ?? null,
      providerRegion: (rawPrimary.providerRegion as string | undefined) ?? null,
      preferredTransport: (rawPrimary.preferredTransport as CandidateTargetRoute["preferredTransport"]) ?? "direct_provider",
      emergencyTransport: (rawPrimary.emergencyTransport as CandidateTargetRoute["emergencyTransport"]) ?? null,
      passesPrivacy: typeof rawPrimary.passesPrivacy === "boolean" ? rawPrimary.passesPrivacy : true,
      passesSafety: typeof rawPrimary.passesSafety === "boolean" ? rawPrimary.passesSafety : true,
      passesCapability: typeof rawPrimary.passesCapability === "boolean" ? rawPrimary.passesCapability : true,
    });

    // Materialize Fallback Candidates from Canonical Chain (Section 11)
    // Invariant: FALLBACK_CANDIDATES_HARDCODED = False
    // Invariant: FALLBACK_CANDIDATES_MATERIALIZED_FROM_CANONICAL_ASSIGNMENT = True
    const rawFallbacks = Array.isArray(rpcData.fallback_candidates)
      ? (rpcData.fallback_candidates as Array<Record<string, unknown>>)
      : [];
    fallbackCandidates = Object.freeze(
      rawFallbacks.map((fb) =>
        Object.freeze({
          candidateId: String(fb.candidateId),
          modelId: String(fb.modelId),
          providerId: String(fb.providerId),
          inferenceProvider: (fb.inferenceProvider as string | undefined) ?? null,
          providerRegion: (fb.providerRegion as string | undefined) ?? null,
          preferredTransport: (fb.preferredTransport as CandidateTargetRoute["preferredTransport"]) ?? "direct_provider",
          emergencyTransport: (fb.emergencyTransport as CandidateTargetRoute["emergencyTransport"]) ?? null,
          passesPrivacy: typeof fb.passesPrivacy === "boolean" ? fb.passesPrivacy : true,
          passesSafety: typeof fb.passesSafety === "boolean" ? fb.passesSafety : true,
          passesCapability: typeof fb.passesCapability === "boolean" ? fb.passesCapability : true,
        })
      )
    );

    // Materialize active overrides
    if (Array.isArray(rpcData.active_overrides)) {
      const rawOverrides = rpcData.active_overrides as Array<Record<string, unknown>>;
      activeOverrides = Object.freeze(
        rawOverrides.map((ov) =>
          Object.freeze({
            overrideId: String(ov.overrideId),
            environment: ov.environment as AiRoutingEmergencyOverride["environment"],
            scopeType: ov.scopeType as AiRoutingEmergencyOverride["scopeType"],
            scopeKey: String(ov.scopeKey),
            action: ov.action as AiRoutingEmergencyOverride["action"],
            forcedProviderId: (ov.forcedProviderId as string | undefined) ?? null,
            forcedModelId: (ov.forcedModelId as string | undefined) ?? null,
            forcedModelVersion: (ov.forcedModelVersion as string | undefined) ?? null,
            forcedTransportId: (ov.forcedTransportId as AiRoutingEmergencyOverride["forcedTransportId"]) ?? null,
            forcedInferenceProvider: (ov.forcedInferenceProvider as string | undefined) ?? null,
            reasonCode: ov.reasonCode as AiRoutingEmergencyOverride["reasonCode"],
            reasonDetail: (ov.reasonDetail as string | undefined) ?? null,
            activatedBy: (ov.activatedBy as string | undefined) ?? "system",
            activatedAt: (ov.activatedAt as string | undefined) ?? new Date().toISOString(),
            expiresAt: (ov.expiresAt as string | undefined) ?? new Date(Date.now() + 3600000).toISOString(),
            createdAt: (ov.createdAt as string | undefined) ?? new Date().toISOString(),
            releasedAt: (ov.releasedAt as string | undefined) ?? null,
            incidentId: (ov.incidentId as string | undefined) ?? null,
            status: ov.status as AiRoutingEmergencyOverride["status"],
          })
        )
      );
    }

    // Materialize health states
    if (rpcData.health_states && typeof rpcData.health_states === "object") {
      for (const [key, val] of Object.entries(rpcData.health_states)) {
        healthStatesMap.set(key, val as HealthState);
      }
    }

    const runtimeStateRaw = rpcData.runtime_state as Record<string, unknown> | undefined;
    safeModeEnabled = typeof runtimeStateRaw?.safeModeEnabled === "boolean" ? runtimeStateRaw.safeModeEnabled : false;

    const sourceVersionsRaw = rpcData.source_versions as Record<string, unknown> | undefined;
    sourceAuthorityVersions = Object.freeze({
      portfolioAuthority: (sourceVersionsRaw?.portfolioAuthority as string) || "MP03_PORTFOLIO_CANONICAL_RPC",
      portfolioId: (sourceVersionsRaw?.portfolioId as string) || portfolio.portfolioId,
      portfolioVersion: (sourceVersionsRaw?.portfolioVersion as number) || portfolio.portfolioVersion,
      portfolioEnvironment: (sourceVersionsRaw?.portfolioEnvironment as string) || portfolio.environment,
      assignmentId: (sourceVersionsRaw?.assignmentId as string | null) ?? null,
      assignmentVersion: (sourceVersionsRaw?.assignmentVersion as number | null) ?? null,
      healthAuthority: (sourceVersionsRaw?.healthAuthority as string) || "MP04_HEALTH_CANONICAL_RPC",
      healthLoadedAt: (sourceVersionsRaw?.healthLoadedAt as string) || atTime.toISOString(),
      overridesAuthority: (sourceVersionsRaw?.overridesAuthority as string) || "MP03_OVERRIDES_CANONICAL_RPC",
      overridesCount: (sourceVersionsRaw?.overridesCount as number) ?? activeOverrides.length,
      safeModeAuthority: (sourceVersionsRaw?.safeModeAuthority as string) || "MP03_PORTFOLIO_RUNTIME_STATE",
      runtimeStateUpdatedAt: (sourceVersionsRaw?.runtimeStateUpdatedAt as string | null) ?? null,
    });
  }

  // 5. Monotonic Generation Sequence
  const currentGen = runtimeRoutingSnapshotStore.getCurrentGeneration();
  const nextGen = options?.generation !== undefined ? options.generation : (currentGen + 1);

  // 6. Build Immutable Snapshot
  const snapshot: RuntimeRoutingSnapshot = Object.freeze({
    generation: nextGen,
    loadedAt: atTime.toISOString(),
    expiresAt: new Date(atTime.getTime() + runtimeRoutingSnapshotStore.getMaxStaleMs()).toISOString(),
    freshness: "FRESH" as const,
    portfolio,
    primaryCandidate,
    fallbackCandidates,
    targetHealthStates: Object.freeze(healthStatesMap),
    activeOverrides,
    safeModeEnabled,
    sourceAuthorityVersions,
  });

  // 7. Atomic Publication with Monotonic CAS
  const published = runtimeRoutingSnapshotStore.publishSnapshot(snapshot);
  if (!published && options?.generation !== undefined) {
    console.warn(`[RUNTIME_SNAPSHOT_STORE] Out-of-order snapshot generation ${nextGen} <= current ${currentGen} rejected.`);
  }

  return snapshot;
}

export interface GetOrRefreshRuntimeRoutingSnapshotOptions extends RefreshRuntimeRoutingSnapshotOptions {
  readonly timeoutMs?: number;
  readonly failureBackoffMs?: number;
  readonly forceRefresh?: boolean;
  readonly simulateSlowLoaderMs?: number;
}

/**
 * Data-plane entry point called by Product request ingress.
 *
 * Fast path:
 *   If process-local snapshot is FRESH, returns synchronously from memory.
 *   DB queries = 0.
 *
 * Cold / Stale path:
 *   If UNINITIALIZED or STALE, performs AT MOST ONE bounded canonical snapshot fetch.
 *   Concurrent requests in the same process share ONE single-flight Promise.
 *   Hard bounded timeout protects legacy Product from database latency or failure.
 *   On failure, backs off future Product requests and fails shadow closed safely.
 *
 * Invariants:
 * - FRESH_SHADOW_REQUEST_DB_QUERIES = 0
 * - COLD_OR_STALE_SHADOW_REQUEST_DB_QUERIES_MAX = 1
 * - RUNTIME_SNAPSHOT_COLD_REFRESH_SINGLE_FLIGHT = True
 * - DUPLICATE_CONCURRENT_REFRESH_DB_CALLS_ALLOWED = False
 * - RUNTIME_SNAPSHOT_LOAD_HAS_HARD_TIMEOUT = True
 * - RUNTIME_SNAPSHOT_LOAD_TIMEOUT_BREAKS_PRODUCT = False
 * - RUNTIME_SNAPSHOT_LOAD_TIMEOUT_CAN_HANG_PRODUCT_INDEFINITELY = False
 * - RUNTIME_SNAPSHOT_REFRESH_FAILURE_RETRY_OWNER = PRODUCT_TRAFFIC_BOUNDED_REFRESH
 * - RUNTIME_SNAPSHOT_REFRESH_FAILURE_RETRY_POLICY = BOUNDED_BACKOFF
 * - FAILED_REFRESH_CAN_LEAVE_ACTIVE_PROCESS_STALE_FOREVER = False
 */
export async function getOrRefreshRuntimeRoutingSnapshot(
  options?: GetOrRefreshRuntimeRoutingSnapshotOptions
): Promise<RuntimeRoutingSnapshot | null> {
  const now = options?.now || new Date();
  const force = options?.forceRefresh ?? false;

  // 1. Fresh cache check: synchronous hit, ZERO DB queries
  if (!force) {
    const current = runtimeRoutingSnapshotStore.getSnapshot(now);
    if (current && current.freshness === "FRESH") {
      return current;
    }
  }

  // 2. Bounded failure retry backoff check
  const backoffMs = options?.failureBackoffMs ?? configuredFailureBackoffMs;
  const timeSinceFailure = Date.now() - lastFailureTimestamp;
  if (!force && lastFailureTimestamp > 0 && timeSinceFailure < backoffMs) {
    // Process is in failure backoff: fail closed for shadow without calling DB
    return runtimeRoutingSnapshotStore.getSnapshot(now);
  }

  // 3. Single-flight deduplication: concurrent requests in same process share 1 in-flight fetch
  if (inFlightRefreshPromise) {
    try {
      return await inFlightRefreshPromise;
    } catch {
      return runtimeRoutingSnapshotStore.getSnapshot(now);
    }
  }

  const timeoutMs = options?.timeoutMs ?? configuredTimeoutMs;

  inFlightRefreshPromise = (async () => {
    try {
      if (options?.simulateSlowLoaderMs) {
        await new Promise((resolve) => setTimeout(resolve, options.simulateSlowLoaderMs));
      }

      const refreshTask = refreshRuntimeRoutingSnapshot(options);
      const snapshot = await Promise.race([
        refreshTask,
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error(`RUNTIME_SNAPSHOT_LOAD_TIMEOUT: Bounded snapshot load exceeded ${timeoutMs}ms`)),
            timeoutMs
          )
        ),
      ]);

      // Success resets failure backoff
      lastFailureTimestamp = 0;
      return snapshot;
    } catch (err) {
      lastFailureTimestamp = Date.now();
      throw err;
    } finally {
      inFlightRefreshPromise = null;
    }
  })();

  try {
    return await inFlightRefreshPromise;
  } catch {
    // SHADOW_INTERNAL_FAILURE_CHANGES_PRODUCT_EXECUTION = False
    // Failure in shadow hydration must not break caller
    return runtimeRoutingSnapshotStore.getSnapshot(now);
  }
}
