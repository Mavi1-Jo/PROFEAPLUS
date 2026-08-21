import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  getMercadoPagoEnvironment,
  classifyMercadoPagoToken,
  assertMercadoPagoRuntimeSafe,
  assertMercadoPagoNotProduction,
  isMercadoPagoConfiguredForStaging,
  isMercadoPagoStagingEnabled,
  MERCADOPAGO_PRODUCTION_CONFIGURATION_PENDING,
  READY_FOR_REAL_PRODUCTION_CHARGING,
} from "@/lib/mercadopago/config";
import { getMercadoPagoClient } from "@/lib/mercadopago";
import { POST as checkoutRoute } from "@/app/api/billing/profea-plus/checkout/route";
import { POST as cancelRoute } from "@/app/api/payments/cancel/route";
import { POST as webhookRoute } from "@/app/api/payments/webhook/route";

// Mock Supabase
const mockSupabaseUser = { id: "user-c02-test", email: "teacher@profea.cl" };
const mockGetUser = vi.fn();
const mockFrom = vi.fn();
const mockRpc = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  })),
}));

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: vi.fn(() => ({
    from: mockFrom,
    rpc: mockRpc,
  })),
}));

// Mock MercadoPago SDK constructor and methods to assert zero construction / zero calls
const mockConfigConstructor = vi.fn();
const mockPreApprovalConstructor = vi.fn();
const mockPreApprovalCreate = vi.fn();
const mockPreApprovalUpdate = vi.fn();
const mockPreApprovalGet = vi.fn();

vi.mock("mercadopago", () => {
  return {
    MercadoPagoConfig: class MockMercadoPagoConfig {
      constructor(...args: unknown[]) {
        mockConfigConstructor(...args);
      }
    },
    PreApproval: class MockPreApproval {
      constructor(...args: unknown[]) {
        mockPreApprovalConstructor(...args);
      }
      create = mockPreApprovalCreate;
      update = mockPreApprovalUpdate;
      get = mockPreApprovalGet;
    },
  };
});

vi.mock("@/lib/mercadopago-webhook", () => ({
  verifyMercadoPagoWebhookSignature: vi.fn(() => ({ ok: true })),
}));

