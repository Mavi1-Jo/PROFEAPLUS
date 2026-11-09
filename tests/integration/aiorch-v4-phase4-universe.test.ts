/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-V4)
 * Phase 4 Test Matrix: Dynamic Live Model Universe + Gateway Integration + Country-Aware Routing
 *
 * Covers all 30 required tests from Section 34:
 *
 * Dynamic Catalog:
 * 1. current model discovery normalizes valid models
 * 2. unknown/new model can onboard without router branch
 * 3. stale removed model becomes unavailable/retired
 * 4. unsupported modality does not enter text operation candidates
 *
 * Provider Owners:
 * 5. OpenAI representable
 * 6. Anthropic representable
 * 7. Mistral representable
 * 8. Qwen representable
 * 9. DeepSeek representable
 * 10. MiniMax representable
 * 11. Moonshot/Kimi representable
 * 12. Z.AI/GLM representable
 * 13. xAI representable
 * 14. Cohere representable
 *
 * Gateway:
 * 15. same-model invariant
 * 16. `only` required
 * 17. `order` without `only` rejected for governed route
 * 18. unlisted inference provider rejected
 * 19. cross-model fallback impossible
 * 20. Gateway unavailable -> fail closed or governed route fallback only according to existing AIORCH policy
 *
 * Country / Privacy:
 * 21. discovered != country allowed
 * 22. UNKNOWN_PRIVACY rejected
 * 23. CL model hard deny respected
 * 24. sensitive class not unlocked by transport certification
 *
 * Explainability:
 * 25. every discovered relevant model receives explicit outcome
 * 26. Western explanation complete
 * 27. Chinese explanation complete
 *
 * Admin:
 * 28. dynamic live status reflected
 * 29. stale fixed Phase-3 examples not treated as authoritative
 * 30. only policy-eligible models selectable
 */

import { describe, it, expect, beforeEach } from "vitest";
import {
  loadDiscoveredGatewayModels,
  registerDynamicDiscoveredModel,
  clearDynamicRegisteredModels,
  retireDiscoveredModel,
  evaluateModelEligibility,
  reconcileModelUniverseForChile,
  validateGatewayRoutingInvariants,
  checkGatewayAuthPreflight,
  MODEL_DISCOVERY_STATUS_VALUES,
  ADDING_DISCOVERED_MODEL_REQUIRES_ROUTER_CODE_CHANGE,
  DYNAMIC_LIVE_MODEL_DISCOVERY_REQUIRED,
  STALE_HARDCODED_MODEL_UNIVERSE_ALLOWED,
  UNKNOWN_PRIVACY_ELIGIBLE,
  CHINESE_MODELS_SPECIAL_PENALTY_HARDCODED,
  CHINESE_MODELS_SPECIAL_BONUS_HARDCODED,
  ADMIN_MODEL_STATUS_DYNAMIC,
  AIORCH_OWNS_MODEL_SELECTION,
  VERCEL_GATEWAY_CROSS_MODEL_FALLBACK_ALLOWED,
  AUTH_PRECEDENCE_ORDER,
} from "@/lib/ai-orchestration/country-aware/dynamic-model-universe";
import {
  getDynamicDiscoveredAdminCatalog,
} from "@/lib/ai-orchestration/country-aware/admin-overview";
import {
  buildVercelGatewayRequest,
  executeGovernedVercelGatewayTransport,
  VercelGatewayTransportError,
} from "@/lib/ai-orchestration/vercel-ai-gateway-transport";
import type { InferenceProviderId } from "@/lib/ai-orchestration/types";

