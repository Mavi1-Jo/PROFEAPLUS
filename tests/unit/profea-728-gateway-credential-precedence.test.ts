import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  AUTH_PRECEDENCE_ORDER,
  GATEWAY_API_KEY_ALIASES,
  resolveGatewayAuthToken,
} from "@/lib/ai-orchestration/country-aware/dynamic-model-universe";

const NAMES = [...GATEWAY_API_KEY_ALIASES, "VERCEL_OIDC_TOKEN"];

describe("PROFEA-728 precedencia de credenciales del Gateway (valores ficticios)", () => {
  const saved: Record<string, string | undefined> = {};
  beforeEach(() => {
    for (const n of NAMES) { saved[n] = process.env[n]; delete process.env[n]; }
  });
  afterEach(() => {
    for (const n of NAMES) {
      if (saved[n] === undefined) delete process.env[n]; else process.env[n] = saved[n];
    }
  });

  it("sin credenciales falla cerrado", () => {
    const r = resolveGatewayAuthToken();
    expect(r).toMatchObject({ authPresent: false, authType: "NONE", canAttemptLiveInference: false, token: null });
  });

  it("orden documentado: AI_GATEWAY_API_KEY gana sobre alias y sobre OIDC", () => {
    process.env.AI_GATEWAY_TOKEN = "dummy-token-alias";
    process.env.VERCEL_OIDC_TOKEN = "dummy-oidc";
    process.env.AI_GATEWAY_API_KEY = "dummy-primary";
    expect(resolveGatewayAuthToken()).toMatchObject({ authType: "API_KEY", token: "dummy-primary" });
  });

  it.each(GATEWAY_API_KEY_ALIASES.map((a, i) => [a, i] as const))("alias %s se respeta segun su posicion", (alias, i) => {
    for (const later of GATEWAY_API_KEY_ALIASES.slice(i + 1)) process.env[later] = "dummy-later";
    process.env[alias] = "dummy-" + alias;
    expect(resolveGatewayAuthToken().token).toBe("dummy-" + alias);
  });

  it("un alias en blanco no enmascara a uno valido posterior", () => {
    process.env.AI_GATEWAY_API_KEY = "   ";
    process.env.AI_GATEWAY_KEY = "dummy-valid";
    expect(resolveGatewayAuthToken()).toMatchObject({ authType: "API_KEY", token: "dummy-valid" });
  });

  it("OIDC solo se usa si no hay ninguna API key valida", () => {
    process.env.AI_GATEWAY_API_KEY = "";
    process.env.VERCEL_OIDC_TOKEN = " dummy-oidc ";
    expect(resolveGatewayAuthToken()).toMatchObject({ authType: "OIDC_TOKEN", token: "dummy-oidc" });
  });

  it("el mensaje de estado nunca contiene el valor de la credencial", () => {
    process.env.AI_GATEWAY_API_KEY = "dummy-secret-value";
    expect(resolveGatewayAuthToken().statusMessage).not.toContain("dummy-secret-value");
  });

  it("la precedencia documentada coincide con la implementada", () => {
    expect(AUTH_PRECEDENCE_ORDER).toBe("AI_GATEWAY_API_KEY -> VERCEL_OIDC_TOKEN -> FAIL_CLOSED");
    expect(GATEWAY_API_KEY_ALIASES[0]).toBe("AI_GATEWAY_API_KEY");
  });
});
