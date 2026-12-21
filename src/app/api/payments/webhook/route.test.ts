import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";
import { verifyMercadoPagoWebhookSignature } from "@/lib/mercadopago-webhook";

// Mock Supabase
const mockSupabase = {
  from: vi.fn(),
  rpc: vi.fn(),
};

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: vi.fn(() => mockSupabase),
}));

// Mock MercadoPago
const mockPreApprovalGet = vi.fn();
const mockPaymentGet = vi.fn();
const mockInvoiceGet = vi.fn();

vi.mock("mercadopago", () => ({
  PreApproval: class {
    get = mockPreApprovalGet;
  },
  Payment: class {
    get = mockPaymentGet;
  },
  Invoice: class {
    get = mockInvoiceGet;
  },
}));

vi.mock("@/lib/mercadopago-webhook", () => ({
  verifyMercadoPagoWebhookSignature: vi.fn(),
}));

vi.mock("@/lib/mercadopago", () => ({
  getMercadoPagoClient: vi.fn(() => ({})),
}));

vi.mock("@/lib/mercadopago/config", () => ({
  assertMercadoPagoRuntimeSafe: vi.fn(),
}));

vi.mock("@/lib/credits", () => ({
  CreditError: class CreditError extends Error {},
}));

vi.mock("@/lib/ai-credit-recharges", () => ({
  isCreditRechargeMetadata: vi.fn(() => false),
  extractRechargeMetadata: vi.fn(),
  applyApprovedCreditRechargePayment: vi.fn(),
}));

