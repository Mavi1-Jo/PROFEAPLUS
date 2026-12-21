import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  buildVercelGatewayRequest,
  executeGovernedVercelGatewayTransport,
  VercelGatewayTransportError,
  clearGatewayTestHandlers,
} from "@/lib/ai-orchestration/vercel-ai-gateway-transport";
import type { GatewayPrivacyPolicyContract } from "@/lib/ai-orchestration/types";

// PROFEA-717 / PROFEA-718: characterization evidence (synthetic data, zero external calls).
// Documents the CURRENT contract of the Gateway transport; it does not change product behavior.

type Policy = GatewayPrivacyPolicyContract;
const policy = (overrides: Partial<Policy> = {}): Policy => ({
  zeroDataRetentionRequired: false,
  disallowPromptTrainingRequired: false,
  allowedInferenceProviders: { type: "restricted", allowedProviders: ["google", "vertex"] },
  dataClass: "educational_context",
  ...overrides,
});

const baseInput = (overrides: Record<string, unknown> = {}) => ({
  canonicalModelId: "gemini-3.6-flash" as const,
  gatewayModelSlug: "google/gemini-3.6-flash",
  allowlistPolicy: { type: "restricted" as const, allowedProviders: ["google", "vertex"] },
  providerOrder: ["google", "vertex"],
  privacyPolicy: policy(),
  prompt: "synthetic prompt",
  ...overrides,
});

const GATEWAY_ENV = [
  "AI_GATEWAY_API_KEY",
  "VERCEL_AI_GATEWAY_API_KEY",
  "AI_GATEWAY_KEY",
  "VERCEL_AI_GATEWAY_KEY",
  "AI_GATEWAY_TOKEN",
  "VERCEL_OIDC_TOKEN",
];

describe("PROFEA-717/718 Gateway eligibility contract", () => {
  let fetchSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    clearGatewayTestHandlers();
    for (const k of GATEWAY_ENV) vi.stubEnv(k, "");
    fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    clearGatewayTestHandlers();
  });

  const expectCode = (fn: () => unknown, code: string) => {
    try {
      fn();
    } catch (e) {
      expect(e).toBeInstanceOf(VercelGatewayTransportError);
      expect((e as VercelGatewayTransportError).code).toBe(code);
      return;
    }
    throw new Error(`expected ${code}`);
  };

  it("718: rejects an empty allowlist before any network call", () => {
    expectCode(
      () => buildVercelGatewayRequest(baseInput({ allowlistPolicy: { type: "restricted", allowedProviders: [] }, providerOrder: [] })),
      "EMPTY_GATEWAY_ALLOWLIST"
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("718: rejects an ineligible inference provider for the canonical model", () => {
    expectCode(
      () =>
        buildVercelGatewayRequest(
          baseInput({
            allowlistPolicy: { type: "restricted", allowedProviders: ["google", "unapproved-provider"] },
            providerOrder: ["google"],
            privacyPolicy: policy({ allowedInferenceProviders: { type: "restricted", allowedProviders: ["google", "unapproved-provider"] } }),
          })
        ),
      "CROSS_MODEL_FALLBACK_FORBIDDEN"
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("718: rejects a provider order that escapes the allowlist", () => {
    expectCode(
      () => buildVercelGatewayRequest(baseInput({ providerOrder: ["google", "vertex", "openai"] })),
      "GATEWAY_PROVIDER_ESCAPE_DETECTED"
    );
  });

  it("718: blocked sensitive data is never routed to the Gateway", () => {
    expectCode(
      () => buildVercelGatewayRequest(baseInput({ privacyPolicy: policy({ dataClass: "blocked_sensitive_data" }) })),
      "PRIVACY_PROVIDER_INELIGIBLE"
    );
  });

  it("718: ZDR and no-training flags are carried as headers and enforcement metadata (not silently dropped)", () => {
    const relaxed = buildVercelGatewayRequest(baseInput());
    expect(relaxed.headers["x-vercel-ai-gateway-zdr"]).toBe("false");
    expect(relaxed.headers["x-vercel-ai-gateway-no-train"]).toBe("false");
    expect(relaxed.privacyEnforcement).toMatchObject({ zdr: false, noTraining: false });

    const strict = buildVercelGatewayRequest(
      baseInput({ privacyPolicy: policy({ zeroDataRetentionRequired: true, disallowPromptTrainingRequired: true }) })
    );
    expect(strict.headers["x-vercel-ai-gateway-zdr"]).toBe("true");
    expect(strict.headers["x-vercel-ai-gateway-no-train"]).toBe("true");
    expect(strict.privacyEnforcement).toMatchObject({ zdr: true, noTraining: true });
  });

  it("718: the request is restricted to the allowlist (provider options only = allowlist)", () => {
    const req = buildVercelGatewayRequest(baseInput());
    expect(req.providerOptions.gateway.only).toEqual(["google", "vertex"]);
    expect(req.routingPolicy.only).toEqual(["google", "vertex"]);
  });

  it("717: execution without credentials fails closed before the network (single transport authority)", async () => {
    const req = buildVercelGatewayRequest(baseInput());
    await expect(executeGovernedVercelGatewayTransport(req)).rejects.toMatchObject({ code: "MISSING_GATEWAY_AUTH" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("717: the credential decides authentication; Authorization is attached only when a credential exists", () => {
    expect(buildVercelGatewayRequest(baseInput()).headers["Authorization"]).toBeUndefined();
    vi.stubEnv("AI_GATEWAY_API_KEY", "synthetic-test-key");
    const withKey = buildVercelGatewayRequest(baseInput());
    expect(withKey.headers["Authorization"]).toBe("Bearer synthetic-test-key");
  });
});
