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
vi.mock("mercadopago", () => ({
  PreApproval: class {
    get = mockPreApprovalGet;
  }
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

  it("ignores non-subscription events", async () => {
    const req = new Request("http://localhost/api/payments/webhook?type=payment&data.id=123", {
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

  it("calls RPC successfully when authorized", async () => {
    mockPreApprovalGet.mockResolvedValueOnce({
      id: "123",
      external_reference: "user__profeaplus__staging",
      status: "authorized",
      date_created: "2026-01-01",
    });

    const mockSelect = vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ error: null, data: { user_id: "user", mp_external_reference: "user__profeaplus__staging", mp_plan: "profeaplus" } }) });
    mockSupabase.from.mockReturnValueOnce({ select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: mockSelect }) }) });

    mockSupabase.rpc.mockResolvedValueOnce({ data: { applied: true, final_status: "authorized" }, error: null });

    const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=123", { method: "POST" });
    const res = await POST(req);

    expect(res.status).toBe(200);
    expect(mockSupabase.rpc).toHaveBeenCalledWith("sync_mp_subscription_to_entitlements", expect.objectContaining({
      p_user_id: "user",
      p_mp_preapproval_id: "123",
      p_mp_status: "authorized",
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
    mockPreApprovalGet.mockResolvedValueOnce({
      id: "123",
      external_reference: "user__profeaplus__staging",
      status: "authorized",
      date_created: "2026-01-01",
    });

    const mockSelect = vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ error: null, data: { user_id: "user", mp_external_reference: "user__profeaplus__staging", mp_plan: "profeaplus" } }) });
    mockSupabase.from.mockReturnValueOnce({ select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: mockSelect }) }) });
    mockSupabase.rpc.mockResolvedValueOnce({ data: { applied: true, idempotent: true, final_status: "authorized" }, error: null });

    const req = new Request("http://localhost/api/payments/webhook?type=preapproval&data.id=123", { method: "POST" });
    const res = await POST(req);

    expect(res.status).toBe(200);
    // The webhook just delegates and handles the idempotent flag properly (logs it)
    expect(mockSupabase.rpc).toHaveBeenCalled();
  });
});
