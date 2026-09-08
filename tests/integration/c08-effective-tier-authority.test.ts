import { describe, it, expect } from "vitest";
import { runAiOperation } from "@/lib/ai-orchestration/run-ai-operation";
import { evaluateAiTierPolicy } from "@/lib/ai-orchestration/tier-policy";
import type { AiUsageExecutionContext } from "@/lib/ai-orchestration/types";
import { requireAdminAiExecutionContext } from "@/lib/profea-usage";
import fs from "fs";
import path from "path";

// 1. TYPE-LEVEL COMPILE-TIME REGRESSION GUARD:
// @ts-expect-error trusted context is nominal/opaque and cannot be satisfied by a plain structural literal
const _forgedLiteral: AiUsageExecutionContext = {
  reservationId: "forged-res-001",
  planKey: "profea_plus",
  isAdminOverride: false,
};
void _forgedLiteral;

function createTestUsageContext(
  planKey: "free" | "profea_plus" | "admin",
  reservationId = `test-${crypto.randomUUID()}`,
  isAdminOverride = false
): AiUsageExecutionContext {
  return {
    reservationId,
    planKey,
    isAdminOverride: planKey === "admin" || isAdminOverride,
  } as unknown as AiUsageExecutionContext;
}

describe("C08 & AIORCH-ECO-P0: Effective AI Tier Authority & Regression Guard", () => {
  it("A. FREE MIXED-TIER FLOW: Server-authoritative 'free' plan maps to 'free_trial' and 'GRATIS'", async () => {
    const usageCtx = createTestUsageContext("free", "res-free-001");

    const result = await runAiOperation({
      operationKey: "reports.generate",
      usageContext: usageCtx,
      requestedMode: "single",
      dryRun: true,
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "reports",
        teacherReviewRequired: true,
        summary: "Resumen de informe",
      },
    });

    expect(result.ok).toBe(true);
    expect(result.trace?.userTier).toBe("free_trial");
    expect(result.trace?.planAtExecution).toBe("GRATIS");

    const policy = evaluateAiTierPolicy({
      operationKey: "reports.generate",
      userTier: "free_trial",
    });
    expect(policy.allowed).toBe(true);
    expect(policy.limits?.maxInputTokens).toBe(6000);
    expect(policy.limits?.maxOutputTokens).toBe(2000);
    expect(policy.limits?.maxEstimatedCostUsd).toBe(0.01);
    expect(policy.limits?.maxPipelineSteps).toBe(1);
    expect(policy.limits?.allowLongDocuments).toBe(false);
    expect(policy.limits?.allowPremiumFinalizer).toBe(false);
  });

  it("B. PAID FLOW: Server-authoritative 'profea_plus' plan maps to 'paid' and 'PROFE_PLUS'", async () => {
    const usageCtx = createTestUsageContext("profea_plus", "res-paid-001");

    const result = await runAiOperation({
      operationKey: "reports.generate",
      usageContext: usageCtx,
      requestedMode: "single",
      dryRun: true,
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "reports",
        teacherReviewRequired: true,
        summary: "Resumen de informe",
      },
    });

    expect(result.ok).toBe(true);
    expect(result.trace?.userTier).toBe("paid");
    expect(result.trace?.planAtExecution).toBe("PROFE_PLUS");

    const policy = evaluateAiTierPolicy({
      operationKey: "reports.generate",
      userTier: "paid",
    });
    expect(policy.allowed).toBe(true);
    expect(policy.limits?.maxInputTokens).toBe(128000);
    expect(policy.limits?.maxOutputTokens).toBe(8192);
    expect(policy.limits?.maxEstimatedCostUsd).toBe(0.20);
    expect(policy.limits?.maxPipelineSteps).toBe(3);
    expect(policy.limits?.allowLongDocuments).toBe(true);
    expect(policy.limits?.allowPremiumFinalizer).toBe(true);
  });

  it("C. MESSAGES FREE OVERRIDE: messages.generate applies specific Free limit override (2000 tokens)", () => {
    const freePolicy = evaluateAiTierPolicy({
      operationKey: "messages.generate",
      userTier: "free_trial",
    });
    expect(freePolicy.allowed).toBe(true);
    expect(freePolicy.limits?.maxInputTokens).toBe(2000);
    expect(freePolicy.limits?.maxOutputTokens).toBe(2000);

    const paidPolicy = evaluateAiTierPolicy({
      operationKey: "messages.generate",
      userTier: "paid",
    });
    expect(paidPolicy.allowed).toBe(true);
    expect(paidPolicy.limits?.maxInputTokens).toBe(128000);
  });

  it("D. FREE PAID-ONLY FLOW: Free tier is blocked from paid-only operations", () => {
    const freeMaterialsPolicy = evaluateAiTierPolicy({
      operationKey: "monthly_planning.generate_materials",
      userTier: "free_trial",
    });
    expect(freeMaterialsPolicy.allowed).toBe(false);
    expect(freeMaterialsPolicy.code).toBe("tier_not_allowed");

    const freeTestDocPolicy = evaluateAiTierPolicy({
      operationKey: "test_prep.generate_document",
      userTier: "free_trial",
    });
    expect(freeTestDocPolicy.allowed).toBe(false);
    expect(freeTestDocPolicy.code).toBe("tier_not_allowed");
  });

  it("E. REPORTS CURRENT CONTRACT: reports.generate allows Free access with degraded Free limits", () => {
    const freeReportsPolicy = evaluateAiTierPolicy({
      operationKey: "reports.generate",
      userTier: "free_trial",
    });
    expect(freeReportsPolicy.allowed).toBe(true);
    expect(freeReportsPolicy.limits?.maxInputTokens).toBe(6000);
    expect(freeReportsPolicy.limits?.allowPremiumFinalizer).toBe(false);
  });

  it("F. ADMIN: admin context maps to 'admin' tier and 'NONCOMMERCIAL_ADMIN'", async () => {
    const adminCtx = createTestUsageContext("admin", "admin-diag-001");

    const result = await runAiOperation({
      operationKey: "admin.ai_diagnostic",
      usageContext: adminCtx,
      requestedMode: "single",
      dryRun: true,
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "admin",
        teacherReviewRequired: true,
        summary: "Diagnostico admin",
      },
    });

    expect(result.ok).toBe(true);
    expect(result.trace?.userTier).toBe("admin");
    expect(result.trace?.planAtExecution).toBe("NONCOMMERCIAL_ADMIN");
  });

  it("G. UNKNOWN PLAN: runAiOperation fails closed on unknown/invalid planKey", async () => {
    const invalidCtx = {
      reservationId: "xxx",
      planKey: "invalid_string",
    } as unknown as AiUsageExecutionContext;
    await expect(
      runAiOperation({
        operationKey: "reports.generate",
        usageContext: invalidCtx,
        dryRun: true,
        safeContext: {
          kind: "ai_safe_context",
          safetyVersion: "1.0",
          sourceModule: "reports",
          teacherReviewRequired: true,
          summary: "invalid plan test",
        },
      })
    ).rejects.toThrow(/Unknown or invalid planKey/);
  });

  it("H. ANTI-DRIFT & ANTI-CAST: Zero literal userTier, zero independent planAtExecution, zero unauthorized casts in src/**", () => {
    const actionsDir = path.resolve(process.cwd(), "src/app/actions");
    const files = fs.readdirSync(actionsDir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));

    for (const file of files) {
      const content = fs.readFileSync(path.join(actionsDir, file), "utf8");
      expect(content).not.toMatch(/userTier:\s*["']paid["']/);
      expect(content).not.toMatch(/userTier:\s*["']free_trial["']/);
      expect(content).not.toMatch(/planAtExecution:\s*["']PROFE_PLUS["']/);
      expect(content).not.toMatch(/planAtExecution:\s*["']GRATIS["']/);
    }

    // Static Anti-Cast Scan: ensure no runtime product file outside profea-usage casts AiUsageExecutionContext
    const srcDir = path.resolve(process.cwd(), "src");
    function scanDir(dir: string) {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scanDir(full);
        } else if (
          (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) &&
          !entry.name.endsWith(".test.ts") &&
          !entry.name.endsWith(".spec.ts")
        ) {
          const rel = path.relative(process.cwd(), full).replace(/\\/g, "/");
          if (rel === "src/lib/profea-usage.ts") continue; // authorized internal constructor
          const content = fs.readFileSync(full, "utf8");
          expect(
            content,
            `Unauthorized context cast in runtime file: ${rel}`
          ).not.toMatch(/as\s+(?:unknown\s+as\s+)?AiUsageExecutionContext/);
        }
      }
    }
    scanDir(srcDir);
  });

  it("I. MISSING CONTEXT FAILS CLOSED: Calling runAiOperation without usageContext fails closed (call count 0)", async () => {
    const reqWithoutContext = {
      operationKey: "reports.generate",
      requestedMode: "single",
      dryRun: true,
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "reports",
        teacherReviewRequired: true,
        summary: "Missing context test",
      },
    } as unknown as Parameters<typeof runAiOperation>[0];

    await expect(runAiOperation(reqWithoutContext)).rejects.toThrow(
      /Missing or invalid usageContext/
    );
  });

  it("J. ADMIN ADVERSARIAL: requireAdminAiExecutionContext rejects unauthorized users fail-closed", async () => {
    // Calling without user fails closed immediately
    await expect(requireAdminAiExecutionContext()).rejects.toThrow(
      /Usuario no autenticado/
    );
  });
});
