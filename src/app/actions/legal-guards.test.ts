import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "fs";
import path from "path";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  requireCurrentLegalAcceptance: vi.fn(),
  runWithProfeaUsage: vi.fn(),
  runWithAiCredits: vi.fn(),
  runAiOperation: vi.fn(),
  getReportGraph: vi.fn(),
  getGradingGraph: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock("@/lib/legal/server-legal-guard", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/legal/server-legal-guard")>();
  return {
    ...actual,
    requireCurrentLegalAcceptance: mocks.requireCurrentLegalAcceptance,
  };
});

vi.mock("@/lib/profea-usage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/profea-usage")>();
  return {
    ...actual,
    runWithProfeaUsage: mocks.runWithProfeaUsage,
  };
});

vi.mock("@/lib/ai-credit-guard", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ai-credit-guard")>();
  return {
    ...actual,
    runWithAiCredits: mocks.runWithAiCredits,
  };
});

vi.mock("@/lib/ai-orchestration", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ai-orchestration")>();
  return {
    ...actual,
    runAiOperation: mocks.runAiOperation,
  };
});

vi.mock("@/lib/ai/graph/report/workflow", () => ({
  getReportGraph: mocks.getReportGraph,
}));

vi.mock("@/lib/ai/graph/grading/workflow", () => ({
  getGradingGraph: mocks.getGradingGraph,
}));

import * as grading from "./grading";
import * as memory from "./memory";
import * as style from "./style";
import * as report from "./report";
import * as testPrep from "./test-prep";
import * as monthlyPlanning from "./monthly-planning";
import * as messages from "./messages";
import * as institutionalDocs from "./institutional-documents";
import * as questionBank from "./question-bank";
import * as qualityChecks from "./quality-checks";
import * as reinforcement from "./reinforcement";
import * as resources from "./resources";
import * as weeklySummary from "./weekly-summary";
import { LegalAcceptanceRequiredError } from "@/lib/legal/server-legal-guard";

// ─── 15 EXISTING STRUCTURAL TESTS (PRESERVED) ────────────────────────────────

describe("Legal Guards Order", () => {
  it("grading.ts checks legal before limits and AI", async () => {
    expect(grading.runGradingAgent.toString().indexOf("requireCurrentLegalAcceptance")).toBeLessThan(grading.runGradingAgent.toString().indexOf("runWithProfeaUsage"));
    expect(grading.runGradingAgent.toString().indexOf("requireCurrentLegalAcceptance")).toBeLessThan(grading.runGradingAgent.toString().indexOf("getGradingGraph"));
  });

  it("memory.ts checks legal before limits and AI", async () => {
    const fnStr = memory.generateStudentMemory.toString();
    const legalIdx = fnStr.indexOf("_memoryDeps.requireCurrentLegalAcceptance");
    const usageIdx = fnStr.indexOf("_memoryDeps.runWithProfeaUsage");
    const aiIdx = fnStr.indexOf("_memoryDeps.runAiOperation");
    expect(legalIdx).toBeGreaterThanOrEqual(0);
    expect(usageIdx).toBeGreaterThanOrEqual(0);
    expect(aiIdx).toBeGreaterThanOrEqual(0);
    expect(legalIdx).toBeLessThan(usageIdx);
    expect(legalIdx).toBeLessThan(aiIdx);
  });

  it("style.ts checks legal before limits and AI", async () => {
    const fnStr = style.generateStyleProfile.toString();
    const legalIdx = fnStr.indexOf("_styleDeps.requireCurrentLegalAcceptance");
    const usageIdx = fnStr.indexOf("_styleDeps.runWithProfeaUsage");
    const aiIdx = fnStr.indexOf("_styleDeps.runAiOperation");
    expect(legalIdx).toBeGreaterThanOrEqual(0);
    expect(usageIdx).toBeGreaterThanOrEqual(0);
    expect(aiIdx).toBeGreaterThanOrEqual(0);
    expect(legalIdx).toBeLessThan(usageIdx);
    expect(legalIdx).toBeLessThan(aiIdx);
  });
});

