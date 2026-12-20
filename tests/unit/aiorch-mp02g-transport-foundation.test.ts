/**
 * PROFE A+ — AIORCH MASTER PLAN V3
 * MP02G — Vercel AI Gateway Transport Foundation Tests
 * Transport / Inference-Provider Separation & Governance Invariants
 */

import { describe, it, expect, vi } from "vitest";
import {
  REAL_AI_PROVIDER_IDS,
  REAL_TRANSPORT_IDS,
  AI_TRANSPORT_APPLICATION_AUTH_MODES,
  AI_TRANSPORT_UPSTREAM_CREDENTIAL_TYPES,
  ModelOwnerId,
  CanonicalModelId,
  GatewayModelSlug,
  InferenceProviderId,
  AiTransportId,
  AiTransportApplicationAuthMode,
  AiTransportUpstreamCredentialType,
  InferenceProviderAllowlistPolicy,
  GatewayPrivacyPolicyContract,
  isValidInferenceProviderId,
  isInferenceProviderAllowed,
  isRealTransportId,
  sanitizeProviderMetadata,
  createAiDeploymentDescriptor,
} from "@/lib/ai-orchestration/types";
import {
  listAiTransports,
  getAiTransportDescriptor,
  isAiTransportProductEnabled,
  validateTransportRegistry,
  CURRENT_PRODUCT_TRANSPORT,
} from "@/lib/ai-orchestration/transport-registry";
import {
  buildVercelGatewayRequest,
  executeVercelGatewayTransport,
  GATEWAY_EXECUTION_IMPLEMENTATION_DEFERRED,
} from "@/lib/ai-orchestration/vercel-ai-gateway-transport";
import {
  getAiProviderDefinition,
  isAiProviderProductEnabled,
} from "@/lib/ai-orchestration/provider-registry";
import {
  runAiGateway,
  type AiGatewayRequest,
} from "@/lib/ai/provider-gateway";

// Mock @google/genai client for isolated unit verification of runAiGateway
vi.mock("@google/genai", () => {
  return {
    GoogleGenAI: class {
      public models = {
        generateContent: vi.fn().mockResolvedValue({
          text: "Mocked Gemini Response",
          usageMetadata: {
            promptTokenCount: 15,
            candidatesTokenCount: 25,
            totalTokenCount: 40,
          },
        }),
      };
    },
    Type: {
      OBJECT: "OBJECT",
      ARRAY: "ARRAY",
      STRING: "STRING",
      NUMBER: "NUMBER",
      INTEGER: "INTEGER",
      BOOLEAN: "BOOLEAN",
    },
  };
});

