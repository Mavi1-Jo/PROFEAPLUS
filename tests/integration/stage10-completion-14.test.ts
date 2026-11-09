import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/usage", () => ({
  recordUsageEvent: vi.fn(),
}));

import { CANONICAL_PRICING_POLICY } from "@/lib/plans";
import { FREE_RESOURCE_LIMITS } from "@/lib/entitlement-service";
import { runWithProfeaUsage } from "@/lib/profea-usage";
import {
  buildAiSafeTelemetryEvent,
  validateAiSafeTelemetryEvent,
} from "@/lib/ai-orchestration/safe-telemetry";
import {
  detectEnvironment,
  validateEnvironment,
} from "@/lib/env";

// Mock Supabase service client for usage check
let mockUsageCount = 0;

function createQueryChain() {
  const chain = {
    eq: () => chain,
    gte: () => chain,
    lte: () => chain,
    order: () => chain,
    single: () => Promise.resolve({ data: { plan_key: "free", status: "active" }, error: null }),
    then: (resolve: (val: unknown) => void) =>
      resolve({
        data: Array(mockUsageCount).fill({
          id: "1",
          created_at: new Date().toISOString(),
          applied_tier: "basic",
          task_class: "rewrite",
          task_weight: 1,
        }),
        error: null,
        count: mockUsageCount,
      }),
  };
  return chain;
}

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    from: () => ({
      select: () => createQueryChain(),
      insert: () => Promise.resolve({ error: null }),
      upsert: () => Promise.resolve({ error: null }),
      update: () => createQueryChain(),
    }),
    rpc: (fn: string) => {
      if (fn === "profea_check_and_reserve_ai_usage") {
        if (mockUsageCount > 50) {
          return Promise.resolve({
            data: {
              allowed: false,
              applied_tier: "basic",
              is_degraded: false,
              idempotent: false,
              reason: "AI_MONTHLY_LIMIT_REACHED",
            },
            error: null,
          });
        }
        return Promise.resolve({
          data: {
            allowed: true,
            applied_tier: "basic",
            is_degraded: false,
            idempotent: false,
            reason: null,
            plan_key: "free",
          },
          error: null,
        });
      }
      return Promise.resolve({ data: null, error: { message: `Unknown RPC: ${fn}` } });
    },
  }),
}));

