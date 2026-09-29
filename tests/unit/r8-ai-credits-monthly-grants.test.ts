import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockEnsure, mockFrom, mockSelect, mockNeq, mockLimit } = vi.hoisted(() => ({
  mockEnsure: vi.fn(),
  mockFrom: vi.fn(),
  mockSelect: vi.fn(),
  mockNeq: vi.fn(),
  mockLimit: vi.fn(),
}));

vi.mock("@/lib/ai-credits-rollout", () => ({
  isAiCreditsEnforcementEnabled: vi.fn(() => true),
  isAiCreditsUiEnabled: vi.fn(() => false),
}));

vi.mock("@/lib/ai-credits-plan-bridge", () => ({
  ensureMonthlyCreditsForUser: mockEnsure,
}));

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    from: mockFrom,
  }),
}));

import { runMonthlyAiCreditGrants } from "@/lib/ai-credits-monthly-grants";

describe("P2-11: runMonthlyAiCreditGrants behavior on candidate query failure", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockFrom.mockReturnValue({ select: mockSelect });
    mockSelect.mockReturnValue({ neq: mockNeq });
    mockNeq.mockReturnValue({ limit: mockLimit });
  });

  it("returns ok: false when profiles query fails, and does not invoke grant mutations", async () => {
    // Inject query failure
    mockLimit.mockResolvedValueOnce({
      data: null,
      error: { message: "database query connection timeout" },
    });

    const result = await runMonthlyAiCreditGrants({ limit: 50 });

    // Assertions required by Section 9
    expect(result.ok).toBe(false);
    expect(result.failed).toBe(1);
    expect(result.errors.length).toBe(1);
    expect(result.errors[0].userId).toBe("QUERY_ERROR");
    expect(result.errors[0].message).toContain("connection timeout");

    // Verify no grant mutation or RPC was called
    expect(mockEnsure).not.toHaveBeenCalled();
  });
});
