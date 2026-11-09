/**
 * PROFE A+ — AIORCH MASTER PLAN V3
 * MP02 — Provider-Neutral Runtime Contract & Identity Foundation Tests
 * Attempt 2: Identity Hygiene, Legacy Normalization, Safe Metadata & Failure Invariants
 */

import { describe, it, expect } from "vitest";
import {
  REAL_AI_PROVIDER_IDS,
  AI_ADAPTER_PROTOCOLS,
  TEST_ONLY_AI_PROVIDER_IDS,
  AiProviderKey,
  RealAiProviderId,
  isRealAiProviderId,
  isTestOnlyAiProviderId,
  createAiDeploymentDescriptor,
  NORMALIZED_PROVIDER_FAILURE_CATEGORIES,
  NormalizedProviderFailureCategory,
  sanitizeProviderMetadata,
} from "@/lib/ai-orchestration/types";
import {
  listAiProviders,
  getAiProviderDefinition,
  isAiProviderProductEnabled,
} from "@/lib/ai-orchestration/provider-registry";
import {
  getAiProviderAdapter,
  registerAiProviderAdapter,
  unregisterAiProviderAdapter,
  hasAiProviderAdapter,
  executeAiProviderAdapter,
} from "@/lib/ai-orchestration/provider-adapter-registry";
import {
  runAiGateway,
  normalizeProviderError,
  normalizeIngressProviderId,
  type AiGatewayRequest,
} from "@/lib/ai/provider-gateway";
import { AI_OPERATION_KEYS } from "@/lib/ai-orchestration/operation-keys";