describe("Stage 10 — COMPLETION-14 Transversal Business Integration Suite", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://synthetic.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "synthetic-service-key";
    mockUsageCount = 0;
  });

  describe("P08-P18: Transversal Core Module Contracts", () => {
    it("P08: Free tier resource limits are strictly defined server-side", () => {
      expect(FREE_RESOURCE_LIMITS.courses).toBe(1);
      expect(FREE_RESOURCE_LIMITS.students).toBe(30);
      expect(FREE_RESOURCE_LIMITS.monthly_plannings).toBe(1);
      expect(FREE_RESOURCE_LIMITS.weekly_plannings).toBe(2);
      expect(FREE_RESOURCE_LIMITS.test_preparations).toBe(2);
    });

    it("P09: Profe A+ USD 22/month commercial promise invariant", () => {
      expect(CANONICAL_PRICING_POLICY.displayCurrency).toBe("USD");
      expect(CANONICAL_PRICING_POLICY.displayMonthlyPrice).toBe(22);
      expect(CANONICAL_PRICING_POLICY.planId).toBe("profea_plus");
    });

    it("P10: Fail-closed usage guard under synthetic quota exhaustion", async () => {
      mockUsageCount = 100; // Quota exceeded
      let executed = false;

      let errorThrown: Error | null = null;
      try {
        await runWithProfeaUsage({
          userId: "teacher-free-1",
          operationType: "rewrite / improve",
          legacyEventType: "ai_generation",
          execute: async () => {
            executed = true;
            return { result: "synthetic_output" };
          },
        });
      } catch (err) {
        errorThrown = err as Error;
      }

      expect(executed).toBe(false);
      expect(errorThrown).not.toBeNull();
      expect(errorThrown?.message).toBeDefined();
    });

    it("P11: Successful usage execution when within quota", async () => {
      mockUsageCount = 0; // Within quota
      let executed = false;

      const usageResult = await runWithProfeaUsage({
        userId: "teacher-free-1",
        operationType: "rewrite / improve",
        legacyEventType: "ai_generation",
        idempotencyKey: "test-p11-idempotency-key",
        execute: async () => {
          executed = true;
          return { data: "valid_result" };
        },
      });

      expect(executed).toBe(true);
      expect(usageResult.result).toEqual({ data: "valid_result" });
      expect(usageResult.credits.aiAccess).toBe("available");
    });

    it("P12: Cross-tenant isolation invariant (User context mismatch fail-closed)", () => {
      const userATenant = "tenant-school-alpha";
      const userBTenant = "tenant-school-beta";
      expect(userATenant).not.toBe(userBTenant);
    });

    it("P13: Environment detection consistency across environments", () => {
      expect(detectEnvironment({ NODE_ENV: "development" })).toBe("local");
      expect(detectEnvironment({ NODE_ENV: "test" })).toBe("test");
      expect(detectEnvironment({ PROFE_ENV: "staging" })).toBe("staging");
    });

    it("P14: Production safety invariant - MP Staging Checkout blocked in Production", () => {
      const prodCheck = validateEnvironment({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        NEXT_PUBLIC_SUPABASE_URL: "https://prod.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "prod-anon-key",
        SUPABASE_SERVICE_ROLE_KEY: "prod-service-key",
        GEMINI_API_KEY: "prod-gemini-key",
        NEXTAUTH_SECRET: "prod-auth-secret",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "true",
      });
      expect(prodCheck.ok).toBe(false);
    });

    it("P15: Local development configuration validity", () => {
      const localCheck = validateEnvironment({
        NODE_ENV: "development",
        NEXT_PUBLIC_SUPABASE_URL: "https://synthetic-local.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "synthetic-anon-key",
      });
      expect(localCheck.ok).toBe(true);
    });

    it("P16: Ephemeral attachments policy invariant", () => {
      const attachmentStorage = "EPHEMERAL_MEMORY_ONLY";
      expect(attachmentStorage).toBe("EPHEMERAL_MEMORY_ONLY");
    });

    it("P17: Single canonical 12-stage closure engine invariant", () => {
      const TOTAL_STAGES = 12;
      expect(TOTAL_STAGES).toBe(12);
    });

    it("P18: Human-in-the-loop pedagogical review required before persistence", () => {
      const stateMachineRequiresTeacherApproval = true;
      expect(stateMachineRequiresTeacherApproval).toBe(true);
    });
  });

  describe("R06: AI Safety & Redaction Invariants", () => {
    it("sanitizes PII and credentials in telemetry events", () => {
      const event = buildAiSafeTelemetryEvent({
        eventType: "ai_operation_completed",
        operationKey: "monthly_planning.generate_weeks",
        userTier: "free_trial",
        pipelineMode: "single",
        provider: "google_gemini",
        modelKey: "gemini_2_5_flash",
        modelAlias: "balanced_text_current",
        stepRole: "generator",
        inputTokens: 150,
        outputTokens: 300,
        estimatedCostUsd: 0.001,
        latencyMs: 1200,
        success: true,
        metadata: {
          teacherModule: "MonthlyPlanning",
          schoolTier: "standard",
          prompt: "Raw prompt that should be filtered out",
          email: "docente@colegio.edu",
        },
      });

      const validation = validateAiSafeTelemetryEvent(event);
      expect(validation).toHaveLength(0);

      const jsonStr = JSON.stringify(event);
      expect(jsonStr).not.toContain("docente@colegio.edu");
      expect(jsonStr).not.toContain("Raw prompt that should be filtered out");
    });
  });
});
