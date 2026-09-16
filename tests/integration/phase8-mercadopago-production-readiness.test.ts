import { describe, it, expect, vi, beforeEach } from "vitest";
import crypto from "node:crypto";
import {
  checkMercadoPagoProductionReadiness,
  assertMercadoPagoRuntimeSafe,
} from "@/lib/mercadopago/config";
import { getMercadoPagoClient } from "@/lib/mercadopago";
import { POST as checkoutRoute } from "@/app/api/billing/profea-plus/checkout/route";
import { POST as webhookRoute } from "@/app/api/payments/webhook/route";
import { NextRequest } from "next/server";

// Mock Supabase Server (for checkout)
const mockAuthUser = { id: "user-phase8-test", email: "teacher@profea.cl" };
const mockGetUser = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  })),
}));

// Mock Supabase Service (for webhook)
const mockServiceFrom = vi.fn();
const mockServiceRpc = vi.fn();

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: vi.fn(() => ({
    from: mockServiceFrom,
    rpc: mockServiceRpc,
  })),
}));

// Mock MercadoPago SDK
const mockPreApprovalCreate = vi.fn();
const mockPreApprovalUpdate = vi.fn();
const mockPreApprovalGet = vi.fn();
const mockConfigConstructor = vi.fn();

vi.mock("mercadopago", () => ({
  MercadoPagoConfig: class MockMercadoPagoConfig {
    constructor(...args: unknown[]) {
      mockConfigConstructor(...args);
    }
  },
  PreApproval: class MockPreApproval {
    create = mockPreApprovalCreate;
    update = mockPreApprovalUpdate;
    get = mockPreApprovalGet;
  },
}));

const TEST_WEBHOOK_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

function createValidWebhookHeaders(dataId: string, secret = TEST_WEBHOOK_SECRET, requestId = "req-123", ts = "1700000000") {
  const template = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
  const v1 = crypto.createHmac("sha256", secret).update(template).digest("hex");
  return {
    "x-signature": `ts=${ts},v1=${v1}`,
    "x-request-id": requestId,
  };
}

