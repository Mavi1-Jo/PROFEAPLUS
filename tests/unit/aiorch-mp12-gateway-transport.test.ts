/**
 * PROFE A+ — AIORCH MASTER PLAN V3
 * MP12 — Governed Vercel AI Gateway Transport Unit Tests
 *
 * Enforces:
 * - Canonical Model Identity & Gateway Slug mapping
 * - Model Owner vs Inference Provider vs Transport separation
 * - Hard provider allowlist (only required, no order-without-only)
 * - Same-model provider routing contract & No cross-model fallback
 * - Provider escape protection
 * - Privacy provider filtering & AIORCH privacy authority
 * - Gateway failure fail-closed semantics
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  CANONICAL_GATEWAY_MODEL_CATALOG,
  getGatewayModelSlugForCanonicalModel,
  getApprovedInferenceProvidersForCanonicalModel,
  isApprovedInferenceProviderForCanonicalModel,
  filterInferenceProvidersByPrivacy,
  buildVercelGatewayRequest,
  executeGovernedVercelGatewayTransport,
  registerGatewayTestHandler,
  clearGatewayTestHandlers,
  VercelGatewayTransportError,
  type VercelGatewayPreparedRequest,
} from "@/lib/ai-orchestration/vercel-ai-gateway-transport";
import type {
  InferenceProviderAllowlistPolicy,
  GatewayPrivacyPolicyContract,
} from "@/lib/ai-orchestration/types";

describe("AIORCH MP12 — Governed Vercel AI Gateway Transport Unit Tests", () => {
  beforeEach(() => {
    clearGatewayTestHandlers();
  });

  afterEach(() => {
    clearGatewayTestHandlers();
    vi.restoreAllMocks();
  });

  // ===========================================================================
  // Section 6 & 30: Canonical Model Identity & Gateway Slug
  // ===========================================================================
  describe("1. Canonical Model Identity & Gateway Slug Mapping", () => {
    it("VALID_GATEWAY_MODEL_SLUG_TEST: maps known canonical models to canonical Gateway slugs", () => {
      expect(getGatewayModelSlugForCanonicalModel("gemini-3.6-flash")).toBe("google/gemini-3.6-flash");
      expect(getGatewayModelSlugForCanonicalModel("gemini-2.5-flash")).toBe("google/gemini-2.5-flash");
      expect(getGatewayModelSlugForCanonicalModel("gpt-4o")).toBe("openai/gpt-4o");
      expect(getGatewayModelSlugForCanonicalModel("claude-3-5-sonnet")).toBe("anthropic/claude-3-5-sonnet");
      expect(getGatewayModelSlugForCanonicalModel("deepseek-chat")).toBe("deepseek/deepseek-chat");
    });

    it("UNKNOWN_GATEWAY_MODEL_SLUG_TEST: unknown canonical model fails closed without heuristic parsing", () => {
      expect(() => getGatewayModelSlugForCanonicalModel("unknown-future-model")).toThrowError(
        VercelGatewayTransportError
      );
      try {
        getGatewayModelSlugForCanonicalModel("unknown-future-model");
      } catch (err) {
        expect(err).toBeInstanceOf(VercelGatewayTransportError);
        expect((err as VercelGatewayTransportError).code).toBe("UNKNOWN_GATEWAY_MODEL_SLUG");
      }
    });

    it("slug comes strictly from canonical registry", () => {
      const entry = CANONICAL_GATEWAY_MODEL_CATALOG["gemini-3.6-flash"];
      expect(entry).toBeDefined();
      expect(entry.canonicalModelId).toBe("gemini-3.6-flash");
      expect(entry.gatewayModelSlug).toBe("google/gemini-3.6-flash");
      expect(entry.ownerProvider).toBe("google_gemini");
      expect(entry.approvedInferenceProviders).toContain("google");
    });
  });

  // ===========================================================================
  // Section 7: Model Owner vs Inference Provider
  // ===========================================================================
  describe("2. Model Owner vs Inference Provider Separation", () => {
    it("maintains strict separation between model owner, inference provider, and transport", () => {
      const entry = CANONICAL_GATEWAY_MODEL_CATALOG["gpt-4o"];
      expect(entry.ownerProvider).toBe("openai");
      expect(entry.approvedInferenceProviders).toEqual(["openai", "azure"]);
      // Model owner is distinct from inference provider infrastructure
      expect(entry.ownerProvider).not.toBe("azure");
      expect(entry.approvedInferenceProviders).toContain("azure");
    });
  });

  // ===========================================================================
  // Section 8, 23, 24, 25: Provider Allowlist Invariants
  // ===========================================================================
  describe("3. Explicit Non-Empty Provider Allowlist Contract", () => {
    const defaultPrivacy: GatewayPrivacyPolicyContract = {
      zeroDataRetentionRequired: true,
      disallowPromptTrainingRequired: true,
      allowedInferenceProviders: { type: "restricted", allowedProviders: ["google"] },
      dataClass: "educational_context",
    };

    it("EMPTY_GATEWAY_ALLOWLIST_TEST: empty provider allowlist fails closed", () => {
      const emptyPolicy: InferenceProviderAllowlistPolicy = {
        type: "restricted",
        allowedProviders: [],
      };

      expect(() =>
        buildVercelGatewayRequest({
          canonicalModelId: "gemini-3.6-flash",
          gatewayModelSlug: "google/gemini-3.6-flash",
          allowlistPolicy: emptyPolicy,
          privacyPolicy: defaultPrivacy,
          prompt: "Test prompt",
        })
      ).toThrowError(/Empty inference provider allowlist fails closed/);
    });

    it("MISSING_GATEWAY_ALLOWLIST_TEST: missing allowlist policy fails closed", () => {
      expect(() =>
        buildVercelGatewayRequest({
          canonicalModelId: "gemini-3.6-flash",
          gatewayModelSlug: "google/gemini-3.6-flash",
          allowlistPolicy: undefined as unknown as InferenceProviderAllowlistPolicy,
          privacyPolicy: defaultPrivacy,
          prompt: "Test prompt",
        })
      ).toThrowError(/Missing inference provider allowlist fails closed/);
    });

    it("ORDER_WITHOUT_ONLY_FAILS_CLOSED_TEST: provider order without restricted 'only' fails closed", () => {
      const unrestrictedPolicy: InferenceProviderAllowlistPolicy = {
        type: "unrestricted",
      };

      expect(() =>
        buildVercelGatewayRequest({
          canonicalModelId: "gemini-3.6-flash",
          gatewayModelSlug: "google/gemini-3.6-flash",
          allowlistPolicy: unrestrictedPolicy,
          providerOrder: ["google"],
          privacyPolicy: defaultPrivacy,
          prompt: "Test prompt",
        })
      ).toThrowError(/Provider order without explicit 'only' allowlist restriction/);
    });

    it("populates providerOptions.gateway.only with explicit allowlist", () => {
      const policy: InferenceProviderAllowlistPolicy = {
        type: "restricted",
        allowedProviders: ["google", "vertex"],
      };

      const req = buildVercelGatewayRequest({
        canonicalModelId: "gemini-3.6-flash",
        gatewayModelSlug: "google/gemini-3.6-flash",
        allowlistPolicy: policy,
        providerOrder: ["google", "vertex"],
        privacyPolicy: defaultPrivacy,
        prompt: "Plan de clase",
      });

      expect(req.providerOptions.gateway.only).toEqual(["google", "vertex"]);
      expect(req.providerOptions.gateway.order).toEqual(["google", "vertex"]);
    });
  });

  // ===========================================================================
  // Section 9, 27, 28: Same-Model Provider Routing & No Cross-Model Fallback
  // ===========================================================================
  describe("4. Same-Model Provider Routing & No Cross-Model Fallback", () => {
    const defaultPrivacy: GatewayPrivacyPolicyContract = {
      zeroDataRetentionRequired: true,
      disallowPromptTrainingRequired: true,
      allowedInferenceProviders: { type: "restricted", allowedProviders: ["google"] },
      dataClass: "educational_context",
    };

    it("validates that inference providers are approved for the selected canonical model", () => {
      const approved = getApprovedInferenceProvidersForCanonicalModel("gemini-3.6-flash");
      expect(approved).toEqual(["google", "vertex"]);
      expect(isApprovedInferenceProviderForCanonicalModel("gemini-3.6-flash", "google")).toBe(true);
      expect(isApprovedInferenceProviderForCanonicalModel("gemini-3.6-flash", "vertex")).toBe(true);
      expect(isApprovedInferenceProviderForCanonicalModel("gemini-3.6-flash", "azure")).toBe(false);
      expect(isApprovedInferenceProviderForCanonicalModel("gemini-3.6-flash", "aws")).toBe(false);
    });

    it("CROSS_MODEL_GATEWAY_FALLBACK_FORBIDDEN: allowlist with provider from another model fails closed", () => {
      const invalidPolicy: InferenceProviderAllowlistPolicy = {
        type: "restricted",
        allowedProviders: ["google", "azure"], // azure is not approved for gemini-3.6-flash
      };

      expect(() =>
        buildVercelGatewayRequest({
          canonicalModelId: "gemini-3.6-flash",
          gatewayModelSlug: "google/gemini-3.6-flash",
          allowlistPolicy: invalidPolicy,
          privacyPolicy: defaultPrivacy,
          prompt: "Test prompt",
        })
      ).toThrowError(/is not authorized to serve canonical model/);
    });

    it("GATEWAY_CROSS_MODEL_FALLBACK_TEST: failure of model A paths does not call model B", async () => {
      let modelBCalls = 0;

      registerGatewayTestHandler(async (req: VercelGatewayPreparedRequest) => {
        if (req.canonicalModelId === "gpt-4o") {
          modelBCalls++;
          return {
            text: "Model B unexpected output",
            selectedInferenceProvider: "openai",
          };
        }
        throw new Error("All provider paths for canonical model A failed");
      });

      const policy: InferenceProviderAllowlistPolicy = {
        type: "restricted",
        allowedProviders: ["google"],
      };

      const req = buildVercelGatewayRequest({
        canonicalModelId: "gemini-3.6-flash",
        gatewayModelSlug: "google/gemini-3.6-flash",
        allowlistPolicy: policy,
        privacyPolicy: defaultPrivacy,
        prompt: "Prompt for model A",
      });

      await expect(executeGovernedVercelGatewayTransport(req)).rejects.toThrowError(
        /All provider paths for canonical model A failed/
      );

      // Model B was never called
      expect(modelBCalls).toBe(0);
    });

    it("SAME_MODEL_GATEWAY_PROVIDER_ROUTING_TEST: routes between approved same-model providers preserving canonical model", async () => {
      registerGatewayTestHandler(async (req: VercelGatewayPreparedRequest) => {
        expect(req.canonicalModelId).toBe("gemini-3.6-flash");
        expect(req.providerOptions.gateway.only).toEqual(["google", "vertex"]);
        // Deterministically choose vertex among allowed same-model providers
        return {
          text: "Response from vertex serving gemini-3.6-flash",
          selectedInferenceProvider: "vertex",
          usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 20 },
        };
      });

      const policy: InferenceProviderAllowlistPolicy = {
        type: "restricted",
        allowedProviders: ["google", "vertex"],
      };

      const req = buildVercelGatewayRequest({
        canonicalModelId: "gemini-3.6-flash",
        gatewayModelSlug: "google/gemini-3.6-flash",
        allowlistPolicy: policy,
        privacyPolicy: defaultPrivacy,
        prompt: "Test",
      });

      const res = await executeGovernedVercelGatewayTransport(req);
      expect(res.selectedInferenceProvider).toBe("vertex");
      expect(res.text).toBe("Response from vertex serving gemini-3.6-flash");
    });
  });

  // ===========================================================================
  // Section 10 & 26: Provider Escape Protection
  // ===========================================================================
  describe("5. Provider Escape Protection", () => {
    const defaultPrivacy: GatewayPrivacyPolicyContract = {
      zeroDataRetentionRequired: true,
      disallowPromptTrainingRequired: true,
      allowedInferenceProviders: { type: "restricted", allowedProviders: ["google"] },
      dataClass: "educational_context",
    };

    it("GATEWAY_PROVIDER_ESCAPE_TEST: Gateway default attempting to route outside allowlist fails closed", async () => {
      // Simulate faulty gateway returning P3 outside allowlist [google]
      registerGatewayTestHandler(async () => {
        return {
          text: "Escaped output",
          selectedInferenceProvider: "unapproved_p3",
        };
      });

      const policy: InferenceProviderAllowlistPolicy = {
        type: "restricted",
        allowedProviders: ["google"],
      };

      const req = buildVercelGatewayRequest({
        canonicalModelId: "gemini-3.6-flash",
        gatewayModelSlug: "google/gemini-3.6-flash",
        allowlistPolicy: policy,
        privacyPolicy: defaultPrivacy,
        prompt: "Test",
      });

      await expect(executeGovernedVercelGatewayTransport(req)).rejects.toThrowError(
        /escapes authorized allowlist/
      );
    });
  });

  // ===========================================================================
  // Section 12 & 29: Privacy Provider Filter
  // ===========================================================================
  describe("6. Privacy Provider Filtering & AIORCH Authority", () => {
    it("GATEWAY_PRIVACY_PROVIDER_FILTER_TEST: filters out ineligible providers based on privacy classification", () => {
      const candidates = ["google", "vertex", "unapproved_cheap_vendor"];
      const filtered = filterInferenceProvidersByPrivacy(
        "gemini-3.6-flash",
        candidates,
        "educational_context"
      );

      expect(filtered).toEqual(["google", "vertex"]);
      expect(filtered).not.toContain("unapproved_cheap_vendor");
    });

    it("blocked_sensitive_data fails closed before Gateway dispatch", () => {
      const blockedPrivacy: GatewayPrivacyPolicyContract = {
        zeroDataRetentionRequired: true,
        disallowPromptTrainingRequired: true,
        allowedInferenceProviders: { type: "restricted", allowedProviders: ["google"] },
        dataClass: "blocked_sensitive_data",
      };

      expect(() =>
        buildVercelGatewayRequest({
          canonicalModelId: "gemini-3.6-flash",
          gatewayModelSlug: "google/gemini-3.6-flash",
          allowlistPolicy: { type: "restricted", allowedProviders: ["google"] },
          privacyPolicy: blockedPrivacy,
          prompt: "Student PII payload",
        })
      ).toThrowError(/Blocked sensitive data cannot be routed to AI Gateway/);
    });
  });

  // ===========================================================================
  // Section 22: Gateway Failure Fails Closed
  // ===========================================================================
  describe("7. Gateway Failure Fails Closed", () => {
    it("GATEWAY_FAILURE_FAILS_CLOSED_TEST: transport error throws typed failure without recovery", async () => {
      registerGatewayTestHandler(async () => {
        throw new Error("Simulated Gateway 503 Service Unavailable");
      });

      const policy: InferenceProviderAllowlistPolicy = {
        type: "restricted",
        allowedProviders: ["google"],
      };

      const privacy: GatewayPrivacyPolicyContract = {
        zeroDataRetentionRequired: true,
        disallowPromptTrainingRequired: true,
        allowedInferenceProviders: policy,
        dataClass: "educational_context",
      };

      const req = buildVercelGatewayRequest({
        canonicalModelId: "gemini-3.6-flash",
        gatewayModelSlug: "google/gemini-3.6-flash",
        allowlistPolicy: policy,
        privacyPolicy: privacy,
        prompt: "Test",
      });

      await expect(executeGovernedVercelGatewayTransport(req)).rejects.toThrowError(
        /Simulated Gateway 503 Service Unavailable/
      );
    });
  });
});
