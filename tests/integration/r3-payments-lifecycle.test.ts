import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { POST as cancelPOST } from "@/app/api/payments/cancel/route";
import { POST as checkoutPOST } from "@/app/api/billing/profea-plus/checkout/route";
import { POST as webhookPOST } from "@/app/api/payments/webhook/route";
import {
  verifyMercadoPagoWebhookSignature,
  buildMercadoPagoSignatureTemplate,
  parseMercadoPagoSignature,
  resolveWebhookMaxAgeSeconds,
  DEFAULT_WEBHOOK_MAX_AGE_SECONDS,
} from "@/lib/mercadopago-webhook";
import {
  CANONICAL_PRICING_POLICY,
  CANONICAL_MP_PLAN_AMOUNT,
  CANONICAL_MP_PLAN_CURRENCY,
} from "@/lib/plans";
import crypto from "node:crypto";

// Mock Supabase
const mockSupabase = {
  auth: {
    getUser: vi.fn(),
  },
  from: vi.fn(),
  rpc: vi.fn(),
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() => mockSupabase),
}));

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: vi.fn(() => mockSupabase),
}));

// Mock MercadoPago
const mockPreApprovalCreate = vi.fn();
const mockPreApprovalUpdate = vi.fn();
const mockPreApprovalGet = vi.fn();
const mockPaymentGet = vi.fn();

vi.mock("mercadopago", () => ({
  PreApproval: class {
    create = mockPreApprovalCreate;
    update = mockPreApprovalUpdate;
    get = mockPreApprovalGet;
  },
  Payment: class {
    get = mockPaymentGet;
  },
}));

vi.mock("@/lib/mercadopago", () => ({
  getMercadoPagoClient: vi.fn(() => ({})),
}));

vi.mock("@/lib/mercadopago/config", () => ({
  isMercadoPagoStagingEnabled: vi.fn(() => true),
  isMercadoPagoConfiguredForStaging: vi.fn(() => true),
  getMercadoPagoEnvironment: vi.fn(() => "staging"),
  checkMercadoPagoProductionReadiness: vi.fn(() => ({ ok: true })),
  assertMercadoPagoRuntimeSafe: vi.fn(),
}));

