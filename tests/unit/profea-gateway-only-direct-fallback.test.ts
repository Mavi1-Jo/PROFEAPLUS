import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Gateway-only (owner decision): direct Gemini is development-only; staging/production use the Gateway.
const mockGenerateContent = vi.fn();
vi.mock("@google/genai", () => ({
  Type: { OBJECT: "OBJECT", ARRAY: "ARRAY", STRING: "STRING", NUMBER: "NUMBER", INTEGER: "INTEGER", BOOLEAN: "BOOLEAN" },
  GoogleGenAI: vi.fn().mockImplementation(function () {
    return { models: { generateContent: mockGenerateContent } };
  }),
}));
vi.mock("@/lib/ai/ai-metrics-persistence", () => ({
  persistAiGatewayMetricsSafe: vi.fn().mockResolvedValue({ ok: true }),
}));

import {
  isDirectGeminiFallbackAllowed,
  runAiGateway,
  AiGatewayDirectFallbackDisabledError,
} from "@/lib/ai/provider-gateway";
import {
  CANONICAL_GATEWAY_MODEL_CATALOG,
  executeGovernedVercelGatewayTransport,
  buildVercelGatewayRequest,
  registerGatewayTestHandler,
  clearGatewayTestHandlers,
} from "@/lib/ai-orchestration/vercel-ai-gateway-transport";

const SAFE = { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true };
const GATEWAY_ENV = [
  "AI_GATEWAY_API_KEY", "VERCEL_AI_GATEWAY_API_KEY", "AI_GATEWAY_KEY", "VERCEL_AI_GATEWAY_KEY",
  "AI_GATEWAY_TOKEN", "VERCEL_OIDC_TOKEN", "ENABLE_VERCEL_AI_GATEWAY",
];

describe("direct Gemini fallback gate", () => {
  let saved: NodeJS.ProcessEnv;
  beforeEach(() => {
    saved = { ...process.env };
    mockGenerateContent.mockReset();
    for (const k of GATEWAY_ENV) delete process.env[k];
    delete process.env.VERCEL_ENV;
    delete process.env.AI_DIRECT_GEMINI_FALLBACK;
  });
  afterEach(() => {
    process.env = saved;
    clearGatewayTestHandlers();
  });

  it("is allowed in test/local runtime, explicit flag or not", () => {
    expect(isDirectGeminiFallbackAllowed()).toBe(true);
    process.env.AI_DIRECT_GEMINI_FALLBACK = "true";
    expect(isDirectGeminiFallbackAllowed()).toBe(true);
  });

  it("can be force-disabled with AI_DIRECT_GEMINI_FALLBACK=false", () => {
    process.env.AI_DIRECT_GEMINI_FALLBACK = "false";
    expect(isDirectGeminiFallbackAllowed()).toBe(false);
  });

  it.each(["production", "preview"])("is never allowed when VERCEL_ENV=%s, even with the flag", (env) => {
    process.env.VERCEL_ENV = env;
    process.env.AI_DIRECT_GEMINI_FALLBACK = "true";
    expect(isDirectGeminiFallbackAllowed()).toBe(false);
  });

  it.each(["production", "preview"])("%s without Gateway credentials fails closed and never calls Gemini", async (env) => {
    process.env.VERCEL_ENV = env;
    mockGenerateContent.mockResolvedValue({ text: "must not be used" });
    await expect(
      runAiGateway({ operation: "style_generate", prompt: "x", safetyMetadata: SAFE, userId: "u" }),
    ).rejects.toBeInstanceOf(AiGatewayDirectFallbackDisabledError);
    expect(mockGenerateContent).not.toHaveBeenCalled();
  });

  it("production with Gateway credentials uses the Gateway and never direct Gemini", async () => {
    process.env.VERCEL_ENV = "production";
    process.env.AI_GATEWAY_API_KEY = "test-dummy-gateway-credential"; // dummy, non-secret
    const handler = vi.fn().mockResolvedValue({ text: "via gateway", selectedInferenceProvider: "google" });
    registerGatewayTestHandler(handler);
    const res = await runAiGateway({ operation: "style_generate", prompt: "x", safetyMetadata: SAFE, userId: "u" });
    expect(res.text).toBe("via gateway");
    expect(res.transport).toBe("vercel_ai_gateway");
    expect(handler).toHaveBeenCalledTimes(1);
    expect(mockGenerateContent).not.toHaveBeenCalled();
  });
});