describe("POST /api/payments/webhook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.MP_WEBHOOK_SECRET = "secret";
    vi.mocked(verifyMercadoPagoWebhookSignature).mockReturnValue({ ok: true });
  });

  it("fails if signature is invalid", async () => {
    vi.mocked(verifyMercadoPagoWebhookSignature).mockReturnValue({ ok: false, reason: "Invalid" });

    const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=123", {
      method: "POST",
      headers: new Headers({ "x-signature": "bad" })
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
    expect(mockPreApprovalGet).not.toHaveBeenCalled();
    expect(mockSupabase.rpc).not.toHaveBeenCalled();
  });

  it("ignores unknown events", async () => {
    const req = new Request("http://localhost/api/payments/webhook?type=unknown_event&data.id=123", {
      method: "POST"
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockPreApprovalGet).not.toHaveBeenCalled();
    expect(mockSupabase.rpc).not.toHaveBeenCalled();
  });

  it("rejects if local subscription not found", async () => {
    mockPreApprovalGet.mockResolvedValueOnce({
      id: "123",
      external_reference: "user__profeaplus__staging",
    });

    const mockSelect = vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ error: new Error("Not found"), data: null }) });
    mockSupabase.from.mockReturnValueOnce({ select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: mockSelect }) }) });

    const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=123", { method: "POST" });
    const res = await POST(req);

    expect(res.status).toBe(400);
    expect(mockSupabase.rpc).not.toHaveBeenCalled();
  });

  it("rejects if ownership mismatch", async () => {
    mockPreApprovalGet.mockResolvedValueOnce({
      id: "123",
      external_reference: "user__profeaplus__staging",
    });

    const mockSelect = vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ error: null, data: { user_id: "other", mp_external_reference: "user__profeaplus__staging", mp_plan: "profeaplus" } }) });
    mockSupabase.from.mockReturnValueOnce({ select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: mockSelect }) }) });

    const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=123", { method: "POST" });
    const res = await POST(req);

    expect(res.status).toBe(400);
    expect(mockSupabase.rpc).not.toHaveBeenCalled();
  });

  it("updates lifecycle without granting paid entitlement when preapproval authorized", async () => {
    mockPreApprovalGet.mockResolvedValueOnce({
      id: "123",
      external_reference: "user__profeaplus__staging",
      status: "authorized",
      date_created: "2026-01-01",
    });

    const mockSelect = vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ error: null, data: { id: "sub-1", user_id: "user", mp_external_reference: "user__profeaplus__staging", mp_plan: "profeaplus" } }) });
    const mockUpdate = vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });
    mockSupabase.from.mockReturnValueOnce({ select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: mockSelect }) }) });
    mockSupabase.from.mockReturnValueOnce({ update: mockUpdate });

    const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=123", { method: "POST" });
    const res = await POST(req);

    expect(res.status).toBe(200);
    // PreApproval authorized does NOT call entitlement RPC
    expect(mockSupabase.rpc).not.toHaveBeenCalled();
    expect(mockUpdate).toHaveBeenCalledWith(expect.objectContaining({
      mp_status: "authorized",
    }));
  });

  it("calls apply_verified_mp_payment_entitlement when subscription_authorized_payment approved", async () => {
    mockInvoiceGet.mockResolvedValueOnce({
      id: "inv-123",
      preapproval_id: "preapp-123",
      transaction_amount: 22000,
      currency_id: "CLP",
      payment: {
        id: "pay-999",
        status: "approved",
        status_detail: "accredited",
      },
    });

    const mockSelect = vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ error: null, data: { id: "sub-1", user_id: "user", mp_external_reference: "user__profeaplus", mp_plan: "profeaplus" } }) });
    mockSupabase.from.mockReturnValueOnce({ select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: mockSelect }) }) });
    mockSupabase.rpc.mockResolvedValueOnce({ data: { applied: true, duplicate: false }, error: null });

    const req = new Request("http://localhost/api/payments/webhook?type=subscription_authorized_payment&data.id=inv-123", { method: "POST" });
    const res = await POST(req);

    expect(res.status).toBe(200);
    expect(mockSupabase.rpc).toHaveBeenCalledWith("apply_verified_mp_payment_entitlement", expect.objectContaining({
      p_mp_preapproval_id: "preapp-123",
      p_provider_payment_id: "pay-999",
      p_provider_authorized_payment_id: "inv-123",
      p_transaction_amount: 22000,
      p_currency_id: "CLP",
      p_provider_status: "approved",
    }));
  });

  it("fails if requery fails", async () => {
    mockPreApprovalGet.mockRejectedValueOnce(new Error("Network Error"));
    const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=123", { method: "POST" });
    const res = await POST(req);
    expect(res.status).toBe(500);
    expect(mockSupabase.rpc).not.toHaveBeenCalled();
  });

  it("rejects if resource ID mismatches", async () => {
    mockPreApprovalGet.mockResolvedValueOnce({
      id: "different-id",
      external_reference: "user__profeaplus__staging",
    });
    const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=123", { method: "POST" });
    const res = await POST(req);
    // As implemented, it returns 200 { received: true } to stop retries on fake webhooks
    expect(res.status).toBe(200);
    expect(mockSupabase.from).not.toHaveBeenCalled();
    expect(mockSupabase.rpc).not.toHaveBeenCalled();
  });

  it("rejects if external reference mismatch", async () => {
    mockPreApprovalGet.mockResolvedValueOnce({
      id: "123",
      external_reference: "user__profeaplus__staging",
    });
    const mockSelect = vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ error: null, data: { user_id: "user", mp_external_reference: "different", mp_plan: "profeaplus" } }) });
    mockSupabase.from.mockReturnValueOnce({ select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: mockSelect }) }) });

    const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=123", { method: "POST" });
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(mockSupabase.rpc).not.toHaveBeenCalled();
  });

  it("rejects if plan mismatch", async () => {
    mockPreApprovalGet.mockResolvedValueOnce({
      id: "123",
      external_reference: "user__profeaplus__staging",
    });
    const mockSelect = vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ error: null, data: { user_id: "user", mp_external_reference: "user__profeaplus__staging", mp_plan: "different" } }) });
    mockSupabase.from.mockReturnValueOnce({ select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: mockSelect }) }) });

    const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=123", { method: "POST" });
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(mockSupabase.rpc).not.toHaveBeenCalled();
  });

  it("calls RPC successfully when paused", async () => {
    mockPreApprovalGet.mockResolvedValueOnce({
      id: "123",
      external_reference: "user__profeaplus__staging",
      status: "paused",
      date_created: "2026-01-01",
    });

    const mockSelect = vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ error: null, data: { user_id: "user", mp_external_reference: "user__profeaplus__staging", mp_plan: "profeaplus" } }) });
    mockSupabase.from.mockReturnValueOnce({ select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: mockSelect }) }) });
    mockSupabase.rpc.mockResolvedValueOnce({ data: { applied: true, final_status: "paused" }, error: null });

    const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=123", { method: "POST" });
    const res = await POST(req);

    expect(res.status).toBe(200);
    expect(mockSupabase.rpc).toHaveBeenCalledWith("sync_mp_subscription_to_entitlements", expect.objectContaining({
      p_mp_status: "paused",
    }));
  });

  it("calls RPC successfully when cancelled", async () => {
    mockPreApprovalGet.mockResolvedValueOnce({
      id: "123",
      external_reference: "user__profeaplus__staging",
      status: "cancelled",
      date_created: "2026-01-01",
    });

    const mockSelect = vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ error: null, data: { user_id: "user", mp_external_reference: "user__profeaplus__staging", mp_plan: "profeaplus" } }) });
    mockSupabase.from.mockReturnValueOnce({ select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: mockSelect }) }) });
    mockSupabase.rpc.mockResolvedValueOnce({ data: { applied: true, final_status: "cancelled" }, error: null });

    const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=123", { method: "POST" });
    const res = await POST(req);

    expect(res.status).toBe(200);
    expect(mockSupabase.rpc).toHaveBeenCalledWith("sync_mp_subscription_to_entitlements", expect.objectContaining({
      p_mp_status: "cancelled",
    }));
  });

  it("delegates idempotency to RPC for duplicates", async () => {
    mockInvoiceGet.mockResolvedValueOnce({
      id: "inv-dup",
      preapproval_id: "preapp-dup",
      transaction_amount: 22000,
      currency_id: "CLP",
      payment: {
        id: "pay-dup",
        status: "approved",
        status_detail: "accredited",
      },
    });

    const mockSelect = vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ error: null, data: { id: "sub-1", user_id: "user", mp_external_reference: "user__profeaplus", mp_plan: "profeaplus" } }) });
    mockSupabase.from.mockReturnValueOnce({ select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: mockSelect }) }) });
    mockSupabase.rpc.mockResolvedValueOnce({ data: { applied: false, duplicate: true, reason: "payment_already_processed" }, error: null });

    const req = new Request("http://localhost/api/payments/webhook?type=subscription_authorized_payment&data.id=inv-dup", { method: "POST" });
    const res = await POST(req);

    expect(res.status).toBe(200);
    expect(mockSupabase.rpc).toHaveBeenCalledWith("apply_verified_mp_payment_entitlement", expect.objectContaining({
      p_provider_payment_id: "pay-dup",
    }));
  });

  // PROFEA-943: eventos aprobados sin monto o moneda se rechazan (no se sustituyen por el canon).
  it.each([
    ["monto ausente", { currency_id: "CLP" }],
    ["moneda ausente", { transaction_amount: 22000 }],
    ["monto nulo", { transaction_amount: null, currency_id: "CLP" }],
  ])("rechaza factura aprobada con %s sin aplicar entitlement", async (_label, fields) => {
    mockInvoiceGet.mockResolvedValueOnce({
      id: "inv-missing",
      preapproval_id: "preapp-missing",
      ...fields,
      payment: { id: "pay-missing", status: "approved", status_detail: "accredited" },
    });
    const req = new Request("http://localhost/api/payments/webhook?type=subscription_authorized_payment&data.id=inv-missing", { method: "POST" });
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(mockSupabase.rpc).not.toHaveBeenCalledWith("apply_verified_mp_payment_entitlement", expect.anything());
  });

  it("rechaza pago directo aprobado sin monto ni moneda", async () => {
    mockPaymentGet.mockResolvedValueOnce({ id: "pay-x", status: "approved", external_reference: "user__profeaplus" });
    const req = new Request("http://localhost/api/payments/webhook?type=payment&data.id=pay-x", { method: "POST" });
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(mockSupabase.rpc).not.toHaveBeenCalledWith("apply_verified_mp_payment_entitlement", expect.anything());
  });
});
