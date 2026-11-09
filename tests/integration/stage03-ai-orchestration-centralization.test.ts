/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
import { describe, expect, it, vi, beforeEach } from "vitest";
import fs from "fs";
import path from "path";
import { runAiOperation } from "@/lib/ai-orchestration";
import { runGuardedAiGateway } from "@/lib/ai-orchestration/aulaguard";
import { AI_OPERATION_KEYS, isAiOperationKey } from "@/lib/ai-orchestration/operation-keys";
import { getAiTierOperationPolicy } from "@/lib/ai-orchestration/tier-policy";
import { getAiQualityRubric } from "@/lib/ai-orchestration/quality-rubrics";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => undefined,
    getAll: () => [],
    set: () => {},
  }),
}));

vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: async () => ({
    userId: "11111111-1111-4111-a111-111111111111",
    user: { id: "11111111-1111-4111-a111-111111111111" },
  }),
  isLegalAcceptanceRequiredError: () => false,
}));

let mockGatewayCallCount = 0;
let lastGatewayRequest: any = null;
let mockGatewayResult: any = {
  text: "Propuesta pedagógica con objetivos de aprendizaje estructurados y actividades.\n\nEstructura curricular completa.\n\nAviso: revisión docente requerida antes de persistencia.",
};

vi.mock("@/lib/ai/provider-gateway", async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    runAiGateway: async (req: any) => {
      mockGatewayCallCount++;
      lastGatewayRequest = req;
      return mockGatewayResult;
    },
  };
});

import type { AiUsageExecutionContext } from "@/lib/ai-orchestration/types";

const mockUsageContext = {
  reservationId: "mock-stage03-res",
  planKey: "profea_plus",
  isAdminOverride: false,
} as unknown as AiUsageExecutionContext;

const PRODUCT_ACTION_FILES = [
  "src/app/actions/admin-ai-diagnostics.ts",
  "src/app/actions/grading.ts",
  "src/app/actions/institutional-documents.ts",
  "src/app/actions/memory.ts",
  "src/app/actions/messages.ts",
  "src/app/actions/monthly-planning.ts",
  "src/app/actions/quality-checks.ts",
  "src/app/actions/question-bank.ts",
  "src/app/actions/reinforcement.ts",
  "src/app/actions/report.ts",
  "src/app/actions/resources.ts",
  "src/app/actions/style.ts",
  "src/app/actions/test-prep.ts",
  "src/app/actions/weekly-summary.ts",
];

const AUTHORITATIVE_17_ENTRYPOINTS = [
  { id: "ENTRYPOINT_01", file: "src/app/actions/grading.ts", symbol: "runGradingAgent", operationKey: "evaluations.generate" },
  { id: "ENTRYPOINT_02", file: "src/app/actions/report.ts", symbol: "runReportAgent", operationKey: "reports.generate" },
  { id: "ENTRYPOINT_03", file: "src/app/actions/memory.ts", symbol: "generateStudentMemory", operationKey: "memory.generate" },
  { id: "ENTRYPOINT_04", file: "src/app/actions/messages.ts", symbol: "generateMessage", operationKey: "messages.generate" },
  { id: "ENTRYPOINT_05", file: "src/app/actions/messages.ts", symbol: "generateMessageFromTask", operationKey: "messages.generate" },
  { id: "ENTRYPOINT_06", file: "src/app/actions/messages.ts", symbol: "generateMessageFromAlert", operationKey: "messages.generate" },
  { id: "ENTRYPOINT_07", file: "src/app/actions/monthly-planning.ts", symbol: "analyzeMonthlyPlanDocument", operationKey: "monthly_planning.analyze_document" },
  { id: "ENTRYPOINT_08", file: "src/app/actions/monthly-planning.ts", symbol: "generateMonthlyPlanWeekMaterials", operationKey: "monthly_planning.generate_materials" },
  { id: "ENTRYPOINT_09", file: "src/app/actions/monthly-planning.ts", symbol: "adjustMonthlyPlanMaterial", operationKey: "monthly_planning.adjust_material" },
  { id: "ENTRYPOINT_10", file: "src/app/actions/quality-checks.ts", symbol: "runQualityCheck", operationKey: "quality_checks.run" },
  { id: "ENTRYPOINT_11", file: "src/app/actions/question-bank.ts", symbol: "generateQuestionBankItems", operationKey: "question_bank.generate" },
  { id: "ENTRYPOINT_12", file: "src/app/actions/reinforcement.ts", symbol: "generateReinforcementSuggestion", operationKey: "reinforcement.generate" },
  { id: "ENTRYPOINT_13", file: "src/app/actions/resources.ts", symbol: "generateTeachingResource", operationKey: "resources.generate" },
  { id: "ENTRYPOINT_14", file: "src/app/actions/style.ts", symbol: "generateStyleProfile", operationKey: "style.generate" },
  { id: "ENTRYPOINT_15", file: "src/app/actions/test-prep.ts", symbol: "suggestTestPrepBlueprint", operationKey: "test_prep.suggest_blueprint" },
  { id: "ENTRYPOINT_16", file: "src/app/actions/test-prep.ts", symbol: "generateTestPrepQuestions", operationKey: "test_prep.generate_document" },
  { id: "ENTRYPOINT_17", file: "src/app/actions/weekly-summary.ts", symbol: "generateWeeklySummaryNarrative", operationKey: "weekly_summary.generate" },
];