describe("GATE 3 / C02: Central MercadoPago Environment Safety Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: mockSupabaseUser } });
  });

  describe("1. Canonical Governance Constants & Runtime Enforcement", () => {
    it("proves canonical governance constants are strictly defined", () => {
      expect(MERCADOPAGO_PRODUCTION_CONFIGURATION_PENDING).toBe(true);
      expect(READY_FOR_REAL_PRODUCTION_CHARGING).toBe(false);
    });

    it("proves assertMercadoPagoNotProduction throws when environment is production", () => {
      const syntheticProdEnv = { NODE_ENV: "production" };
      expect(() => assertMercadoPagoNotProduction(syntheticProdEnv)).toThrow(/Production environment detected/i);
    });

    it("proves central guard throws in production even with synthetically valid live credentials", () => {
      const syntheticProdEnv: Record<string, string | undefined> = {
        NODE_ENV: "production",
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
        SUPABASE_SERVICE_ROLE_KEY: "service-key",
        GEMINI_API_KEY: "gemini-key",
        NEXTAUTH_SECRET: "auth-secret",
        MP_ACCESS_TOKEN: "APP_USR-SYNTHETIC-LIVE-TOKEN-PROD",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "false",
      };

      expect(() => assertMercadoPagoRuntimeSafe(syntheticProdEnv)).toThrow(
        /Production charging is pending owner configuration and disabled/i
      );
    });
  });

  describe("2. Token Class Classifier", () => {
    it("correctly identifies test, live, missing, and unknown token classes without exposing secrets", () => {
      expect(classifyMercadoPagoToken("TEST-12345-SYNTHETIC")).toBe("test");
      expect(classifyMercadoPagoToken("APP_USR-67890-SYNTHETIC")).toBe("live");
      expect(classifyMercadoPagoToken(null)).toBe("missing");
      expect(classifyMercadoPagoToken("")).toBe("missing");
      expect(classifyMercadoPagoToken("INVALID_TOKEN_PREFIX")).toBe("unknown");
    });
  });

  describe("3. Production Precedence & Adversarial Environment Matrix (C02-A to C02-J + Non-Staging Dev/Test Matrix)", () => {
    const baseValidVars = {
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "service-key",
      GEMINI_API_KEY: "gemini-key",
      NEXTAUTH_SECRET: "auth-secret",
    };

    it("C02-A: NODE_ENV=production + staging=true + TEST token -> blocked (staging forbidden in prod)", () => {
      const env = {
        ...baseValidVars,
        NODE_ENV: "production",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "true",
        MP_ACCESS_TOKEN: "TEST-SYNTHETIC-TOKEN",
      };
      expect(getMercadoPagoEnvironment(env)).toBe("production");
      expect(() => assertMercadoPagoRuntimeSafe(env)).toThrow(/PROFE_ENV_INVALID|MERCADOPAGO_SAFETY_VIOLATION/i);
    });

    it("C02-B: NODE_ENV=production + staging=false + TEST token -> blocked (TEST token in prod)", () => {
      const env = {
        ...baseValidVars,
        NODE_ENV: "production",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "false",
        MP_ACCESS_TOKEN: "TEST-SYNTHETIC-TOKEN",
      };
      expect(getMercadoPagoEnvironment(env)).toBe("production");
      expect(() => assertMercadoPagoRuntimeSafe(env)).toThrow(/Test credential class .* is forbidden in production/i);
    });

    it("C02-C: NODE_ENV=production + staging=false + APP_USR token + pending=true + ready=false -> blocked", () => {
      const env = {
        ...baseValidVars,
        NODE_ENV: "production",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "false",
        MP_ACCESS_TOKEN: "APP_USR-SYNTHETIC-TOKEN",
      };
      expect(getMercadoPagoEnvironment(env)).toBe("production");
      expect(() => assertMercadoPagoRuntimeSafe(env)).toThrow(/Production charging is pending owner configuration and disabled/i);
    });

    it("C02-D: NODE_ENV=production + staging=true + APP_USR token -> blocked (staging flag forbidden in prod)", () => {
      const env = {
        ...baseValidVars,
        NODE_ENV: "production",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "true",
        MP_ACCESS_TOKEN: "APP_USR-SYNTHETIC-TOKEN",
      };
      expect(getMercadoPagoEnvironment(env)).toBe("production");
      expect(() => assertMercadoPagoRuntimeSafe(env)).toThrow(/PROFE_ENV_INVALID|MERCADOPAGO_SAFETY_VIOLATION/i);
    });

    it("C02-E: NODE_ENV=production + missing token -> blocked", () => {
      const env = {
        ...baseValidVars,
        NODE_ENV: "production",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "false",
        MP_ACCESS_TOKEN: undefined,
      };
      expect(getMercadoPagoEnvironment(env)).toBe("production");
      expect(() => assertMercadoPagoRuntimeSafe(env)).toThrow(/Missing MercadoPago access token/i);
    });

    it("C02-F: NODE_ENV=production + unknown token class -> blocked", () => {
      const env = {
        ...baseValidVars,
        NODE_ENV: "production",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "false",
        MP_ACCESS_TOKEN: "UNKNOWN-TOKEN-CLASS",
      };
      expect(getMercadoPagoEnvironment(env)).toBe("production");
      expect(() => assertMercadoPagoRuntimeSafe(env)).toThrow(/Invalid or unknown credential class/i);
    });

    it("C02-G: NODE_ENV=development + staging=true + TEST token -> allowed for staging", () => {
      const env = {
        ...baseValidVars,
        NODE_ENV: "development",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "true",
        MP_ACCESS_TOKEN: "TEST-SYNTHETIC-TOKEN",
      };
      expect(getMercadoPagoEnvironment(env)).toBe("staging");
      const safe = assertMercadoPagoRuntimeSafe(env);
      expect(safe.ok).toBe(true);
      expect(safe.environment).toBe("staging");
      expect(safe.tokenClass).toBe("test");
    });

    it("C02-H: NODE_ENV=development + staging=true + APP_USR token -> blocked (live token outside prod)", () => {
      const env = {
        ...baseValidVars,
        NODE_ENV: "development",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "true",
        MP_ACCESS_TOKEN: "APP_USR-SYNTHETIC-TOKEN",
      };
      expect(getMercadoPagoEnvironment(env)).toBe("staging");
      expect(() => assertMercadoPagoRuntimeSafe(env)).toThrow(/Live production credentials .* are forbidden outside production/i);
    });

    it("C02-I: NODE_ENV=test + staging=true + TEST token -> allowed for testing", () => {
      const env = {
        ...baseValidVars,
        NODE_ENV: "test",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "true",
        MP_ACCESS_TOKEN: "TEST-SYNTHETIC-TOKEN",
      };
      expect(getMercadoPagoEnvironment(env)).toBe("test");
      const safe = assertMercadoPagoRuntimeSafe(env);
      expect(safe.ok).toBe(true);
      expect(safe.tokenClass).toBe("test");
    });

    it("C02-J: non-production + staging=false -> isMercadoPagoConfiguredForStaging returns false", () => {
      const env = {
        ...baseValidVars,
        NODE_ENV: "development",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "false",
        MP_ACCESS_TOKEN: "TEST-SYNTHETIC-TOKEN",
      };
      expect(isMercadoPagoStagingEnabled(env)).toBe(false);
      expect(isMercadoPagoConfiguredForStaging(env)).toBe(false);
    });

    // Central Non-Staging Development & Test Matrix Tests
    it("development + staging=false + TEST token -> central guard BLOCKS remote MP", () => {
      const env = {
        ...baseValidVars,
        NODE_ENV: "development",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "false",
        MP_ACCESS_TOKEN: "TEST-SYNTHETIC-DEV",
      };
      expect(() => assertMercadoPagoRuntimeSafe(env)).toThrow(/require explicit staging mode/i);
    });

    it("development + staging=false + missing token -> central guard BLOCKS", () => {
      const env = {
        ...baseValidVars,
        NODE_ENV: "development",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "false",
      };
      expect(() => assertMercadoPagoRuntimeSafe(env)).toThrow(/Missing MercadoPago access token/i);
    });

    it("development + staging=false + unknown token -> central guard BLOCKS", () => {
      const env = {
        ...baseValidVars,
        NODE_ENV: "development",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "false",
        MP_ACCESS_TOKEN: "INVALID-PREFIX-TOKEN",
      };
      expect(() => assertMercadoPagoRuntimeSafe(env)).toThrow(/Invalid or unknown credential class/i);
    });

    it("test + missing token -> central guard BLOCKS", () => {
      const env = {
        ...baseValidVars,
        NODE_ENV: "test",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "false",
      };
      expect(() => assertMercadoPagoRuntimeSafe(env)).toThrow(/Missing MercadoPago access token/i);
    });

    it("test + unknown token -> central guard BLOCKS", () => {
      const env = {
        ...baseValidVars,
        NODE_ENV: "test",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "false",
        MP_ACCESS_TOKEN: "INVALID-PREFIX-TOKEN",
      };
      expect(() => assertMercadoPagoRuntimeSafe(env)).toThrow(/Invalid or unknown credential class/i);
    });

    it("test + live token -> central guard BLOCKS", () => {
      const env = {
        ...baseValidVars,
        NODE_ENV: "test",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "false",
        MP_ACCESS_TOKEN: "APP_USR-SYNTHETIC-LIVE",
      };
      expect(() => assertMercadoPagoRuntimeSafe(env)).toThrow(/Live production credentials .* are forbidden outside production/i);
    });
  });

  describe("4. Guarded Lazy Client Factory & Zero Construction On Invalid State", () => {
    it("does not construct MercadoPagoConfig when environment validation fails in production", () => {
      const invalidEnv: Record<string, string | undefined> = {
        NODE_ENV: "production",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "true",
        MP_ACCESS_TOKEN: "TEST-TOKEN",
      };

      expect(() => getMercadoPagoClient(invalidEnv)).toThrow();
      expect(mockConfigConstructor).not.toHaveBeenCalled();
    });

    it("does not construct MercadoPagoConfig when development mode is not configured for staging", () => {
      const nonStagingEnv: Record<string, string | undefined> = {
        NODE_ENV: "development",
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "false",
        MP_ACCESS_TOKEN: "TEST-SYNTHETIC-DEV",
      };

      expect(() => getMercadoPagoClient(nonStagingEnv)).toThrow();
      expect(mockConfigConstructor).not.toHaveBeenCalled();
    });

    it("does not construct MercadoPagoConfig when token is missing in non-production", () => {
      const missingTokenEnv: Record<string, string | undefined> = {
        NODE_ENV: "development",
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "true",
      };

      expect(() => getMercadoPagoClient(missingTokenEnv)).toThrow();
      expect(mockConfigConstructor).not.toHaveBeenCalled();
    });

    it("does not construct MercadoPagoConfig when token class is unknown in non-production", () => {
      const unknownTokenEnv: Record<string, string | undefined> = {
        NODE_ENV: "development",
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "true",
        MP_ACCESS_TOKEN: "BAD_PREFIX_TOKEN",
      };

      expect(() => getMercadoPagoClient(unknownTokenEnv)).toThrow();
      expect(mockConfigConstructor).not.toHaveBeenCalled();
    });

    it("constructs MercadoPagoConfig only when environment is safe", () => {
      const validStagingEnv: Record<string, string | undefined> = {
        NODE_ENV: "development",
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "true",
        MP_ACCESS_TOKEN: "TEST-SYNTHETIC-VALID",
      };

      const client = getMercadoPagoClient(validStagingEnv);
      expect(client).toBeDefined();
      expect(mockConfigConstructor).toHaveBeenCalledWith({
        accessToken: "TEST-SYNTHETIC-VALID",
      });
    });
  });

  describe("5. Real Payment Route Integration Tests (Checkout, Cancel, Webhook)", () => {
    it("checkout route: fails safely and halts before SDK construction when production staging contradiction exists", async () => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "true");
      vi.stubEnv("MP_ACCESS_TOKEN", "TEST-SYNTHETIC-TOKEN");

      const res = await checkoutRoute();
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toBe("MercadoPago STAGING no está configurado todavía.");
      expect(mockPreApprovalCreate).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });

    it("checkout route: fails safely when development staging is disabled", async () => {
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "false");
      vi.stubEnv("MP_ACCESS_TOKEN", "TEST-SYNTHETIC-TOKEN");

      const res = await checkoutRoute();
      expect(res.status).toBe(400);
      expect(mockPreApprovalCreate).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });

    it("cancel route: halts and does not call preapproval.update when environment validation fails in production", async () => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "false");
      vi.stubEnv("MP_ACCESS_TOKEN", "APP_USR-SYNTHETIC-LIVE-TOKEN");

      mockFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { user_id: mockSupabaseUser.id, mp_status: "authorized" },
              error: null,
            }),
          }),
        }),
      });

      const req = new Request("http://localhost/api/payments/cancel", {
        method: "POST",
        body: JSON.stringify({ preapprovalId: "preapproval_123" }),
      });

      const res = await cancelRoute(req);
      expect(res.status).toBe(500);
      expect(mockPreApprovalUpdate).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });

    it("cancel route: halts and does not call preapproval.update when development non-staging is active", async () => {
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "false");
      vi.stubEnv("MP_ACCESS_TOKEN", "TEST-SYNTHETIC-TOKEN");

      mockFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { user_id: mockSupabaseUser.id, mp_status: "authorized" },
              error: null,
            }),
          }),
        }),
      });

      const req = new Request("http://localhost/api/payments/cancel", {
        method: "POST",
        body: JSON.stringify({ preapprovalId: "preapproval_123" }),
      });

      const res = await cancelRoute(req);
      expect(res.status).toBe(500);
      expect(mockPreApprovalUpdate).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });

    it("webhook route: halts and does not call preapproval.get or mutate local subscriptions when in production without authorization", async () => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "false");
      vi.stubEnv("MP_ACCESS_TOKEN", "APP_USR-SYNTHETIC-LIVE-TOKEN");
      vi.stubEnv("MP_WEBHOOK_SECRET", "test-secret");

      const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=preapproval_123", {
        method: "POST",
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(500);
      expect(mockPreApprovalGet).not.toHaveBeenCalled();
      expect(mockRpc).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });

    it("webhook route: halts and does not call preapproval.get when development non-staging is active", async () => {
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "false");
      vi.stubEnv("MP_ACCESS_TOKEN", "TEST-SYNTHETIC-TOKEN");
      vi.stubEnv("MP_WEBHOOK_SECRET", "test-secret");

      const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=preapproval_123", {
        method: "POST",
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(500);
      expect(mockPreApprovalGet).not.toHaveBeenCalled();
      expect(mockRpc).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });
  });

  describe("6. Safe Error Contract & Zero Secret Leaks", () => {
    it("ensures public errors and thrown exceptions do not leak raw tokens or credentials", () => {
      const sensitiveToken = "TEST-SUPER-SECRET-ACCESS-TOKEN-VALUE-12345";
      const env: Record<string, string | undefined> = {
        NODE_ENV: "production",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "false",
        MP_ACCESS_TOKEN: sensitiveToken,
      };

      try {
        assertMercadoPagoRuntimeSafe(env);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        expect(message).not.toContain(sensitiveToken);
        expect(message).not.toContain("SUPER-SECRET");
      }
    });
  });
});
