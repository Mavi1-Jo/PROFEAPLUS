import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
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
const mockPaymentGet = vi.fn();
const mockInvoiceGet = vi.fn();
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
  Payment: class MockPayment {
    get = mockPaymentGet;
  },
  Invoice: class MockInvoice {
    get = mockInvoiceGet;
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
    vi.setSystemTime(new Date(1700000000 * 1000));
    mockGetUser.mockResolvedValue({ data: { user: mockAuthUser } });
  });

  afterEach(() => {
    vi.useRealTimers();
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
    it("invalid webhook signature (tampered v1) is rejected with 401 and zero DB mutation", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);

      const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=123", {
        method: "POST",
        headers: {
          "x-signature": "ts=1700000000,v1=deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef",
          "x-request-id": "req-123",
        },
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(401);
      const json = await res.json();
      expect(json.error).toBe("Firma inválida");

      expect(mockPreApprovalGet).not.toHaveBeenCalled();
      expect(mockServiceRpc).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });

    it("missing x-signature is rejected with 401 and zero DB mutation", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);

      const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=123", {
        method: "POST",
        headers: {
          "x-request-id": "req-123",
        },
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(401);
      expect(mockPreApprovalGet).not.toHaveBeenCalled();
      expect(mockServiceRpc).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });

    it("missing x-request-id is rejected with 401 and zero DB mutation", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);

      const headers = createValidWebhookHeaders("123");
      const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=123", {
        method: "POST",
        headers: {
          "x-signature": headers["x-signature"],
          // Omit x-request-id
        },
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(401);
      expect(mockPreApprovalGet).not.toHaveBeenCalled();
      expect(mockServiceRpc).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });

    it("missing data.id is rejected with 401 and zero DB mutation", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);

      const headers = createValidWebhookHeaders("123");
      const req = new Request("http://localhost/api/payments/webhook?type=preapproval", {
        method: "POST",
        headers,
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(401);
      expect(mockPreApprovalGet).not.toHaveBeenCalled();
      expect(mockServiceRpc).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });

    it("tampered data.id after signature is rejected with 401 and zero DB mutation", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);

      // Signature computed for "123", but URL sends "999"
      const headers = createValidWebhookHeaders("123");
      const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=999", {
        method: "POST",
        headers,
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(401);
      expect(mockPreApprovalGet).not.toHaveBeenCalled();
      expect(mockServiceRpc).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });

    it("tampered x-request-id is rejected with 401 and zero DB mutation", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);

      const headers = createValidWebhookHeaders("123", TEST_WEBHOOK_SECRET, "req-original");
      const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=123", {
        method: "POST",
        headers: {
          "x-signature": headers["x-signature"],
          "x-request-id": "req-tampered",
        },
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(401);
      expect(mockPreApprovalGet).not.toHaveBeenCalled();
      expect(mockServiceRpc).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });

    it("tampered ts is rejected with 401 and zero DB mutation", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);

      const headers = createValidWebhookHeaders("123", TEST_WEBHOOK_SECRET, "req-123", "1700000000");
      const v1 = headers["x-signature"].split("v1=")[1];
      const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=123", {
        method: "POST",
        headers: {
          "x-signature": `ts=9999999999,v1=${v1}`,
          "x-request-id": "req-123",
        },
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(401);
      expect(mockPreApprovalGet).not.toHaveBeenCalled();
      expect(mockServiceRpc).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });

    it("preapproval authorized updates lifecycle without granting paid entitlement", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);
      vi.stubEnv("MP_ACCESS_TOKEN", "TEST-SYNTHETIC-TOKEN");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "true");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
      vi.stubEnv("GEMINI_API_KEY", "gemini-key");

      mockPreApprovalGet.mockResolvedValueOnce({
        id: "preapp_auth_only_1",
        external_reference: "user_p8__profeaplus__staging",
        status: "authorized",
        date_created: "2026-09-16T00:00:00.000Z",
        last_modified: "2026-09-16T01:00:00.000Z",
      });

      const mockSelect = vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: {
            id: "sub_1",
            user_id: "user_p8",
            mp_external_reference: "user_p8__profeaplus__staging",
            mp_plan: "profeaplus",
          },
          error: null,
        }),
      });
      const mockUpdate = vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null }),
      });
      mockServiceFrom.mockReturnValueOnce({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: mockSelect,
          }),
        }),
      });
      mockServiceFrom.mockReturnValueOnce({
        update: mockUpdate,
      });

      const headers = createValidWebhookHeaders("preapp_auth_only_1");
      const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=preapp_auth_only_1", {
        method: "POST",
        headers,
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(200);

      // Preapproval authorized alone MUST NOT call entitlement RPC
      expect(mockServiceRpc).not.toHaveBeenCalled();
      // Lifecycle updated on subscriptions table
      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          mp_status: "authorized",
        })
      );

      vi.unstubAllEnvs();
    });

    it("approved verified recurring payment (subscription_authorized_payment) grants Profe A+ via apply_verified_mp_payment_entitlement", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);
      vi.stubEnv("MP_ACCESS_TOKEN", "TEST-SYNTHETIC-TOKEN");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "true");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
      vi.stubEnv("GEMINI_API_KEY", "gemini-key");

      mockInvoiceGet.mockResolvedValueOnce({
        id: "inv_approved_1",
        preapproval_id: "preapp_p8_1",
        transaction_amount: 22000,
        currency_id: "CLP",
        debit_date: "2026-09-16T01:00:00.000Z",
        payment: {
          id: "pay_nested_1",
          status: "approved",
          status_detail: "accredited",
        },
      });

      const mockSelect = vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: {
            id: "sub_1",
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
        data: { applied: true, duplicate: false, reason: "payment_applied_successfully" },
        error: null,
      });

      const headers = createValidWebhookHeaders("inv_approved_1");
      const req = new Request("http://localhost/api/payments/webhook?type=subscription_authorized_payment&data.id=inv_approved_1", {
        method: "POST",
        headers,
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(200);

      expect(mockServiceRpc).toHaveBeenCalledWith("apply_verified_mp_payment_entitlement", {
        p_mp_preapproval_id: "preapp_p8_1",
        p_provider_payment_id: "pay_nested_1",
        p_provider_authorized_payment_id: "inv_approved_1",
        p_transaction_amount: 22000,
        p_currency_id: "CLP",
        p_provider_status: "approved",
        p_provider_paid_at: "2026-09-16T01:00:00.000Z",
        p_current_period_end: null,
        p_metadata: expect.objectContaining({
          authorized_payment_id: "inv_approved_1",
          payment_id: "pay_nested_1",
        }),
      });

      vi.unstubAllEnvs();
    });

    it("authorized-payment with pending nested payment does NOT grant entitlement", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);
      vi.stubEnv("MP_ACCESS_TOKEN", "TEST-SYNTHETIC-TOKEN");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "true");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
      vi.stubEnv("GEMINI_API_KEY", "gemini-key");

      mockInvoiceGet.mockResolvedValueOnce({
        id: "inv_pending_1",
        preapproval_id: "preapp_p8_1",
        transaction_amount: 22000,
        currency_id: "CLP",
        payment: {
          id: "pay_pending_1",
          status: "pending",
          status_detail: "pending_contingency",
        },
      });

      const headers = createValidWebhookHeaders("inv_pending_1");
      const req = new Request("http://localhost/api/payments/webhook?type=subscription_authorized_payment&data.id=inv_pending_1", {
        method: "POST",
        headers,
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(200);

      // RPC not called, zero entitlement mutation
      expect(mockServiceRpc).not.toHaveBeenCalled();

      vi.unstubAllEnvs();
    });

    it("authorized-payment with rejected nested payment does NOT grant entitlement", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);
      vi.stubEnv("MP_ACCESS_TOKEN", "TEST-SYNTHETIC-TOKEN");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "true");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
      vi.stubEnv("GEMINI_API_KEY", "gemini-key");

      mockInvoiceGet.mockResolvedValueOnce({
        id: "inv_rejected_1",
        preapproval_id: "preapp_p8_1",
        transaction_amount: 22000,
        currency_id: "CLP",
        payment: {
          id: "pay_rejected_1",
          status: "rejected",
          status_detail: "cc_rejected_insufficient_amount",
        },
      });

      const headers = createValidWebhookHeaders("inv_rejected_1");
      const req = new Request("http://localhost/api/payments/webhook?type=subscription_authorized_payment&data.id=inv_rejected_1", {
        method: "POST",
        headers,
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(200);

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

      mockInvoiceGet.mockResolvedValueOnce({
        id: "inv_tampered_amount",
        preapproval_id: "preapp_p8_1",
        transaction_amount: 1000, // Tampered! Not 22000!
        currency_id: "CLP",
        payment: {
          id: "pay_tampered_amount",
          status: "approved",
        },
      });

      const headers = createValidWebhookHeaders("inv_tampered_amount");
      const req = new Request("http://localhost/api/payments/webhook?type=subscription_authorized_payment&data.id=inv_tampered_amount", {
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

      mockInvoiceGet.mockResolvedValueOnce({
        id: "inv_tampered_curr",
        preapproval_id: "preapp_p8_1",
        transaction_amount: 22000,
        currency_id: "USD", // Tampered! Not CLP!
        payment: {
          id: "pay_tampered_curr",
          status: "approved",
        },
      });

      const headers = createValidWebhookHeaders("inv_tampered_curr");
      const req = new Request("http://localhost/api/payments/webhook?type=subscription_authorized_payment&data.id=inv_tampered_curr", {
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

    it("approved payment topic matching local subscription grants Profe A+ via apply_verified_mp_payment_entitlement", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);
      vi.stubEnv("MP_ACCESS_TOKEN", "TEST-SYNTHETIC-TOKEN");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "true");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
      vi.stubEnv("GEMINI_API_KEY", "gemini-key");

      mockPaymentGet.mockResolvedValueOnce({
        id: "pay_direct_1",
        status: "approved",
        transaction_amount: 22000,
        currency_id: "CLP",
        external_reference: "user_p8__profeaplus__staging",
        date_approved: "2026-09-16T02:00:00.000Z",
      });

      const mockSelect = vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: {
            id: "sub_1",
            user_id: "user_p8",
            mp_preapproval_id: "preapp_p8_1",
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
        data: { applied: true, duplicate: false },
        error: null,
      });

      const headers = createValidWebhookHeaders("pay_direct_1");
      const req = new Request("http://localhost/api/payments/webhook?type=payment&data.id=pay_direct_1", {
        method: "POST",
        headers,
      });

      const res = await webhookRoute(req);
      expect(res.status).toBe(200);

      expect(mockServiceRpc).toHaveBeenCalledWith("apply_verified_mp_payment_entitlement", {
        p_mp_preapproval_id: "preapp_p8_1",
        p_provider_payment_id: "pay_direct_1",
        p_provider_authorized_payment_id: null,
        p_transaction_amount: 22000,
        p_currency_id: "CLP",
        p_provider_status: "approved",
        p_provider_paid_at: "2026-09-16T02:00:00.000Z",
        p_current_period_end: null,
        p_metadata: expect.objectContaining({
          topic: "payment",
          payment_id: "pay_direct_1",
        }),
      });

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
        date_created: "2026-09-16T00:00:00.000Z",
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

    it("duplicate approved payment delegates to RPC idempotency with duplicate=true", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);
      vi.stubEnv("MP_ACCESS_TOKEN", "TEST-SYNTHETIC-TOKEN");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "true");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
      vi.stubEnv("GEMINI_API_KEY", "gemini-key");

      mockInvoiceGet.mockResolvedValue({
        id: "inv_dup",
        preapproval_id: "preapp_dup",
        transaction_amount: 22000,
        currency_id: "CLP",
        payment: {
          id: "pay_dup_1",
          status: "approved",
        },
      });

      const mockSelect = vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: {
            id: "sub_dup",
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

      // First run: applied = true, duplicate = false
      mockServiceRpc.mockResolvedValueOnce({
        data: { applied: true, duplicate: false, reason: "payment_applied_successfully" },
        error: null,
      });

      const headers = createValidWebhookHeaders("inv_dup");
      const req1 = new Request("http://localhost/api/payments/webhook?type=subscription_authorized_payment&data.id=inv_dup", {
        method: "POST",
        headers,
      });
      const res1 = await webhookRoute(req1);
      expect(res1.status).toBe(200);

      // Duplicate run: applied = false, duplicate = true (idempotent no-op)
      mockServiceRpc.mockResolvedValueOnce({
        data: { applied: false, duplicate: true, reason: "payment_already_processed" },
        error: null,
      });

      const req2 = new Request("http://localhost/api/payments/webhook?type=subscription_authorized_payment&data.id=inv_dup", {
        method: "POST",
        headers,
      });
      const res2 = await webhookRoute(req2);
      expect(res2.status).toBe(200);

      expect(mockServiceRpc).toHaveBeenCalledTimes(2);

      vi.unstubAllEnvs();
    });

    it("two distinct monthly payments for same subscription both invoke apply_verified_mp_payment_entitlement", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);
      vi.stubEnv("MP_ACCESS_TOKEN", "TEST-SYNTHETIC-TOKEN");
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT", "true");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
      vi.stubEnv("GEMINI_API_KEY", "gemini-key");

      const mockSelect = vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: {
            id: "sub_recurring",
            user_id: "user_recurring",
            mp_external_reference: "user_recurring__profeaplus",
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

      // Payment 1: Month 1
      mockInvoiceGet.mockResolvedValueOnce({
        id: "inv_month_1",
        preapproval_id: "preapp_recurring",
        transaction_amount: 22000,
        currency_id: "CLP",
        payment: { id: "pay_month_1", status: "approved" },
      });
      mockServiceRpc.mockResolvedValueOnce({ data: { applied: true, duplicate: false }, error: null });

      const req1 = new Request("http://localhost/api/payments/webhook?type=subscription_authorized_payment&data.id=inv_month_1", {
        method: "POST",
        headers: createValidWebhookHeaders("inv_month_1"),
      });
      const res1 = await webhookRoute(req1);
      expect(res1.status).toBe(200);
      expect(mockServiceRpc).toHaveBeenLastCalledWith("apply_verified_mp_payment_entitlement", expect.objectContaining({
        p_provider_payment_id: "pay_month_1",
      }));

      // Payment 2: Month 2 (Distinct payment ID for same subscription)
      mockInvoiceGet.mockResolvedValueOnce({
        id: "inv_month_2",
        preapproval_id: "preapp_recurring",
        transaction_amount: 22000,
        currency_id: "CLP",
        payment: { id: "pay_month_2", status: "approved" },
      });
      mockServiceRpc.mockResolvedValueOnce({ data: { applied: true, duplicate: false }, error: null });

      const req2 = new Request("http://localhost/api/payments/webhook?type=subscription_authorized_payment&data.id=inv_month_2", {
        method: "POST",
        headers: createValidWebhookHeaders("inv_month_2"),
      });
      const res2 = await webhookRoute(req2);
      expect(res2.status).toBe(200);
      expect(mockServiceRpc).toHaveBeenLastCalledWith("apply_verified_mp_payment_entitlement", expect.objectContaining({
        p_provider_payment_id: "pay_month_2",
      }));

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

      mockInvoiceGet.mockRejectedValueOnce(new Error("MercadoPago 503 Service Unavailable"));

      const headers = createValidWebhookHeaders("inv_fail");
      const req = new Request("http://localhost/api/payments/webhook?type=subscription_authorized_payment&data.id=inv_fail", {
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

      mockInvoiceGet.mockResolvedValueOnce({
        id: "inv_db_err",
        preapproval_id: "preapp_db_err",
        transaction_amount: 22000,
        currency_id: "CLP",
        payment: {
          id: "pay_db_err",
          status: "approved",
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

      const headers = createValidWebhookHeaders("inv_db_err");
      const req = new Request("http://localhost/api/payments/webhook?type=subscription_authorized_payment&data.id=inv_db_err", {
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