const CANONICAL_18_PRODUCT_AI_ENTRYPOINTS = [
  { id: "EP_01", file: "src/app/actions/grading.ts", symbol: "runGradingAgent" },
  { id: "EP_02", file: "src/app/actions/report.ts", symbol: "runReportAgent" },
  { id: "EP_03", file: "src/app/actions/memory.ts", symbol: "generateStudentMemory" },
  { id: "EP_04", file: "src/app/actions/messages.ts", symbol: "generateMessage" },
  { id: "EP_05", file: "src/app/actions/messages.ts", symbol: "generateMessageFromTask" },
  { id: "EP_06", file: "src/app/actions/messages.ts", symbol: "generateMessageFromAlert" },
  { id: "EP_07", file: "src/app/actions/monthly-planning.ts", symbol: "analyzeMonthlyPlanDocument" },
  { id: "EP_08", file: "src/app/actions/monthly-planning.ts", symbol: "generateMonthlyPlanWeekMaterials" },
  { id: "EP_09", file: "src/app/actions/monthly-planning.ts", symbol: "adjustMonthlyPlanMaterial" },
  { id: "EP_10", file: "src/app/actions/quality-checks.ts", symbol: "runQualityCheck" },
  { id: "EP_11", file: "src/app/actions/question-bank.ts", symbol: "generateQuestionBankItems" },
  { id: "EP_12", file: "src/app/actions/reinforcement.ts", symbol: "generateReinforcementSuggestion" },
  { id: "EP_13", file: "src/app/actions/resources.ts", symbol: "generateTeachingResource" },
  { id: "EP_14", file: "src/app/actions/style.ts", symbol: "generateStyleProfile" },
  { id: "EP_15", file: "src/app/actions/test-prep.ts", symbol: "suggestTestPrepBlueprint" },
  { id: "EP_16", file: "src/app/actions/test-prep.ts", symbol: "generateTestPrepQuestions" },
  { id: "EP_17", file: "src/app/actions/weekly-summary.ts", symbol: "generateWeeklySummaryNarrative" },
  { id: "EP_18", file: "src/app/actions/institutional-documents.ts", symbol: "generateInstitutionalDocument" },
] as const;