describe("AIORCH MP02 — Provider-Neutral Runtime Contract & Identity Foundation", () => {
  describe("A. Identity Separation: Real Providers vs Protocols vs Test-Only", () => {
    it("1. establishes exactly 11 real commercial provider identities", () => {
      const expectedReal: RealAiProviderId[] = [
        "google_gemini",
        "openai",
        "anthropic",
        "mistral",
        "alibaba_qwen",
        "minimax",
        "deepseek",
        "xai",
        "cohere",
        "moonshot",
        "zai",
      ];

      expect(REAL_AI_PROVIDER_IDS.length).toBe(11);
      for (const p of expectedReal) {
        expect(REAL_AI_PROVIDER_IDS).toContain(p);
        expect(isRealAiProviderId(p)).toBe(true);
        expect(isTestOnlyAiProviderId(p)).toBe(false);
      }
    });

    it("2. separates adapter protocols from provider identities", () => {
      expect(AI_ADAPTER_PROTOCOLS).toContain("openai_compatible");
      expect(AI_ADAPTER_PROTOCOLS).toContain("gemini_sdk");
      expect(AI_ADAPTER_PROTOCOLS).toContain("anthropic_native");
      expect(AI_ADAPTER_PROTOCOLS).toContain("cohere_native");

      // Protocol is NOT a real provider ID
      expect(isRealAiProviderId("openai_compatible")).toBe(false);
      expect(REAL_AI_PROVIDER_IDS).not.toContain("openai_compatible");
    });

    it("3. classifies mock_provider as TEST_ONLY and prevents Product eligibility", () => {
      expect(TEST_ONLY_AI_PROVIDER_IDS).toContain("mock_provider");
      expect(isTestOnlyAiProviderId("mock_provider")).toBe(true);
      expect(isRealAiProviderId("mock_provider")).toBe(false);

      const mockDef = getAiProviderDefinition("mock_provider");
      expect(mockDef.isTestOnly).toBe(true);
      expect(mockDef.isProductEnabled).toBe(false);
      expect(isAiProviderProductEnabled("mock_provider")).toBe(false);
    });

    it("4. classifies custom_openai_compatible as non-Product test compatibility", () => {
      const customDef = getAiProviderDefinition("custom_openai_compatible");
      expect(customDef.isTestOnly).toBe(true);
      expect(customDef.isProductEnabled).toBe(false);
      expect(isAiProviderProductEnabled("custom_openai_compatible")).toBe(false);
      expect(isRealAiProviderId("custom_openai_compatible")).toBe(false);
    });

    it("5. google_gemini is the ONLY real provider with Product enabled in registry", () => {
      expect(isAiProviderProductEnabled("google_gemini")).toBe(true);
      expect(isAiProviderProductEnabled("openai")).toBe(false);
      expect(isAiProviderProductEnabled("mistral")).toBe(false);
      expect(isAiProviderProductEnabled("anthropic")).toBe(false);
      expect(isAiProviderProductEnabled("deepseek")).toBe(false);
      expect(isAiProviderProductEnabled("alibaba_qwen")).toBe(false);
      expect(isAiProviderProductEnabled("minimax")).toBe(false);
      expect(isAiProviderProductEnabled("xai")).toBe(false);
      expect(isAiProviderProductEnabled("cohere")).toBe(false);
      expect(isAiProviderProductEnabled("moonshot")).toBe(false);
      expect(isAiProviderProductEnabled("zai")).toBe(false);

      const productEnabledProviders = listAiProviders().filter((p) => p.isProductEnabled);
      expect(productEnabledProviders.length).toBe(1);
      expect(productEnabledProviders[0].key).toBe("google_gemini");
    });
  });

  describe("B. Legacy 'gemini' Ingress Normalization Boundary", () => {
    it("1. normalizes legacy alias 'gemini' to canonical 'google_gemini' at ingress", () => {
      expect(normalizeIngressProviderId("gemini")).toBe("google_gemini");
      expect(normalizeIngressProviderId(undefined)).toBe("google_gemini");
      expect(normalizeIngressProviderId(null)).toBe("google_gemini");
      expect(normalizeIngressProviderId("google_gemini")).toBe("google_gemini");
    });

    it("2. normalizes provider in deployment descriptors", () => {
      const descriptor = createAiDeploymentDescriptor({
        providerId: "gemini",
        modelId: "gemini-3.6-flash",
      });
      expect(descriptor.providerId).toBe("google_gemini");
      expect(descriptor.providerId).not.toBe("gemini");
    });

    it("3. ensures legacy alias 'gemini' is not a canonical RealAiProviderId", () => {
      expect(isRealAiProviderId("gemini")).toBe(false);
      expect(REAL_AI_PROVIDER_IDS).not.toContain("gemini");
    });
  });

  describe("C. Adapter Registry Fail-Closed & Dynamic Registration", () => {
    it("1. allows registering and resolving a test-only second provider adapter, then cleanly unregistering", () => {
      const testMistralAdapter = {
        definition: {
          adapterKey: "test_mistral_adapter",
          provider: "mistral" as AiProviderKey,
          status: "available_with_runtime_guard" as const,
          supportedModelKeys: ["mistral.small"],
          supportedAliases: ["budget_text_current" as const],
          supportsRealExecution: false,
          notes: "Test-only mock adapter for MP02 contract verification.",
        },
        async execute() {
          return {
            ok: true,
            output: null,
            warnings: [],
          };
        },
      };

      expect(hasAiProviderAdapter("mistral")).toBe(false);
      registerAiProviderAdapter(testMistralAdapter);
      expect(hasAiProviderAdapter("mistral")).toBe(true);

      const resolved = getAiProviderAdapter("mistral");
      expect(resolved.definition.adapterKey).toBe("test_mistral_adapter");
      expect(resolved.definition.provider).toBe("mistral");

      const deleted = unregisterAiProviderAdapter("mistral");
      expect(deleted).toBe(true);
      expect(hasAiProviderAdapter("mistral")).toBe(false);
    });

    it("2. rejects unregistering the primary google_gemini adapter", () => {
      expect(() => unregisterAiProviderAdapter("google_gemini")).toThrow(
        "Cannot unregister primary google_gemini adapter"
      );
    });

    it("3. unknown provider adapter lookup fails closed without fallback", () => {
      expect(() => getAiProviderAdapter("moonshot" as AiProviderKey)).toThrow(
        "Provider adapter not found for provider: moonshot"
      );
    });

    it("4. executeAiProviderAdapter with unimplemented provider fails closed without empty object or Gemini fallback", async () => {
      const result = await executeAiProviderAdapter({
        provider: "xai" as AiProviderKey,
        modelKey: "xai.grok-2",
        modelAlias: "budget_text_current",
        operationKey: "reports.generate",
        role: "generator",
        pipelineMode: "single",
        executionMode: "dry_run",
        dryRun: true,
        promptSummary: "test prompt",
      });

      expect(result.ok).toBe(false);
      expect(result.errorCode).toBe("adapter_not_configured");
      expect(result.output).toBeNull();
    });
  });

  describe("D. Deployment Identity Invariants", () => {
    it("1. UNKNOWN region and UNKNOWN scope remain explicitly unknown (not silently mapped to global)", () => {
      const descriptor = createAiDeploymentDescriptor({
        providerId: "mistral",
        modelId: "mistral-small",
      });

      expect(descriptor.providerRegion).toBe("unknown");
      expect(descriptor.deploymentScope).toBe("unknown");
      expect(descriptor.endpointClass).toBe("unknown");

      // Invariant: UNKNOWN != GLOBAL
      expect(descriptor.providerRegion).not.toBe("global");
      expect(descriptor.deploymentScope).not.toBe("global");
    });

    it("2. distinguishes GLOBAL scope and GLOBAL region from UNKNOWN", () => {
      const descriptor = createAiDeploymentDescriptor({
        providerId: "openai",
        modelId: "gpt-5.6-luna",
        deploymentScope: "global",
        providerRegion: "global",
      });

      expect(descriptor.providerRegion).toBe("global");
      expect(descriptor.deploymentScope).toBe("global");
      expect(descriptor.providerRegion).not.toBe("unknown");
      expect(descriptor.deploymentScope).not.toBe("unknown");
    });
  });

  describe("E. Safe Provider Metadata Contract & Sanitization", () => {
    it("1. preserves allowlisted safe operational metadata", () => {
      const raw = {
        providerRequestId: "req_test_123456",
        finishReason: "stop",
        modelVersion: "2026-07-04",
        rateLimitClass: "tier_1",
        serviceTier: "default",
        cacheStatus: "hit",
        systemFingerprint: "fp_abcdef123",
      };

      const sanitized = sanitizeProviderMetadata(raw);
      expect(sanitized.providerRequestId).toBe("req_test_123456");
      expect(sanitized.finishReason).toBe("stop");
      expect(sanitized.modelVersion).toBe("2026-07-04");
      expect(sanitized.rateLimitClass).toBe("tier_1");
      expect(sanitized.serviceTier).toBe("default");
      expect(sanitized.cacheStatus).toBe("hit");
      expect(sanitized.systemFingerprint).toBe("fp_abcdef123");
    });

    it("2. strips un-allowlisted arbitrary fields", () => {
      const raw = {
        providerRequestId: "req_ok",
        rawResponseBody: { candidate: "text" },
        internalVendorToken: "xyz",
        randomField: "unneeded",
      };

      const sanitized = sanitizeProviderMetadata(raw);
      expect(sanitized.providerRequestId).toBe("req_ok");
      expect((sanitized as Record<string, unknown>).rawResponseBody).toBeUndefined();
      expect((sanitized as Record<string, unknown>).internalVendorToken).toBeUndefined();
      expect((sanitized as Record<string, unknown>).randomField).toBeUndefined();
    });

    it("3. strips sensitive headers, auth tokens, prompt contents, and stack traces", () => {
      const raw = {
        providerRequestId: "Bearer secret_api_key_12345", // sensitive value in allowlisted key
        authorization: "Bearer test-token",
        cookie: "session=123",
        prompt: "sensitive pedagogical input",
        student_name: "Juan Perez",
        stack_trace: "Error at line 40 ...",
      };

      const sanitized = sanitizeProviderMetadata(raw);
      // Key with sensitive value is stripped
      expect(sanitized.providerRequestId).toBeUndefined();
      // Sensitive keys are stripped
      expect((sanitized as Record<string, unknown>).authorization).toBeUndefined();
      expect((sanitized as Record<string, unknown>).cookie).toBeUndefined();
      expect((sanitized as Record<string, unknown>).prompt).toBeUndefined();
      expect((sanitized as Record<string, unknown>).student_name).toBeUndefined();
      expect((sanitized as Record<string, unknown>).stack_trace).toBeUndefined();
    });
  });

  describe("F. Normalized Failure Invariants & Retryability", () => {
    it("1. contains all 11 required failure categories", () => {
      expect(NORMALIZED_PROVIDER_FAILURE_CATEGORIES.length).toBe(11);
    });

    it("2. enforces that retryable and nonRetryable are strictly mutually exclusive for all categories", () => {
      const sampleErrors: Record<NormalizedProviderFailureCategory, Error> = {
        RATE_LIMIT: new Error("429 Too Many Requests"),
        TIMEOUT: new Error("ETIMEDOUT: Connection timed out"),
        PROVIDER_5XX: new Error("503 Service Unavailable"),
        TRANSPORT_NETWORK: new Error("fetch failed: ECONNRESET"),
        AUTH_CONFIGURATION: new Error("401 Unauthorized"),
        MODEL_NOT_FOUND_OR_RETIRED: new Error("404 Model not found"),
        REGION_OR_DEPLOYMENT_UNAVAILABLE: new Error("Region not supported"),
        INVALID_REQUEST: new Error("400 Bad Request: Invalid argument"),
        STRUCTURED_OUTPUT_FAILURE: new Error("SyntaxError: Unexpected token in JSON"),
        CONTENT_OR_SAFETY_BLOCK: new Error("Candidate blocked by safety policy"),
        UNKNOWN_PROVIDER_FAILURE: new Error("Unexpected error occurred"),
      };

      for (const [cat, err] of Object.entries(sampleErrors) as [NormalizedProviderFailureCategory, Error][]) {
        const failure = normalizeProviderError(err);
        expect(failure.category).toBe(cat);

        // Mutually exclusive: exactly one is true
        expect(failure.retryable !== failure.nonRetryable).toBe(true);
        expect(failure.retryable && failure.nonRetryable).toBe(false);
        expect(!failure.retryable && !failure.nonRetryable).toBe(false);

        // User facing message must not leak raw vendor details
        expect(failure.userFacingMessage).toBeDefined();
        expect(failure.userFacingMessage.length).toBeGreaterThan(5);
        expect(failure.userFacingMessage).not.toContain("SyntaxError");
      }
    });
  });

  describe("G. Product Gateway & Gemini Preservation", () => {
    it("1. runAiGateway fails closed on unimplemented non-Gemini provider", async () => {
      const invalidRequest: AiGatewayRequest = {
        provider: "mistral",
        operation: "report_generate",
        prompt: "test",
        persistMetrics: false,
        safetyMetadata: {
          safeContextApplied: true,
          dataSafetyCheckApplied: true,
          teacherReviewRequired: true,
        },
      };
      await expect(runAiGateway(invalidRequest)).rejects.toThrow(
        "Provider mistral is not currently supported for live execution by AI Gateway."
      );
    });

    it("2. runAiGateway rejects non-Gemini provider even if valid provider key", async () => {
      const invalidRequest: AiGatewayRequest = {
        provider: "openai",
        operation: "message_generate",
        prompt: "test",
        persistMetrics: false,
        safetyMetadata: {
          safeContextApplied: true,
          dataSafetyCheckApplied: true,
          teacherReviewRequired: true,
        },
      };
      await expect(runAiGateway(invalidRequest)).rejects.toThrow(
        "Provider openai is not currently supported for live execution by AI Gateway."
      );
    });

    it("3. preserves AI Operation Keys contract (22 operations)", () => {
      expect(AI_OPERATION_KEYS.length).toBe(22);
      expect(new Set(AI_OPERATION_KEYS).size).toBe(22);
    });
  });
});
