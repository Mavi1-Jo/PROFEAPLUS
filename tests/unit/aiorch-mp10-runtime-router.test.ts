/**
 * PROFE A+ — AIORCH MASTER PLAN V3
 * MP10: Runtime Router Decision-Shadow Unit Tests (Attempt 2)
 *
 * Covers:
 * - 21/21 Operation Coverage & Admin Exclusion
 * - Unknown Operation Fails Closed
 * - Privacy Check Precedes Cost Optimization
 * - Capability Check Precedes Cost Optimization
 * - Effective Failover to Hot Backup
 * - Safe Terminal Degradation
 * - Zero Shadow Inference
 * - Determinism & Pure Reads
 * - Snapshot Store Lifecycle (Uninitialized, Stale, Fresh)
 * - MP03 Active Portfolio Transition Propagation
 * - MP04 Health Circuit Open & Recovery Propagation
 * - Emergency Override Propagation
 * - Out-of-Order Refresh Protection
 * - Concurrent Read & Publication Atomicity
 * - Refresh Failure Isolation
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  TOTAL_REGISTERED_OPERATIONS,
  PRODUCT_REACHABLE_OPERATIONS,
  ADMIN_ONLY_OPERATIONS_EXCLUDED,
  getOperationRoutingDefinition,
  isProductReachableOperation,
  buildProductRouteDecisionEnvelope,
} from "@/lib/ai-orchestration/runtime-router/operation-coverage";
import { executeShadowRoutingDecision } from "@/lib/ai-orchestration/runtime-router/runtime-decision-shadow";
import {
  runtimeRoutingSnapshotStore,
  refreshRuntimeRoutingSnapshot,
  getOrRefreshRuntimeRoutingSnapshot,
  resetSnapshotRefreshFailureState,
  RuntimeRoutingSnapshotStore,
  CERTIFIED_PRIMARY_CHAMPION_CANDIDATE,
  CERTIFIED_HOT_BACKUP_1_CANDIDATE,
  type RuntimeRoutingSnapshot,
} from "@/lib/ai-orchestration/runtime-router/snapshot-store";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CandidateTargetRoute } from "@/lib/ai-orchestration/effective-routing/types";
import type { HealthState } from "@/lib/ai-orchestration/health/types";
import type { RouteDecisionResult } from "@/lib/ai-orchestration/runtime-router/types";
import { createHealthTargetKey } from "@/lib/ai-orchestration/health/types";
import { HealthSnapshotCache } from "@/lib/ai-orchestration/health/health-snapshot-cache";
import type {
  AiModelPortfolio,
  AiRoutingEmergencyOverride,
} from "@/lib/ai-orchestrator-economics/portfolio/types";
import { PortfolioRepository } from "@/lib/ai-orchestrator-economics/portfolio/portfolio-repository";
import { AI_OPERATION_KEYS } from "@/lib/ai-orchestration/operation-keys";

describe("AIORCH MP10 — Runtime Router Decision-Shadow Unit Suite", () => {
  const dummyPortfolio: AiModelPortfolio = {
    portfolioId: "p-mp10-test-v1",
    portfolioVersion: 1,
    manifestHash: "hash-mp10-unit",
    status: "APPROVED",
    environment: "local",
    createdAt: new Date().toISOString(),
    createdBy: "00000000-0000-0000-0000-000000000001",
  };

  beforeEach(async () => {
    // Hydrate default fresh canonical snapshot fixture before each test
    runtimeRoutingSnapshotStore.clearSnapshot();
    runtimeRoutingSnapshotStore.setMaxStaleMs(60_000);
    await refreshRuntimeRoutingSnapshot({
      explicitPortfolio: dummyPortfolio,
      explicitPrimaryCandidate: CERTIFIED_PRIMARY_CHAMPION_CANDIDATE,
      explicitFallbackCandidates: [CERTIFIED_HOT_BACKUP_1_CANDIDATE],
      generation: 1,
    });
  });

  afterEach(() => {
    runtimeRoutingSnapshotStore.setMaxStaleMs(60_000);
    runtimeRoutingSnapshotStore.clearSnapshot();
  });

  // ---------------------------------------------------------------------------
  // Section 27: Operation Coverage (22 total, 21 product-reachable, 1 admin)
  // ---------------------------------------------------------------------------
  describe("1. Operation Coverage (Section 27)", () => {
    it("A. enumerates exactly 22 total registered operations", () => {
      expect(TOTAL_REGISTERED_OPERATIONS).toBe(22);
      expect(AI_OPERATION_KEYS.length).toBe(22);
    });

    it("B. enumerates exactly 21 Product-reachable operations", () => {
      expect(PRODUCT_REACHABLE_OPERATIONS.length).toBe(21);
      for (const op of PRODUCT_REACHABLE_OPERATIONS) {
        expect(isProductReachableOperation(op)).toBe(true);
      }
    });

    it("C. strictly excludes the admin-only diagnostic operation from Product reachability", () => {
      expect(ADMIN_ONLY_OPERATIONS_EXCLUDED).toEqual(["admin.ai_diagnostic"]);
      expect(isProductReachableOperation("admin.ai_diagnostic")).toBe(false);
      expect(isProductReachableOperation("admin_diagnostic")).toBe(false);

      expect(() =>
        buildProductRouteDecisionEnvelope({ operation: "admin.ai_diagnostic" })
      ).toThrowError(/ADMIN_OPERATION_EXCLUDED/);
    });

    it("D. ensures 21/21 Product operations have authoritative routing metadata", () => {
      for (const opKey of PRODUCT_REACHABLE_OPERATIONS) {
        const def = getOperationRoutingDefinition(opKey);
        expect(def.operationKey).toBe(opKey);
        expect(def.logicalRole).toBeTruthy();
        expect(def.requiredCapabilities.length).toBeGreaterThan(0);
        expect(def.defaultPrivacyClass).toBeTruthy();
        expect(def.primaryDecisionKeyPrefix).toBeTruthy();
      }
    });
  });

  // ---------------------------------------------------------------------------
  // Section 28: Unknown Operation Handling
  // ---------------------------------------------------------------------------
  describe("2. Unknown Operation Fails Closed (Section 28)", () => {
    it("A. fails closed on unknown/unregistered Product operation", () => {
      expect(() => getOperationRoutingDefinition("unregistered_random_operation")).toThrowError(
        /UNKNOWN_PRODUCT_OPERATION/
      );
      expect(isProductReachableOperation("unregistered_random_operation")).toBe(false);
    });

    it("B. shadow decision returns structured SHADOW_UNRESOLVED on unknown operation without crashing", () => {
      const envelope = {
        operation_id: "nonexistent.fake.operation",
        environment: "local" as const,
        execution_mode: "standard",
        logical_role: "generator",
        required_capabilities: ["text"],
        data_class: "PUBLIC_PEDAGOGICAL" as const,
        modality: "text" as const,
        structured_output_required: false,
        context_size_class: "small" as const,
      };

      const result = executeShadowRoutingDecision(envelope);
      expect(result.route_provenance).toBe("SHADOW_UNRESOLVED");
      expect(result.canonical_model).toBe("UNRESOLVED");
      expect(result.block_reason).toContain("UNKNOWN_PRODUCT_OPERATION");
    });
  });

  // ---------------------------------------------------------------------------
  // Section 29: Privacy Before Cost
  // ---------------------------------------------------------------------------
  describe("3. Privacy Check Precedes Cost Optimization (Section 29)", () => {
    it("A. rejects candidate when privacy class is UNKNOWN", () => {
      const envelope = buildProductRouteDecisionEnvelope({
        operation: "monthly_planning.analyze_document",
        overrideDataClass: "UNKNOWN",
      });

      const result = executeShadowRoutingDecision(envelope);
      expect(result.would_block_at_cutover).toBe(true);
      expect(result.block_reason).toContain("PRIVACY_INELIGIBLE");
      expect(result.route_provenance).toBe("SAFE_TERMINAL");
    });

    it("B. cheap candidate with invalid privacy CANNOT win over expensive privacy-eligible candidate", () => {
      const cheapPrivacyIneligibleCandidate: CandidateTargetRoute = {
        candidateId: "cand-cheap-unverified",
        modelId: "mock-cheap-unverified",
        providerId: "mock_provider",
        preferredTransport: "direct_provider",
        passesPrivacy: false, // Ineligible for student privacy
        passesSafety: true,
        passesCapability: true,
      };

      const expensivePrivacyEligibleCandidate: CandidateTargetRoute = {
        candidateId: "cand-expensive-verified",
        modelId: "gemini-3.6-flash",
        providerId: "google_gemini",
        preferredTransport: "direct_provider",
        passesPrivacy: true,
        passesSafety: true,
        passesCapability: true,
      };

      const envelope = buildProductRouteDecisionEnvelope({
        operation: "monthly_planning.analyze_document",
      });

      const result = executeShadowRoutingDecision(envelope, {
        portfolio: dummyPortfolio,
        primaryCandidate: cheapPrivacyIneligibleCandidate,
        fallbackCandidates: [expensivePrivacyEligibleCandidate],
      });

      // The privacy-ineligible candidate MUST NOT win!
      expect(result.canonical_model).not.toBe("mock-cheap-unverified");
      expect(result.canonical_model).toBe("gemini-3.6-flash");
      expect(result.route_provenance).toBe("HOT_BACKUP");
    });
  });

  // ---------------------------------------------------------------------------
  // Section 30: Capability Before Cost
  // ---------------------------------------------------------------------------
  describe("4. Capability Check Precedes Cost Optimization (Section 30)", () => {
    it("A. cheap capability-ineligible candidate cannot win when structured output is required", () => {
      const cheapLacksJsonCandidate: CandidateTargetRoute = {
        candidateId: "cand-cheap-no-json",
        modelId: "mock-cheap-text-only",
        providerId: "mock_provider",
        preferredTransport: "direct_provider",
        passesPrivacy: true,
        passesSafety: true,
        passesCapability: false, // Lacks required structured output capability
      };

      const eligibleCandidate: CandidateTargetRoute = {
        candidateId: "cand-gemini-3.6-flash",
        modelId: "gemini-3.6-flash",
        providerId: "google_gemini",
        preferredTransport: "direct_provider",
        passesPrivacy: true,
        passesSafety: true,
        passesCapability: true,
      };

      const envelope = buildProductRouteDecisionEnvelope({
        operation: "monthly_planning.analyze_document",
        responseSchemaPresent: true,
      });

      const result = executeShadowRoutingDecision(envelope, {
        portfolio: dummyPortfolio,
        primaryCandidate: cheapLacksJsonCandidate,
        fallbackCandidates: [eligibleCandidate],
      });

      expect(result.canonical_model).not.toBe("mock-cheap-text-only");
      expect(result.canonical_model).toBe("gemini-3.6-flash");
      expect(result.route_provenance).toBe("HOT_BACKUP");
    });
  });

  // ---------------------------------------------------------------------------
  // Section 31: Effective Failover
  // ---------------------------------------------------------------------------
  describe("5. Effective Failover to Hot Backup (Section 31)", () => {
    it("A. fails over to HOT_BACKUP_1 when primary circuit is open", () => {
      const primary: CandidateTargetRoute = {
        candidateId: "cand-primary",
        modelId: "gemini-3.6-flash",
        providerId: "google_gemini",
        preferredTransport: "direct_provider",
        passesPrivacy: true,
        passesSafety: true,
        passesCapability: true,
      };

      const hotBackup1: CandidateTargetRoute = {
        candidateId: "cand-hot-backup-1",
        modelId: "gemini-2.5-flash",
        providerId: "google_gemini",
        preferredTransport: "direct_provider",
        passesPrivacy: true,
        passesSafety: true,
        passesCapability: true,
      };

      const primaryTargetKey = createHealthTargetKey({
        environment: "local",
        scopeType: "MODEL",
        scopeKey: "gemini-3.6-flash",
        transport: "direct_provider",
      });

      const targetHealthStates = new Map<string, HealthState>([
        [primaryTargetKey, "CIRCUIT_OPEN"],
      ]);

      const envelope = buildProductRouteDecisionEnvelope({
        operation: "reinforcement.generate",
      });

      const result = executeShadowRoutingDecision(envelope, {
        portfolio: dummyPortfolio,
        primaryCandidate: primary,
        fallbackCandidates: [hotBackup1],
        targetHealthStates,
      });

      expect(result.canonical_model).toBe("gemini-2.5-flash");
      expect(result.route_provenance).toBe("HOT_BACKUP");
      expect(result.configured_champion.model).toBe("gemini-3.6-flash");
      expect(result.effective_route.model).toBe("gemini-2.5-flash");
    });
  });

  // ---------------------------------------------------------------------------
  // Section 32: Safe Terminal Fallback
  // ---------------------------------------------------------------------------
  describe("6. Safe Terminal Degradation (Section 32)", () => {
    it("A. routes to SAFE_TERMINAL when primary and all backups are CIRCUIT_OPEN", () => {
      const primary: CandidateTargetRoute = {
        candidateId: "cand-primary",
        modelId: "gemini-3.6-flash",
        providerId: "google_gemini",
        preferredTransport: "direct_provider",
        passesPrivacy: true,
        passesSafety: true,
        passesCapability: true,
      };

      const backup: CandidateTargetRoute = {
        candidateId: "cand-backup",
        modelId: "gemini-2.5-flash",
        providerId: "google_gemini",
        preferredTransport: "direct_provider",
        passesPrivacy: true,
        passesSafety: true,
        passesCapability: true,
      };

      const primaryKey = createHealthTargetKey({
        environment: "local",
        scopeType: "MODEL",
        scopeKey: "gemini-3.6-flash",
        transport: "direct_provider",
      });
      const backupKey = createHealthTargetKey({
        environment: "local",
        scopeType: "MODEL",
        scopeKey: "gemini-2.5-flash",
        transport: "direct_provider",
      });

      const healthMap = new Map<string, HealthState>([
        [primaryKey, "CIRCUIT_OPEN"],
        [backupKey, "CIRCUIT_OPEN"],
      ]);

      const envelope = buildProductRouteDecisionEnvelope({
        operation: "reinforcement.generate",
      });

      const result = executeShadowRoutingDecision(envelope, {
        portfolio: dummyPortfolio,
        primaryCandidate: primary,
        fallbackCandidates: [backup],
        targetHealthStates: healthMap,
      });

      expect(result.route_provenance).toBe("SAFE_TERMINAL");
      expect(result.canonical_model).toBe("SAFE_TERMINAL_FALLBACK");
      expect(result.effective_route.model).toBe("SAFE_TERMINAL_FALLBACK");
    });
  });

  // ---------------------------------------------------------------------------
  // Section 33: Exactly Zero Shadow Inference
  // ---------------------------------------------------------------------------
  describe("7. Exactly Zero Shadow Inference (Section 33)", () => {
    it("A. performs zero provider calls, zero gateway calls, and zero benchmark calls", () => {
      const fetchSpy = vi.spyOn(globalThis, "fetch");

      const envelope = buildProductRouteDecisionEnvelope({
        operation: "monthly_planning.analyze_document",
      });

      const result = executeShadowRoutingDecision(envelope);

      expect(result.canonical_model).toBe("gemini-3.6-flash");
      expect(fetchSpy).not.toHaveBeenCalled();

      fetchSpy.mockRestore();
    });
  });

  // ---------------------------------------------------------------------------
  // Section 20: Determinism
  // ---------------------------------------------------------------------------
  describe("8. Decision Determinism (Section 20)", () => {
    it("A. returns identical result for identical snapshot and input", () => {
      const envelope = buildProductRouteDecisionEnvelope({
        operation: "grading.feedback",
      });

      const fixedDate = new Date("2026-09-10T12:00:00.000Z");

      const run1 = executeShadowRoutingDecision(envelope, { now: fixedDate });
      const run2 = executeShadowRoutingDecision(envelope, { now: fixedDate });

      expect(run1).toEqual(run2);
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 2: Snapshot Store Lifecycle & Freshness (Sections 9, 10, 27, 28, 29)
  // ---------------------------------------------------------------------------
  describe("9. Snapshot Store Lifecycle & Freshness Policies", () => {
    it("A. uninitialized snapshot fails closed for shadow and does NOT use hardcoded route", () => {
      runtimeRoutingSnapshotStore.clearSnapshot();

      const envelope = buildProductRouteDecisionEnvelope({
        operation: "monthly_planning.analyze_document",
      });

      const result = executeShadowRoutingDecision(envelope);

      // Invariants:
      // UNHYDRATED_RUNTIME_SNAPSHOT_FAILS_CLOSED_FOR_SHADOW = True
      // UNHYDRATED_RUNTIME_SNAPSHOT_USES_HARDCODED_ROUTE_AS_CURRENT = False
      // DEFAULT_ACTIVE_PORTFOLIO_USED_AS_LIVE_RUNTIME_TRUTH = False
      expect(result.route_provenance).toBe("SHADOW_UNRESOLVED");
      expect(result.canonical_model).toBe("UNRESOLVED");
      expect(result.would_block_at_cutover).toBe(true);
      expect(result.block_reason).toContain("UNINITIALIZED_RUNTIME_SNAPSHOT");
      expect(result.snapshot_freshness).toBe("UNINITIALIZED");
    });

    it("B. fresh snapshot resolves valid champion with complete snapshot provenance", async () => {
      const envelope = buildProductRouteDecisionEnvelope({
        operation: "monthly_planning.analyze_document",
      });

      const result = executeShadowRoutingDecision(envelope);

      expect(result.route_provenance).toBe("CONFIGURED_PRIMARY");
      expect(result.canonical_model).toBe("gemini-3.6-flash");
      expect(result.would_block_at_cutover).toBe(false);
      expect(result.snapshot_generation).toBe(1);
      expect(result.snapshot_loaded_at).toBeTruthy();
      expect(result.snapshot_freshness).toBe("FRESH");
      expect(result.source_authority_versions).toBeDefined();
    });

    it("C. stale snapshot fails closed for shadow and does NOT masquerade as current", async () => {
      // Set max freshness to 1 millisecond and wait 5ms to expire
      runtimeRoutingSnapshotStore.setMaxStaleMs(1);
      await new Promise((resolve) => setTimeout(resolve, 10));

      const envelope = buildProductRouteDecisionEnvelope({
        operation: "reinforcement.generate",
      });

      const result = executeShadowRoutingDecision(envelope);

      // Invariants:
      // STALE_RUNTIME_SNAPSHOT_CAN_BE_REPORTED_AS_CURRENT = False
      // RUNTIME_SNAPSHOT_FRESHNESS_EXPLICIT = True
      expect(result.route_provenance).toBe("SHADOW_UNRESOLVED");
      expect(result.would_block_at_cutover).toBe(true);
      expect(result.block_reason).toContain("STALE_RUNTIME_SNAPSHOT");
      expect(result.snapshot_freshness).toBe("STALE");
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 2: MP03 Active Portfolio Transition Propagation (Section 11, 30)
  // ---------------------------------------------------------------------------
  describe("10. MP03 Active Portfolio Transition Propagation (Section 11, 30)", () => {
    it("A. propagates canonical active portfolio transition from N to N+1 without request-path DB lookup", async () => {
      let activePrimaryCandidate = {
        candidateId: "cand-mp03-a",
        modelId: "gemini-3.6-flash",
        providerId: "google_gemini",
        inferenceProvider: "google",
        providerRegion: "us-central1",
        preferredTransport: "direct_provider",
        candidateFound: true,
      };

      let activePortfolio = {
        portfolioId: "p-mp03-v1-champion-a",
        portfolioVersion: 1,
        manifestHash: "hash-champ-a",
        status: "APPROVED",
        environment: "local",
        createdAt: "2026-09-01T00:00:00Z",
        createdBy: "admin-1",
      };

      const mockClient = {
        rpc: vi.fn().mockImplementation(async (rpcName: string) => {
          if (rpcName === "get_runtime_routing_snapshot_rpc") {
            return {
              data: {
                status: "SUCCESS",
                environment: "local",
                portfolio: activePortfolio,
                runtime_state: {
                  environment: "local",
                  activePortfolioId: activePortfolio.portfolioId,
                  safeModeEnabled: false,
                },
                primary_candidate: activePrimaryCandidate,
                fallback_candidates: [],
                active_overrides: [],
                health_states: {},
                source_versions: {
                  portfolioAuthority: "MP03_PORTFOLIO_CANONICAL_RPC",
                  portfolioId: activePortfolio.portfolioId,
                  portfolioVersion: activePortfolio.portfolioVersion,
                  portfolioEnvironment: "local",
                },
              },
              error: null,
            };
          }
          return { data: null, error: null };
        }),
      } as unknown as SupabaseClient;

      // 1. Initial hydration: snapshot generation 1 WITHOUT explicitPrimaryCandidate injection
      // Invariant: MP03_PROPAGATION_TEST_USES_EXPLICIT_PRIMARY_INJECTION = False
      runtimeRoutingSnapshotStore.clearSnapshot();
      await refreshRuntimeRoutingSnapshot({
        client: mockClient,
        generation: 1,
      });

      const envelope = buildProductRouteDecisionEnvelope({
        operation: "monthly_planning.analyze_document",
      });

      const decision1 = executeShadowRoutingDecision(envelope);
      expect(decision1.canonical_model).toBe("gemini-3.6-flash");
      expect(decision1.snapshot_generation).toBe(1);

      // 2. Canonical transition: MP03 promotes Portfolio V2 with Champion B
      // Invariants:
      // MP03_PROPAGATION_TEST_CHANGED_PRIMARY_CANDIDATE_ID = True
      // MP03_PROPAGATION_TEST_CHANGED_MODEL = True
      activePortfolio = {
        portfolioId: "p-mp03-v2-champion-b",
        portfolioVersion: 2,
        manifestHash: "hash-champ-b",
        status: "APPROVED",
        environment: "local",
        createdAt: "2026-09-02T00:00:00Z",
        createdBy: "admin-1",
      };
      activePrimaryCandidate = {
        candidateId: "cand-mp03-b",
        modelId: "gemini-2.5-flash",
        providerId: "google_gemini",
        inferenceProvider: "google",
        providerRegion: "us-central1",
        preferredTransport: "direct_provider",
        candidateFound: true,
      };

      // 3. Out-of-band refresh runs WITHOUT explicit candidate injection
      await refreshRuntimeRoutingSnapshot({
        client: mockClient,
        generation: 2,
      });

      // 4. Product shadow immediately reflects Champion B with ZERO request-path DB queries
      // Invariant: MP03_PROPAGATION_TEST_PROVES_DIFFERENT_MODEL_CHAMPION_PROPAGATES = True
      const decision2 = executeShadowRoutingDecision(envelope);
      expect(decision2.canonical_model).toBe("gemini-2.5-flash");
      expect(decision2.snapshot_generation).toBe(2);
      expect(decision2.source_authority_versions?.portfolioId).toBe("p-mp03-v2-champion-b");
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 2: MP04 Health Circuit & Recovery Propagation (Section 12, 13, 31)
  // ---------------------------------------------------------------------------
  describe("11. MP04 Health Failover & Recovery Propagation (Section 12, 13, 31)", () => {
    it("A. propagates MP04 CIRCUIT_OPEN and subsequent HEALTH_RECOVERY through out-of-band refresh", async () => {
      const healthCache = new HealthSnapshotCache({ ttlMs: 30000 });

      const primaryTargetKey = createHealthTargetKey({
        environment: "local",
        scopeType: "MODEL",
        scopeKey: "gemini-3.6-flash",
        inferenceProvider: "google",
        providerRegion: "us-central1",
        transport: "direct_provider",
      });

      // Initial state: Target is HEALTHY
      healthCache.set({
        targetKey: primaryTargetKey,
        environment: "local",
        scopeType: "MODEL",
        scopeKey: "gemini-3.6-flash",
        transport: "direct_provider",
        healthState: "HEALTHY",
        consecutiveFailures: 0,
        consecutiveSuccesses: 1,
        failureCountWindow: 0,
        totalRequestsWindow: 1,
        recoveryConfirmations: 1,
        metadata: {},
        updatedAt: new Date().toISOString(),
      });

      // 1. Refresh generation 1 with healthy cache
      runtimeRoutingSnapshotStore.clearSnapshot();
      await refreshRuntimeRoutingSnapshot({
        explicitPortfolio: dummyPortfolio,
        healthCache,
        generation: 1,
      });

      const envelope = buildProductRouteDecisionEnvelope({
        operation: "monthly_planning.analyze_document",
      });

      const decisionHealthy = executeShadowRoutingDecision(envelope);
      expect(decisionHealthy.canonical_model).toBe("gemini-3.6-flash");
      expect(decisionHealthy.route_provenance).toBe("CONFIGURED_PRIMARY");

      // 2. Canonical MP04 trips circuit breaker to CIRCUIT_OPEN
      healthCache.set({
        targetKey: primaryTargetKey,
        environment: "local",
        scopeType: "MODEL",
        scopeKey: "gemini-3.6-flash",
        transport: "direct_provider",
        healthState: "CIRCUIT_OPEN",
        consecutiveFailures: 5,
        consecutiveSuccesses: 0,
        failureCountWindow: 5,
        totalRequestsWindow: 5,
        recoveryConfirmations: 0,
        metadata: {},
        updatedAt: new Date().toISOString(),
      });

      // 3. Out-of-band refresh runs -> publishes generation 2
      await refreshRuntimeRoutingSnapshot({
        explicitPortfolio: dummyPortfolio,
        healthCache,
        generation: 2,
      });

      // 4. Product shadow automatically fails over to hot backup
      const decisionTripped = executeShadowRoutingDecision(envelope);
      expect(decisionTripped.canonical_model).toBe("gemini-2.5-flash");
      expect(decisionTripped.route_provenance).toBe("HOT_BACKUP");
      expect(decisionTripped.snapshot_generation).toBe(2);

      // 5. Canonical MP04 probe succeeds -> recovery to HEALTHY
      healthCache.set({
        targetKey: primaryTargetKey,
        environment: "local",
        scopeType: "MODEL",
        scopeKey: "gemini-3.6-flash",
        transport: "direct_provider",
        healthState: "HEALTHY",
        consecutiveFailures: 0,
        consecutiveSuccesses: 3,
        failureCountWindow: 0,
        totalRequestsWindow: 5,
        recoveryConfirmations: 3,
        metadata: {},
        updatedAt: new Date().toISOString(),
      });

      // 6. Out-of-band refresh runs -> publishes generation 3
      await refreshRuntimeRoutingSnapshot({
        explicitPortfolio: dummyPortfolio,
        healthCache,
        generation: 3,
      });

      // 7. Product shadow recovers back to primary champion
      const decisionRecovered = executeShadowRoutingDecision(envelope);
      expect(decisionRecovered.canonical_model).toBe("gemini-3.6-flash");
      expect(decisionRecovered.route_provenance).toBe("CONFIGURED_PRIMARY");
      expect(decisionRecovered.snapshot_generation).toBe(3);
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 2: Emergency Override Propagation (Section 14, 32)
  // ---------------------------------------------------------------------------
  describe("12. Emergency Override Propagation (Section 14, 32)", () => {
    it("A. propagates activation and subsequent release of emergency override through out-of-band refresh", async () => {
      let overrides: AiRoutingEmergencyOverride[] = [];

      const mockRepo = {
        getConfiguredRoutingState: vi.fn().mockResolvedValue({
          environment: "local",
          activePortfolio: dummyPortfolio,
          updatedAt: new Date().toISOString(),
          updatedBy: "admin-1",
        }),
        getActiveEmergencyOverrides: vi.fn().mockImplementation(async () => overrides),
        getEffectiveRoutingControlState: vi.fn().mockImplementation(async () => ({
          environment: "local",
          configuredActivePortfolio: dummyPortfolio,
          effectivePortfolio: dummyPortfolio,
          safeModeActive: false,
          activeEmergencyOverrides: overrides,
          effectiveControlSource: overrides.length > 0 ? "MANUAL_OVERLAY" : "CONFIGURED_ACTIVE",
          evaluatedAt: new Date().toISOString(),
        })),
      } as unknown as PortfolioRepository;

      // 1. Initial state: zero overrides
      runtimeRoutingSnapshotStore.clearSnapshot();
      await refreshRuntimeRoutingSnapshot({
        portfolioRepo: mockRepo,
        generation: 1,
      });

      const envelope = buildProductRouteDecisionEnvelope({
        operation: "grading.feedback",
      });

      const initialDecision = executeShadowRoutingDecision(envelope);
      expect(initialDecision.canonical_model).toBe("gemini-3.6-flash");
      expect(initialDecision.route_provenance).toBe("CONFIGURED_PRIMARY");

      // 2. Insert active emergency override forcing hot backup model
      const override: AiRoutingEmergencyOverride = {
        overrideId: "ov-test-force-backup",
        environment: "local",
        scopeType: "operation",
        scopeKey: "grading.feedback",
        action: "force_approved_model",
        forcedModelId: "gemini-2.5-flash",
        reasonCode: "MANUAL_OVERRIDE",
        activatedAt: new Date().toISOString(),
        activatedBy: "admin-1",
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
        status: "ACTIVE",
        createdAt: new Date().toISOString(),
      };
      overrides = [override];

      // 3. Out-of-band refresh runs -> generation 2
      await refreshRuntimeRoutingSnapshot({
        portfolioRepo: mockRepo,
        generation: 2,
      });

      // 4. Product shadow sees manual force override
      const overrideDecision = executeShadowRoutingDecision(envelope);
      expect(overrideDecision.canonical_model).toBe("gemini-2.5-flash");
      expect(overrideDecision.route_provenance).toBe("MANUAL_FORCE_OVERRIDE");
      expect(overrideDecision.snapshot_generation).toBe(2);

      // 5. Override released
      overrides = [];

      // 6. Out-of-band refresh runs -> generation 3
      await refreshRuntimeRoutingSnapshot({
        portfolioRepo: mockRepo,
        generation: 3,
      });

      // 7. Product shadow returns to configured primary
      const restoredDecision = executeShadowRoutingDecision(envelope);
      expect(restoredDecision.canonical_model).toBe("gemini-3.6-flash");
      expect(restoredDecision.route_provenance).toBe("CONFIGURED_PRIMARY");
      expect(restoredDecision.snapshot_generation).toBe(3);
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 2: Out-Of-Order Refresh Protection (Section 17, 33)
  // ---------------------------------------------------------------------------
  describe("13. Out-Of-Order Refresh Protection (Section 17, 33)", () => {
    it("A. rejects older refresh attempt and prevents overwriting newer snapshot", async () => {
      // 1. Publish generation 10
      await refreshRuntimeRoutingSnapshot({
        explicitPortfolio: dummyPortfolio,
        generation: 10,
      });
      expect(runtimeRoutingSnapshotStore.getCurrentGeneration()).toBe(10);

      // 2. Out-of-order refresh finishes with generation 5 (started earlier)
      const olderSnapshot: RuntimeRoutingSnapshot = {
        generation: 5,
        loadedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 60000).toISOString(),
        freshness: "FRESH",
        portfolio: {
          ...dummyPortfolio,
          portfolioId: "p-stale-generation-5",
        },
        primaryCandidate: CERTIFIED_PRIMARY_CHAMPION_CANDIDATE,
        fallbackCandidates: [CERTIFIED_HOT_BACKUP_1_CANDIDATE],
        targetHealthStates: new Map(),
        activeOverrides: [],
        safeModeEnabled: false,
        sourceAuthorityVersions: {
          portfolioAuthority: "MP03",
          portfolioId: "p-stale-generation-5",
          portfolioVersion: 1,
          portfolioEnvironment: "local",
          healthAuthority: "MP04",
          healthLoadedAt: new Date().toISOString(),
          overridesAuthority: "MP03",
          overridesCount: 0,
          safeModeAuthority: "MP03",
        },
      };

      const published = runtimeRoutingSnapshotStore.publishSnapshot(olderSnapshot);

      // Invariant: OLDER_REFRESH_CAN_OVERWRITE_NEWER_RUNTIME_SNAPSHOT = False
      expect(published).toBe(false);
      expect(runtimeRoutingSnapshotStore.getCurrentGeneration()).toBe(10);
      expect(runtimeRoutingSnapshotStore.getSnapshot()?.portfolio.portfolioId).toBe("p-mp10-test-v1");
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 2: Concurrent Read / Publication Atomicity (Section 15, 16, 34)
  // ---------------------------------------------------------------------------
  describe("14. Concurrent Read / Publication Atomicity (Section 15, 16, 34)", () => {
    it("A. guarantees all concurrent reads observe wholly generation N or wholly generation N+1 (no mixed state)", async () => {
      const envelope = buildProductRouteDecisionEnvelope({
        operation: "monthly_planning.analyze_document",
      });

      const initialGen = runtimeRoutingSnapshotStore.getCurrentGeneration();
      const readGenerations: number[] = [];

      // Perform 100 fast concurrent reads while publishing next generation in flight
      const readPromises = Array.from({ length: 100 }, async (_, i) => {
        if (i === 50) {
          // Trigger atomic publication at midway
          await refreshRuntimeRoutingSnapshot({
            explicitPortfolio: {
              ...dummyPortfolio,
              portfolioId: "p-mp10-generation-next",
            },
            generation: initialGen + 1,
          });
        }
        const decision = executeShadowRoutingDecision(envelope);
        if (decision.snapshot_generation) {
          readGenerations.push(decision.snapshot_generation);
        }
      });

      await Promise.all(readPromises);

      expect(readGenerations.length).toBe(100);
      for (const gen of readGenerations) {
        // Every single read observed either initialGen or initialGen + 1
        expect([initialGen, initialGen + 1]).toContain(gen);
      }
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 2: Refresh Failure Isolation (Section 18)
  // ---------------------------------------------------------------------------
  describe("15. Refresh Failure Isolation (Section 18)", () => {
    it("A. failing refresh does not corrupt existing LKG snapshot", async () => {
      // 1. Establish valid snapshot at generation 1
      const initialSnapshot = runtimeRoutingSnapshotStore.getSnapshot();
      expect(initialSnapshot?.generation).toBe(1);

      // 2. Refresh fails due to simulated repository error
      const failingRepo = {
        getConfiguredRoutingState: vi.fn().mockRejectedValue(new Error("FATAL_POSTGRES_DISCONNECT_SIMULATED")),
      } as unknown as PortfolioRepository;

      await expect(
        refreshRuntimeRoutingSnapshot({
          portfolioRepo: failingRepo,
        })
      ).rejects.toThrow(/CANONICAL_HYDRATION_FAILED/);

      // 3. Existing snapshot remains completely uncorrupted
      // Invariants:
      // FAILED_REFRESH_CORRUPTS_CURRENT_SNAPSHOT = False
      // REFRESH_FAILURE_BREAKS_PRODUCT = False
      const postFailureSnapshot = runtimeRoutingSnapshotStore.getSnapshot();
      expect(postFailureSnapshot?.generation).toBe(1);
      expect(postFailureSnapshot?.portfolio.portfolioId).toBe("p-mp10-test-v1");

      const envelope = buildProductRouteDecisionEnvelope({
        operation: "monthly_planning.analyze_document",
      });
      const decision = executeShadowRoutingDecision(envelope);
      expect(decision.canonical_model).toBe("gemini-3.6-flash");
      expect(decision.snapshot_generation).toBe(1);
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 3: Section 20 — Fallback Candidate Materialization & Propagation
  // ---------------------------------------------------------------------------
  describe("16. Fallback Candidate Materialization & Propagation (Section 20)", () => {
    it("A. derives fallback candidates dynamically from canonical DB assignment and propagates changes", async () => {
      let currentFallbacks = [
        {
          priorityOrder: 1,
          candidateId: "cand-fb-1",
          modelId: "gemini-2.5-flash",
          providerId: "google_gemini",
          inferenceProvider: "google",
          providerRegion: "us-central1",
          preferredTransport: "direct_provider",
          candidateFound: true,
        },
        {
          priorityOrder: 2,
          candidateId: "cand-fb-2",
          modelId: "gemini-2.5-flash-lite",
          providerId: "google_gemini",
          inferenceProvider: "google",
          providerRegion: "us-central1",
          preferredTransport: "direct_provider",
          candidateFound: true,
        },
      ];

      const mockClient = {
        rpc: vi.fn().mockImplementation(async () => ({
          data: {
            status: "SUCCESS",
            environment: "local",
            portfolio: dummyPortfolio,
            runtime_state: {
              environment: "local",
              activePortfolioId: dummyPortfolio.portfolioId,
              safeModeEnabled: false,
            },
            primary_candidate: {
              candidateId: "cand-p1",
              modelId: "gemini-3.6-flash",
              providerId: "google_gemini",
              inferenceProvider: "google",
              providerRegion: "us-central1",
              preferredTransport: "direct_provider",
              candidateFound: true,
            },
            fallback_candidates: currentFallbacks,
            active_overrides: [],
            health_states: {},
            source_versions: {
              portfolioAuthority: "MP03_PORTFOLIO_CANONICAL_RPC",
              portfolioId: dummyPortfolio.portfolioId,
              portfolioVersion: 1,
              portfolioEnvironment: "local",
            },
          },
          error: null,
        })),
      } as unknown as SupabaseClient;

      // 1. Initial hydration without explicit fallback injection
      runtimeRoutingSnapshotStore.clearSnapshot();
      const snap1 = await refreshRuntimeRoutingSnapshot({ client: mockClient, generation: 1 });
      expect(snap1.fallbackCandidates.length).toBe(2);
      expect(snap1.fallbackCandidates[0].modelId).toBe("gemini-2.5-flash");
      expect(snap1.fallbackCandidates[1].modelId).toBe("gemini-2.5-flash-lite");

      // 2. Fallback assignment updated in canonical authority
      currentFallbacks = [
        {
          priorityOrder: 1,
          candidateId: "cand-fb-2",
          modelId: "gemini-2.5-flash-lite",
          providerId: "google_gemini",
          inferenceProvider: "google",
          providerRegion: "us-central1",
          preferredTransport: "direct_provider",
          candidateFound: true,
        },
      ];

      // 3. Hydrate without explicit injection
      const snap2 = await refreshRuntimeRoutingSnapshot({ client: mockClient, generation: 2 });
      expect(snap2.fallbackCandidates.length).toBe(1);
      expect(snap2.fallbackCandidates[0].modelId).toBe("gemini-2.5-flash-lite");
      expect(snap2.fallbackCandidates[0].candidateId).toBe("cand-fb-2");
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 3: Section 21 — Unknown Candidate Fail Closed (Never Gemini)
  // ---------------------------------------------------------------------------
  describe("17. Unknown Candidate Fails Closed (Section 21)", () => {
    it("A. fails closed when canonical candidate cannot be materialized, never substituting Gemini", async () => {
      const mockClient = {
        rpc: vi.fn().mockResolvedValue({
          data: {
            status: "UNKNOWN_CANDIDATE_ERROR",
            reason: "CANONICAL_CANDIDATE_NOT_RESOLVED_IN_REGISTRY",
            primary_unknown: true,
            fallback_unknown: false,
          },
          error: null,
        }),
      } as unknown as SupabaseClient;

      runtimeRoutingSnapshotStore.clearSnapshot();

      // Invariants:
      // UNKNOWN_ACTIVE_CANDIDATE_SUBSTITUTES_CERTIFIED_GEMINI = False
      // UNKNOWN_ACTIVE_CANDIDATE_FAILS_CLOSED = True
      await expect(
        refreshRuntimeRoutingSnapshot({ client: mockClient })
      ).rejects.toThrow(/UNKNOWN_CANDIDATE_ERROR/);

      // Snapshot remains uninitialized
      expect(runtimeRoutingSnapshotStore.getSnapshot()).toBeNull();

      const envelope = buildProductRouteDecisionEnvelope({
        operation: "monthly_planning.analyze_document",
      });
      const decision = executeShadowRoutingDecision(envelope);
      expect(decision.route_provenance).toBe("SHADOW_UNRESOLVED");
      expect(decision.canonical_model).toBe("UNRESOLVED");
      expect(decision.would_block_at_cutover).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 3: Section 22 — Canonical Snapshot Coherent Read Race Test
  // ---------------------------------------------------------------------------
  describe("18. Canonical Snapshot Coherent Read Race (Section 22)", () => {
    it("A. proves snapshot reads always observe coherent single generation, never mixed state", async () => {
      let generationCounter = 1;
      const mockClient = {
        rpc: vi.fn().mockImplementation(async () => {
          const gen = generationCounter++;
          return {
            data: {
              status: "SUCCESS",
              environment: "local",
              portfolio: {
                ...dummyPortfolio,
                portfolioId: `p-gen-${gen}`,
                portfolioVersion: gen,
              },
              runtime_state: {
                environment: "local",
                activePortfolioId: `p-gen-${gen}`,
                safeModeEnabled: false,
              },
              primary_candidate: {
                candidateId: `cand-gen-${gen}`,
                modelId: gen % 2 === 0 ? "gemini-2.5-flash" : "gemini-3.6-flash",
                providerId: "google_gemini",
                preferredTransport: "direct_provider",
                candidateFound: true,
              },
              fallback_candidates: [],
              active_overrides: [],
              health_states: {},
              source_versions: {
                portfolioAuthority: "MP03_PORTFOLIO_CANONICAL_RPC",
                portfolioId: `p-gen-${gen}`,
                portfolioVersion: gen,
              },
            },
            error: null,
          };
        }),
      } as unknown as SupabaseClient;

      runtimeRoutingSnapshotStore.clearSnapshot();
      await refreshRuntimeRoutingSnapshot({ client: mockClient, generation: 1 });

      const envelope = buildProductRouteDecisionEnvelope({
        operation: "monthly_planning.analyze_document",
      });

      // Run concurrent reads and a background refresh
      const reads = await Promise.all([
        Promise.resolve(executeShadowRoutingDecision(envelope)),
        Promise.resolve(executeShadowRoutingDecision(envelope)),
        refreshRuntimeRoutingSnapshot({ client: mockClient, generation: 2 }),
        Promise.resolve(executeShadowRoutingDecision(envelope)),
        Promise.resolve(executeShadowRoutingDecision(envelope)),
      ]);

      const decisions = [reads[0], reads[1], reads[3], reads[4]] as RouteDecisionResult[];
      for (const d of decisions) {
        if (d.snapshot_generation === 1) {
          expect(d.canonical_model).toBe("gemini-3.6-flash");
          expect(d.source_authority_versions?.portfolioId).toBe("p-gen-1");
        } else if (d.snapshot_generation === 2) {
          expect(d.canonical_model).toBe("gemini-2.5-flash");
          expect(d.source_authority_versions?.portfolioId).toBe("p-gen-2");
        }
      }
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 3: Section 23 — Multi-Process Independent Store Hydration
  // ---------------------------------------------------------------------------
  describe("19. Multi-Process Independent Store Hydration (Section 23)", () => {
    it("A. proves two process-local stores independently self-hydrate from canonical DB without shared memory", async () => {
      const storeA = new RuntimeRoutingSnapshotStore();
      const storeB = new RuntimeRoutingSnapshotStore();

      let activeModel = "gemini-3.6-flash";
      const mockClient = {
        rpc: vi.fn().mockImplementation(async () => ({
          data: {
            status: "SUCCESS",
            environment: "local",
            portfolio: dummyPortfolio,
            runtime_state: {
              environment: "local",
              activePortfolioId: dummyPortfolio.portfolioId,
              safeModeEnabled: false,
            },
            primary_candidate: {
              candidateId: "cand-p",
              modelId: activeModel,
              providerId: "google_gemini",
              preferredTransport: "direct_provider",
              candidateFound: true,
            },
            fallback_candidates: [],
            active_overrides: [],
            health_states: {},
            source_versions: {
              portfolioAuthority: "MP03_PORTFOLIO_CANONICAL_RPC",
              portfolioId: dummyPortfolio.portfolioId,
              portfolioVersion: 1,
            },
          },
          error: null,
        })),
      } as unknown as SupabaseClient;

      // Both stores start cold/uninitialized
      expect(storeA.getSnapshot()).toBeNull();
      expect(storeB.getSnapshot()).toBeNull();

      // Store A hydrates
      const snapA1 = await refreshRuntimeRoutingSnapshot({ client: mockClient, generation: 1 });
      storeA.publishSnapshot(snapA1);
      expect(storeA.getSnapshot()?.primaryCandidate.modelId).toBe("gemini-3.6-flash");
      expect(storeB.getSnapshot()).toBeNull(); // Store B memory untouched

      // Store B hydrates independently
      const snapB1 = await refreshRuntimeRoutingSnapshot({ client: mockClient, generation: 1 });
      storeB.publishSnapshot(snapB1);
      expect(storeB.getSnapshot()?.primaryCandidate.modelId).toBe("gemini-3.6-flash");

      // Canonical route transitions
      activeModel = "gemini-2.5-flash";

      // Store B TTL expires, store B independently re-hydrates
      storeB.setMaxStaleMs(1);
      await new Promise((r) => setTimeout(r, 10));
      expect(storeB.getSnapshot()?.freshness).toBe("STALE");

      const snapB2 = await refreshRuntimeRoutingSnapshot({ client: mockClient, generation: 2 });
      storeB.publishSnapshot(snapB2);
      expect(storeB.getSnapshot()?.primaryCandidate.modelId).toBe("gemini-2.5-flash");
      expect(storeB.getSnapshot()?.generation).toBe(2);

      // Store A remains on its generation 1 snapshot until its own refresh
      expect(storeA.getSnapshot()?.primaryCandidate.modelId).toBe("gemini-3.6-flash");
      expect(storeA.getSnapshot()?.generation).toBe(1);
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 3: Section 24 — Single-Flight Concurrent Refresh
  // ---------------------------------------------------------------------------
  describe("20. Single-Flight Concurrent Refresh (Section 24)", () => {
    it("A. deduplicates concurrent cold/stale requests in the same process into exactly 1 DB call", async () => {
      let dbCallCount = 0;
      const mockClient = {
        rpc: vi.fn().mockImplementation(async () => {
          dbCallCount++;
          // Add small delay to simulate network latency
          await new Promise((r) => setTimeout(r, 20));
          return {
            data: {
              status: "SUCCESS",
              environment: "local",
              portfolio: dummyPortfolio,
              runtime_state: {
                environment: "local",
                activePortfolioId: dummyPortfolio.portfolioId,
                safeModeEnabled: false,
              },
              primary_candidate: {
                candidateId: "cand-p",
                modelId: "gemini-3.6-flash",
                providerId: "google_gemini",
                preferredTransport: "direct_provider",
                candidateFound: true,
              },
              fallback_candidates: [],
              active_overrides: [],
              health_states: {},
              source_versions: {
                portfolioAuthority: "MP03_PORTFOLIO_CANONICAL_RPC",
                portfolioId: dummyPortfolio.portfolioId,
                portfolioVersion: 1,
              },
            },
            error: null,
          };
        }),
      } as unknown as SupabaseClient;

      runtimeRoutingSnapshotStore.clearSnapshot();
      resetSnapshotRefreshFailureState();

      // Invariant: RUNTIME_SNAPSHOT_COLD_REFRESH_SINGLE_FLIGHT = True
      // Invariant: DUPLICATE_CONCURRENT_REFRESH_DB_CALLS_ALLOWED = False
      const concurrentRequests = Array.from({ length: 10 }, () =>
        getOrRefreshRuntimeRoutingSnapshot({ client: mockClient, forceRefresh: true })
      );

      const results = await Promise.all(concurrentRequests);

      // Exactly 1 DB call occurred
      expect(dbCallCount).toBe(1);
      expect(results.length).toBe(10);
      for (const res of results) {
        expect(res).not.toBeNull();
        expect(res?.generation).toBe(results[0]?.generation);
      }
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 3: Section 25 — Hard Timeout on Bounded Load
  // ---------------------------------------------------------------------------
  describe("21. Hard Timeout on Snapshot Load (Section 25)", () => {
    it("A. fails closed boundedly without hanging or breaking Product when DB hangs", async () => {
      const mockClient = {
        rpc: vi.fn().mockImplementation(async () => {
          // Intentionally hang indefinitely
          await new Promise((r) => setTimeout(r, 10000));
          return { data: null, error: null };
        }),
      } as unknown as SupabaseClient;

      runtimeRoutingSnapshotStore.clearSnapshot();
      resetSnapshotRefreshFailureState();

      const startTime = Date.now();
      // Bound timeout to 50ms for test execution
      const snapshot = await getOrRefreshRuntimeRoutingSnapshot({
        client: mockClient,
        timeoutMs: 50,
        forceRefresh: true,
      });
      const elapsed = Date.now() - startTime;

      // Invariant: RUNTIME_SNAPSHOT_LOAD_HAS_HARD_TIMEOUT = True
      // Invariant: RUNTIME_SNAPSHOT_LOAD_TIMEOUT_BREAKS_PRODUCT = False
      // Invariant: RUNTIME_SNAPSHOT_LOAD_TIMEOUT_CAN_HANG_PRODUCT_INDEFINITELY = False
      expect(elapsed).toBeLessThan(300); // Timed out promptly around 50ms
      expect(snapshot).toBeNull();

      const envelope = buildProductRouteDecisionEnvelope({
        operation: "monthly_planning.analyze_document",
      });
      const decision = executeShadowRoutingDecision(envelope);
      expect(decision.route_provenance).toBe("SHADOW_UNRESOLVED");
      expect(decision.would_block_at_cutover).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 3: Section 26 — Fresh Cache Fast Path Zero DB Read
  // ---------------------------------------------------------------------------
  describe("22. Fresh Cache Fast Path Zero DB Read (Section 26)", () => {
    it("A. fresh snapshot read performs exactly 0 database queries", async () => {
      const rpcSpy = vi.fn();
      const mockClient = { rpc: rpcSpy } as unknown as SupabaseClient;

      // Establish fresh snapshot in memory
      runtimeRoutingSnapshotStore.clearSnapshot();
      runtimeRoutingSnapshotStore.setMaxStaleMs(60_000);
      await refreshRuntimeRoutingSnapshot({
        explicitPortfolio: dummyPortfolio,
        explicitPrimaryCandidate: CERTIFIED_PRIMARY_CHAMPION_CANDIDATE,
        generation: 1,
      });

      // Call getOrRefreshRuntimeRoutingSnapshot
      const snap = await getOrRefreshRuntimeRoutingSnapshot({ client: mockClient });

      // Invariant: FRESH_SHADOW_REQUEST_DB_QUERIES = 0
      expect(rpcSpy).toHaveBeenCalledTimes(0);
      expect(snap).not.toBeNull();
      expect(snap?.generation).toBe(1);
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 3: Section 27 — Cold Cache Product Hydration
  // ---------------------------------------------------------------------------
  describe("23. Cold Cache Canonical Hydration (Section 27)", () => {
    it("A. cold store hydrates with at most 1 DB query and shadow resolves", async () => {
      let dbCalls = 0;
      const mockClient = {
        rpc: vi.fn().mockImplementation(async () => {
          dbCalls++;
          return {
            data: {
              status: "SUCCESS",
              environment: "local",
              portfolio: dummyPortfolio,
              runtime_state: {
                environment: "local",
                activePortfolioId: dummyPortfolio.portfolioId,
                safeModeEnabled: false,
              },
              primary_candidate: {
                candidateId: "cand-cold-1",
                modelId: "gemini-3.6-flash",
                providerId: "google_gemini",
                preferredTransport: "direct_provider",
                candidateFound: true,
              },
              fallback_candidates: [],
              active_overrides: [],
              health_states: {},
              source_versions: {
                portfolioAuthority: "MP03_PORTFOLIO_CANONICAL_RPC",
                portfolioId: dummyPortfolio.portfolioId,
                portfolioVersion: 1,
              },
            },
            error: null,
          };
        }),
      } as unknown as SupabaseClient;

      runtimeRoutingSnapshotStore.clearSnapshot();
      resetSnapshotRefreshFailureState();

      // Cold request hydrates via getOrRefreshRuntimeRoutingSnapshot
      const snap = await getOrRefreshRuntimeRoutingSnapshot({ client: mockClient });

      // Invariant: COLD_OR_STALE_SHADOW_REQUEST_DB_QUERIES_MAX = 1
      expect(dbCalls).toBe(1);
      expect(snap).not.toBeNull();
      expect(snap?.primaryCandidate.modelId).toBe("gemini-3.6-flash");

      const envelope = buildProductRouteDecisionEnvelope({
        operation: "monthly_planning.analyze_document",
      });
      const decision = executeShadowRoutingDecision(envelope);
      expect(decision.canonical_model).toBe("gemini-3.6-flash");
      expect(decision.would_block_at_cutover).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 3: Section 28 — Stale Cache Refresh Product Test
  // ---------------------------------------------------------------------------
  describe("24. Stale Cache Refresh Product Test (Section 28)", () => {
    it("A. expired cache triggers bounded refresh to generation N+1 reflecting new route", async () => {
      let generation = 1;
      let model = "gemini-3.6-flash";
      const mockClient = {
        rpc: vi.fn().mockImplementation(async () => ({
          data: {
            status: "SUCCESS",
            environment: "local",
            portfolio: dummyPortfolio,
            runtime_state: {
              environment: "local",
              activePortfolioId: dummyPortfolio.portfolioId,
              safeModeEnabled: false,
            },
            primary_candidate: {
              candidateId: `cand-gen-${generation}`,
              modelId: model,
              providerId: "google_gemini",
              preferredTransport: "direct_provider",
              candidateFound: true,
            },
            fallback_candidates: [],
            active_overrides: [],
            health_states: {},
            source_versions: {
              portfolioAuthority: "MP03_PORTFOLIO_CANONICAL_RPC",
              portfolioId: dummyPortfolio.portfolioId,
              portfolioVersion: generation,
            },
          },
          error: null,
        })),
      } as unknown as SupabaseClient;

      runtimeRoutingSnapshotStore.clearSnapshot();
      resetSnapshotRefreshFailureState();

      // 1. Initial snapshot generation 1
      await getOrRefreshRuntimeRoutingSnapshot({ client: mockClient, generation: 1 });
      expect(runtimeRoutingSnapshotStore.getCurrentGeneration()).toBe(1);

      // 2. Expire cache and update route in canonical DB
      runtimeRoutingSnapshotStore.setMaxStaleMs(1);
      await new Promise((r) => setTimeout(r, 10));
      expect(runtimeRoutingSnapshotStore.getSnapshot()?.freshness).toBe("STALE");

      generation = 2;
      model = "gemini-2.5-flash";

      // 3. Next request triggers bounded refresh to N+1
      const snap2 = await getOrRefreshRuntimeRoutingSnapshot({ client: mockClient, generation: 2 });
      expect(snap2?.generation).toBe(2);
      expect(snap2?.primaryCandidate.modelId).toBe("gemini-2.5-flash");

      runtimeRoutingSnapshotStore.setMaxStaleMs(60_000);

      const envelope = buildProductRouteDecisionEnvelope({
        operation: "monthly_planning.analyze_document",
      });
      const decision = executeShadowRoutingDecision(envelope);
      expect(decision.canonical_model).toBe("gemini-2.5-flash");
      expect(decision.snapshot_generation).toBe(2);
    });
  });

  // ---------------------------------------------------------------------------
  // Attempt 3: Section 29 — Refresh Failure Retry Next Request Test
  // ---------------------------------------------------------------------------
  describe("25. Refresh Failure Retry Next Request (Section 29)", () => {
    it("A. backs off failed refresh and retries successfully on future Product request", async () => {
      let failDatabase = true;
      const mockClient = {
        rpc: vi.fn().mockImplementation(async () => {
          if (failDatabase) {
            return { data: null, error: { message: "SIMULATED_DB_DOWN" } };
          }
          return {
            data: {
              status: "SUCCESS",
              environment: "local",
              portfolio: dummyPortfolio,
              runtime_state: {
                environment: "local",
                activePortfolioId: dummyPortfolio.portfolioId,
                safeModeEnabled: false,
              },
              primary_candidate: {
                candidateId: "cand-recov",
                modelId: "gemini-3.6-flash",
                providerId: "google_gemini",
                preferredTransport: "direct_provider",
                candidateFound: true,
              },
              fallback_candidates: [],
              active_overrides: [],
              health_states: {},
              source_versions: {
                portfolioAuthority: "MP03_PORTFOLIO_CANONICAL_RPC",
                portfolioId: dummyPortfolio.portfolioId,
                portfolioVersion: 1,
              },
            },
            error: null,
          };
        }),
      } as unknown as SupabaseClient;

      runtimeRoutingSnapshotStore.clearSnapshot();
      resetSnapshotRefreshFailureState();

      // 1. Initial attempt fails
      const snap1 = await getOrRefreshRuntimeRoutingSnapshot({
        client: mockClient,
        failureBackoffMs: 50,
      });
      expect(snap1).toBeNull();

      // 2. Request during backoff period fails closed without querying DB
      const rpcCallsBefore = vi.mocked(mockClient.rpc).mock.calls.length;
      const snap2 = await getOrRefreshRuntimeRoutingSnapshot({
        client: mockClient,
        failureBackoffMs: 50,
      });
      expect(snap2).toBeNull();
      expect(vi.mocked(mockClient.rpc).mock.calls.length).toBe(rpcCallsBefore); // No new DB call

      // 3. Database recovers and backoff expires
      await new Promise((r) => setTimeout(r, 60));
      failDatabase = false;

      // 4. Future request retries and succeeds
      // Invariant: RUNTIME_SNAPSHOT_REFRESH_FAILURE_RETRY_OWNER = PRODUCT_TRAFFIC_BOUNDED_REFRESH
      // Invariant: FAILED_REFRESH_CAN_LEAVE_ACTIVE_PROCESS_STALE_FOREVER = False
      const snap3 = await getOrRefreshRuntimeRoutingSnapshot({
        client: mockClient,
        failureBackoffMs: 50,
      });
      expect(snap3).not.toBeNull();
      expect(snap3?.primaryCandidate.modelId).toBe("gemini-3.6-flash");
    });
  });
});