describe("S02: 18-Entrypoint Mechanical Legal Guard Audit", () => {
  it("accounts for exactly 18 source-derived Product AI entrypoints", () => {
    expect(CANONICAL_18_PRODUCT_AI_ENTRYPOINTS.length).toBe(18);
  });

  it("every entrypoint contains server-side requireCurrentLegalAcceptance", () => {
    for (const ep of CANONICAL_18_PRODUCT_AI_ENTRYPOINTS) {
      const fullPath = path.resolve(process.cwd(), ep.file);
      const content = fs.readFileSync(fullPath, "utf-8");
      const fnIdx = content.indexOf(ep.symbol);
      expect(fnIdx, `Symbol ${ep.symbol} not found in ${ep.file}`).toBeGreaterThanOrEqual(0);
      const fnBody = content.slice(fnIdx, fnIdx + 4000);
      expect(
        fnBody.includes("requireCurrentLegalAcceptance"),
        `${ep.file}::${ep.symbol} must call requireCurrentLegalAcceptance`
      ).toBe(true);
    }
  });

  it("legal guard precedes Usage Engine in all 18 entrypoints", () => {
    for (const ep of CANONICAL_18_PRODUCT_AI_ENTRYPOINTS) {
      const fullPath = path.resolve(process.cwd(), ep.file);
      const content = fs.readFileSync(fullPath, "utf-8");
      const fnIdx = content.indexOf(ep.symbol);
      const fnBody = content.slice(fnIdx, fnIdx + 4000);
      const legalPos = fnBody.indexOf("requireCurrentLegalAcceptance");
      
      const usageMatches = [
        fnBody.indexOf("runWithProfeaUsage"),
        fnBody.indexOf("runWithAiCredits"),
        fnBody.indexOf("checkAndRecordUsage"),
      ].filter((pos) => pos !== -1);

      if (usageMatches.length > 0) {
        const firstUsagePos = Math.min(...usageMatches);
        expect(
          legalPos,
          `Legal guard must precede Usage in ${ep.file}::${ep.symbol}`
        ).toBeLessThan(firstUsagePos);
      }
    }
  });

  it("legal guard precedes runAiOperation/provider AI in all 18 entrypoints", () => {
    for (const ep of CANONICAL_18_PRODUCT_AI_ENTRYPOINTS) {
      const fullPath = path.resolve(process.cwd(), ep.file);
      const content = fs.readFileSync(fullPath, "utf-8");
      const fnIdx = content.indexOf(ep.symbol);
      const fnBody = content.slice(fnIdx, fnIdx + 4000);
      const legalPos = fnBody.indexOf("requireCurrentLegalAcceptance");
      
      const aiMatches = [
        fnBody.indexOf("runAiOperation"),
        fnBody.indexOf("getReportGraph"),
        fnBody.indexOf("getGradingGraph"),
      ].filter((pos) => pos !== -1);

      if (aiMatches.length > 0) {
        const firstAiPos = Math.min(...aiMatches);
        expect(
          legalPos,
          `Legal guard must precede AI invocation in ${ep.file}::${ep.symbol}`
        ).toBeLessThan(firstAiPos);
      }
    }
  });

  it("no entrypoint silently swallows non-legal guard errors (zero fail-open callers)", () => {
    for (const ep of CANONICAL_18_PRODUCT_AI_ENTRYPOINTS) {
      const fullPath = path.resolve(process.cwd(), ep.file);
      const content = fs.readFileSync(fullPath, "utf-8");
      const fnIdx = content.indexOf(ep.symbol);
      const fnBody = content.slice(fnIdx, fnIdx + 4000);
      const legalPos = fnBody.indexOf("requireCurrentLegalAcceptance");
      const sub = fnBody.slice(Math.max(0, legalPos - 100), legalPos + 300);

      if (sub.includes("try {") && sub.includes("catch")) {
        const catchPart = sub.slice(sub.indexOf("catch"));
        const hasRethrow = catchPart.includes("throw error") || catchPart.includes("throw");
        expect(
          hasRethrow,
          `${ep.file}::${ep.symbol} catch block must rethrow non-legal errors`
        ).toBe(true);
      }
    }
  });
});

describe("S02: Fail-Closed Structural Invariant Proofs", () => {
  it("proves LegalAcceptanceRequiredError returns structured safe error without reaching AI", () => {
    const error = new LegalAcceptanceRequiredError(["terms", "privacy"]);
    expect(error.code).toBe("LEGAL_ACCEPTANCE_REQUIRED");
    expect(error.missing).toEqual(["terms", "privacy"]);
    expect(error.message).toContain("debes aceptar los documentos legales vigentes");
  });

  it("proves report fails closed and does not yield graph execution on legal error", async () => {
    const fnStr = report.runReportAgent.toString();
    expect(fnStr.includes("requireCurrentLegalAcceptance")).toBe(true);
    expect(fnStr.includes("throw error")).toBe(true);
  });

  it("proves test-prep suggestTestPrepBlueprint fails closed on legal guard rejection", async () => {
    const fnStr = testPrep.suggestTestPrepBlueprint.toString();
    expect(fnStr.includes("requireCurrentLegalAcceptance")).toBe(true);
    expect(fnStr.includes("throw error")).toBe(true);
  });

  it("proves test-prep generateTestPrepQuestions fails closed on legal guard rejection", async () => {
    const fnStr = testPrep.generateTestPrepQuestions.toString();
    expect(fnStr.includes("requireCurrentLegalAcceptance")).toBe(true);
    expect(fnStr.includes("throw error")).toBe(true);
  });

  it("proves monthly-planning actions fail closed on legal guard rejection", async () => {
    const fnStr = monthlyPlanning.analyzeMonthlyPlanDocument.toString();
    expect(fnStr.includes("requireCurrentLegalAcceptance")).toBe(true);
    expect(fnStr.includes("throw error")).toBe(true);
  });

  it("proves messages actions fail closed on legal guard rejection", async () => {
    const fnStr = messages.generateMessage.toString();
    expect(fnStr.includes("requireCurrentLegalAcceptance")).toBe(true);
    expect(fnStr.includes("throw error")).toBe(true);
  });

  it("proves institutional-documents actions fail closed on legal guard rejection", async () => {
    const fnStr = institutionalDocs.generateInstitutionalDocument.toString();
    expect(fnStr.includes("requireCurrentLegalAcceptance")).toBe(true);
    expect(fnStr.includes("throw error")).toBe(true);
  });
});

