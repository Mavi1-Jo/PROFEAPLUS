import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

import {
  isAiCreditsEnforcementEnabled,
  isAiCreditsUiEnabled,
} from "@/lib/ai-credits-rollout";
import { runMonthlyAiCreditGrants } from "@/lib/ai-credits-monthly-grants";
import { createCreditRechargeCheckout } from "@/app/actions/ai-credit-recharges";
import { runWithProfeaUsage } from "@/lib/profea-usage";
import {
  FREE_RESOURCE_LIMITS,
} from "@/lib/entitlement-service";
import { CANONICAL_PRICING_POLICY } from "@/lib/plans";

// Mock Supabase service client to control DB behavior in tests
const mockSelect = vi.fn();
const mockInsert = vi.fn();
const mockEq = vi.fn();
const mockSingle = vi.fn();
const mockFrom = vi.fn();

let gteResult: { data: unknown[]; error: unknown; count: number } = { data: [], error: null, count: 0 };

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    from: (table: string) => {
      mockFrom(table);
      return {
        select: (...args: unknown[]) => {
          mockSelect(...args);
          return {
            eq: (col: string, val: unknown) => {
              mockEq(col, val);
              return {
                single: mockSingle,
                gte: () => {
                  const resPromise = Promise.resolve(gteResult) as unknown as Record<string, unknown>;
                  resPromise.single = mockSingle;
                  resPromise.lte = () => Promise.resolve({ data: [], error: null, count: 0 });
                  return resPromise;
                },
                lte: () => Promise.resolve({ data: [], error: null, count: 0 }),
                is: () => Promise.resolve({ data: [], error: null, count: 0 }),
                order: () => Promise.resolve({ data: [], error: null, count: 0 }),
              };
            },
          };
        },
        insert: mockInsert,
      };
    },
  }),
}));

describe("Stage 07 — Commercial + Usage Integration Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    gteResult = { data: [], error: null, count: 0 };
  });

  // ── C04: PERMANENT LEGACY CREDIT KILL SWITCH ──────────────────────────────
  describe("C04 — Permanent Legacy Credit Kill Switch", () => {
    it("isAiCreditsEnforcementEnabled permanently returns false", () => {
      expect(isAiCreditsEnforcementEnabled()).toBe(false);
    });

    it("isAiCreditsUiEnabled permanently returns false", () => {
      expect(isAiCreditsUiEnabled()).toBe(false);
    });

    it("monthly grants cron runMonthlyAiCreditGrants returns no-op without granting credits", async () => {
      const res = await runMonthlyAiCreditGrants({ limit: 10, dryRun: false });
      expect(res.enforcementEnabled).toBe(false);
      expect(res.granted).toBe(0);
      expect(res.scanned).toBe(0);
    });

    it("recharge checkout action createCreditRechargeCheckout throws disabled error", async () => {
      await expect(createCreditRechargeCheckout("pack_1000")).rejects.toThrow(
        /sistema de recargas ha sido deshabilitado/i
      );
    });
  });

  // ── C06: USAGE ENGINE FAIL CLOSED ──────────────────────────────────────────
  describe("C06 — Usage Engine Fail Closed", () => {
    it("does NOT call AI provider execute() when pre-provider usage events query fails", async () => {
      let providerCalled = 0;
      const executeMock = async () => {
        providerCalled++;
        return "ai-result";
      };

      // Mock user_entitlements returning free plan
      mockSingle.mockResolvedValueOnce({ data: { plan_key: "free", status: "active" }, error: null });
      // Mock ai_usage_events query returning DB error
      gteResult = { data: [], error: { message: "DB_CONNECTION_FAILURE" }, count: 0 };

      await expect(
        runWithProfeaUsage({
          userId: "user-test-fail-closed",
          operationType: "test_prep",
          legacyEventType: "test_prep",
          execute: executeMock,
        })
      ).rejects.toThrow(/No fue posible verificar tu uso disponible/);

      expect(providerCalled).toBe(0);
    });
  });

  // ── C07: SERVER-SIDE ENTITLEMENT & LIMIT SERVICE ─────────────────────────
  describe("C07 — Server-Side Entitlement & Limit Service", () => {
    it("defines exact proposed numeric limits for Free plan", () => {
      expect(FREE_RESOURCE_LIMITS.courses).toBe(1);
      expect(FREE_RESOURCE_LIMITS.students).toBe(30);
      expect(FREE_RESOURCE_LIMITS.monthly_plannings).toBe(1);
      expect(FREE_RESOURCE_LIMITS.weekly_plannings).toBe(2);
      expect(FREE_RESOURCE_LIMITS.test_preparations).toBe(2);
      expect(FREE_RESOURCE_LIMITS.evaluations).toBe(2);
      expect(FREE_RESOURCE_LIMITS.exports).toBe(5);
      expect(FREE_RESOURCE_LIMITS.active_share_links).toBe(5);
      expect(FREE_RESOURCE_LIMITS.history_retention_days).toBe(30);
    });
  });

  // ── C09: EXPLICIT COMMERCIAL PRICE POLICY ────────────────────────────────
  describe("C09 — Explicit Commercial Price Policy", () => {
    it("defines global USD 22 and Chile MercadoPago CLP 22000 fixed price config", () => {
      expect(CANONICAL_PRICING_POLICY.displayCurrency).toBe("USD");
      expect(CANONICAL_PRICING_POLICY.displayMonthlyPrice).toBe(22);
      expect(CANONICAL_PRICING_POLICY.checkoutByMarket.CL.provider).toBe("mercadopago");
      expect(CANONICAL_PRICING_POLICY.checkoutByMarket.CL.currency).toBe("CLP");
      expect(CANONICAL_PRICING_POLICY.checkoutByMarket.CL.monthlyAmount).toBe(22000);
      expect(CANONICAL_PRICING_POLICY.checkoutByMarket.CL.pricingPolicy).toBe("FIXED_LOCAL_PRICE");
    });
  });
});