describe("Phase 8 / P0-05: MercadoPago Production-Ready Billing Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: mockAuthUser } });
  });

  describe("1. Production Readiness Evaluation & Central Guard", () => {
    const validBaseVars = {
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "service-key",
      GEMINI_API_KEY: "gemini-key",
      APP_URL: "https://profea.cl",
    };

    it("evaluates checkMercadoPagoProductionReadiness as NOT READY when runtime is non-production", () => {
      const devEnv = {
        ...validBaseVars,
        NODE_ENV: "development",
        MP_ACCESS_TOKEN: "TEST-TOKEN",
      };
      const readiness = checkMercadoPagoProductionReadiness(devEnv);
      expect(readiness.ok).toBe(false);
      expect(readiness.checks.trustedRuntimeIsProduction).toBe(false);
      expect(readiness.reason).toContain("not production");
    });

    it("evaluates checkMercadoPagoProductionReadiness as NOT READY when credentials are test class in production", () => {
      const prodTestCreds = {
        ...validBaseVars,
        NODE_ENV: "production",
        MP_ACCESS_TOKEN: "TEST-SYNTHETIC-TOKEN",
        MP_ENABLE_PRODUCTION_BILLING: "true",
      };
      const readiness = checkMercadoPagoProductionReadiness(prodTestCreds);
      expect(readiness.ok).toBe(false);
      expect(readiness.checks.credentialsValid).toBe(false);
      expect(readiness.reason).toContain("APP_USR-* required");
    });

    it("evaluates checkMercadoPagoProductionReadiness as NOT READY when activation flag is absent (operational safe-off)", () => {
      const prodNoActivation = {
        ...validBaseVars,
        NODE_ENV: "production",
        MP_ACCESS_TOKEN: "APP_USR-SYNTHETIC-LIVE-TOKEN",
      };
      const readiness = checkMercadoPagoProductionReadiness(prodNoActivation);
      expect(readiness.ok).toBe(false);
      expect(readiness.checks.billingActivationAuthorityEnabled).toBe(false);
      expect(readiness.reason).toContain("operational safe-off");
    });

    it("evaluates checkMercadoPagoProductionReadiness as NOT READY when canonical origin is insecure", () => {
      const prodInsecureOrigin = {
        ...validBaseVars,
        NODE_ENV: "production",
        MP_ACCESS_TOKEN: "APP_USR-SYNTHETIC-LIVE-TOKEN",
        MP_ENABLE_PRODUCTION_BILLING: "true",
        APP_URL: "http://insecure-profea.cl",
      };
      const readiness = checkMercadoPagoProductionReadiness(prodInsecureOrigin);
      expect(readiness.ok).toBe(false);
      expect(readiness.checks.canonicalOriginValid).toBe(false);
    });

    it("evaluates checkMercadoPagoProductionReadiness as READY when all 5 inputs are satisfied", () => {
      const prodReadyEnv = {
        ...validBaseVars,
        NODE_ENV: "production",
        MP_ACCESS_TOKEN: "APP_USR-SYNTHETIC-LIVE-TOKEN",
        MP_ENABLE_PRODUCTION_BILLING: "true",
        APP_URL: "https://profea.cl",
      };
      const readiness = checkMercadoPagoProductionReadiness(prodReadyEnv);
      expect(readiness.ok).toBe(true);
      expect(readiness.checks.trustedRuntimeIsProduction).toBe(true);
      expect(readiness.checks.credentialsValid).toBe(true);
      expect(readiness.checks.canonicalOriginValid).toBe(true);
      expect(readiness.checks.billingActivationAuthorityEnabled).toBe(true);
      expect(readiness.checks.planConfigValid).toBe(true);
    });

    it("simulated Production with complete readiness reaches mocked provider via getMercadoPagoClient", () => {
      const prodReadyEnv = {
        ...validBaseVars,
        NODE_ENV: "production",
        MP_ACCESS_TOKEN: "APP_USR-SYNTHETIC-LIVE-TOKEN",
        MP_ENABLE_PRODUCTION_BILLING: "true",
        APP_URL: "https://profea.cl",
      };

      const safeResult = assertMercadoPagoRuntimeSafe(prodReadyEnv);
      expect(safeResult.ok).toBe(true);
      expect(safeResult.environment).toBe("production");
      expect(safeResult.tokenClass).toBe("live");

      const client = getMercadoPagoClient(prodReadyEnv);
      expect(client).toBeDefined();
      expect(mockConfigConstructor).toHaveBeenCalledWith({
        accessToken: "APP_USR-SYNTHETIC-LIVE-TOKEN",
      });
    });

    it("simulated Production missing readiness blocks before SDK construction", () => {
      const prodNotReadyEnv = {
        ...validBaseVars,
        NODE_ENV: "production",
        MP_ACCESS_TOKEN: "APP_USR-SYNTHETIC-LIVE-TOKEN",
        // MP_ENABLE_PRODUCTION_BILLING omitted -> safe-off
        APP_URL: "https://profea.cl",
      };

      expect(() => getMercadoPagoClient(prodNotReadyEnv)).toThrow(
        /Production charging is pending owner configuration and disabled/i
      );
      expect(mockConfigConstructor).not.toHaveBeenCalled();
    });
  });

  describe("2. Server-Authoritative Checkout Contract", () => {
    const baseStagingVars = {
      NODE_ENV: "development",
      NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "true",
      MP_ACCESS_TOKEN: "TEST-SYNTHETIC-TOKEN",
      APP_URL: "http://localhost:3000",
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "service-key",
      GEMINI_API_KEY: "gemini-key",
    };

    it("checkout valid Chile plan: canonical amount CLP 22000, currency CLP, and authenticated principal", async () => {
      for (const [k, v] of Object.entries(baseStagingVars)) {
        vi.stubEnv(k, v);
      }

      mockPreApprovalCreate.mockResolvedValueOnce({
        id: "preapproval_stage_1",
        init_point: "https://mercadopago.test/init",
        date_created: "2026-09-16T00:00:00.000Z",
      });

      const mockUpsert = vi.fn().mockResolvedValueOnce({ error: null });
      mockFrom.mockReturnValue({ upsert: mockUpsert });

      const res = await checkoutRoute();
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.url).toBe("https://mercadopago.test/init");

      expect(mockPreApprovalCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            auto_recurring: expect.objectContaining({
              transaction_amount: 22000,
              currency_id: "CLP",
              frequency: 1,
              frequency_type: "months",
            }),
            payer_email: "teacher@profea.cl",
            external_reference: "user-phase8-test__profeaplus__staging",
            back_url: "http://localhost:3000/app/billing?mp_status=returned",
          }),
        })
      );

      vi.unstubAllEnvs();
    });

    it("checkout client amount tampering: client-supplied amount is ignored; server enforces CLP 22000", async () => {
      for (const [k, v] of Object.entries(baseStagingVars)) {
        vi.stubEnv(k, v);
      }

      mockPreApprovalCreate.mockResolvedValueOnce({
        id: "preapproval_stage_2",
        init_point: "https://mercadopago.test/init",
        date_created: "2026-09-16T00:00:00.000Z",
      });
      mockFrom.mockReturnValue({ upsert: vi.fn().mockResolvedValue({ error: null }) });

      const tamperedReq = new NextRequest("http://localhost/api/billing/profea-plus/checkout", {
        method: "POST",
        body: JSON.stringify({ amount: 100, price: 1 }),
      });

      const res = await checkoutRoute(tamperedReq);
      expect(res.status).toBe(200);

      expect(mockPreApprovalCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            auto_recurring: expect.objectContaining({
              transaction_amount: 22000, // Still 22000!
            }),
          }),
        })
      );

      vi.unstubAllEnvs();
    });

    it("checkout client currency tampering: client-supplied currency is ignored; server enforces CLP", async () => {
      for (const [k, v] of Object.entries(baseStagingVars)) {
        vi.stubEnv(k, v);
      }

      mockPreApprovalCreate.mockResolvedValueOnce({
        id: "preapproval_stage_3",
        init_point: "https://mercadopago.test/init",
        date_created: "2026-09-16T00:00:00.000Z",
      });
      mockFrom.mockReturnValue({ upsert: vi.fn().mockResolvedValue({ error: null }) });

      const tamperedReq = new NextRequest("http://localhost/api/billing/profea-plus/checkout", {
        method: "POST",
        body: JSON.stringify({ currency: "USD", currency_id: "ARS" }),
      });

      const res = await checkoutRoute(tamperedReq);
      expect(res.status).toBe(200);

      expect(mockPreApprovalCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            auto_recurring: expect.objectContaining({
              currency_id: "CLP", // Still CLP!
            }),
          }),
        })
      );

      vi.unstubAllEnvs();
    });

    it("checkout foreign user attempt: client cannot override authenticated principal", async () => {
      for (const [k, v] of Object.entries(baseStagingVars)) {
        vi.stubEnv(k, v);
      }

      mockPreApprovalCreate.mockResolvedValueOnce({
        id: "preapproval_stage_4",
        init_point: "https://mercadopago.test/init",
        date_created: "2026-09-16T00:00:00.000Z",
      });
      const mockUpsert = vi.fn().mockResolvedValue({ error: null });
      mockFrom.mockReturnValue({ upsert: mockUpsert });

      const tamperedReq = new NextRequest("http://localhost/api/billing/profea-plus/checkout", {
        method: "POST",
        body: JSON.stringify({ userId: "attacker-user-id", user_id: "attacker-user-id" }),
      });

      const res = await checkoutRoute(tamperedReq);
      expect(res.status).toBe(200);

      // Bound strictly to authenticated mockAuthUser.id
      expect(mockUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          user_id: "user-phase8-test",
        }),
        expect.anything()
      );

      vi.unstubAllEnvs();
    });

    it("simulated Production complete readiness executes checkout reaching mocked provider", async () => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "false");
      vi.stubEnv("MP_ACCESS_TOKEN", "APP_USR-SYNTHETIC-TOKEN");
      vi.stubEnv("MP_ENABLE_PRODUCTION_BILLING", "true");
      vi.stubEnv("APP_URL", "https://profea.cl");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
      vi.stubEnv("GEMINI_API_KEY", "gemini-key");

      mockPreApprovalCreate.mockResolvedValueOnce({
        id: "preapproval_prod_1",
        init_point: "https://mercadopago.test/init-prod",
        date_created: "2026-09-16T00:00:00.000Z",
      });
      mockFrom.mockReturnValue({ upsert: vi.fn().mockResolvedValue({ error: null }) });

      const res = await checkoutRoute();
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.url).toBe("https://mercadopago.test/init-prod");

      expect(mockPreApprovalCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            reason: "Profe A+ — Acceso Mensual",
            external_reference: "user-phase8-test__profeaplus",
            auto_recurring: expect.objectContaining({
              transaction_amount: 22000,
              currency_id: "CLP",
            }),
          }),
        })
      );

      vi.unstubAllEnvs();
    });
  });

  describe("3. Webhook Authentication, Reconciliation & Financial Safety", () => {
    it("invalid webhook signature is rejected with 401 and zero DB mutation", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);

      const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=123", {
        method: "POST",
        headers: { "x-signature": "ts=123,v1=deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef" },
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(401);
      const json = await res.json();
      expect(json.error).toBe("Firma inválida");

      expect(mockPreApprovalGet).not.toHaveBeenCalled();
      expect(mockServiceRpc).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });

    it("missing webhook signature is rejected with 401 and zero DB mutation", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);

      const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=123", {
        method: "POST",
        // No x-signature header
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(401);

      expect(mockPreApprovalGet).not.toHaveBeenCalled();
      expect(mockServiceRpc).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });

    it("approved verified payment matching canon grants Profe A+ via atomic RPC", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);
      vi.stubEnv("MP_ACCESS_TOKEN", "TEST-SYNTHETIC-TOKEN");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "true");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
      vi.stubEnv("GEMINI_API_KEY", "gemini-key");

      mockPreApprovalGet.mockResolvedValueOnce({
        id: "preapp_approved_1",
        external_reference: "user_p8__profeaplus__staging",
        status: "authorized",
        auto_recurring: {
          transaction_amount: 22000,
          currency_id: "CLP",
        },
        payer_email: "teacher@profea.cl",
        date_created: "2026-09-16T00:00:00.000Z",
        last_modified: "2026-09-16T01:00:00.000Z",
      });

      const mockSelect = vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: {
            user_id: "user_p8",
            mp_external_reference: "user_p8__profeaplus__staging",
            mp_plan: "profeaplus",
          },
          error: null,
        }),
      });
      mockServiceFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: mockSelect,
          }),
        }),
      });

      mockServiceRpc.mockResolvedValueOnce({
        data: { applied: true, final_status: "authorized" },
        error: null,
      });

      const headers = createValidWebhookHeaders("preapp_approved_1");
      const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=preapp_approved_1", {
        method: "POST",
        headers,
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(200);

      expect(mockServiceRpc).toHaveBeenCalledWith("sync_mp_subscription_to_entitlements", {
        p_user_id: "user_p8",
        p_mp_preapproval_id: "preapp_approved_1",
        p_mp_external_reference: "user_p8__profeaplus__staging",
        p_mp_status: "authorized",
        p_mp_plan: "profeaplus",
        p_provider_updated_at: "2026-09-16T01:00:00.000Z",
        p_current_period_end: null,
        p_metadata: expect.objectContaining({
          payer_email: "teacher@profea.cl",
        }),
      });

      vi.unstubAllEnvs();
    });

    it("pending payment does NOT grant entitlement and does not invoke atomic RPC", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);
      vi.stubEnv("MP_ACCESS_TOKEN", "TEST-SYNTHETIC-TOKEN");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "true");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
      vi.stubEnv("GEMINI_API_KEY", "gemini-key");

      mockPreApprovalGet.mockResolvedValueOnce({
        id: "preapp_pending_1",
        external_reference: "user_p8__profeaplus__staging",
        status: "pending",
        auto_recurring: {
          transaction_amount: 22000,
          currency_id: "CLP",
        },
      });

      const mockSelect = vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: {
            user_id: "user_p8",
            mp_external_reference: "user_p8__profeaplus__staging",
            mp_plan: "profeaplus",
          },
          error: null,
        }),
      });
      mockServiceFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: mockSelect,
          }),
        }),
      });

      const headers = createValidWebhookHeaders("preapp_pending_1");
      const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=preapp_pending_1", {
        method: "POST",
        headers,
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(200);

      // RPC not called, so no entitlement granted!
      expect(mockServiceRpc).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });

    it("amount mismatch is rejected with 400 and zero entitlement mutation", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);
      vi.stubEnv("MP_ACCESS_TOKEN", "TEST-SYNTHETIC-TOKEN");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "true");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
      vi.stubEnv("GEMINI_API_KEY", "gemini-key");

      mockPreApprovalGet.mockResolvedValueOnce({
        id: "preapp_tampered_amount",
        external_reference: "user_p8__profeaplus__staging",
        status: "authorized",
        auto_recurring: {
          transaction_amount: 1000, // Tampered! Not 22000!
          currency_id: "CLP",
        },
      });

      const mockSelect = vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: {
            user_id: "user_p8",
            mp_external_reference: "user_p8__profeaplus__staging",
            mp_plan: "profeaplus",
          },
          error: null,
        }),
      });
      mockServiceFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: mockSelect,
          }),
        }),
      });

      const headers = createValidWebhookHeaders("preapp_tampered_amount");
      const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=preapp_tampered_amount", {
        method: "POST",
        headers,
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toBe("Monto inválido");

      expect(mockServiceRpc).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });

    it("currency mismatch is rejected with 400 and zero entitlement mutation", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);
      vi.stubEnv("MP_ACCESS_TOKEN", "TEST-SYNTHETIC-TOKEN");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "true");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
      vi.stubEnv("GEMINI_API_KEY", "gemini-key");

      mockPreApprovalGet.mockResolvedValueOnce({
        id: "preapp_tampered_curr",
        external_reference: "user_p8__profeaplus__staging",
        status: "authorized",
        auto_recurring: {
          transaction_amount: 22000,
          currency_id: "USD", // Tampered! Not CLP!
        },
      });

      const mockSelect = vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: {
            user_id: "user_p8",
            mp_external_reference: "user_p8__profeaplus__staging",
            mp_plan: "profeaplus",
          },
          error: null,
        }),
      });
      mockServiceFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: mockSelect,
          }),
        }),
      });

      const headers = createValidWebhookHeaders("preapp_tampered_curr");
      const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=preapp_tampered_curr", {
        method: "POST",
        headers,
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toBe("Moneda inválida");

      expect(mockServiceRpc).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });

    it("foreign account attack is rejected with 400 and zero entitlement mutation", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);
      vi.stubEnv("MP_ACCESS_TOKEN", "TEST-SYNTHETIC-TOKEN");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "true");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
      vi.stubEnv("GEMINI_API_KEY", "gemini-key");

      // Attacker tried to bind victim's preapproval to attacker's external reference
      mockPreApprovalGet.mockResolvedValueOnce({
        id: "preapp_victim",
        external_reference: "attacker_user__profeaplus__staging",
        status: "authorized",
        auto_recurring: {
          transaction_amount: 22000,
          currency_id: "CLP",
        },
      });

      // But local subscription belongs to victim_user
      const mockSelect = vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: {
            user_id: "victim_user",
            mp_external_reference: "victim_user__profeaplus__staging",
            mp_plan: "profeaplus",
          },
          error: null,
        }),
      });
      mockServiceFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: mockSelect,
          }),
        }),
      });

      const headers = createValidWebhookHeaders("preapp_victim");
      const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=preapp_victim", {
        method: "POST",
        headers,
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toBe("Propiedad inválida");

      expect(mockServiceRpc).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });

    it("duplicate approved webhook delegates to RPC idempotency with single write count", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);
      vi.stubEnv("MP_ACCESS_TOKEN", "TEST-SYNTHETIC-TOKEN");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "true");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
      vi.stubEnv("GEMINI_API_KEY", "gemini-key");

      mockPreApprovalGet.mockResolvedValue({
        id: "preapp_dup",
        external_reference: "user_dup__profeaplus__staging",
        status: "authorized",
        auto_recurring: {
          transaction_amount: 22000,
          currency_id: "CLP",
        },
        last_modified: "2026-09-16T01:00:00.000Z",
      });

      const mockSelect = vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: {
            user_id: "user_dup",
            mp_external_reference: "user_dup__profeaplus__staging",
            mp_plan: "profeaplus",
          },
          error: null,
        }),
      });
      mockServiceFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: mockSelect,
          }),
        }),
      });

      // First run: applied = true, idempotent = false
      mockServiceRpc.mockResolvedValueOnce({
        data: { applied: true, idempotent: false, final_status: "authorized" },
        error: null,
      });

      const headers = createValidWebhookHeaders("preapp_dup");
      const req1 = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=preapp_dup", {
        method: "POST",
        headers,
      });
      const res1 = await webhookRoute(req1);
      expect(res1.status).toBe(200);

      // Duplicate run: applied = true, idempotent = true (no state change)
      mockServiceRpc.mockResolvedValueOnce({
        data: { applied: true, idempotent: true, final_status: "authorized" },
        error: null,
      });

      const req2 = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=preapp_dup", {
        method: "POST",
        headers,
      });
      const res2 = await webhookRoute(req2);
      expect(res2.status).toBe(200);

      // Handled idempotently
      expect(mockServiceRpc).toHaveBeenCalledTimes(2);

      vi.unstubAllEnvs();
    });

    it("provider lookup failure fails closed with 500 without local DB mutation", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);
      vi.stubEnv("MP_ACCESS_TOKEN", "TEST-SYNTHETIC-TOKEN");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "true");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
      vi.stubEnv("GEMINI_API_KEY", "gemini-key");

      mockPreApprovalGet.mockRejectedValueOnce(new Error("MercadoPago 503 Service Unavailable"));

      const headers = createValidWebhookHeaders("preapp_fail");
      const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=preapp_fail", {
        method: "POST",
        headers,
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(500);

      expect(mockServiceRpc).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });

    it("DB entitlement failure fails closed with 500 without direct DML fallback", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);
      vi.stubEnv("MP_ACCESS_TOKEN", "TEST-SYNTHETIC-TOKEN");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "true");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
      vi.stubEnv("GEMINI_API_KEY", "gemini-key");

      mockPreApprovalGet.mockResolvedValueOnce({
        id: "preapp_db_err",
        external_reference: "user_p8__profeaplus__staging",
        status: "authorized",
        auto_recurring: {
          transaction_amount: 22000,
          currency_id: "CLP",
        },
      });

      const mockSelect = vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: {
            user_id: "user_p8",
            mp_external_reference: "user_p8__profeaplus__staging",
            mp_plan: "profeaplus",
          },
          error: null,
        }),
      });
      mockServiceFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: mockSelect,
          }),
        }),
      });

      // RPC fails with database error
      mockServiceRpc.mockResolvedValueOnce({
        data: null,
        error: { message: "Database connection terminated unexpectedly" },
      });

      const headers = createValidWebhookHeaders("preapp_db_err");
      const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=preapp_db_err", {
        method: "POST",
        headers,
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(500);
      const json = await res.json();
      expect(json.error).toBe("Error sincronizando pagos");

      // Verify ZERO direct DML fallback happened
      expect(mockServiceFrom).not.toHaveBeenCalledWith("profiles");
      expect(mockServiceFrom).not.toHaveBeenCalledWith("user_entitlements");

      vi.unstubAllEnvs();
    });
  });
});
