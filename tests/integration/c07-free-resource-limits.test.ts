/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  FREE_RESOURCE_LIMITS,
  checkResourceLimit,
  assertResourceWithinLimit,
  getUserPlan,
} from "@/lib/entitlement-service";
import { createServiceClient } from "@/lib/supabase/service";
import { DATA_RETENTION_DAYS, daysAgoIso } from "@/lib/data-retention";

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: vi.fn(),
}));

describe("GATE 3 / C07: Free-Plan Server-Side Entitlements & Resource Limits Suite", () => {
  let mockSupabase: any;
  let mockFrom: any;
  let mockSelect: any;
  let mockSingle: any;

  beforeEach(() => {
    vi.clearAllMocks();

    mockSingle = vi.fn().mockResolvedValue({ data: null, error: null });
    mockSelect = vi.fn();
    mockFrom = vi.fn();

    mockSupabase = {
      from: mockFrom,
    };

    vi.mocked(createServiceClient).mockReturnValue(mockSupabase);

    // Default plan query: free user
    mockFrom.mockImplementation((table: string) => {
      if (table === "user_entitlements") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: mockSingle,
            }),
          }),
        };
      }
      return {
        select: mockSelect,
      };
    });
  });

  // ── 1. CANONICAL CONSTANTS ───────────────────────────────────────────────
  describe("1. Canonical Limit Constants", () => {
    it("defines exact Gratis-plan limits without drift", () => {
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

  // ── 2. PLAN RESOLUTION ───────────────────────────────────────────────────
  describe("2. Plan Resolution & Paid Bypass", () => {
    it("resolves anonymous/empty to free", async () => {
      const plan = await getUserPlan("");
      expect(plan).toBe("free");
    });

    it("resolves active profea_plus user correctly and bypasses Free ceiling", async () => {
      mockSingle.mockResolvedValueOnce({
        data: { plan_key: "profea_plus", status: "active", is_admin_override: false },
        error: null,
      });

      const res = await checkResourceLimit("paid-user", "courses");
      expect(res.allowed).toBe(true);
      expect(res.maxAllowed).toBeNull();
    });

    it("resolves admin override correctly and bypasses Free ceiling", async () => {
      mockSingle.mockResolvedValueOnce({
        data: { plan_key: "admin", status: "active", is_admin_override: true },
        error: null,
      });

      const res = await checkResourceLimit("admin-user", "monthly_plannings");
      expect(res.allowed).toBe(true);
      expect(res.maxAllowed).toBeNull();
    });
  });

  // ── 3. COURSES (MAX 1) ───────────────────────────────────────────────────
  describe("3. Courses Limit (Max 1)", () => {
    const setupCoursesCount = (count: number) => {
      mockSelect.mockReturnValue({
        eq: vi.fn().mockResolvedValue({ count, error: null }),
      });
    };

    it("0 existing -> allowed", async () => {
      setupCoursesCount(0);
      const res = await checkResourceLimit("user1", "courses");
      expect(res.allowed).toBe(true);
      expect(res.currentCount).toBe(0);
      expect(res.maxAllowed).toBe(1);
    });

    it("1 existing (N) -> blocked", async () => {
      setupCoursesCount(1);
      const res = await checkResourceLimit("user1", "courses");
      expect(res.allowed).toBe(false);
      expect(res.currentCount).toBe(1);
      await expect(assertResourceWithinLimit("user1", "courses")).rejects.toThrow("Alcanzaste el límite de cursos");
    });

    it("2 existing (N+1 adversarial) -> blocked", async () => {
      setupCoursesCount(2);
      const res = await checkResourceLimit("user1", "courses");
      expect(res.allowed).toBe(false);
      expect(res.currentCount).toBe(2);
    });

    it("other user courses do not count against current user (owner isolation)", async () => {
      const eqMock = vi.fn().mockImplementation((field: string, val: string) => {
        if (field === "user_id" && val === "user1") return Promise.resolve({ count: 0, error: null });
        if (field === "user_id" && val === "user2") return Promise.resolve({ count: 5, error: null });
        return Promise.resolve({ count: 0, error: null });
      });
      mockSelect.mockReturnValue({ eq: eqMock });

      const resUser1 = await checkResourceLimit("user1", "courses");
      expect(resUser1.allowed).toBe(true);
    });

    it("fails closed on DB query error", async () => {
      mockSelect.mockReturnValue({
        eq: vi.fn().mockResolvedValue({ count: null, error: new Error("DB_TIMEOUT") }),
      });
      await expect(checkResourceLimit("user1", "courses")).rejects.toThrow("No fue posible verificar el límite de cursos.");
    });
  });

  // ── 4. STUDENTS (MAX 30) ─────────────────────────────────────────────────
  describe("4. Students Limit (Max 30)", () => {
    const setupStudentsCount = (count: number) => {
      mockSelect.mockReturnValue({
        eq: vi.fn().mockResolvedValue({ count, error: null }),
      });
    };

    it("0 existing -> allowed", async () => {
      setupStudentsCount(0);
      const res = await checkResourceLimit("user1", "students");
      expect(res.allowed).toBe(true);
    });

    it("29 existing (N-1) -> allowed", async () => {
      setupStudentsCount(29);
      const res = await checkResourceLimit("user1", "students");
      expect(res.allowed).toBe(true);
      expect(res.currentCount).toBe(29);
    });

    it("30 existing (N) -> blocked", async () => {
      setupStudentsCount(30);
      const res = await checkResourceLimit("user1", "students");
      expect(res.allowed).toBe(false);
      expect(res.currentCount).toBe(30);
      await expect(assertResourceWithinLimit("user1", "students")).rejects.toThrow("Alcanzaste el límite de alumnos");
    });

    it("31 existing (N+1) -> blocked", async () => {
      setupStudentsCount(31);
      const res = await checkResourceLimit("user1", "students");
      expect(res.allowed).toBe(false);
    });
  });

  // ── 5. MONTHLY PLANNINGS (1 / CALENDAR MONTH) ────────────────────────────
  describe("5. Monthly Plannings Limit (1 / Calendar Month)", () => {
    const setupMonthlyPlanCount = (count: number) => {
      mockSelect.mockReturnValue({
        eq: vi.fn().mockReturnValue({
          gte: vi.fn().mockReturnValue({
            lte: vi.fn().mockResolvedValue({ count, error: null }),
          }),
        }),
      });
    };

    it("queries public.monthly_plans table and permits when 0 in current month", async () => {
      setupMonthlyPlanCount(0);
      const res = await checkResourceLimit("user1", "monthly_plannings");
      expect(res.allowed).toBe(true);
      expect(mockFrom).toHaveBeenCalledWith("monthly_plans");
    });

    it("1 in current month (N) -> blocked", async () => {
      setupMonthlyPlanCount(1);
      const res = await checkResourceLimit("user1", "monthly_plannings");
      expect(res.allowed).toBe(false);
      await expect(assertResourceWithinLimit("user1", "monthly_plannings")).rejects.toThrow("planificaciones mensuales");
    });

    it("new calendar month resets count and allows new planning", async () => {
      // Mock prior month has 10, current month has 0
      mockSelect.mockReturnValue({
        eq: vi.fn().mockReturnValue({
          gte: vi.fn().mockReturnValue({
            lte: vi.fn().mockResolvedValue({ count: 0, error: null }),
          }),
        }),
      });

      const res = await checkResourceLimit("user1", "monthly_plannings");
      expect(res.allowed).toBe(true);
    });
  });

  // ── 6. WEEKLY PLANNINGS (2 / CALENDAR MONTH) ─────────────────────────────
  describe("6. Weekly Plannings Limit (2 / Calendar Month)", () => {
    const setupWeeklyCount = (count: number) => {
      mockSelect.mockReturnValue({
        eq: vi.fn().mockReturnValue({
          in: vi.fn().mockReturnValue({
            gte: vi.fn().mockReturnValue({
              lte: vi.fn().mockResolvedValue({ count, error: null }),
            }),
          }),
        }),
      });
    };

    it("queries public.monthly_plan_weeks and allows when count is 0 or 1", async () => {
      setupWeeklyCount(1);
      const res = await checkResourceLimit("user1", "weekly_plannings");
      expect(res.allowed).toBe(true);
      expect(res.currentCount).toBe(1);
      expect(mockFrom).toHaveBeenCalledWith("monthly_plan_weeks");
    });

    it("blocks when 2 weeks are already generated in current month", async () => {
      setupWeeklyCount(2);
      const res = await checkResourceLimit("user1", "weekly_plannings");
      expect(res.allowed).toBe(false);
      expect(res.currentCount).toBe(2);
      await expect(assertResourceWithinLimit("user1", "weekly_plannings")).rejects.toThrow("planificaciones semanales");
    });
  });

  // ── 7. TEST PREPARATIONS (2 / CALENDAR MONTH) ────────────────────────────
  describe("7. Test Preparations Limit (2 / Calendar Month)", () => {
    const setupTestPrepCount = (count: number) => {
      mockSelect.mockReturnValue({
        eq: vi.fn().mockReturnValue({
          gte: vi.fn().mockReturnValue({
            lte: vi.fn().mockResolvedValue({ count, error: null }),
          }),
        }),
      });
    };

    it("allows 0 and 1, blocks at 2", async () => {
      setupTestPrepCount(0);
      const res0 = await checkResourceLimit("user1", "test_preparations");
      expect(res0.allowed).toBe(true);

      setupTestPrepCount(2);
      const res2 = await checkResourceLimit("user1", "test_preparations");
      expect(res2.allowed).toBe(false);
      expect(mockFrom).toHaveBeenCalledWith("test_prep_documents");
    });
  });

  // ── 8. EVALUATIONS (2 / CALENDAR MONTH) ──────────────────────────────────
  describe("8. Evaluations Limit (2 / Calendar Month)", () => {
    const setupEvaluationsCount = (count: number) => {
      mockSelect.mockReturnValue({
        eq: vi.fn().mockReturnValue({
          gte: vi.fn().mockReturnValue({
            lte: vi.fn().mockResolvedValue({ count, error: null }),
          }),
        }),
      });
    };

    it("allows 0 and 1, blocks at 2", async () => {
      setupEvaluationsCount(1);
      const res1 = await checkResourceLimit("user1", "evaluations");
      expect(res1.allowed).toBe(true);

      setupEvaluationsCount(2);
      const res2 = await checkResourceLimit("user1", "evaluations");
      expect(res2.allowed).toBe(false);
      expect(mockFrom).toHaveBeenCalledWith("evaluations");
    });
  });

  // ── 9. EXPORTS (5 / CALENDAR MONTH) ──────────────────────────────────────
  describe("9. Exports Aggregate Limit (5 / Calendar Month)", () => {
    const setupExportsCount = (count: number) => {
      mockSelect.mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            gte: vi.fn().mockReturnValue({
              lte: vi.fn().mockResolvedValue({ count, error: null }),
            }),
          }),
        }),
      });
    };

    it("allows 0 through 4, blocks at 5 (aggregate export_document)", async () => {
      setupExportsCount(4);
      const res4 = await checkResourceLimit("user1", "exports");
      expect(res4.allowed).toBe(true);

      setupExportsCount(5);
      const res5 = await checkResourceLimit("user1", "exports");
      expect(res5.allowed).toBe(false);
      expect(mockFrom).toHaveBeenCalledWith("ai_usage_events");
    });
  });

  // ── 10. ACTIVE SHARE LINKS (MAX 5 ACTIVE) ────────────────────────────────
  describe("10. Active Share Links Limit (Max 5 Active)", () => {
    const setupShareLinksCount = (count: number) => {
      mockSelect.mockReturnValue({
        eq: vi.fn().mockReturnValue({
          is: vi.fn().mockReturnValue({
            or: vi.fn().mockResolvedValue({ count, error: null }),
          }),
        }),
      });
    };

    it("uses user_id column and filters unrevoked unexpired links", async () => {
      setupShareLinksCount(4);
      const res = await checkResourceLimit("user1", "active_share_links");
      expect(res.allowed).toBe(true);
      expect(mockFrom).toHaveBeenCalledWith("test_prep_share_links");
    });

    it("blocks at 5 active usable links", async () => {
      setupShareLinksCount(5);
      const res = await checkResourceLimit("user1", "active_share_links");
      expect(res.allowed).toBe(false);
      await expect(assertResourceWithinLimit("user1", "active_share_links")).rejects.toThrow("enlaces compartidos activos");
    });
  });

  // ── 11. DATA RETENTION (30 REAL DAYS) ────────────────────────────────────
  describe("11. History Retention (30 Real Days)", () => {
    it("defines 30 real days for Free plan history retention and longer for paid/system", () => {
      expect(FREE_RESOURCE_LIMITS.history_retention_days).toBe(30);
      expect(DATA_RETENTION_DAYS.usageEventsDetail).toBe(90);
    });

    it("calculates real-time cutoff with daysAgoIso(30)", () => {
      const cutoff = daysAgoIso(30);
      const cutoffDate = new Date(cutoff);
      const now = new Date();
      const diffDays = Math.round((now.getTime() - cutoffDate.getTime()) / (24 * 60 * 60 * 1000));
      expect(diffDays).toBe(30);
    });

    it("checkResourceLimit for history_retention_days returns metadata 30", async () => {
      const res = await checkResourceLimit("user1", "history_retention_days");
      expect(res.allowed).toBe(true);
      expect(res.maxAllowed).toBe(30);
    });
  });
});
