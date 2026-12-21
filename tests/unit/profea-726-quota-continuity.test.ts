import { describe, it, expect, vi, beforeEach } from "vitest";

// PROFEA-726: quota continuity characterization with a mocked database (no provider, no network).
const rpc = vi.fn();
const updates: Array<Record<string, unknown>> = [];
const update = vi.fn((payload: Record<string, unknown>) => {
  updates.push(payload);
  return { eq: vi.fn().mockResolvedValue({ error: null }) };
});

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({ rpc, from: () => ({ update }) }),
}));
vi.mock("@/lib/usage", () => ({ recordUsageEvent: vi.fn().mockResolvedValue(undefined) }));

import { runWithProfeaUsage } from "@/lib/profea-usage";

const base = (execute: (ctx: unknown) => Promise<unknown>, operationType = "simple questions") => ({
  userId: "00000000-0000-0000-0000-000000000001",
  operationType,
  legacyEventType: "test_event",
  idempotencyKey: "test-key-0001",
  execute,
});

describe("PROFEA-726 quota continuity (mocked provider)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updates.length = 0;
  });

  it("fails closed when the quota reservation cannot be verified: the provider is never executed", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "db down" } });
    const execute = vi.fn();
    await expect(runWithProfeaUsage(base(execute))).rejects.toThrow(/No fue posible verificar tu cuota/);
    expect(execute).not.toHaveBeenCalled();
  });

  it("advanced-tier limit reached: blocks the call and tells the user simple functions remain available", async () => {
    rpc.mockResolvedValue({ data: { allowed: false, reason: "LIMIT_REACHED" }, error: null });
    const execute = vi.fn();
    await expect(runWithProfeaUsage(base(execute))).rejects.toThrow(/seguir usando funciones simples con IA estándar/);
    expect(execute).not.toHaveBeenCalled();
  });

  it("heavy task cooldown blocks the call with the advanced-AI message", async () => {
    rpc.mockResolvedValue({ data: { allowed: false, reason: "HEAVY_COOLDOWN_ACTIVE" }, error: null });
    const execute = vi.fn();
    await expect(runWithProfeaUsage(base(execute, "monthly planning"))).rejects.toThrow(/IA avanzada/);
    expect(execute).not.toHaveBeenCalled();
  });

  it("idempotent replays never execute the provider twice", async () => {
    for (const [reason, message] of [
      ["ALREADY_CONSUMED", /ya fue procesada/],
      ["ALREADY_IN_PROGRESS", /ya se encuentra en procesamiento/],
    ] as const) {
      rpc.mockResolvedValue({ data: { allowed: false, idempotent: true, reason }, error: null });
      const execute = vi.fn();
      await expect(runWithProfeaUsage(base(execute))).rejects.toThrow(message);
      expect(execute).not.toHaveBeenCalled();
    }
  });

  it("an unknown plan key from the reservation is rejected before execution", async () => {
    rpc.mockResolvedValue({ data: { allowed: true, plan_key: "enterprise" }, error: null });
    const execute = vi.fn();
    await expect(runWithProfeaUsage(base(execute))).rejects.toThrow(/Unknown or invalid plan_key/);
    expect(execute).not.toHaveBeenCalled();
  });

  it("a degraded reservation (economic tier) still executes exactly once with a trusted context", async () => {
    rpc.mockResolvedValue({
      data: { allowed: true, plan_key: "profea_plus", applied_tier: "standard", is_degraded: true },
      error: null,
    });
    const execute = vi.fn().mockResolvedValue({ ok: true });
    const res = await runWithProfeaUsage(base(execute));
    expect(execute).toHaveBeenCalledTimes(1);
    expect(res.result).toEqual({ ok: true });
    const ctx = execute.mock.calls[0][0] as Record<string, unknown>;
    expect(ctx).toMatchObject({ planKey: "profea_plus", isAdminOverride: false });
    expect(typeof ctx.reservationId).toBe("string");
  });

  // KNOWN GAP (documented, not fixed): the reserved tier / degradation flag is only logged. The
  // execution context carries plan identity alone, so the effective model does not follow the tier.
  // If the owner decides to propagate it, this assertion must change together with that decision.
  it("GAP: the reserved applied tier is NOT propagated to the execution context", async () => {
    rpc.mockResolvedValue({
      data: { allowed: true, plan_key: "free", applied_tier: "basic", is_degraded: true },
      error: null,
    });
    const execute = vi.fn().mockResolvedValue({ ok: true });
    await runWithProfeaUsage(base(execute));
    const ctx = execute.mock.calls[0][0] as Record<string, unknown>;
    expect(Object.keys(ctx).sort()).toEqual(["isAdminOverride", "planKey", "reservationId"]);
  });

  it("a provider failure releases the reservation as failed and rethrows (no silent success)", async () => {
    rpc.mockResolvedValue({ data: { allowed: true, plan_key: "free" }, error: null });
    const execute = vi.fn().mockRejectedValue(new Error("429 provider quota"));
    await expect(runWithProfeaUsage(base(execute))).rejects.toThrow(/429 provider quota/);
    expect(updates.some((u) => u.status === "failed" && u.was_blocked === true)).toBe(true);
    expect(updates.some((u) => u.status === "consumed")).toBe(false);
  });
});
