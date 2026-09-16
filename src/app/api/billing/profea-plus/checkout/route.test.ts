import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";

// Mock Supabase
const mockSupabase = {
  auth: {
    getUser: vi.fn(),
  },
  from: vi.fn(),
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() => mockSupabase),
}));

// Mock MercadoPago
const mockPreApprovalCreate = vi.fn();
const mockPreApprovalUpdate = vi.fn();

vi.mock("mercadopago", () => ({
  PreApproval: class {
    create = mockPreApprovalCreate;
    update = mockPreApprovalUpdate;
  }
}));

vi.mock("@/lib/plans", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/plans")>();
  return {
    ...actual,
    PLANS: { ...actual.PLANS, profeaplus: { price: 22 } },
  };
});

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

describe("POST /api/billing/profea-plus/checkout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.APP_URL = "http://localhost:3000";
  });

  it("fails if not authenticated", async () => {
    mockSupabase.auth.getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await POST();

    expect(res.status).toBe(401);
  });

  it("persists local binding with user_id, plan, and reference", async () => {
    mockSupabase.auth.getUser.mockResolvedValueOnce({
      data: { user: { id: "user-123", email: "test@example.com" } },
    });

    mockPreApprovalCreate.mockResolvedValueOnce({
      id: "preapp-123",
      init_point: "http://mp/init",
      date_created: "2026-01-01T00:00:00.000Z",
    });

    const mockUpsert = vi.fn().mockResolvedValueOnce({ error: null });
    mockSupabase.from.mockReturnValueOnce({ upsert: mockUpsert });

    const res = await POST();
    const json = await res.json();

    expect(mockPreApprovalCreate).toHaveBeenCalled();
    expect(mockSupabase.from).toHaveBeenCalledWith("subscriptions");
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: "user-123",
        mp_preapproval_id: "preapp-123",
        mp_plan: "profeaplus",
        mp_external_reference: "user-123__profeaplus__staging",
        provider: "mercadopago",
      }),
      expect.anything()
    );

    expect(res.status).toBe(200);
    expect(json.url).toBe("http://mp/init");
  });

  it("cancels preapproval in MP if local binding fails and returns 500", async () => {
    mockSupabase.auth.getUser.mockResolvedValueOnce({
      data: { user: { id: "user-123", email: "test@example.com" } },
    });

    mockPreApprovalCreate.mockResolvedValueOnce({
      id: "preapp-123",
      init_point: "http://mp/init",
    });

    const mockUpsert = vi.fn().mockResolvedValueOnce({ error: new Error("DB Error") });
    mockSupabase.from.mockReturnValueOnce({ upsert: mockUpsert });

    const res = await POST();

    expect(mockUpsert).toHaveBeenCalled();
    expect(mockPreApprovalUpdate).toHaveBeenCalledWith({
      id: "preapp-123",
      body: { status: "cancelled" },
    });

    expect(res.status).toBe(500);
  });

  it("fails if plan is invalid", async () => {
    mockSupabase.auth.getUser.mockResolvedValueOnce({
      data: { user: { id: "user-123", email: "test@example.com" } },
    });

    // Simulate invalid plan by causing a failure before create (e.g., config error or missing plan)
    // Since PLANS is mocked, we can temporarily mutate it
    const { PLANS } = await import("@/lib/plans");
    const originalPlan = PLANS["profeaplus"];
    delete (PLANS as Record<string, unknown>)["profeaplus"];

    const res = await POST();
    const json = await res.json();

    expect(res.status).toBe(500);
    expect(json.url).toBeUndefined();
    expect(mockPreApprovalCreate).not.toHaveBeenCalled();
    expect(mockSupabase.from).not.toHaveBeenCalled();
    expect(mockPreApprovalUpdate).not.toHaveBeenCalled();

    // Restore
    (PLANS as Record<string, unknown>)["profeaplus"] = originalPlan;
  });

  it("fails if provider response is missing ID", async () => {
    mockSupabase.auth.getUser.mockResolvedValueOnce({
      data: { user: { id: "user-123", email: "test@example.com" } },
    });

    mockPreApprovalCreate.mockResolvedValueOnce({
      init_point: "http://mp/init",
      status: "pending",
      external_reference: "user-123__profeaplus__staging",
      // id is missing
    });

    // Supabase should reject the upsert because mp_preapproval_id is undefined
    const mockUpsert = vi.fn().mockImplementation((data) => {
      if (!data.mp_preapproval_id) return { error: new Error("Missing ID") };
      return { error: null };
    });
    mockSupabase.from.mockReturnValueOnce({ upsert: mockUpsert });

    const res = await POST();
    const json = await res.json();

    expect(res.status).toBe(500);
    expect(json.url).toBeUndefined();
    // We do not strictly assert cancellation since there's no valid ID to cancel.
  });
});