describe("Gateway transport readiness for product models and usage", () => {
  it("gemini-3.7-flash (report graph) is in the canonical catalog with the approved providers", () => {
    const entry = CANONICAL_GATEWAY_MODEL_CATALOG["gemini-3.7-flash"];
    expect(entry.gatewayModelSlug).toBe("google/gemini-3.7-flash");
    expect(entry.approvedInferenceProviders).toEqual(["google", "vertex"]);
  });

  it("maps cached and reasoning tokens from Gateway usage details", async () => {
    const realFetch = globalThis.fetch;
    process.env.AI_GATEWAY_API_KEY = "test-dummy-gateway-credential"; // dummy, non-secret
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          model: "google/gemini-3.7-flash",
          provider: "google",
          choices: [{ message: { content: "ok" } }],
          usage: {
            prompt_tokens: 100,
            completion_tokens: 40,
            total_tokens: 140,
            prompt_tokens_details: { cached_tokens: 30 },
            completion_tokens_details: { reasoning_tokens: 12 },
          },
        }),
        { status: 200 },
      )) as typeof fetch;
    try {
      const req = buildVercelGatewayRequest({
        canonicalModelId: "gemini-3.7-flash",
        gatewayModelSlug: "google/gemini-3.7-flash",
        allowlistPolicy: { type: "restricted", allowedProviders: ["google"] },
        providerOrder: ["google"],
        privacyPolicy: {
          zeroDataRetentionRequired: false,
          disallowPromptTrainingRequired: false,
          allowedInferenceProviders: { type: "restricted", allowedProviders: ["google"] },
          dataClass: "educational_context",
        },
        prompt: "hola",
      });
      const res = await executeGovernedVercelGatewayTransport(req);
      expect(res.usageMetadata).toMatchObject({
        promptTokenCount: 100,
        candidatesTokenCount: 40,
        cachedContentTokenCount: 30,
        thoughtsTokenCount: 12,
      });
    } finally {
      globalThis.fetch = realFetch;
      delete process.env.AI_GATEWAY_API_KEY;
    }
  });
});

describe("Gateway transport carries ephemeral images", () => {
  it("sends images as OpenAI-compatible data-URI content parts and nothing else is persisted", async () => {
    const realFetch = globalThis.fetch;
    process.env.AI_GATEWAY_API_KEY = "test-dummy-gateway-credential"; // dummy, non-secret
    let sentBody: { messages: Array<{ role: string; content: unknown }> } | null = null;
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      sentBody = JSON.parse(String(init?.body));
      return new Response(
        JSON.stringify({ model: "google/gemini-3.7-flash", provider: "google", choices: [{ message: { content: "ok" } }] }),
        { status: 200 },
      );
    }) as typeof fetch;
    try {
      const req = buildVercelGatewayRequest({
        canonicalModelId: "gemini-3.7-flash",
        gatewayModelSlug: "google/gemini-3.7-flash",
        allowlistPolicy: { type: "restricted", allowedProviders: ["google"] },
        providerOrder: ["google"],
        privacyPolicy: {
          zeroDataRetentionRequired: false,
          disallowPromptTrainingRequired: false,
          allowedInferenceProviders: { type: "restricted", allowedProviders: ["google"] },
          dataClass: "educational_context",
        },
        prompt: "Describe",
        images: [{ mimeType: "image/png", data: "aGVsbG8=" }],
      });
      await executeGovernedVercelGatewayTransport(req);
      const userMessage = sentBody!.messages.find((m) => m.role === "user")!;
      expect(userMessage.content).toEqual([
        { type: "text", text: "Describe" },
        { type: "image_url", image_url: { url: "data:image/png;base64,aGVsbG8=" } },
      ]);
    } finally {
      globalThis.fetch = realFetch;
      delete process.env.AI_GATEWAY_API_KEY;
    }
  });

  it("text-only requests keep the plain string content", async () => {
    const realFetch = globalThis.fetch;
    process.env.AI_GATEWAY_API_KEY = "test-dummy-gateway-credential"; // dummy, non-secret
    let sentBody: { messages: Array<{ role: string; content: unknown }> } | null = null;
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      sentBody = JSON.parse(String(init?.body));
      return new Response(
        JSON.stringify({ model: "google/gemini-3.7-flash", provider: "google", choices: [{ message: { content: "ok" } }] }),
        { status: 200 },
      );
    }) as typeof fetch;
    try {
      const req = buildVercelGatewayRequest({
        canonicalModelId: "gemini-3.7-flash",
        gatewayModelSlug: "google/gemini-3.7-flash",
        allowlistPolicy: { type: "restricted", allowedProviders: ["google"] },
        providerOrder: ["google"],
        privacyPolicy: {
          zeroDataRetentionRequired: false,
          disallowPromptTrainingRequired: false,
          allowedInferenceProviders: { type: "restricted", allowedProviders: ["google"] },
          dataClass: "educational_context",
        },
        prompt: "Hola",
      });
      await executeGovernedVercelGatewayTransport(req);
      expect(sentBody!.messages.find((m) => m.role === "user")!.content).toBe("Hola");
    } finally {
      globalThis.fetch = realFetch;
      delete process.env.AI_GATEWAY_API_KEY;
    }
  });
});