describe("R3: Payments State Machine & Lifecycle Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase.from.mockReset();
    mockSupabase.rpc.mockReset();
    mockSupabase.auth.getUser.mockReset();
    mockPreApprovalCreate.mockReset();
    mockPreApprovalUpdate.mockReset();
    mockPreApprovalGet.mockReset();
    mockPaymentGet.mockReset();
    process.env.APP_URL = "http://localhost:3000";
    process.env.MP_WEBHOOK_SECRET = "test_webhook_secret_key";
    delete process.env.MP_WEBHOOK_MAX_AGE_SECONDS;
  });

  describe("A — Price Authority & Invariant Consistency", () => {
    it("derives all payment and checkout configurations from CANONICAL_PRICING_POLICY", () => {
      expect(CANONICAL_MP_PLAN_AMOUNT).toBe(22000);
      expect(CANONICAL_MP_PLAN_CURRENCY).toBe("CLP");
      expect(CANONICAL_PRICING_POLICY.checkoutByMarket.CL.monthlyAmount).toBe(CANONICAL_MP_PLAN_AMOUNT);
      expect(CANONICAL_PRICING_POLICY.checkoutByMarket.CL.currency).toBe(CANONICAL_MP_PLAN_CURRENCY);
    });
  });

  describe("B — Resubscription (P1-02)", () => {
    it("binds new preapproval using onConflict: user_id to prevent duplicate rows", async () => {
      mockSupabase.auth.getUser.mockResolvedValueOnce({
        data: { user: { id: "returning-user-456", email: "teacher@profea.cl" } },
      });

      mockPreApprovalCreate.mockResolvedValueOnce({
        id: "new-preapp-999",
        init_point: "https://mercadopago.cl/checkout/new-preapp-999",
        date_created: "2026-09-26T00:00:00.000Z",
      });

      const mockUpsert = vi.fn().mockResolvedValueOnce({ error: null });
      mockSupabase.from.mockReturnValueOnce({ upsert: mockUpsert });

      const res = await checkoutPOST();
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.url).toBe("https://mercadopago.cl/checkout/new-preapp-999");
      expect(mockUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          user_id: "returning-user-456",
          mp_preapproval_id: "new-preapp-999",
          mp_plan: "profeaplus",
        }),
        expect.objectContaining({
          onConflict: "user_id",
        })
      );
    });
  });

  describe("C — Cancellation Convergence (P2-02)", () => {
    it("returns idempotent success if subscription is already cancelled locally", async () => {
      mockSupabase.auth.getUser.mockResolvedValueOnce({
        data: { user: { id: "user-cancel-1" } },
      });

      const mockSelect = vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValueOnce({
          data: {
            user_id: "user-cancel-1",
            mp_status: "cancelled",
            mp_plan: "profeaplus",
            mp_external_reference: "user-cancel-1__profeaplus",
          },
          error: null,
        }),
      });
      mockSupabase.from.mockReturnValueOnce({ select: vi.fn().mockReturnValue({ eq: mockSelect }) });

      const req = new Request("http://localhost/api/payments/cancel", {
        method: "POST",
        body: JSON.stringify({ preapprovalId: "preapp-already-cancelled" }),
      });

      const res = await cancelPOST(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.result.alreadyCancelled).toBe(true);
      expect(mockPreApprovalUpdate).not.toHaveBeenCalled();
      expect(mockSupabase.rpc).not.toHaveBeenCalled();
    });

    it("converges local state if remote was already cancelled but local write previously failed", async () => {
      mockSupabase.auth.getUser.mockResolvedValueOnce({
        data: { user: { id: "user-cancel-2" } },
      });

      const mockSelect = vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValueOnce({
          data: {
            user_id: "user-cancel-2",
            mp_status: "authorized", // Local state was not updated yet
            mp_plan: "profeaplus",
            mp_external_reference: "user-cancel-2__profeaplus",
          },
          error: null,
        }),
      });
      mockSupabase.from.mockReturnValueOnce({ select: vi.fn().mockReturnValue({ eq: mockSelect }) });

      // preapproval.update fails because remote is already cancelled
      mockPreApprovalUpdate.mockRejectedValueOnce(new Error("Preapproval is already cancelled"));
      // preapproval.get confirms remote is already cancelled
      mockPreApprovalGet.mockResolvedValueOnce({
        id: "preapp-remote-cancelled",
        status: "cancelled",
        last_modified: "2026-09-26T01:00:00.000Z",
      });

      mockSupabase.rpc.mockResolvedValueOnce({
        data: { applied: true, final_status: "cancelled" },
        error: null,
      });

      const req = new Request("http://localhost/api/payments/cancel", {
        method: "POST",
        body: JSON.stringify({ preapprovalId: "preapp-remote-cancelled" }),
      });

      const res = await cancelPOST(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(mockPreApprovalGet).toHaveBeenCalledWith({ id: "preapp-remote-cancelled" });
      expect(mockSupabase.rpc).toHaveBeenCalledWith(
        "sync_mp_subscription_to_entitlements",
        expect.objectContaining({
          p_user_id: "user-cancel-2",
          p_mp_preapproval_id: "preapp-remote-cancelled",
          p_mp_status: "cancelled",
        })
      );
    });
  });

  describe("D — Stale Authorized Event & Invariant Guards (P2-16 & Req 10)", () => {
    it("ignores older authorized event if local subscription has newer timestamp", async () => {
      const secret = "test_webhook_secret_key";
      const dataId = "preapp-stale-1";
      const requestId = "req-1";
      const nowSeconds = Math.floor(Date.now() / 1000);
      const template = `id:${dataId};request-id:${requestId};ts:${nowSeconds};`;
      const v1 = crypto.createHmac("sha256", secret).update(template).digest("hex");
      const signatureHeader = `ts=${nowSeconds},v1=${v1}`;

      mockPreApprovalGet.mockResolvedValueOnce({
        id: dataId,
        external_reference: "user-stale__profeaplus__staging",
        status: "authorized",
        date_created: "2026-09-01T00:00:00.000Z",
        last_modified: "2026-09-01T00:00:00.000Z", // Older timestamp
      });

      const mockSelect = vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: {
            id: "sub-stale-1",
            user_id: "user-stale",
            mp_external_reference: "user-stale__profeaplus__staging",
            mp_plan: "profeaplus",
            mp_status: "authorized",
            mp_last_event_at: "2026-09-15T00:00:00.000Z", // Local has newer event
          },
          error: null,
        }),
      });

      const mockUpdate = vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === "subscriptions") {
          return {
            select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: mockSelect }) }),
            update: mockUpdate,
          };
        }
        return {};
      });

      const req = new Request(`http://localhost/api/payments/webhook?type=preapproval&data.id=${dataId}`, {
        method: "POST",
        headers: new Headers({
          "x-signature": signatureHeader,
          "x-request-id": requestId,
        }),
      });

      const res = await webhookPOST(req);
      expect(res.status).toBe(200);
      // Stale event discarded: update was NOT called
      expect(mockUpdate).not.toHaveBeenCalled();
      expect(mockSupabase.rpc).not.toHaveBeenCalledWith("apply_verified_mp_payment_entitlement", expect.anything());
    });

    it("preapproval authorized event NEVER calls apply_verified_mp_payment_entitlement", async () => {
      const secret = "test_webhook_secret_key";
      const dataId = "preapp-auth-invariant";
      const requestId = "req-2";
      const nowSeconds = Math.floor(Date.now() / 1000);
      const template = `id:${dataId};request-id:${requestId};ts:${nowSeconds};`;
      const v1 = crypto.createHmac("sha256", secret).update(template).digest("hex");
      const signatureHeader = `ts=${nowSeconds},v1=${v1}`;

      mockPreApprovalGet.mockResolvedValueOnce({
        id: dataId,
        external_reference: "user-inv__profeaplus__staging",
        status: "authorized",
        date_created: "2026-09-26T00:00:00.000Z",
        last_modified: "2026-09-26T00:00:00.000Z",
      });

      const mockSelect = vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: {
            id: "sub-inv-1",
            user_id: "user-inv",
            mp_external_reference: "user-inv__profeaplus__staging",
            mp_plan: "profeaplus",
            mp_status: "pending",
            mp_last_event_at: "2026-09-25T00:00:00.000Z",
          },
          error: null,
        }),
      });

      const mockUpdate = vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === "subscriptions") {
          return {
            select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: mockSelect }) }),
            update: mockUpdate,
          };
        }
        return {};
      });

      const req = new Request(`http://localhost/api/payments/webhook?type=preapproval&data.id=${dataId}`, {
        method: "POST",
        headers: new Headers({
          "x-signature": signatureHeader,
          "x-request-id": requestId,
        }),
      });

      const res = await webhookPOST(req);
      expect(res.status).toBe(200);
      // Hard invariant: PREAPPROVAL_AUTHORIZED != VERIFIED_PAYMENT
      expect(mockSupabase.rpc).not.toHaveBeenCalledWith("apply_verified_mp_payment_entitlement", expect.anything());
    });

    it("preapproval authorized CANNOT resurrect an already cancelled subscription", async () => {
      const secret = "test_webhook_secret_key";
      const dataId = "preapp-cancelled-sub";
      const requestId = "req-3";
      const nowSeconds = Math.floor(Date.now() / 1000);
      const template = `id:${dataId};request-id:${requestId};ts:${nowSeconds};`;
      const v1 = crypto.createHmac("sha256", secret).update(template).digest("hex");
      const signatureHeader = `ts=${nowSeconds},v1=${v1}`;

      mockPreApprovalGet.mockResolvedValueOnce({
        id: dataId,
        external_reference: "user-canc__profeaplus__staging",
        status: "authorized",
        last_modified: "2026-09-26T02:00:00.000Z",
      });

      const mockSelect = vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: {
            id: "sub-canc-1",
            user_id: "user-canc",
            mp_external_reference: "user-canc__profeaplus__staging",
            mp_plan: "profeaplus",
            mp_status: "cancelled", // Already cancelled
            mp_last_event_at: "2026-09-26T01:00:00.000Z",
          },
          error: null,
        }),
      });

      const mockUpdate = vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === "subscriptions") {
          return {
            select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: mockSelect }) }),
            update: mockUpdate,
          };
        }
        return {};
      });

      const req = new Request(`http://localhost/api/payments/webhook?type=preapproval&data.id=${dataId}`, {
        method: "POST",
        headers: new Headers({
          "x-signature": signatureHeader,
          "x-request-id": requestId,
        }),
      });

      const res = await webhookPOST(req);
      expect(res.status).toBe(200);
      // Cannot reactivate: update was NOT called
      expect(mockUpdate).not.toHaveBeenCalled();
    });
  });

  describe("E — Webhook Freshness, Config Parsing & Route-Level Proof (H-02 & R3.1)", () => {
    const secret = "test_webhook_secret_key";
    const dataId = "preapp-route-fresh-1";
    const requestId = "req-route-fresh-1";
    const DETERMINISTIC_NOW = 1700000000;

    beforeEach(() => {
      vi.setSystemTime(new Date(DETERMINISTIC_NOW * 1000));
    });

    afterEach(() => {
      vi.useRealTimers();
      delete process.env.MP_WEBHOOK_MAX_AGE_SECONDS;
    });

    function createSignedHeaders(pDataId: string, ts: number, pSecret = secret, pRequestId = requestId) {
      const template = `id:${pDataId.toLowerCase()};request-id:${pRequestId};ts:${ts};`;
      const v1 = crypto.createHmac("sha256", pSecret).update(template).digest("hex");
      return {
        "x-signature": `ts=${ts},v1=${v1}`,
        "x-request-id": pRequestId,
      };
    }

    describe("1. Safe Config Parsing (resolveWebhookMaxAgeSeconds)", () => {
      it("falls back safely to 300 on missing, empty, or whitespace value", () => {
        expect(resolveWebhookMaxAgeSeconds(undefined)).toBe(300);
        expect(resolveWebhookMaxAgeSeconds(null)).toBe(300);
        expect(resolveWebhookMaxAgeSeconds("")).toBe(300);
        expect(resolveWebhookMaxAgeSeconds("   ")).toBe(300);
      });

      it("falls back safely to 300 on malformed, non-numeric, zero, or negative value", () => {
        expect(resolveWebhookMaxAgeSeconds("abc")).toBe(300);
        expect(resolveWebhookMaxAgeSeconds("NaN")).toBe(300);
        expect(resolveWebhookMaxAgeSeconds("0")).toBe(300);
        expect(resolveWebhookMaxAgeSeconds("-1")).toBe(300);
        expect(resolveWebhookMaxAgeSeconds("-300")).toBe(300);
        expect(resolveWebhookMaxAgeSeconds("12.5")).toBe(300);
      });

      it("returns parsed integer for valid positive integer configuration", () => {
        expect(resolveWebhookMaxAgeSeconds("600")).toBe(600);
        expect(resolveWebhookMaxAgeSeconds("120")).toBe(120);
        expect(resolveWebhookMaxAgeSeconds("300")).toBe(300);
      });
    });

    describe("2. Helper-Level Signature & Freshness Verification", () => {
      it("accepts valid recent webhook within freshness window", () => {
        const headers = createSignedHeaders(dataId, DETERMINISTIC_NOW - 50);
        const result = verifyMercadoPagoWebhookSignature({
          signatureHeader: headers["x-signature"],
          requestId: headers["x-request-id"],
          dataId,
          secret,
        });
        expect(result.ok).toBe(true);
      });

      it("rejects validly signed webhook if timestamp is older than freshness window (stale)", () => {
        const headers = createSignedHeaders(dataId, DETERMINISTIC_NOW - 350);
        const result = verifyMercadoPagoWebhookSignature({
          signatureHeader: headers["x-signature"],
          requestId: headers["x-request-id"],
          dataId,
          secret,
        });
        expect(result.ok).toBe(false);
        expect(result.reason).toBe("stale_timestamp");
      });

      it("rejects webhook if signature is invalid", () => {
        const headers = {
          "x-signature": `ts=${DETERMINISTIC_NOW},v1=0000000000000000000000000000000000000000000000000000000000000000`,
          "x-request-id": requestId,
        };
        const result = verifyMercadoPagoWebhookSignature({
          signatureHeader: headers["x-signature"],
          requestId: headers["x-request-id"],
          dataId,
          secret,
        });
        expect(result.ok).toBe(false);
        expect(result.reason).toBe("signature_mismatch");
      });
    });

    describe("3. Route-Level Freshness Proof (POST /api/payments/webhook)", () => {
      it("WEBHOOK_ROUTE_RECENT_VALID_SIGNATURE_TEST: accepts recent valid signed webhook without freshness override", async () => {
        delete process.env.MP_WEBHOOK_MAX_AGE_SECONDS;
        // Age = 100 seconds (<= 300s window)
        const ts = DETERMINISTIC_NOW - 100;
        const headers = createSignedHeaders(dataId, ts);

        mockPreApprovalGet.mockResolvedValueOnce({
          id: dataId,
          external_reference: "user-route-1__profeaplus__staging",
          status: "authorized",
          last_modified: new Date(ts * 1000).toISOString(),
        });

        const mockSelect = vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              id: "sub-route-1",
              user_id: "user-route-1",
              mp_external_reference: "user-route-1__profeaplus__staging",
              mp_plan: "profeaplus",
              mp_status: "pending",
              mp_last_event_at: new Date((ts - 10) * 1000).toISOString(),
            },
            error: null,
          }),
        });

        mockSupabase.from.mockImplementation((table: string) => {
          if (table === "subscriptions") {
            return {
              select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: mockSelect }) }),
              update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
            };
          }
          return {};
        });

        const req = new Request(`http://localhost/api/payments/webhook?type=preapproval&data.id=${dataId}`, {
          method: "POST",
          headers: new Headers(headers),
        });

        const res = await webhookPOST(req);
        // Not rejected as stale (status 200)
        expect(res.status).toBe(200);
        const json = await res.json();
        expect(json.received).toBe(true);
      });

      it("WEBHOOK_ROUTE_STALE_VALID_SIGNATURE_TEST: rejects stale valid signed webhook without freshness override", async () => {
        delete process.env.MP_WEBHOOK_MAX_AGE_SECONDS;
        // Age = 350 seconds (> 300s window)
        const ts = DETERMINISTIC_NOW - 350;
        const headers = createSignedHeaders(dataId, ts);

        const req = new Request(`http://localhost/api/payments/webhook?type=preapproval&data.id=${dataId}`, {
          method: "POST",
          headers: new Headers(headers),
        });

        const res = await webhookPOST(req);
        // Canonical route semantics: 401 Firma inválida
        expect(res.status).toBe(401);
        const json = await res.json();
        expect(json.error).toBe("Firma inválida");

        // Payment handler does not proceed: zero provider lookups, zero DB mutations
        expect(mockPreApprovalGet).not.toHaveBeenCalled();
        expect(mockSupabase.from).not.toHaveBeenCalled();
        expect(mockSupabase.rpc).not.toHaveBeenCalled();
      });

      it("WEBHOOK_ROUTE_INVALID_SIGNATURE_TEST: rejects invalid signature with 401", async () => {
        const headers = {
          "x-signature": `ts=${DETERMINISTIC_NOW},v1=badbadbadbadbadbadbadbadbadbadbadbadbadbadbadbadbadbadbadbadbadbadbadbad`,
          "x-request-id": requestId,
        };

        const req = new Request(`http://localhost/api/payments/webhook?type=preapproval&data.id=${dataId}`, {
          method: "POST",
          headers: new Headers(headers),
        });

        const res = await webhookPOST(req);
        expect(res.status).toBe(401);
        const json = await res.json();
        expect(json.error).toBe("Firma inválida");

        expect(mockPreApprovalGet).not.toHaveBeenCalled();
      });

      it("WEBHOOK_BOUNDARY_TEST: accepts exact boundary age <= 300s and rejects boundary age > 300s", async () => {
        delete process.env.MP_WEBHOOK_MAX_AGE_SECONDS;

        // Boundary A: age = 300 seconds (ts = now - 300) -> age <= 300 -> ACCEPTED
        const tsExact300 = DETERMINISTIC_NOW - 300;
        const headersExact = createSignedHeaders("preapp-boundary-300", tsExact300);

        mockPreApprovalGet.mockResolvedValueOnce({
          id: "preapp-boundary-300",
          external_reference: "user-b300__profeaplus__staging",
          status: "authorized",
          last_modified: new Date(tsExact300 * 1000).toISOString(),
        });

        const mockSelect300 = vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              id: "sub-b300",
              user_id: "user-b300",
              mp_external_reference: "user-b300__profeaplus__staging",
              mp_plan: "profeaplus",
              mp_status: "pending",
              mp_last_event_at: new Date((tsExact300 - 10) * 1000).toISOString(),
            },
            error: null,
          }),
        });

        mockSupabase.from.mockImplementation((table: string) => {
          if (table === "subscriptions") {
            return {
              select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: mockSelect300 }) }),
              update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
            };
          }
          return {};
        });

        const reqExact = new Request(`http://localhost/api/payments/webhook?type=preapproval&data.id=preapp-boundary-300`, {
          method: "POST",
          headers: new Headers(headersExact),
        });

        const resExact = await webhookPOST(reqExact);
        expect(resExact.status).toBe(200);

        // Boundary B: age = 301 seconds (ts = now - 301) -> age > 300 -> REJECTED
        const ts301 = DETERMINISTIC_NOW - 301;
        const headers301 = createSignedHeaders("preapp-boundary-301", ts301);

        const req301 = new Request(`http://localhost/api/payments/webhook?type=preapproval&data.id=preapp-boundary-301`, {
          method: "POST",
          headers: new Headers(headers301),
        });

        const res301 = await webhookPOST(req301);
        expect(res301.status).toBe(401);
      });

      it("WEBHOOK_INVALID_CONFIG_TEST: invalid/zero/negative env falls back to 300s; stale remains blocked", async () => {
        const testConfigs = ["abc", "0", "-60", "NaN", ""];

        for (const badVal of testConfigs) {
          process.env.MP_WEBHOOK_MAX_AGE_SECONDS = badVal;

          // Stale at 301 seconds must still be rejected under safe fallback 300
          const staleTs = DETERMINISTIC_NOW - 301;
          const headersStale = createSignedHeaders("preapp-bad-env", staleTs);

          const reqStale = new Request(`http://localhost/api/payments/webhook?type=preapproval&data.id=preapp-bad-env`, {
            method: "POST",
            headers: new Headers(headersStale),
          });

          const resStale = await webhookPOST(reqStale);
          expect(resStale.status).toBe(401);
          const jsonStale = await resStale.json();
          expect(jsonStale.error).toBe("Firma inválida");
        }
      });
    });
  });
});