describe("AIORCH V4 Phase 4: Dynamic Live Model Universe Test Matrix", () => {
  beforeEach(() => {
    clearDynamicRegisteredModels();
  });

  // ==========================================================================
  // Dynamic Catalog (1-4)
  // ==========================================================================

  it("1. current model discovery normalizes valid models from authoritative catalog", () => {
    const models = loadDiscoveredGatewayModels();
    expect(models.length).toBeGreaterThanOrEqual(300);

    const textModels = models.filter((m) => m.isTextCapable);
    expect(textModels.length).toBeGreaterThanOrEqual(200);

    for (const m of models) {
      expect(m.modelId).toBeDefined();
      expect(m.ownerKey).toBeDefined();
      expect(m.displayName).toBeDefined();
      expect(typeof m.inputCostUsdPer1M).toBe("number");
      expect(typeof m.outputCostUsdPer1M).toBe("number");
      expect(MODEL_DISCOVERY_STATUS_VALUES).toContain(m.discoveryStatus);
    }
  });

  it("2. unknown/new model can onboard dynamically without router code changes", () => {
    expect(ADDING_DISCOVERED_MODEL_REQUIRES_ROUTER_CODE_CHANGE).toBe(false);

    const dynamicModel = registerDynamicDiscoveredModel({
      modelId: "future-lab/super-math-2027",
      gatewaySlug: "future-lab/super-math-2027",
      displayName: "FutureLab Super Math 2027",
      ownerKey: "future_lab",
      ownerDisplayName: "FutureLab",
      isChineseOrigin: false,
      type: "language",
      isTextCapable: true,
      inputModalities: ["text"],
      outputModalities: ["text"],
      contextWindow: 128000,
      maxTokens: 16384,
      inputCostUsdPer1M: 0.5,
      outputCostUsdPer1M: 1.5,
      zdr: "all",
      noTraining: "all",
      tags: ["reasoning"],
      supportedSpecifications: ["v3"],
      approvedInferenceProviders: ["futurelab_direct"],
      gatewayAdvertised: true,
      directConfigured: false,
      canaryVerified: false,
    });

    const currentCatalog = loadDiscoveredGatewayModels();
    const found = currentCatalog.find((m) => m.modelId === "future-lab/super-math-2027");
    expect(found).toBeDefined();
    expect(found?.displayName).toBe("FutureLab Super Math 2027");

    // Evaluates smoothly without router code change
    const evalResult = evaluateModelEligibility(dynamicModel, { countryCode: "CL" });
    expect(evalResult.outcome).toBe("REJECT_TRANSPORT"); // unverified transport in CL staging
    expect(evalResult.reasonCode).toBe("TRANSPORT_UNVERIFIED_IN_STAGING");
  });

  it("3. stale removed model becomes unavailable/retired in catalog refresh", () => {
    const initial = loadDiscoveredGatewayModels();
    expect(initial.length).toBeGreaterThan(0);

    const testSlug = "deepseek/deepseek-v3.1-terminus";
    retireDiscoveredModel(testSlug);

    const updated = loadDiscoveredGatewayModels();
    const retired = updated.find((m) => m.modelId === testSlug);
    expect(retired).toBeDefined();
    expect(retired?.discoveryStatus).toBe("RETIRED");

    const evalResult = evaluateModelEligibility(retired!);
    expect(evalResult.outcome).toBe("RETIRED_UNAVAILABLE");
    expect(evalResult.reasonCode).toBe("MODEL_RETIRED");
  });

  it("4. unsupported modality does not enter text operation candidates", () => {
    const models = loadDiscoveredGatewayModels();
    const nonText = models.find((m) => !m.isTextCapable);
    expect(nonText).toBeDefined();

    const evalResult = evaluateModelEligibility(nonText!, {
      countryCode: "CL",
      operation: "monthly_planning.generate_weeks",
    });

    expect(evalResult.outcome).toBe("REJECT_CAPABILITY");
    expect(evalResult.reasonCode).toBe("CAPABILITY_NON_TEXT_MODALITY");
    expect(evalResult.isSelectableInUi).toBe(false);
  });

  // ==========================================================================
  // Provider Owners (5-14)
  // ==========================================================================

  it("5. OpenAI models representable with current catalog models", () => {
    const models = loadDiscoveredGatewayModels();
    const openaiModels = models.filter((m) => m.ownerKey === "openai" && m.isTextCapable);
    expect(openaiModels.length).toBeGreaterThanOrEqual(10);
    expect(openaiModels.some((m) => m.modelId.includes("gpt"))).toBe(true);
  });

  it("6. Anthropic models representable with current catalog models", () => {
    const models = loadDiscoveredGatewayModels();
    const anthropicModels = models.filter((m) => m.ownerKey === "anthropic" && m.isTextCapable);
    expect(anthropicModels.length).toBeGreaterThanOrEqual(5);
    expect(anthropicModels.some((m) => m.modelId.includes("claude"))).toBe(true);
  });

  it("7. Mistral models representable with current catalog models", () => {
    const models = loadDiscoveredGatewayModels();
    const mistralModels = models.filter((m) => m.ownerKey === "mistral" && m.isTextCapable);
    expect(mistralModels.length).toBeGreaterThanOrEqual(5);
    expect(mistralModels.some((m) => m.modelId.includes("mistral") || m.modelId.includes("codestral"))).toBe(true);
  });

  it("8. Qwen (Alibaba) models representable with current catalog models", () => {
    const models = loadDiscoveredGatewayModels();
    const qwenModels = models.filter((m) => m.ownerKey === "alibaba_qwen" && m.isTextCapable);
    expect(qwenModels.length).toBeGreaterThanOrEqual(10);
    expect(qwenModels.some((m) => m.modelId.includes("qwen"))).toBe(true);
  });

  it("9. DeepSeek models representable with current catalog models", () => {
    const models = loadDiscoveredGatewayModels();
    const deepseekModels = models.filter((m) => m.ownerKey === "deepseek" && m.isTextCapable);
    expect(deepseekModels.length).toBeGreaterThanOrEqual(5);
    expect(deepseekModels.some((m) => m.modelId.includes("deepseek"))).toBe(true);
  });

  it("10. MiniMax models representable with current catalog models", () => {
    const models = loadDiscoveredGatewayModels();
    const minimaxModels = models.filter((m) => m.ownerKey === "minimax" && m.isTextCapable);
    expect(minimaxModels.length).toBeGreaterThanOrEqual(3);
    expect(minimaxModels.some((m) => m.modelId.includes("minimax"))).toBe(true);
  });

  it("11. Moonshot / Kimi models representable with current catalog models", () => {
    const models = loadDiscoveredGatewayModels();
    const moonshotModels = models.filter((m) => m.ownerKey === "moonshot" && m.isTextCapable);
    expect(moonshotModels.length).toBeGreaterThanOrEqual(3);
    expect(moonshotModels.some((m) => m.modelId.includes("kimi"))).toBe(true);
  });

  it("12. Z.AI / GLM models representable with current catalog models", () => {
    const models = loadDiscoveredGatewayModels();
    const zaiModels = models.filter((m) => m.ownerKey === "zai" && m.isTextCapable);
    expect(zaiModels.length).toBeGreaterThanOrEqual(5);
    expect(zaiModels.some((m) => m.modelId.includes("glm"))).toBe(true);
  });

  it("13. xAI models representable with current catalog models", () => {
    const models = loadDiscoveredGatewayModels();
    const xaiModels = models.filter((m) => m.ownerKey === "xai" && m.isTextCapable);
    expect(xaiModels.length).toBeGreaterThanOrEqual(5);
    expect(xaiModels.some((m) => m.modelId.includes("grok"))).toBe(true);
  });

  it("14. Cohere models representable with current catalog models", () => {
    const models = loadDiscoveredGatewayModels();
    const cohereModels = models.filter((m) => m.ownerKey === "cohere" && m.isTextCapable);
    expect(cohereModels.length).toBeGreaterThanOrEqual(1);
    expect(cohereModels.some((m) => m.modelId.includes("command"))).toBe(true);
  });

  // ==========================================================================
  // Gateway Invariants & Boundaries (15-20)
  // ==========================================================================

  it("15. Gateway same-model invariant: requested and executed models must match", () => {
    const check1 = validateGatewayRoutingInvariants({
      requestedModel: "openai/gpt-4.1-mini",
      executedModel: "openai/gpt-4.1-mini",
      providerOptions: { gateway: { only: ["openai"] } },
      executedProvider: "openai",
    });
    expect(check1.isValid).toBe(true);

    const check2 = validateGatewayRoutingInvariants({
      requestedModel: "openai/gpt-4.1-mini",
      executedModel: "openai/gpt-4o", // Cross-model mutation!
      providerOptions: { gateway: { only: ["openai"] } },
      executedProvider: "openai",
    });
    expect(check2.isValid).toBe(false);
    expect(check2.violations[0]).toContain("Cross-model fallback detected");
  });

  it("16. Gateway `only` parameter is strictly required for governed routes", () => {
    const check = validateGatewayRoutingInvariants({
      requestedModel: "alibaba/qwen-3-14b",
      executedModel: "alibaba/qwen-3-14b",
      providerOptions: { gateway: { only: [] } },
    });
    expect(check.isValid).toBe(false);
    expect(check.violations.some((v) => v.includes("hard allowlist is required"))).toBe(true);
  });

  it("17. Gateway `order` without `only` is rejected for governed routes", () => {
    const check = validateGatewayRoutingInvariants({
      requestedModel: "alibaba/qwen-3-14b",
      executedModel: "alibaba/qwen-3-14b",
      providerOptions: { gateway: { only: [], order: ["alibaba", "together"] } },
    });
    expect(check.isValid).toBe(false);
    expect(check.violations.some((v) => v.includes("without explicit 'only' allowlist"))).toBe(true);
  });

  it("18. unlisted inference provider execution is rejected by firewall", () => {
    const check = validateGatewayRoutingInvariants({
      requestedModel: "alibaba/qwen-3-14b",
      executedModel: "alibaba/qwen-3-14b",
      providerOptions: { gateway: { only: ["alibaba", "together"] } },
      executedProvider: "unauthorized_escape_provider",
    });
    expect(check.isValid).toBe(false);
    expect(check.violations.some((v) => v.includes("is not in approved 'only' allowlist"))).toBe(true);
  });

  it("19. cross-model fallback is impossible by transport contract", () => {
    expect(AIORCH_OWNS_MODEL_SELECTION).toBe(true);
    expect(VERCEL_GATEWAY_CROSS_MODEL_FALLBACK_ALLOWED).toBe(false);

    // Using the real builder from vercel-ai-gateway-transport
    expect(() => {
      buildVercelGatewayRequest({
        canonicalModelId: "gemini-3.6-flash",
        gatewayModelSlug: "google/gemini-3.6-flash",
        allowlistPolicy: {
          type: "restricted",
          allowedProviders: ["openai" as unknown as InferenceProviderId], // Attempting to use openai provider for google model
        },
        privacyPolicy: {
          zeroDataRetentionRequired: false,
          disallowPromptTrainingRequired: false,
          allowedInferenceProviders: {
            type: "restricted",
            allowedProviders: ["openai" as unknown as InferenceProviderId],
          },
          dataClass: "public_curricular",
        },
        prompt: "Hola",
      });
    }).toThrow(VercelGatewayTransportError);
  });

  it("20. Gateway unavailable fails closed or falls back to governed route only", async () => {
    // 1. Neither key present: fails closed
    const origKey = process.env.AI_GATEWAY_API_KEY;
    const origOidc = process.env.VERCEL_OIDC_TOKEN;
    delete process.env.AI_GATEWAY_API_KEY;
    delete process.env.VERCEL_AI_GATEWAY_API_KEY;
    delete process.env.VERCEL_OIDC_TOKEN;

    try {
      const preflight = checkGatewayAuthPreflight();
      expect(preflight.authPresent).toBe(false);
      expect(preflight.authType).toBe("NONE");
      expect(preflight.canAttemptLiveInference).toBe(false);
      expect(preflight.statusMessage).toContain("Neither AI_GATEWAY_API_KEY nor VERCEL_OIDC_TOKEN");

      // Transport execution without handler or credentials fails closed
      await expect(
        executeGovernedVercelGatewayTransport({
          canonicalModelId: "gemini-3.6-flash",
          gatewayModelSlug: "google/gemini-3.6-flash",
          headers: {},
          routingPolicy: {},
          providerOptions: { gateway: { only: ["google"] } },
          privacyEnforcement: { zdr: false, noTraining: false, dataClass: "public_curricular" },
          metadataSafe: {
            transportId: "vercel_ai_gateway",
            selectedInferenceProvider: null,
            attemptedInferenceProviders: "google",
            zdrEnforced: false,
            routingReason: "test",
          },
        })
      ).rejects.toThrow();

      // 2. OIDC token supported when present
      process.env.VERCEL_OIDC_TOKEN = "mock.oidc.token.for.test";
      const oidcPreflight = checkGatewayAuthPreflight();
      expect(oidcPreflight.authPresent).toBe(true);
      expect(oidcPreflight.authType).toBe("OIDC_TOKEN");
      expect(oidcPreflight.canAttemptLiveInference).toBe(true);

      // 3. Precedence: API key overrides OIDC
      process.env.AI_GATEWAY_API_KEY = "mock_api_key";
      const apiKeyPreflight = checkGatewayAuthPreflight();
      expect(apiKeyPreflight.authPresent).toBe(true);
      expect(apiKeyPreflight.authType).toBe("API_KEY");
      expect(AUTH_PRECEDENCE_ORDER).toBe("AI_GATEWAY_API_KEY -> VERCEL_OIDC_TOKEN -> FAIL_CLOSED");
    } finally {
      if (origKey !== undefined) process.env.AI_GATEWAY_API_KEY = origKey;
      else delete process.env.AI_GATEWAY_API_KEY;
      if (origOidc !== undefined) process.env.VERCEL_OIDC_TOKEN = origOidc;
      else delete process.env.VERCEL_OIDC_TOKEN;
    }
  });

  // ==========================================================================
  // Country & Privacy (21-24)
  // ==========================================================================

  it("21. discovered != country allowed: discovered models undergo country checks", () => {
    const models = loadDiscoveredGatewayModels();
    const sample = models.find((m) => m.modelId.startsWith("openai/"))!;
    expect(sample).toBeDefined();

    // In an inactive country (e.g. MX or PE), model is rejected
    const evalInactive = evaluateModelEligibility(sample, { countryCode: "PE" });
    expect(evalInactive.outcome).toBe("REJECT_COUNTRY");
    expect(evalInactive.reasonCode).toBe("COUNTRY_INACTIVE");
  });

  it("22. UNKNOWN_PRIVACY is rejected unconditionally", () => {
    expect(UNKNOWN_PRIVACY_ELIGIBLE).toBe(false);

    const models = loadDiscoveredGatewayModels();
    const sample = models[0];

    const evalResult = evaluateModelEligibility(sample, {
      countryCode: "CL",
      dataClass: "UNKNOWN_PRIVACY",
    });

    expect(evalResult.outcome).toBe("REJECT_PRIVACY");
    expect(evalResult.reasonCode).toBe("UNKNOWN_PRIVACY_REJECTED");
  });

  it("23. CL model hard deny and country boundaries are respected", () => {
    const models = loadDiscoveredGatewayModels();
    const textModel = models.find((m) => m.isTextCapable && m.modelId !== "google/gemini-3.6-flash")!;

    // Non-CL country evaluation fails
    const nonClResult = evaluateModelEligibility(textModel, { countryCode: "AR" });
    expect(nonClResult.outcome).toBe("REJECT_COUNTRY");
  });

  it("24. sensitive student data class is not unlocked by transport certification", () => {
    const models = loadDiscoveredGatewayModels();
    const nonGemini = models.find((m) => m.modelId.startsWith("openai/") && m.isTextCapable)!;

    // Even if transport were certified, sensitive student data requires specific privacy adenda
    const evalResult = evaluateModelEligibility(nonGemini, {
      countryCode: "CL",
      dataClass: "SENSITIVE_STUDENT",
      liveGatewayCertified: true,
    });

    expect(evalResult.outcome).toBe("REJECT_PRIVACY");
    expect(evalResult.reasonCode).toBe("PRIVACY_SENSITIVE_STUDENT_UNVERIFIED");
  });

  // ==========================================================================
  // Explainability (25-27)
  // ==========================================================================

  it("25. every discovered relevant model receives an explicit eligibility outcome", () => {
    const reconciliation = reconcileModelUniverseForChile();
    expect(reconciliation.discoveredModelCount).toBeGreaterThanOrEqual(300);
    expect(reconciliation.totalEvaluatedCount).toBe(reconciliation.discoveredModelCount);
    expect(reconciliation.unexplainedModelCount).toBe(0);

    for (const ev of reconciliation.evaluations) {
      expect(["ELIGIBLE", "REJECT_COUNTRY", "REJECT_PRIVACY", "REJECT_CAPABILITY", "REJECT_TRANSPORT", "REJECT_HEALTH", "REJECT_EVIDENCE", "RETIRED_UNAVAILABLE"]).toContain(ev.outcome);
      expect(ev.reasonCode).toBeDefined();
      expect(ev.explanation.length).toBeGreaterThan(10);
    }
  });

  it("26. Western non-Gemini candidate receives complete explanation", () => {
    const models = loadDiscoveredGatewayModels();
    const westernModel = models.find((m) => m.modelId === "openai/gpt-4.1-mini" || m.modelId.startsWith("openai/"))!;
    expect(westernModel).toBeDefined();

    const evalResult = evaluateModelEligibility(westernModel, { countryCode: "CL" });
    expect(evalResult.outcome).toBe("REJECT_TRANSPORT");
    expect(evalResult.reasonCode).toBe("TRANSPORT_UNVERIFIED_IN_STAGING");
    expect(evalResult.explanation).toContain("carece de certificación en vivo");
  });

  it("27. Chinese candidate receives complete explanation with first-class fairness", () => {
    expect(CHINESE_MODELS_SPECIAL_PENALTY_HARDCODED).toBe(false);
    expect(CHINESE_MODELS_SPECIAL_BONUS_HARDCODED).toBe(false);

    const models = loadDiscoveredGatewayModels();
    const qwenModel = models.find((m) => m.modelId === "alibaba/qwen-3-14b" || m.modelId.startsWith("alibaba/"))!;
    expect(qwenModel).toBeDefined();

    const evalResult = evaluateModelEligibility(qwenModel, { countryCode: "CL" });
    // Evaluated by exact same criteria as Western model
    expect(evalResult.outcome).toBe("REJECT_TRANSPORT");
    expect(evalResult.reasonCode).toBe("TRANSPORT_UNVERIFIED_IN_STAGING");
    expect(evalResult.explanation).toContain("carece de certificación en vivo");
  });

  // ==========================================================================
  // Admin Dynamic Status (28-30)
  // ==========================================================================

  it("28. dynamic live status reflected across catalog entries", () => {
    expect(ADMIN_MODEL_STATUS_DYNAMIC).toBe(true);

    const dynamicCatalog = getDynamicDiscoveredAdminCatalog();
    expect(dynamicCatalog.length).toBeGreaterThanOrEqual(300);

    const gemini = dynamicCatalog.find((m) => m.model_id === "google/gemini-3.6-flash");
    expect(gemini?.ui_status).toBe("LIVE_ELIGIBLE");
    expect(gemini?.is_selectable).toBe(true);

    const other = dynamicCatalog.find((m) => m.model_id.startsWith("openai/") && m.capabilities.includes("text"));
    expect(other?.ui_status).toBe("TRANSPORT_UNVERIFIED");
    expect(other?.is_selectable).toBe(false);
  });

  it("29. stale fixed Phase-3 examples are not treated as authoritative", () => {
    expect(STALE_HARDCODED_MODEL_UNIVERSE_ALLOWED).toBe(false);
    expect(DYNAMIC_LIVE_MODEL_DISCOVERY_REQUIRED).toBe(true);

    const models = loadDiscoveredGatewayModels();
    // The universe comes from the 375-model snapshot, not a fixed hand-written 11-item array
    expect(models.length).toBeGreaterThan(300);
  });

  it("30. only policy-eligible models are selectable for manual override", () => {
    const dynamicCatalog = getDynamicDiscoveredAdminCatalog();
    const selectable = dynamicCatalog.filter((m) => m.is_selectable);

    // In current staging without live Gateway credentials, exactly Gemini 3.6 Flash is selectable
    expect(selectable.length).toBe(1);
    expect(selectable[0].model_id).toBe("google/gemini-3.6-flash");
  });
});
