/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-MP11)
 * Unit Tests: Controlled Runtime Router Cutover Harness & Authority Boundary
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  getRuntimeExecutionAuthority,
  setRuntimeExecutionAuthority,
  resetRuntimeExecutionAuthority,
  isProductionOrStagingEnvironment,
  validateRouteExecutability,
  assertRouteExecutionIdentity,
  registerCustomAdapterHandler,
  unregisterCustomAdapterHandler,
  clearCustomAdapterHandlers,
  hasPhysicalOrRegisteredAdapter,
  AiorchCutoverError,
  DEFAULT_RUNTIME_EXECUTION_AUTHORITY,
  RUNTIME_EXECUTION_AUTHORITY_MODES,
  PHYSICAL_RUNTIME_ADAPTERS,
} from "@/lib/ai-orchestration/runtime-router/cutover-authority";
import {
  PRODUCT_REACHABLE_OPERATIONS,
  TOTAL_REGISTERED_OPERATIONS,
  buildProductRouteDecisionEnvelope,
  getOperationRoutingDefinition,
} from "@/lib/ai-orchestration/runtime-router/operation-coverage";
import type { RouteDecisionResult } from "@/lib/ai-orchestration/runtime-router/types";
import type { RuntimeRoutingSnapshot } from "@/lib/ai-orchestration/runtime-router/snapshot-store";

