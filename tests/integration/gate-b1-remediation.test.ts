import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock server-only to allow import in Vitest
vi.mock("server-only", () => ({}));

// Mock Supabase service client for ai-credits-plan-bridge
const mockGetUserById = vi.fn();
const mockAdminSelect = vi.fn();
const mockProfilesSelect = vi.fn();

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: vi.fn(() => ({
    auth: {
      admin: {
        getUserById: mockGetUserById,
      },
    },
    from: vi.fn((table: string) => {
      if (table === "admin_users") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              eq: vi.fn(() => ({
                maybeSingle: mockAdminSelect,
              })),
            })),
          })),
        };
      }
      if (table === "profiles") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              single: mockProfilesSelect,
            })),
          })),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    }),
  })),
}));

// Mock runGuardedAiGateway to inspect provider dispatch boundary
const mockGuardedGateway = vi.fn();
vi.mock("@/lib/ai-orchestration/aulaguard", () => ({
  runGuardedAiGateway: (req: unknown) => mockGuardedGateway(req),
}));

import { resolveUserCreditPlan } from "@/lib/ai-credits-plan-bridge";
import { runAiOperation } from "@/lib/ai-orchestration/run-ai-operation";
import { assertAiOperationRequest, AiSafeContextContractError } from "@/lib/ai-orchestration/operation-contract";
import type { AiSafeContextContract } from "@/lib/ai-orchestration/types";
import fs from "node:fs";
import path from "node:path";