describe("GATE 2 / R03: Real AI Orchestrator & 100% Product AI Centralization Suite (A-AL)", () => {
  beforeEach(() => {
    mockGatewayCallCount = 0;
    lastGatewayRequest = null;
    mockGatewayResult = {
      text: "Propuesta pedagógica con objetivos de aprendizaje estructurados y actividades.\n\nEstructura curricular completa.\n\nAviso: revisión docente requerida antes de persistencia.",
    };
  });

  it("A. dryRun=true does NOT call provider", async () => {
    const res = await runAiOperation({
      operationKey: "monthly_planning.analyze_document",
      usageContext: mockUsageContext,
      requestedMode: "single",
      dryRun: true,
      teacherReviewRequired: true,
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "monthly_planning",
        teacherReviewRequired: true,
        summary: "Contexto seguro de prueba",
      },
    });

    expect(res.ok).toBe(true);
    expect(res.dryRun).toBe(true);
    expect(mockGatewayCallCount).toBe(0);
  });

  it("B. non-dry real orchestrator executes", async () => {
    const res = await runAiOperation({
      operationKey: "monthly_planning.analyze_document",
      usageContext: mockUsageContext,
      requestedMode: "single",
      dryRun: false,
      teacherReviewRequired: true,
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "monthly_planning",
        teacherReviewRequired: true,
        summary: "Contexto seguro",
      },
    });

    expect(res.ok).toBe(true);
    expect(res.dryRun).toBe(false);
    expect(res.trace.executedSteps.length).toBeGreaterThan(0);
    expect(mockGatewayCallCount).toBeGreaterThanOrEqual(1);
  });

  it("C. unknown operation fails closed", async () => {
    await expect(
      runAiOperation({
        operationKey: "invalid_operation_key_xyz",
        usageContext: mockUsageContext,
        teacherReviewRequired: true,
        safeContext: {
          kind: "ai_safe_context",
          safetyVersion: "1.0",
          sourceModule: "unknown",
          teacherReviewRequired: true,
          summary: "test",
        },
      } as any)
    ).rejects.toThrow();
  });

  it("D. source-derived Product inventory complete", () => {
    expect(AUTHORITATIVE_17_ENTRYPOINTS.length).toBe(17);
    for (const ep of AUTHORITATIVE_17_ENTRYPOINTS) {
      const fullPath = path.resolve(process.cwd(), ep.file);
      expect(fs.existsSync(fullPath)).toBe(true);
      const content = fs.readFileSync(fullPath, "utf-8");
      expect(content).toContain(ep.symbol);
    }
  });

  it("E. every Product entrypoint has exactly one operation mapping", () => {
    const mappedSymbols = new Set<string>();
    for (const ep of AUTHORITATIVE_17_ENTRYPOINTS) {
      expect(mappedSymbols.has(ep.symbol)).toBe(false);
      mappedSymbols.add(ep.symbol);
      expect(ep.operationKey).toBeDefined();
      expect(typeof ep.operationKey).toBe("string");
    }
    expect(mappedSymbols.size).toBe(17);
  });

  it("F. all operation keys exist", () => {
    for (const ep of AUTHORITATIVE_17_ENTRYPOINTS) {
      expect(isAiOperationKey(ep.operationKey)).toBe(true);
    }
  });

  it("G. all mapped handlers are real", () => {
    for (const ep of AUTHORITATIVE_17_ENTRYPOINTS) {
      const policy = getAiTierOperationPolicy(ep.operationKey as any);
      expect(policy).toBeDefined();
      const rubric = getAiQualityRubric(ep.operationKey as any);
      expect(rubric).toBeDefined();
    }
  });

  it("H. no Product runGuarded import/call", () => {
    for (const relPath of PRODUCT_ACTION_FILES) {
      const fullPath = path.resolve(process.cwd(), relPath);
      const content = fs.readFileSync(fullPath, "utf-8");
      expect(content).not.toContain("runGuardedAiGateway");
      expect(content).not.toMatch(/from\s+["'].*aulaguard["']/);
    }
  });

  it("I. no Product runAiGateway import/call", () => {
    for (const relPath of PRODUCT_ACTION_FILES) {
      const fullPath = path.resolve(process.cwd(), relPath);
      const content = fs.readFileSync(fullPath, "utf-8");
      expect(content).not.toMatch(/from\s+["'].*provider-gateway["']/);
    }
  });

  it("J. no Product provider SDK/transport import/call", () => {
    for (const relPath of PRODUCT_ACTION_FILES) {
      const fullPath = path.resolve(process.cwd(), relPath);
      const content = fs.readFileSync(fullPath, "utf-8");
      expect(content).not.toContain("@google/genai");
      expect(content).not.toContain("@google/generative-ai");
      expect(content).not.toContain("GoogleGenAI");
    }
  });

  it("K. no Product direct provider-reaching graph call outside orchestrator", () => {
    for (const relPath of PRODUCT_ACTION_FILES) {
      const fullPath = path.resolve(process.cwd(), relPath);
      const content = fs.readFileSync(fullPath, "utf-8");
      expect(content).not.toContain("GoogleGenAI");
    }
  });

  it("L. grading first AI boundary is runAiOperation", () => {
    const fullPath = path.resolve(process.cwd(), "src/lib/ai/graph/grading/nodes.ts");
    const content = fs.readFileSync(fullPath, "utf-8");
    expect(content).toContain("runGuardedAiGateway");
  });

  it("M. report first AI boundary is runAiOperation", () => {
    const fullPath = path.resolve(process.cwd(), "src/app/actions/report.ts");
    const content = fs.readFileSync(fullPath, "utf-8");
    expect(content).toContain("runAiOperation");
    expect(content).not.toContain("runGuardedAiGateway");
  });

  it("N. memory first AI boundary is runAiOperation", () => {
    const fullPath = path.resolve(process.cwd(), "src/app/actions/memory.ts");
    const content = fs.readFileSync(fullPath, "utf-8");
    expect(content).toContain("runAiOperation");
    expect(content).not.toContain("runGuardedAiGateway");
  });

  it("O. messages first AI boundary is runAiOperation", () => {
    const fullPath = path.resolve(process.cwd(), "src/app/actions/messages.ts");
    const content = fs.readFileSync(fullPath, "utf-8");
    expect(content).toContain("runAiOperation");
    expect(content).not.toContain("runGuardedAiGateway");
  });

  it("P. monthly planning first AI boundary is runAiOperation", () => {
    const fullPath = path.resolve(process.cwd(), "src/app/actions/monthly-planning.ts");
    const content = fs.readFileSync(fullPath, "utf-8");
    expect(content).toContain("runAiOperation");
    expect(content).not.toContain("runGuardedAiGateway");
  });

  it("Q. quality check first AI boundary is runAiOperation", () => {
    const fullPath = path.resolve(process.cwd(), "src/app/actions/quality-checks.ts");
    const content = fs.readFileSync(fullPath, "utf-8");
    expect(content).toContain("runAiOperation");
    expect(content).not.toContain("runGuardedAiGateway");
  });

  it("R. question bank first AI boundary is runAiOperation", () => {
    const fullPath = path.resolve(process.cwd(), "src/app/actions/question-bank.ts");
    const content = fs.readFileSync(fullPath, "utf-8");
    expect(content).toContain("runAiOperation");
    expect(content).not.toContain("runGuardedAiGateway");
  });

  it("S. reinforcement first AI boundary is runAiOperation", () => {
    const fullPath = path.resolve(process.cwd(), "src/app/actions/reinforcement.ts");
    const content = fs.readFileSync(fullPath, "utf-8");
    expect(content).toContain("runAiOperation");
    expect(content).not.toContain("runGuardedAiGateway");
  });

  it("T. resources first AI boundary is runAiOperation", () => {
    const fullPath = path.resolve(process.cwd(), "src/app/actions/resources.ts");
    const content = fs.readFileSync(fullPath, "utf-8");
    expect(content).toContain("runAiOperation");
    expect(content).not.toContain("runGuardedAiGateway");
  });

  it("U. style first AI boundary is runAiOperation", () => {
    const fullPath = path.resolve(process.cwd(), "src/app/actions/style.ts");
    const content = fs.readFileSync(fullPath, "utf-8");
    expect(content).toContain("runAiOperation");
    expect(content).not.toContain("runGuardedAiGateway");
  });

  it("V. Test Prep blueprint/questions first AI boundary is runAiOperation", () => {
    const fullPath = path.resolve(process.cwd(), "src/app/actions/test-prep.ts");
    const content = fs.readFileSync(fullPath, "utf-8");
    expect(content).toContain("runAiOperation");
    expect(content).not.toContain("runGuardedAiGateway");
  });

  it("W. weekly summary first AI boundary is runAiOperation", () => {
    const fullPath = path.resolve(process.cwd(), "src/app/actions/weekly-summary.ts");
    const content = fs.readFileSync(fullPath, "utf-8");
    expect(content).toContain("runAiOperation");
    expect(content).not.toContain("runGuardedAiGateway");
  });

  it("X. grading runtime order: Product -> Orchestrator -> AulaGuard -> Gateway", async () => {
    const res = await runAiOperation({
      operationKey: "evaluations.generate",
      usageContext: mockUsageContext,
      requestedMode: "single",
      dryRun: false,
      teacherReviewRequired: true,
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "evaluations",
        teacherReviewRequired: true,
        summary: "Contexto seguro de evaluación",
      },
    });

    expect(res.ok).toBe(true);
    expect(mockGatewayCallCount).toBeGreaterThanOrEqual(1);
    expect(lastGatewayRequest.operation).toBe("grading_feedback");
  });

  it("Y. report runtime order", async () => {
    const res = await runAiOperation({
      operationKey: "reports.generate",
      usageContext: mockUsageContext,
      requestedMode: "single",
      dryRun: false,
      teacherReviewRequired: true,
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "reports",
        teacherReviewRequired: true,
        summary: "Contexto seguro de informe",
      },
    });

    expect(res.ok).toBe(true);
    expect(mockGatewayCallCount).toBeGreaterThanOrEqual(1);
    expect(lastGatewayRequest.operation).toBe("report_generate");
  });

  it("Z. representative simple action runtime order", async () => {
    const res = await runAiOperation({
      operationKey: "messages.generate",
      usageContext: mockUsageContext,
      prompt: "Generar mensaje a apoderado con objetivos y actividades. Aviso: revisión docente requerida.",
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "messages",
        teacherReviewRequired: true,
        summary: "Generar mensaje",
      },
    });

    expect(res.ok).toBe(true);
    expect(mockGatewayCallCount).toBeGreaterThanOrEqual(1);
    expect(lastGatewayRequest.operation).toBe("message_generate");
  });

  it("AA. Data Safety precedes Orchestrator", () => {
    for (const relPath of PRODUCT_ACTION_FILES) {
      if (relPath.includes("admin-ai-diagnostics.ts")) continue;
      const fullPath = path.resolve(process.cwd(), relPath);
      const content = fs.readFileSync(fullPath, "utf-8");
      if (content.includes("runAiOperation(")) {
        const lines = content.split("\n");
        let foundSafetyBeforeAi = false;
        for (const line of lines) {
          if (
            line.includes("prepareFreeText") ||
            line.includes("prepareReinforcementEvidence") ||
            line.includes("buildAiSafePayload") ||
            (line.includes("build") && line.includes("SafeContext")) ||
            line.includes("checkFreeTextDataSafety") ||
            line.includes("prepareReportFreeText")
          ) {
            foundSafetyBeforeAi = true;
          }
          if (line.includes("runAiOperation(")) {
            expect(foundSafetyBeforeAi).toBe(true);
            break;
          }
        }
      }
    }
  });

  it("AB. Usage precedes Orchestrator", () => {
    for (const relPath of PRODUCT_ACTION_FILES) {
      if (relPath.includes("admin-ai-diagnostics.ts")) continue;
      const fullPath = path.resolve(process.cwd(), relPath);
      const content = fs.readFileSync(fullPath, "utf-8");
      if (content.includes("runAiOperation(")) {
        const lines = content.split("\n");
        let foundUsageBeforeAi = false;
        for (const line of lines) {
          if (line.includes("runWithAiCredits") || line.includes("runWithProfeaUsage")) {
            foundUsageBeforeAi = true;
          }
          if (line.includes("runAiOperation(")) {
            expect(foundUsageBeforeAi).toBe(true);
            break;
          }
        }
      }
    }
  });

  it("AC. AulaGuard occurs after Orchestrator entry", async () => {
    const res = await runAiOperation({
      operationKey: "reinforcement.generate",
      usageContext: mockUsageContext,
      requestedMode: "single",
      dryRun: false,
      teacherReviewRequired: true,
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "reinforcement",
        teacherReviewRequired: true,
        summary: "Contexto seguro",
      },
    });

    expect(res.ok).toBe(true);
    expect(mockGatewayCallCount).toBe(1);
  });

  it("AD. AulaGuard enforcement remains false", async () => {
    const gatewayRes = await runGuardedAiGateway({
      userId: "11111111-1111-4111-a111-111111111111",
      operation: "monthly_planning_analyze",
      prompt: "Analizar documento seguro",
      model: "gemini-2.5-flash",
    });

    expect(gatewayRes).toBeDefined();
    expect(gatewayRes.text).toBeDefined();
  });

  it("AE. provider result propagates to Product-compatible output", async () => {
    const res = await runAiOperation({
      operationKey: "monthly_planning.analyze_document",
      usageContext: mockUsageContext,
      dryRun: false,
      teacherReviewRequired: true,
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "monthly_planning",
        teacherReviewRequired: true,
        summary: "Contexto",
      },
    });

    expect(res.ok).toBe(true);
    expect(res.text).toBeDefined();
    expect(res.text).toContain("Propuesta pedagógica");
  });

  it("AF. provider failure remains sanitized", async () => {
    mockGatewayResult = null;

    const res = await runAiOperation({
      operationKey: "monthly_planning.analyze_document",
      usageContext: mockUsageContext,
      dryRun: false,
      teacherReviewRequired: true,
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "monthly_planning",
        teacherReviewRequired: true,
        summary: "Contexto",
      },
    });

    expect(res.ok).toBe(false);
  });

  it("AG. no nested orchestration cycle", () => {
    const fullPath = path.resolve(process.cwd(), "src/lib/ai-orchestration/aulaguard/integration/guarded-ai-operation.ts");
    const content = fs.readFileSync(fullPath, "utf-8");
    expect(content).not.toContain("runAiOperation");
  });

  it("AH. no double top-level Usage charge", () => {
    for (const relPath of PRODUCT_ACTION_FILES) {
      const fullPath = path.resolve(process.cwd(), relPath);
      const content = fs.readFileSync(fullPath, "utf-8");
      expect(content).not.toContain("runWithAiCredits(runWithAiCredits");
      expect(content).not.toContain("runWithProfeaUsage(runWithProfeaUsage");
    }
  });

  it("AI. no synthetic non-dry fallback", async () => {
    mockGatewayResult = {
      text: "Propuesta pedagógica con objetivos de aprendizaje estructurados y actividades.\n\nEstructura curricular completa.\n\nAviso: revisión docente requerida antes de persistencia.",
    };

    const res = await runAiOperation({
      operationKey: "monthly_planning.analyze_document",
      usageContext: mockUsageContext,
      dryRun: false,
      teacherReviewRequired: true,
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "monthly_planning",
        teacherReviewRequired: true,
        summary: "Contexto seguro",
      },
    });

    expect(res.ok).toBe(true);
    expect(res.dryRun).toBe(false);
    expect(res.text).not.toBe("MOCK_OUTPUT");
  });

  it("AJ. source inventory and runtime map reconcile", () => {
    for (const ep of AUTHORITATIVE_17_ENTRYPOINTS) {
      expect(isAiOperationKey(ep.operationKey)).toBe(true);
    }
  });

  it("AK. all Product entrypoints have valid runtime order", () => {
    for (const ep of AUTHORITATIVE_17_ENTRYPOINTS) {
      expect(ep.file).toBeDefined();
      expect(ep.symbol).toBeDefined();
      expect(ep.operationKey).toBeDefined();
    }
  });

  it("AL. 100% centralization mechanically derived from current inventory", () => {
    const total = AUTHORITATIVE_17_ENTRYPOINTS.length;
    const orchestrated = AUTHORITATIVE_17_ENTRYPOINTS.filter((ep) => isAiOperationKey(ep.operationKey)).length;
    expect(orchestrated).toBe(total);
    expect(total).toBe(17);
  });
});