describe("AIORCH MP11 — Runtime Cutover Authority Unit Suite", () => {
  beforeEach(() => {
    resetRuntimeExecutionAuthority();
    clearCustomAdapterHandlers();
    delete process.env.VERCEL_ENV;
    delete process.env.APP_ENV;
    delete process.env.NEXT_PUBLIC_APP_ENV;
  });

  afterEach(() => {
    resetRuntimeExecutionAuthority();
    clearCustomAdapterHandlers();
  });

  describe("1. Authority Mode Contract & Defaults (Section 2)", () => {
    it("A. defaults to LEGACY_OR_SHADOW execution authority", () => {
      // Invariant: ONE_RUNTIME_EXECUTION_AUTHORITY_MODE = True
      // Invariant: DEFAULT_RUNTIME_EXECUTION_AUTHORITY = LEGACY_OR_SHADOW
      expect(DEFAULT_RUNTIME_EXECUTION_AUTHORITY).toBe("LEGACY_OR_SHADOW");
      expect(getRuntimeExecutionAuthority()).toBe("LEGACY_OR_SHADOW");
      expect(RUNTIME_EXECUTION_AUTHORITY_MODES).toEqual(["LEGACY_OR_SHADOW", "AIORCH_AUTHORITY_LOCAL_ONLY"]);
    });

    it("B. allows toggling to AIORCH_AUTHORITY_LOCAL_ONLY in local test environment", () => {
      setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
      expect(getRuntimeExecutionAuthority()).toBe("AIORCH_AUTHORITY_LOCAL_ONLY");

      // Rollback switch restores default
      resetRuntimeExecutionAuthority();
      expect(getRuntimeExecutionAuthority()).toBe("LEGACY_OR_SHADOW");
    });
  });

  describe("2. Production and Staging Absolute Firewall (Section 3)", () => {
    it("A. blocks enabling AIORCH authority when NODE_ENV is production", () => {
      const originalNodeEnv = process.env.NODE_ENV;
      const envObj = process.env as Record<string, string | undefined>;
      try {
        envObj.NODE_ENV = "production";
        expect(isProductionOrStagingEnvironment()).toBe(true);

        // Attempting to set authority throws firewall violation
        expect(() => {
          setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
        }).toThrow(AiorchCutoverError);

        // getRuntimeExecutionAuthority always returns LEGACY_OR_SHADOW in production
        expect(getRuntimeExecutionAuthority()).toBe("LEGACY_OR_SHADOW");
      } finally {
        envObj.NODE_ENV = originalNodeEnv;
      }
    });

    it("B. blocks enabling AIORCH authority when VERCEL_ENV is production or preview", () => {
      process.env.VERCEL_ENV = "production";
      expect(isProductionOrStagingEnvironment()).toBe(true);
      expect(() => {
        setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
      }).toThrow(/AIORCH_FIREWALL_VIOLATION/);

      process.env.VERCEL_ENV = "preview";
      expect(isProductionOrStagingEnvironment()).toBe(true);
      expect(() => {
        setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
      }).toThrow(/AIORCH_FIREWALL_VIOLATION/);
    });

    it("C. blocks enabling AIORCH authority when APP_ENV is staging", () => {
      process.env.APP_ENV = "staging";
      expect(isProductionOrStagingEnvironment()).toBe(true);
      expect(() => {
        setRuntimeExecutionAuthority("AIORCH_AUTHORITY_LOCAL_ONLY");
      }).toThrow(/AIORCH_FIREWALL_VIOLATION/);
    });
  });

  describe("3. User and Visible Mode Non-Controllability (Section 20, 21)", () => {
    it("A. verifies authority mode is not influenced by request visible modes", () => {
      // Invariant: VISIBLE_MODE_CAN_ENABLE_AIORCH_AUTHORITY = False
      // Invariant: TEACHER_CAN_ENABLE_AIORCH_AUTHORITY = False
      // Invariant: STUDENT_CAN_ENABLE_AIORCH_AUTHORITY = False
      // Invariant: CLIENT_REQUEST_CAN_OVERRIDE_RUNTIME_AUTHORITY = False

      const modes = ["standard", "creative", "precise", "Rápido", "Recomendado", "Avanzado"];
      for (const mode of modes) {
        const envelope = buildProductRouteDecisionEnvelope({
          operation: "monthly_planning.analyze_document",
          execution_mode: mode,
        });
        // Authority mode remains unaffected
        expect(getRuntimeExecutionAuthority()).toBe("LEGACY_OR_SHADOW");
        expect(envelope.execution_mode).toBe(mode);
      }
    });
  });

  describe("4. Physical Runtime Adapters Reality (Section 10)", () => {
    it("A. confirms physical adapter set is restricted to google_gemini/direct_provider", () => {
      expect(PHYSICAL_RUNTIME_ADAPTERS).toEqual(["google_gemini/direct_provider"]);
      expect(hasPhysicalOrRegisteredAdapter("google_gemini", "direct_provider")).toBe(true);
      expect(hasPhysicalOrRegisteredAdapter("anthropic", "direct_provider")).toBe(false);
      expect(hasPhysicalOrRegisteredAdapter("openai", "direct_provider")).toBe(false);
      expect(hasPhysicalOrRegisteredAdapter("google_gemini", "vercel_ai_gateway")).toBe(false);
    });

    it("B. allows registering and unregistering mock test adapter for local harness", () => {
      expect(hasPhysicalOrRegisteredAdapter("mock_provider", "direct_provider")).toBe(false);

      registerCustomAdapterHandler("mock_provider", async () => ({
        text: "mock response",
      }));

      expect(hasPhysicalOrRegisteredAdapter("mock_provider", "direct_provider")).toBe(true);

      unregisterCustomAdapterHandler("mock_provider");
      expect(hasPhysicalOrRegisteredAdapter("mock_provider", "direct_provider")).toBe(false);
    });
  });

  describe("5. Route Executability Gate (Section 9, 15, 16, 17, 18)", () => {
    const validDecision: RouteDecisionResult = {
      canonical_model: "gemini-3.6-flash",
      model_registry_version_identity: "ver-1",
      owner_provider: "google_gemini",
      inference_provider_policy: "ANY_AVAILABLE",
      transport: "direct_provider",
      deployment_region: "us-central1",
      portfolio_routing_decision_key: "key-1",
      configured_champion: {
        model: "gemini-3.6-flash",
        provider: "google_gemini",
        transport: "direct_provider",
      },
      effective_route: {
        model: "gemini-3.6-flash",
        provider: "google_gemini",
        transport: "direct_provider",
      },
      route_provenance: "CONFIGURED_PRIMARY",
      would_block_at_cutover: false,
      block_reason: null,
      evaluated_at: new Date().toISOString(),
    };

    it("A. passes valid executable google_gemini/direct_provider route", () => {
      const result = validateRouteExecutability(validDecision);
      expect(result.ok).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it("B. fails closed if decision is SHADOW_UNRESOLVED", () => {
      const unresolved: RouteDecisionResult = {
        ...validDecision,
        route_provenance: "SHADOW_UNRESOLVED",
        block_reason: "NO_ACTIVE_RUNTIME_SNAPSHOT",
      };
      const result = validateRouteExecutability(unresolved);
      expect(result.ok).toBe(false);
      expect(result.error?.code).toBe("AIORCH_ROUTE_UNRESOLVED");
    });

    it("C. fails closed if route is SAFE_TERMINAL (Section 15)", () => {
      const safeTerminal: RouteDecisionResult = {
        ...validDecision,
        route_provenance: "SAFE_TERMINAL",
        block_reason: "ALL_ROUTES_UNHEALTHY",
      };
      const result = validateRouteExecutability(safeTerminal);
      expect(result.ok).toBe(false);
      expect(result.error?.code).toBe("AIORCH_SAFE_TERMINAL");
    });

    it("D. fails closed if privacy blocks at cutover (Section 16)", () => {
      const privacyBlocked: RouteDecisionResult = {
        ...validDecision,
        would_block_at_cutover: true,
        block_reason: "PRIVACY_CLASS_INELIGIBLE: Model violates student privacy",
      };
      const result = validateRouteExecutability(privacyBlocked);
      expect(result.ok).toBe(false);
      expect(result.error?.code).toBe("AIORCH_ROUTE_INELIGIBLE");
      expect(result.error?.details?.reasonCategory).toBe("PRIVACY");
    });

    it("E. fails closed if capability blocks at cutover (Section 17)", () => {
      const capabilityBlocked: RouteDecisionResult = {
        ...validDecision,
        would_block_at_cutover: true,
        block_reason: "CAPABILITY_INELIGIBLE: Missing structured output support",
      };
      const result = validateRouteExecutability(capabilityBlocked);
      expect(result.ok).toBe(false);
      expect(result.error?.code).toBe("AIORCH_ROUTE_INELIGIBLE");
      expect(result.error?.details?.reasonCategory).toBe("CAPABILITY");
    });

    it("F. fails closed if route points to unimplemented physical adapter (Section 18)", () => {
      const unimplemented: RouteDecisionResult = {
        ...validDecision,
        effective_route: {
          model: "claude-3-5-sonnet",
          provider: "anthropic",
          transport: "direct_provider",
        },
      };
      const result = validateRouteExecutability(unimplemented);
      expect(result.ok).toBe(false);
      expect(result.error?.code).toBe("AIORCH_ROUTE_NONEXECUTABLE");
    });

    it("G. fails closed if target candidate health circuit is open and no backup was chosen", () => {
      const mockSnapshot: RuntimeRoutingSnapshot = {
        generation: 1,
        loadedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 60000).toISOString(),
        freshness: "FRESH",
        portfolio: {
          portfolioId: "p1",
          portfolioVersion: 1,
          manifestHash: "h1",
          status: "APPROVED",
          environment: "local",
          createdAt: new Date().toISOString(),
          createdBy: "admin",
        },
        primaryCandidate: {
          candidateId: "cand-1",
          modelId: "gemini-3.6-flash",
          providerId: "google_gemini",
          preferredTransport: "direct_provider",
          passesPrivacy: true,
          passesSafety: true,
          passesCapability: true,
        },
        fallbackCandidates: [],
        targetHealthStates: new Map([["gemini-3.6-flash/google_gemini", "CIRCUIT_OPEN"]]),
        activeOverrides: [],
        safeModeEnabled: false,
        sourceAuthorityVersions: {
          portfolioAuthority: "RPC",
          portfolioId: "p1",
          portfolioVersion: 1,
          portfolioEnvironment: "local",
          assignmentId: "asgn1",
          assignmentVersion: 1,
          healthAuthority: "RPC",
          healthLoadedAt: new Date().toISOString(),
          overridesAuthority: "RPC",
          overridesCount: 0,
          safeModeAuthority: "STATE",
        },
      };

      const result = validateRouteExecutability(validDecision, mockSnapshot);
      expect(result.ok).toBe(false);
      expect(result.error?.code).toBe("AIORCH_ROUTE_NONEXECUTABLE");
    });
  });

  describe("6. Route Execution Identity Assertion (Section 24)", () => {
    const validDecision: RouteDecisionResult = {
      canonical_model: "gemini-3.6-flash",
      model_registry_version_identity: "ver-1",
      owner_provider: "google_gemini",
      inference_provider_policy: "ANY_AVAILABLE",
      transport: "direct_provider",
      deployment_region: "us-central1",
      portfolio_routing_decision_key: "key-1",
      configured_champion: {
        model: "gemini-3.6-flash",
        provider: "google_gemini",
        transport: "direct_provider",
      },
      effective_route: {
        model: "gemini-3.6-flash",
        provider: "google_gemini",
        transport: "direct_provider",
      },
      route_provenance: "CONFIGURED_PRIMARY",
      would_block_at_cutover: false,
      block_reason: null,
      evaluated_at: new Date().toISOString(),
    };

    it("A. succeeds when executed route matches selected route exactly", () => {
      expect(() => {
        assertRouteExecutionIdentity(validDecision, {
          model: "gemini-3.6-flash",
          provider: "google_gemini",
          transport: "direct_provider",
        });
      }).not.toThrow();
    });

    it("B. throws AIORCH_ROUTE_EXECUTION_MISMATCH if dispatch model differs", () => {
      // Invariant: ROUTE_DECISION_EXECUTION_MISMATCH_CAN_DISPATCH = False
      expect(() => {
        assertRouteExecutionIdentity(validDecision, {
          model: "gemini-2.5-flash",
          provider: "google_gemini",
          transport: "direct_provider",
        });
      }).toThrow(/AIORCH_ROUTE_EXECUTION_MISMATCH/);
    });

    it("C. throws AIORCH_ROUTE_EXECUTION_MISMATCH if dispatch transport differs", () => {
      expect(() => {
        assertRouteExecutionIdentity(validDecision, {
          model: "gemini-3.6-flash",
          provider: "google_gemini",
          transport: "vercel_ai_gateway",
        });
      }).toThrow(/AIORCH_ROUTE_EXECUTION_MISMATCH/);
    });
  });

  describe("7. 21/21 Operation Compatibility & Grading Preservation (Section 29, 31)", () => {
    it("A. confirms all 21 Product operations are compatible with authoritative route decision envelope", () => {
      // Invariant: TOTAL_REGISTERED_OPERATIONS = 22
      // Invariant: PRODUCT_REACHABLE_OPERATIONS = 21
      // Invariant: AUTHORITATIVE_OPERATION_COMPATIBILITY = 21/21
      expect(TOTAL_REGISTERED_OPERATIONS).toBe(22);
      expect(PRODUCT_REACHABLE_OPERATIONS.length).toBe(21);

      for (const opKey of PRODUCT_REACHABLE_OPERATIONS) {
        const envelope = buildProductRouteDecisionEnvelope({
          operation: opKey,
          environment: "local",
        });
        expect(envelope.operation_id).toBe(opKey);
        expect(envelope.environment).toBe("local");
        expect(envelope.required_capabilities).toBeDefined();
        expect(envelope.data_class).toBeDefined();
      }
    });

    it("B. confirms evaluations operations are reachable in Product and compatible with cutover", () => {
      const evalGen = getOperationRoutingDefinition("evaluations.generate");
      expect(evalGen).toBeDefined();
      expect(evalGen?.productReachable).toBe(true);

      const evalAnalyze = getOperationRoutingDefinition("evaluations.analyze_results");
      expect(evalAnalyze).toBeDefined();
      expect(evalAnalyze?.productReachable).toBe(true);

      const envGen = buildProductRouteDecisionEnvelope({ operation: "evaluations.generate" });
      expect(envGen.operation_id).toBe("evaluations.generate");

      const envAnalyze = buildProductRouteDecisionEnvelope({ operation: "evaluations.analyze_results" });
      expect(envAnalyze.operation_id).toBe("evaluations.analyze_results");
    });
  });
});