describe("GATE B.1 REMEDIATION INTEGRATION SUITE", () => {
  const dummyUsageContext = {
    reservationId: "res-b1-test",
    planKey: "profea_plus",
    isAdminOverride: false,
  } as unknown as import("@/lib/ai-orchestration/types").AiUsageExecutionContext;

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.ADMIN_EMAIL_ALLOWLIST;
    mockGuardedGateway.mockResolvedValue({
      text: "Borrador de apoyo pedagógico.\nRevisión y aprobación docente requerida antes de aplicar en aula.\nObjetivo formativo: refuerzo de conceptos clave.",
      metrics: { estimatedInputTokens: 50, estimatedOutputTokens: 80 },
    });
  });

  describe("B1-A: Admin Authority Elimination of Hardcoded Personal PII", () => {
    it("source code contains server-only import and zero hardcoded personal email", () => {
      const bridgeCode = fs.readFileSync(
        path.join(process.cwd(), "src/lib/ai-credits-plan-bridge.ts"),
        "utf-8"
      );
      expect(bridgeCode).toContain('import "server-only";');
      // Structural check verifying hardcoded privileged admin email sets are absent
      expect(bridgeCode).not.toContain("INTERNAL_ADMIN_EMAILS");
      expect(bridgeCode).not.toContain("@gmail.com");
    });

    it("ordinary user cannot escalate to admin plan", async () => {
      mockGetUserById.mockResolvedValue({
        data: { user: { id: "u-ord", email: "teacher@school.cl" } },
      });
      mockAdminSelect.mockResolvedValue({ data: null, error: null });
      mockProfilesSelect.mockResolvedValue({ data: { plan: "free" }, error: null });

      const resolved = await resolveUserCreditPlan("u-ord");
      expect(resolved.isAdmin).toBe(false);
      expect(resolved.planType).toBe("free");
      expect(resolved.source).toBe("profile");
    });

    it("former hardcoded identity without canonical record gains NO admin privilege", async () => {
      mockGetUserById.mockResolvedValue({
        data: { user: { id: "u-former", email: "synthetic-former-admin@example.com" } },
      });
      mockAdminSelect.mockResolvedValue({ data: null, error: null });
      mockProfilesSelect.mockResolvedValue({ data: { plan: "free" }, error: null });

      const resolved = await resolveUserCreditPlan("u-former");
      expect(resolved.isAdmin).toBe(false);
      expect(resolved.planType).toBe("free");
      expect(resolved.source).toBe("profile");
    });

    it("canonical DB admin in admin_users maintains admin privilege", async () => {
      mockGetUserById.mockResolvedValue({
        data: { user: { id: "u-admin-db", email: "admin@profea.cl" } },
      });
      mockAdminSelect.mockResolvedValue({
        data: { role: "admin", is_active: true },
        error: null,
      });

      const resolved = await resolveUserCreditPlan("u-admin-db");
      expect(resolved.isAdmin).toBe(true);
      expect(resolved.planType).toBe("admin");
      expect(resolved.source).toBe("admin_db");
    });

    it("server-only allowlist identity maintains emergency bootstrap privilege", async () => {
      process.env.ADMIN_EMAIL_ALLOWLIST = "emergency@profea.cl";
      mockGetUserById.mockResolvedValue({
        data: { user: { id: "u-env", email: "emergency@profea.cl" } },
      });
      mockAdminSelect.mockResolvedValue({ data: null, error: null });

      const resolved = await resolveUserCreditPlan("u-env");
      expect(resolved.isAdmin).toBe(true);
      expect(resolved.planType).toBe("admin");
      expect(resolved.source).toBe("admin_env");
    });
  });

  describe("B1-B: AI Safe Context Fail-Closed & Truthful Telemetry", () => {
    const validSafeContext: AiSafeContextContract = {
      kind: "ai_safe_context",
      safetyVersion: "1.0",
      sourceModule: "messages",
      teacherReviewRequired: true,
      summary: "Sanitized pedagogical objective without student PII",
      structuredContext: { grade: "5to Basico", subject: "Matematicas" },
    };

    it("Sensitive operation + valid SafeContext: calls provider and reports safeContextApplied=true", async () => {
      const result = await runAiOperation({
        operationKey: "messages.generate",
        usageContext: dummyUsageContext,
        safeContext: validSafeContext,
        teacherReviewRequired: true,
        dryRun: false,
      });

      expect(mockGuardedGateway).toHaveBeenCalledTimes(1);
      const callArgs = mockGuardedGateway.mock.calls[0][0];
      expect(callArgs.safetyMetadata?.safeContextApplied).toBe(true);
      expect(callArgs.safetyMetadata?.dataSafetyCheckApplied).toBe(true);
      expect(callArgs.safetyMetadata?.teacherReviewRequired).toBe(true);
      expect(result.ok).toBe(true);
    });

    it("Sensitive operation + missing SafeContext: fails closed BEFORE provider dispatch (calls=0)", async () => {
      await expect(
        runAiOperation({
          operationKey: "messages.generate",
          usageContext: dummyUsageContext,
          // no safeContext passed!
          prompt: "Raw unsanitized prompt with potential student PII",
          dryRun: false,
        })
      ).rejects.toThrowError(AiSafeContextContractError);

      expect(mockGuardedGateway).toHaveBeenCalledTimes(0);
    });

    it("Sensitive operation + malformed SafeContext (invalid kind): fails closed (calls=0)", async () => {
      await expect(
        runAiOperation({
          operationKey: "reports.generate",
          usageContext: dummyUsageContext,
          safeContext: {
            ...validSafeContext,
            kind: "untrusted_kind" as unknown as "ai_safe_context",
          },
          dryRun: false,
        })
      ).rejects.toThrow();

      expect(mockGuardedGateway).toHaveBeenCalledTimes(0);
    });

    it("Sensitive operation + safeContext containing prohibited PII keys: fails closed (calls=0)", async () => {
      await expect(
        runAiOperation({
          operationKey: "monthly_planning.analyze_document",
          usageContext: dummyUsageContext,
          safeContext: {
            ...validSafeContext,
            structuredContext: {
              studentId: "prohibited-student-id-123", // Prohibited key!
            },
          },
          dryRun: false,
        })
      ).rejects.toThrow();

      expect(mockGuardedGateway).toHaveBeenCalledTimes(0);
    });

    it("Non-sensitive operation + no SafeContext: preserves legitimate execution with truthful safeContextApplied=false", async () => {
      const result = await runAiOperation({
        operationKey: "admin.ai_diagnostic",
        usageContext: dummyUsageContext,
        prompt: "Responde solo: OK",
        dryRun: false,
      });

      expect(mockGuardedGateway).toHaveBeenCalledTimes(1);
      const callArgs = mockGuardedGateway.mock.calls[0][0];
      // Must NOT manufacture fake safeContext, telemetry must report false truthfully
      expect(callArgs.safetyMetadata?.safeContextApplied).toBe(false);
      expect(callArgs.safetyMetadata?.dataSafetyCheckApplied).toBe(false);
      expect(result.ok).toBe(true);
      expect(result.trace?.safety?.prechecked).toBe(false);
    });

    it("assertAiOperationRequest directly rejects sensitive operation missing safeContext", () => {
      expect(() =>
        assertAiOperationRequest({
          operationKey: "evaluations.generate",
          usageContext: dummyUsageContext,
          teacherReviewRequired: true,
          // missing safeContext
        })
      ).toThrow(AiSafeContextContractError);
    });
  });

  describe("B1-C: SECURITY DEFINER Search Path Physical Verification", () => {
    it("migration file exists and applies ALTER FUNCTION ... SET search_path TO public, pg_temp", () => {
      const migrationPath = path.join(
        process.cwd(),
        "supabase/migrations/20260924120000_gate_b1_security_definer_search_path.sql"
      );
      expect(fs.existsSync(migrationPath)).toBe(true);
      const content = fs.readFileSync(migrationPath, "utf-8");
      expect(content).toContain("ALTER FUNCTION public.enforce_c07_atomic_resource_caps()");
      expect(content).toContain("SET search_path TO public, pg_temp;");
    });
  });
});