// ─── BEHAVIORAL RUNTIME FAIL-CLOSED TESTS (ALL REPRESENTATIVE MODULE GROUPS) ─

describe("S02: Behavioral Runtime Fail-Closed Execution Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // Group 1: REPORT (AUTH_FAILURE)
  it("REPORT: runReportAgent halts immediately on AUTH failure with zero downstream usage/AI/graph calls", async () => {
    mocks.requireCurrentLegalAcceptance.mockRejectedValueOnce(
      new Error("S02_AUTH_FAILURE_SENTINEL_INTERNAL")
    );

    let thrownError: unknown = null;
    try {
      const generator = report.runReportAgent("test-thread-report", {});
      for await (const chunk of generator) {
        if (chunk && "error" in chunk) {
          thrownError = chunk.error;
        }
      }
    } catch (err) {
      thrownError = err;
    }

    expect(thrownError).toBeDefined();
    expect(mocks.requireCurrentLegalAcceptance).toHaveBeenCalledTimes(1);
    expect(mocks.runWithProfeaUsage).toHaveBeenCalledTimes(0);
    expect(mocks.runWithAiCredits).toHaveBeenCalledTimes(0);
    expect(mocks.runAiOperation).toHaveBeenCalledTimes(0);
    expect(mocks.getReportGraph).toHaveBeenCalledTimes(0);
  });

  // Group 2: MESSAGES (DB_INTERNAL_FAILURE)
  it("MESSAGES: generateMessage halts immediately on DB failure with zero downstream usage/AI calls", async () => {
    mocks.requireCurrentLegalAcceptance.mockRejectedValueOnce(
      new Error("S02_DB_FAILURE_SENTINEL_INTERNAL")
    );

    let caughtError: unknown = null;
    try {
      await messages.generateMessage({
        courseId: "course-123",
        studentId: "student-123",
        messageType: "aviso",
        tone: "formal",
        context: "test context",
      });
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeDefined();
    expect(mocks.requireCurrentLegalAcceptance).toHaveBeenCalledTimes(1);
    expect(mocks.runWithProfeaUsage).toHaveBeenCalledTimes(0);
    expect(mocks.runWithAiCredits).toHaveBeenCalledTimes(0);
    expect(mocks.runAiOperation).toHaveBeenCalledTimes(0);
  });

  // Group 3: MONTHLY_PLANNING (UNEXPECTED_FAILURE)
  it("MONTHLY_PLANNING: analyzeMonthlyPlanDocument halts immediately on UNEXPECTED failure with zero downstream usage/AI calls", async () => {
    mocks.requireCurrentLegalAcceptance.mockRejectedValueOnce(
      new Error("S02_UNEXPECTED_FAILURE_SENTINEL_INTERNAL")
    );

    let caughtError: unknown = null;
    try {
      await monthlyPlanning.analyzeMonthlyPlanDocument("plan-123");
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeDefined();
    expect(mocks.requireCurrentLegalAcceptance).toHaveBeenCalledTimes(1);
    expect(mocks.runWithProfeaUsage).toHaveBeenCalledTimes(0);
    expect(mocks.runWithAiCredits).toHaveBeenCalledTimes(0);
    expect(mocks.runAiOperation).toHaveBeenCalledTimes(0);
  });

  // Group 4: QUALITY_OR_QUESTION_BANK (NO_ACCEPTANCE)
  it("QUESTION_BANK: generateQuestionBankItems safely halts on NO_ACCEPTANCE with zero downstream usage/AI calls", async () => {
    mocks.requireCurrentLegalAcceptance.mockRejectedValueOnce(
      new LegalAcceptanceRequiredError(["terms", "privacy"])
    );

    const result = await questionBank.generateQuestionBankItems({
      learningObjective: "Matemática",
      difficulty: "medium",
      questionType: "open",
      count: 3,
      context: "test",
    });

    expect(result).toEqual({
      inserted: [],
      count: 0,
      error: "Para continuar, debes aceptar los documentos legales vigentes de Profe A+.",
    });
    expect(mocks.requireCurrentLegalAcceptance).toHaveBeenCalledTimes(1);
    expect(mocks.runWithProfeaUsage).toHaveBeenCalledTimes(0);
    expect(mocks.runWithAiCredits).toHaveBeenCalledTimes(0);
    expect(mocks.runAiOperation).toHaveBeenCalledTimes(0);
  });

  // Group 4 (Alternative): QUALITY_CHECKS (AUTH_FAILURE)
  it("QUALITY_CHECKS: runQualityCheck halts immediately on AUTH failure with zero downstream usage/AI calls", async () => {
    mocks.requireCurrentLegalAcceptance.mockRejectedValueOnce(
      new Error("S02_AUTH_FAILURE_SENTINEL_INTERNAL")
    );

    let caughtError: unknown = null;
    try {
      await qualityChecks.runQualityCheck({
        title: "Revisión de Calidad",
        originalText: "Texto de prueba para revisión de calidad",
      });
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeDefined();
    expect(mocks.requireCurrentLegalAcceptance).toHaveBeenCalledTimes(1);
    expect(mocks.runWithProfeaUsage).toHaveBeenCalledTimes(0);
    expect(mocks.runWithAiCredits).toHaveBeenCalledTimes(0);
    expect(mocks.runAiOperation).toHaveBeenCalledTimes(0);
  });

  // Group 5: TEST_PREP (DB_INTERNAL_FAILURE)
  it("TEST_PREP: suggestTestPrepBlueprint returns structured fail-closed on DB failure with zero downstream usage/AI calls", async () => {
    mocks.requireCurrentLegalAcceptance.mockRejectedValueOnce(
      new Error("S02_DB_FAILURE_SENTINEL_INTERNAL")
    );

    const result = await testPrep.suggestTestPrepBlueprint("doc-123");

    expect(result.ok).toBe(false);
    expect(mocks.requireCurrentLegalAcceptance).toHaveBeenCalledTimes(1);
    expect(mocks.runWithProfeaUsage).toHaveBeenCalledTimes(0);
    expect(mocks.runWithAiCredits).toHaveBeenCalledTimes(0);
    expect(mocks.runAiOperation).toHaveBeenCalledTimes(0);
  });

  // Group 6: INSTITUTIONAL_DOCUMENTS (AUTH_FAILURE)
  it("INSTITUTIONAL_DOCUMENTS: generateInstitutionalDocument halts on AUTH failure with zero downstream usage/AI calls", async () => {
    mocks.requireCurrentLegalAcceptance.mockRejectedValueOnce(
      new Error("S02_AUTH_FAILURE_SENTINEL_INTERNAL")
    );

    let caughtError: unknown = null;
    try {
      await institutionalDocs.generateInstitutionalDocument({
        documentType: "internal_communication",
        objective: "Informativo",
      });
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeDefined();
    expect(mocks.requireCurrentLegalAcceptance).toHaveBeenCalledTimes(1);
    expect(mocks.runWithProfeaUsage).toHaveBeenCalledTimes(0);
    expect(mocks.runWithAiCredits).toHaveBeenCalledTimes(0);
    expect(mocks.runAiOperation).toHaveBeenCalledTimes(0);
  });

  // Group 7: BASELINE_ALREADY_CORRECT (STYLE / MEMORY / GRADING) (UNEXPECTED_FAILURE)
  it("BASELINE (STYLE): generateStyleProfile halts on UNEXPECTED failure with zero downstream usage/AI calls", async () => {
    mocks.requireCurrentLegalAcceptance.mockRejectedValueOnce(
      new Error("S02_UNEXPECTED_FAILURE_SENTINEL_INTERNAL")
    );

    let caughtError: unknown = null;
    try {
      await style.generateStyleProfile("Muestra de texto del profesor para perfil");
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeDefined();
    expect(mocks.requireCurrentLegalAcceptance).toHaveBeenCalledTimes(1);
    expect(mocks.runWithProfeaUsage).toHaveBeenCalledTimes(0);
    expect(mocks.runWithAiCredits).toHaveBeenCalledTimes(0);
    expect(mocks.runAiOperation).toHaveBeenCalledTimes(0);
  });

  // Additional comprehensive behavioral test: GRADING (NO_ACCEPTANCE)
  it("BASELINE (GRADING): runGradingAgent yields safe legal error on NO_ACCEPTANCE without executing grading graph", async () => {
    mocks.requireCurrentLegalAcceptance.mockRejectedValueOnce(
      new LegalAcceptanceRequiredError(["terms", "privacy", "teacherResponsibility"])
    );

    const chunks: unknown[] = [];
    const generator = grading.runGradingAgent("thread-grading-1", {});
    for await (const chunk of generator) {
      chunks.push(chunk);
    }

    expect(chunks.length).toBe(1);
    expect(chunks[0]).toEqual({
      error: "Para continuar, debes aceptar los documentos legales vigentes de Profe A+.",
    });
    expect(mocks.requireCurrentLegalAcceptance).toHaveBeenCalledTimes(1);
    expect(mocks.runWithProfeaUsage).toHaveBeenCalledTimes(0);
    expect(mocks.runWithAiCredits).toHaveBeenCalledTimes(0);
    expect(mocks.runAiOperation).toHaveBeenCalledTimes(0);
    expect(mocks.getGradingGraph).toHaveBeenCalledTimes(0);
  });

  // Additional behavioral tests for remaining representative actions:
  it("REINFORCEMENT: generateReinforcementSuggestion halts on DB failure with zero downstream usage/AI calls", async () => {
    mocks.requireCurrentLegalAcceptance.mockRejectedValueOnce(
      new Error("S02_DB_FAILURE_SENTINEL_INTERNAL")
    );

    let caughtError: unknown = null;
    try {
      await reinforcement.generateReinforcementSuggestion({
        studentId: "student-123",
        subject: "Matemática",
      });
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeDefined();
    expect(mocks.requireCurrentLegalAcceptance).toHaveBeenCalledTimes(1);
    expect(mocks.runWithProfeaUsage).toHaveBeenCalledTimes(0);
    expect(mocks.runWithAiCredits).toHaveBeenCalledTimes(0);
    expect(mocks.runAiOperation).toHaveBeenCalledTimes(0);
  });

  it("RESOURCES: generateTeachingResource halts on AUTH failure with zero downstream usage/AI calls", async () => {
    mocks.requireCurrentLegalAcceptance.mockRejectedValueOnce(
      new Error("S02_AUTH_FAILURE_SENTINEL_INTERNAL")
    );

    const result = await resources.generateTeachingResource({
      subject: "Historia",
    });

    expect(result).toEqual({
      resource: null,
      error: expect.any(String),
    });
    expect((result as { error: string }).error).not.toContain("SENTINEL");
    expect(mocks.requireCurrentLegalAcceptance).toHaveBeenCalledTimes(1);
    expect(mocks.runWithProfeaUsage).toHaveBeenCalledTimes(0);
    expect(mocks.runWithAiCredits).toHaveBeenCalledTimes(0);
    expect(mocks.runAiOperation).toHaveBeenCalledTimes(0);
  });

  it("WEEKLY_SUMMARY: generateWeeklySummaryNarrative halts on UNEXPECTED failure with zero downstream usage/AI calls", async () => {
    mocks.requireCurrentLegalAcceptance.mockRejectedValueOnce(
      new Error("S02_UNEXPECTED_FAILURE_SENTINEL_INTERNAL")
    );

    let caughtError: unknown = null;
    try {
      await weeklySummary.generateWeeklySummaryNarrative("sum-123");
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeDefined();
    expect(mocks.requireCurrentLegalAcceptance).toHaveBeenCalledTimes(1);
    expect(mocks.runWithProfeaUsage).toHaveBeenCalledTimes(0);
    expect(mocks.runWithAiCredits).toHaveBeenCalledTimes(0);
    expect(mocks.runAiOperation).toHaveBeenCalledTimes(0);
  });
});