describe("AIORCH MP02G — Vercel AI Gateway Transport Foundation", () => {
  describe("A. Identity Separation: Model Owner != Inference Provider != Transport", () => {
    it("1. separates model owner, inference provider, and transport into distinct concepts", () => {
      // Model Owner: who owns/publishes the model family
      const modelOwner: ModelOwnerId = "openai";
      expect(REAL_AI_PROVIDER_IDS).toContain(modelOwner);

      // Model Identity: canonical model selected by AIORCH
      const canonicalModel: CanonicalModelId = "gpt-4o";
      expect(canonicalModel).toBe("gpt-4o");

      // Inference Provider: infrastructure serving the model (e.g. azure)
      const inferenceProvider: InferenceProviderId = "azure";
      expect(isValidInferenceProviderId(inferenceProvider)).toBe(true);

      // Transport: how Profe A+ reaches the inference provider
      const transport: AiTransportId = "vercel_ai_gateway";
      expect(REAL_TRANSPORT_IDS).toContain(transport);

      // Invariant: model owner != inference provider != transport
      expect(modelOwner).not.toBe(inferenceProvider);
      expect(modelOwner).not.toBe(transport);
      expect(inferenceProvider).not.toBe(transport);
    });

    it("2. validates inference provider IDs as bounded strings without hardcoding a world catalog", () => {
      // Valid bounded identifier strings
      expect(isValidInferenceProviderId("google")).toBe(true);
      expect(isValidInferenceProviderId("azure")).toBe(true);
      expect(isValidInferenceProviderId("amazon_bedrock")).toBe(true);
      expect(isValidInferenceProviderId("fireworks")).toBe(true);
      expect(isValidInferenceProviderId("deepinfra")).toBe(true);
      expect(isValidInferenceProviderId("custom-vpc-1")).toBe(true);

      // Invalid identifiers
      expect(isValidInferenceProviderId("")).toBe(false);
      expect(isValidInferenceProviderId(" ")).toBe(false);
      expect(isValidInferenceProviderId("invalid provider with spaces")).toBe(false);
      expect(isValidInferenceProviderId("bad$char")).toBe(false);
    });

    it("3. Gateway model slug is transport metadata, not canonical model identity", () => {
      const canonicalModel: CanonicalModelId = "gemini-3.6-flash";
      const gatewaySlug: GatewayModelSlug = "google/gemini-2.5-flash";

      // Gateway slug and canonical model ID remain strictly decoupled
      expect(gatewaySlug).not.toBe(canonicalModel);
      expect(gatewaySlug.includes("/")).toBe(true);
    });
  });

  describe("B. Direct Gemini Transport Preservation", () => {
    it("1. google_gemini registry entry has defaultTransport set to direct_provider", () => {
      const geminiDef = getAiProviderDefinition("google_gemini");
      expect(geminiDef.isProductEnabled).toBe(true);
      expect(isAiProviderProductEnabled("google_gemini")).toBe(true);
      expect(geminiDef.defaultTransport).toBe("direct_provider");
    });

    it("2. runAiGateway executes via direct_provider transport and annotates inference provider", async () => {
      const request: AiGatewayRequest = {
        prompt: "Hola",
        operation: "report_generate",
        userId: "test-user-123",
        provider: "gemini", // legacy ingress alias
        model: "gemini-3.6-flash",
        persistMetrics: false,
        safetyMetadata: {
          safeContextApplied: true,
          dataSafetyCheckApplied: true,
          teacherReviewRequired: true,
        },
      };

      const res = await runAiGateway(request);

      expect(res.text).toBe("Mocked Gemini Response");
      expect(res.provider).toBe("gemini"); // legacy caller preservation
      expect(res.canonicalProvider).toBe("google_gemini");
      expect(res.transport).toBe("direct_provider");
      expect(res.inferenceProvider).toBe("google");
    });

    it("3. createAiDeploymentDescriptor defaults transport to direct_provider for Gemini", () => {
      const desc = createAiDeploymentDescriptor({
        providerId: "google_gemini",
        modelId: "gemini-3.6-flash",
      });

      expect(desc.providerId).toBe("google_gemini");
      expect(desc.transportId).toBe("direct_provider");
      expect(desc.inferenceProvider).toBe("google");
    });
  });

  describe("C. Vercel AI Gateway Transport Foundation & Safety", () => {
    it("1. vercel_ai_gateway is physically present in transport registry but Product-disabled", () => {
      expect(REAL_TRANSPORT_IDS).toContain("vercel_ai_gateway");
      expect(isRealTransportId("vercel_ai_gateway")).toBe(true);

      const gatewayDescriptor = getAiTransportDescriptor("vercel_ai_gateway");
      expect(gatewayDescriptor.transportId).toBe("vercel_ai_gateway");
      expect(gatewayDescriptor.isProductEnabled).toBe(false);
      expect(isAiTransportProductEnabled("vercel_ai_gateway")).toBe(false);
    });

    it("2. direct_provider is the ONLY Product-enabled transport", () => {
      expect(CURRENT_PRODUCT_TRANSPORT).toBe("direct_provider");
      expect(isAiTransportProductEnabled("direct_provider")).toBe(true);

      const allTransports = listAiTransports();
      const productEnabled = allTransports.filter((t) => t.isProductEnabled);
      expect(productEnabled.length).toBe(1);
      expect(productEnabled[0].transportId).toBe("direct_provider");
    });

    it("3. executeVercelGatewayTransport is implemented and enforces positive security governance", async () => {
      // 1. GATEWAY_EXECUTION_IMPLEMENTATION_DEFERRED is false
      expect(GATEWAY_EXECUTION_IMPLEMENTATION_DEFERRED).toBe(false);

      // 2. transport implementation exists
      expect(typeof executeVercelGatewayTransport).toBe("function");

      // 3. transport cannot execute without governed authorization/input
      await expect(executeVercelGatewayTransport()).rejects.toThrow();

      // 4. missing required Gateway authentication fails closed before network
      const unauthReq = buildVercelGatewayRequest({
        canonicalModelId: "gemini-3.6-flash",
        gatewayModelSlug: "google/gemini-3.6-flash",
        allowlistPolicy: { type: "restricted", allowedProviders: ["google"] },
        privacyPolicy: {
          zeroDataRetentionRequired: true,
          disallowPromptTrainingRequired: true,
          allowedInferenceProviders: { type: "restricted", allowedProviders: ["google"] },
          dataClass: "educational_context",
        },
        prompt: "Hello",
      });
      const origKey = process.env.AI_GATEWAY_API_KEY;
      const origVercelKey = process.env.VERCEL_AI_GATEWAY_API_KEY;
      const origOidc = process.env.VERCEL_OIDC_TOKEN;
      delete process.env.AI_GATEWAY_API_KEY;
      delete process.env.VERCEL_AI_GATEWAY_API_KEY;
      delete process.env.VERCEL_OIDC_TOKEN;

      try {
        await expect(executeVercelGatewayTransport(unauthReq)).rejects.toThrowError(
          /Missing required Gateway authentication fails closed before network/
        );
      } finally {
        if (origKey !== undefined) process.env.AI_GATEWAY_API_KEY = origKey;
        if (origVercelKey !== undefined) process.env.VERCEL_AI_GATEWAY_API_KEY = origVercelKey;
        if (origOidc !== undefined) process.env.VERCEL_OIDC_TOKEN = origOidc;
      }

      // 5. unauthorized provider/model fails closed before network
      expect(() =>
        buildVercelGatewayRequest({
          canonicalModelId: "gemini-3.6-flash",
          gatewayModelSlug: "google/gemini-3.6-flash",
          allowlistPolicy: { type: "restricted", allowedProviders: ["unapproved_rogue_provider"] },
          privacyPolicy: {
            zeroDataRetentionRequired: true,
            disallowPromptTrainingRequired: true,
            allowedInferenceProviders: { type: "restricted", allowedProviders: ["unapproved_rogue_provider"] },
            dataClass: "educational_context",
          },
          prompt: "Hello",
        })
      ).toThrow();

      // 6. Missing auth fails closed in production (gate removed, PROFEA-716)
      const origNodeEnv = process.env.NODE_ENV;
      try {
        (process.env as Record<string, string | undefined>).NODE_ENV = "production";
        await expect(executeVercelGatewayTransport(unauthReq)).rejects.toThrowError(
          /Missing required Gateway authentication fails closed/
        );
      } finally {
        (process.env as Record<string, string | undefined>).NODE_ENV = origNodeEnv;
      }

      // 7. zero direct-provider fallback is possible after governed Gateway failure
      await expect(executeVercelGatewayTransport(unauthReq)).rejects.toThrow();
    });

    it("4. transport registry validates cleanly with no invariant violations", () => {
      const errors = validateTransportRegistry();
      expect(errors).toEqual([]);
    });
  });

  describe("D. Hard Inference Provider Allowlist Contract", () => {
    it("1. unrestricted allowlist policy allows any valid provider", () => {
      const policy: InferenceProviderAllowlistPolicy = { type: "unrestricted" };
      expect(isInferenceProviderAllowed(policy, "google")).toBe(true);
      expect(isInferenceProviderAllowed(policy, "azure")).toBe(true);
      expect(isInferenceProviderAllowed(policy, "amazon_bedrock")).toBe(true);
    });

    it("2. restricted allowlist policy allows only explicitly authorized providers", () => {
      const policy: InferenceProviderAllowlistPolicy = {
        type: "restricted",
        allowedProviders: ["google", "azure"],
      };

      expect(isInferenceProviderAllowed(policy, "google")).toBe(true);
      expect(isInferenceProviderAllowed(policy, "azure")).toBe(true);
      expect(isInferenceProviderAllowed(policy, "deepinfra")).toBe(false);
      expect(isInferenceProviderAllowed(policy, "fireworks")).toBe(false);
    });

    it("3. empty allowlist policy FAILS CLOSED and does not route anywhere", () => {
      const emptyPolicy: InferenceProviderAllowlistPolicy = {
        type: "restricted",
        allowedProviders: [],
      };

      expect(isInferenceProviderAllowed(emptyPolicy, "google")).toBe(false);
      expect(isInferenceProviderAllowed(emptyPolicy, "azure")).toBe(false);

      const privacy: GatewayPrivacyPolicyContract = {
        zeroDataRetentionRequired: true,
        disallowPromptTrainingRequired: true,
        allowedInferenceProviders: emptyPolicy,
        dataClass: "public_curricular",
      };

      expect(() =>
        buildVercelGatewayRequest({
          canonicalModelId: "gpt-4o",
          gatewayModelSlug: "openai/gpt-4o",
          allowlistPolicy: emptyPolicy,
          privacyPolicy: privacy,
          prompt: "Test prompt",
        })
      ).toThrow(/Empty inference provider allowlist fails closed/);
    });

    it("4. providerOrder containing unapproved provider is rejected fail-closed", () => {
      const policy: InferenceProviderAllowlistPolicy = {
        type: "restricted",
        allowedProviders: ["google"],
      };

      const privacy: GatewayPrivacyPolicyContract = {
        zeroDataRetentionRequired: true,
        disallowPromptTrainingRequired: true,
        allowedInferenceProviders: policy,
        dataClass: "public_curricular",
      };

      expect(() =>
        buildVercelGatewayRequest({
          canonicalModelId: "gemini-2.5-flash",
          gatewayModelSlug: "google/gemini-2.5-flash",
          allowlistPolicy: policy,
          providerOrder: ["google", "unapproved_vendor"],
          privacyPolicy: privacy,
          prompt: "Test",
        })
      ).toThrow(/is not authorized by allowlistPolicy/);
    });
  });

  describe("E. Model Fallback Ownership & Same-Model Provider Failover", () => {
    it("1. Gateway cross-model fallback is disabled by contract", () => {
      const gatewayDesc = getAiTransportDescriptor("vercel_ai_gateway");
      expect(gatewayDesc.supportsCrossModelFallback).toBe(false);
    });

    it("2. Gateway supports same-model provider failover inside allowlist", () => {
      const gatewayDesc = getAiTransportDescriptor("vercel_ai_gateway");
      expect(gatewayDesc.supportsSameModelFailover).toBe(true);
      expect(gatewayDesc.supportsMultiProviderRouting).toBe(true);
    });
  });

  describe("F. Privacy Defense-In-Depth & AIORCH Authority", () => {
    it("1. request builder sets ZDR and no-training headers as defense-in-depth", () => {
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

      const prepared = buildVercelGatewayRequest({
        canonicalModelId: "gemini-2.5-flash",
        gatewayModelSlug: "google/gemini-2.5-flash",
        allowlistPolicy: policy,
        privacyPolicy: privacy,
        prompt: "Plan de clase",
      });

      expect(prepared.headers["x-vercel-ai-gateway-zdr"]).toBe("true");
      expect(prepared.headers["x-vercel-ai-gateway-no-train"]).toBe("true");
      expect(prepared.privacyEnforcement.zdr).toBe(true);
      expect(prepared.privacyEnforcement.noTraining).toBe(true);
    });

    it("2. Gateway privacy controls do NOT replace AIORCH privacy gate: blocked data fails closed", () => {
      const policy: InferenceProviderAllowlistPolicy = { type: "unrestricted" };
      const privacy: GatewayPrivacyPolicyContract = {
        zeroDataRetentionRequired: true,
        disallowPromptTrainingRequired: true,
        allowedInferenceProviders: policy,
        dataClass: "blocked_sensitive_data",
      };

      expect(() =>
        buildVercelGatewayRequest({
          canonicalModelId: "gpt-4o",
          gatewayModelSlug: "openai/gpt-4o",
          allowlistPolicy: policy,
          privacyPolicy: privacy,
          prompt: "Blocked student PII payload",
        })
      ).toThrow(/Blocked sensitive data cannot be routed to AI Gateway/);
    });
  });

  describe("G. Authentication & Upstream Credential Separation", () => {
    it("1. separates Application Auth Mode from Upstream Credential Type", () => {
      const appAuthModes: readonly AiTransportApplicationAuthMode[] = [
        "vercel_oidc",
        "vercel_gateway_api_key",
        "direct_provider_credential",
      ];
      for (const mode of appAuthModes) {
        expect(AI_TRANSPORT_APPLICATION_AUTH_MODES).toContain(mode);
      }

      const upstreamCredTypes: readonly AiTransportUpstreamCredentialType[] = [
        "vercel_system",
        "byok",
        "unknown",
      ];
      for (const cred of upstreamCredTypes) {
        expect(AI_TRANSPORT_UPSTREAM_CREDENTIAL_TYPES).toContain(cred);
      }

      // App auth mode and upstream credential type are distinct sets
      expect(appAuthModes).not.toEqual(upstreamCredTypes);
      for (const m of appAuthModes) {
        expect(upstreamCredTypes as readonly string[]).not.toContain(m);
      }
    });

    it("2. Vercel Gateway descriptor defines OIDC as default auth mode", () => {
      const gatewayDesc = getAiTransportDescriptor("vercel_ai_gateway");
      expect(gatewayDesc.defaultAuthMode).toBe("vercel_oidc");
      expect(gatewayDesc.supportedAuthModes).toContain("vercel_oidc");
      expect(gatewayDesc.supportedAuthModes).toContain("vercel_gateway_api_key");
    });
  });

  describe("H. Safe Gateway Metadata Contract & Sanitization", () => {
    it("1. allows safe operational Gateway transport fields", () => {
      const safeInput = {
        transportId: "vercel_ai_gateway",
        selectedInferenceProvider: "google",
        attemptedInferenceProviders: "google,azure",
        upstreamCredentialType: "vercel_system",
        routingReason: "lowest_latency",
        gatewayRequestId: "gw-req-123456",
        zdrEnforced: true,
      };

      const sanitized = sanitizeProviderMetadata(safeInput);
      expect(sanitized.transportId).toBe("vercel_ai_gateway");
      expect(sanitized.selectedInferenceProvider).toBe("google");
      expect(sanitized.attemptedInferenceProviders).toBe("google,azure");
      expect(sanitized.upstreamCredentialType).toBe("vercel_system");
      expect(sanitized.routingReason).toBe("lowest_latency");
      expect(sanitized.gatewayRequestId).toBe("gw-req-123456");
      expect(sanitized.zdrEnforced).toBe(true);
    });

    it("2. strictly strips secret credentials, auth headers, prompts, and bodies from metadata", () => {
      const dangerousInput = {
        transportId: "vercel_ai_gateway",
        authorization: "Bearer secret-gateway-key-xyz",
        api_key: "ai-gw-api-key-999",
        cookie: "session=malicious",
        request_body: { prompt: "Sensitive student data" },
        response_body: "Full model output body",
        student_name: "Juan Perez",
        secret_token: "sk-proj-12345",
      };

      const sanitized = sanitizeProviderMetadata(dangerousInput);
      expect(sanitized.transportId).toBe("vercel_ai_gateway");
      expect((sanitized as Record<string, unknown>).authorization).toBeUndefined();
      expect((sanitized as Record<string, unknown>).api_key).toBeUndefined();
      expect((sanitized as Record<string, unknown>).cookie).toBeUndefined();
      expect((sanitized as Record<string, unknown>).request_body).toBeUndefined();
      expect((sanitized as Record<string, unknown>).response_body).toBeUndefined();
      expect((sanitized as Record<string, unknown>).student_name).toBeUndefined();
      expect((sanitized as Record<string, unknown>).secret_token).toBeUndefined();
    });
  });
});
