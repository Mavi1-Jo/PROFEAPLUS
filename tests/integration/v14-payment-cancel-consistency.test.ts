import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST as cancelRoute } from "@/app/api/payments/cancel/route";

const mockPreapprovalUpdate = vi.fn();
const mockGetMercadoPagoClient = vi.fn(() => ({}));

vi.mock("@/lib/mercadopago", () => ({
  getMercadoPagoClient: () => mockGetMercadoPagoClient(),
}));

vi.mock("mercadopago", () => ({
  PreApproval: vi.fn(function MockPreApproval() {
    return {
      update: (...args: unknown[]) => mockPreapprovalUpdate(...args),
    };
  }),
}));

let mockUser: { id: string } | null = { id: "user_test_cancel_123" };
let mockSubscriptionRow: { user_id: string; mp_status: string; mp_plan: string; mp_external_reference: string } | null = null;
let mockRpcResult: { data: unknown; error: unknown } = { data: { applied: true }, error: null };
const mockUpdates: { table: string; data: unknown }[] = [];

const mockSupabase = {
  auth: {
    getUser: vi.fn(async () => ({ data: { user: mockUser }, error: null })),
  },
  from: vi.fn((table: string) => ({
    select: vi.fn(() => ({
      eq: vi.fn(() => ({
        single: vi.fn(async () => ({
          data: mockSubscriptionRow,
          error: mockSubscriptionRow ? null : { message: "Not found" },
        })),
      })),
    })),
    update: vi.fn((data: unknown) => {
      mockUpdates.push({ table, data });
      return {
        eq: vi.fn(() => Promise.resolve({ data: null, error: null })),
      };
    }),
  })),
  rpc: vi.fn(async () => mockRpcResult),
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => mockSupabase),
}));

describe("V14/V16 Payment Cancel Consistency Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser = { id: "user_test_cancel_123" };
    mockSubscriptionRow = {
      user_id: "user_test_cancel_123",
      mp_status: "authorized",
      mp_plan: "profeaplus",
      mp_external_reference: "ext_ref_123",
    };
    mockRpcResult = { data: { applied: true, final_status: "cancelled" }, error: null };
    mockUpdates.length = 0;
    mockPreapprovalUpdate.mockResolvedValue({
      id: "preapproval_123",
      status: "cancelled",
      last_modified: "2026-08-24T18:00:00.000Z",
      next_payment_date: null,
    });
  });

  it("1. Unauthenticated request: returns 401 and does not call remote MP or local RPC", async () => {
    mockUser = null;

    const req = new Request("http://localhost/api/payments/cancel", {
      method: "POST",
      body: JSON.stringify({ preapprovalId: "preapproval_123" }),
    });

    const res = await cancelRoute(req);
    expect(res.status).toBe(401);
    expect(mockPreapprovalUpdate).not.toHaveBeenCalled();
    expect(mockSupabase.rpc).not.toHaveBeenCalled();
  });

  it("2. Missing preapprovalId: returns 400 and does not call remote MP or local RPC", async () => {
    const req = new Request("http://localhost/api/payments/cancel", {
      method: "POST",
      body: JSON.stringify({}),
    });

    const res = await cancelRoute(req);
    expect(res.status).toBe(400);
    expect(mockPreapprovalUpdate).not.toHaveBeenCalled();
    expect(mockSupabase.rpc).not.toHaveBeenCalled();
  });

  it("3. Subscription not found in local DB: returns 404 and does not call remote MP", async () => {
    mockSubscriptionRow = null;

    const req = new Request("http://localhost/api/payments/cancel", {
      method: "POST",
      body: JSON.stringify({ preapprovalId: "preapproval_nonexistent" }),
    });

    const res = await cancelRoute(req);
    expect(res.status).toBe(404);
    expect(mockPreapprovalUpdate).not.toHaveBeenCalled();
    expect(mockSupabase.rpc).not.toHaveBeenCalled();
  });

  it("4. Ownership mismatch: returns 403 and does not call remote MP or local RPC", async () => {
    mockSubscriptionRow!.user_id = "different_user_456";

    const req = new Request("http://localhost/api/payments/cancel", {
      method: "POST",
      body: JSON.stringify({ preapprovalId: "preapproval_123" }),
    });

    const res = await cancelRoute(req);
    expect(res.status).toBe(403);
    expect(mockPreapprovalUpdate).not.toHaveBeenCalled();
    expect(mockSupabase.rpc).not.toHaveBeenCalled();
  });

  it("5. Remote MercadoPago failure: halts immediately without invoking local atomic RPC", async () => {
    mockPreapprovalUpdate.mockRejectedValueOnce(new Error("MercadoPago API 500 Connection Timeout"));

    const req = new Request("http://localhost/api/payments/cancel", {
      method: "POST",
      body: JSON.stringify({ preapprovalId: "preapproval_123" }),
    });

    const res = await cancelRoute(req);
    expect(res.status).toBe(500);
    expect(mockPreapprovalUpdate).toHaveBeenCalledTimes(1);
    expect(mockSupabase.rpc).not.toHaveBeenCalled();
    expect(mockUpdates).toEqual([]);
  });

  it("6. Remote success -> Local atomic RPC success: calls sync_mp_subscription_to_entitlements exactly once and returns success", async () => {
    const req = new Request("http://localhost/api/payments/cancel", {
      method: "POST",
      body: JSON.stringify({ preapprovalId: "preapproval_123" }),
    });

    const res = await cancelRoute(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);

    expect(mockPreapprovalUpdate).toHaveBeenCalledWith({
      id: "preapproval_123",
      body: { status: "cancelled" },
    });

    expect(mockSupabase.rpc).toHaveBeenCalledTimes(1);
    expect(mockSupabase.rpc).toHaveBeenCalledWith("sync_mp_subscription_to_entitlements", {
      p_user_id: "user_test_cancel_123",
      p_mp_preapproval_id: "preapproval_123",
      p_mp_external_reference: "ext_ref_123",
      p_mp_status: "cancelled",
      p_mp_plan: "profeaplus",
      p_provider_updated_at: "2026-08-24T18:00:00.000Z",
      p_current_period_end: null,
      p_metadata: expect.objectContaining({
        cancelled_by: "user_test_cancel_123",
      }),
    });

    // Zero direct updates outside the atomic RPC
    expect(mockUpdates).toEqual([]);
  });

  it("7. Remote success -> Local atomic RPC failure: returns 500 error, does not claim false success", async () => {
    mockRpcResult = { data: null, error: { message: "Database transaction lock conflict" } };

    const req = new Request("http://localhost/api/payments/cancel", {
      method: "POST",
      body: JSON.stringify({ preapprovalId: "preapproval_123" }),
    });

    const res = await cancelRoute(req);
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe("Error sincronizando cancelación local");
    expect(body.success).toBeUndefined();

    expect(mockPreapprovalUpdate).toHaveBeenCalledTimes(1);
    expect(mockSupabase.rpc).toHaveBeenCalledTimes(1);
  });
});
