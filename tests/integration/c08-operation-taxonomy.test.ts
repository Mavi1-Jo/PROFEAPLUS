import { describe, it, expect } from "vitest";
import { getTaskDefinition, TASK_MAPPING } from "@/lib/profea-usage";

interface CanonicalAiEntrypoint {
  entrypointId: number;
  productSurface: string;
  entrypointName: string;
  sourceFile: string;
  orchestratorKey: string;
  commercialOperationType: string;
  expectedTaskClass: string;
  expectedTier: "basic" | "standard" | "advanced";
  expectedWeight: number;
  isHeavy: boolean;
}

export const CANONICAL_PRODUCT_AI_ENTRYPOINTS: CanonicalAiEntrypoint[] = [
  {
    entrypointId: 1,
    productSurface: "Grading",
    entrypointName: "runGradingAgent",
    sourceFile: "src/app/actions/grading.ts",
    orchestratorKey: "evaluations.generate",
    commercialOperationType: "grading",
    expectedTaskClass: "evaluation",
    expectedTier: "advanced",
    expectedWeight: 4,
    isHeavy: false,
  },
  {
    entrypointId: 2,
    productSurface: "Reports",
    entrypointName: "runReportAgent",
    sourceFile: "src/app/actions/report.ts",
    orchestratorKey: "reports.generate",
    commercialOperationType: "reports",
    expectedTaskClass: "report",
    expectedTier: "advanced",
    expectedWeight: 3,
    isHeavy: false,
  },
  {
    entrypointId: 3,
    productSurface: "Memory",
    entrypointName: "generateStudentMemory",
    sourceFile: "src/app/actions/memory.ts",
    orchestratorKey: "memory.generate",
    commercialOperationType: "student memory",
    expectedTaskClass: "generic",
    expectedTier: "standard",
    expectedWeight: 1,
    isHeavy: false,
  },
  {
    entrypointId: 4,
    productSurface: "Messages",
    entrypointName: "generateMessage",
    sourceFile: "src/app/actions/messages.ts",
    orchestratorKey: "messages.generate",
    commercialOperationType: "message generation",
    expectedTaskClass: "generic",
    expectedTier: "standard",
    expectedWeight: 1,
    isHeavy: false,
  },
  {
    entrypointId: 5,
    productSurface: "Messages",
    entrypointName: "generateMessageFromTask",
    sourceFile: "src/app/actions/messages.ts",
    orchestratorKey: "messages.generate",
    commercialOperationType: "task message",
    expectedTaskClass: "generic",
    expectedTier: "standard",
    expectedWeight: 1,
    isHeavy: false,
  },
  {
    entrypointId: 6,
    productSurface: "Messages",
    entrypointName: "generateMessageFromAlert",
    sourceFile: "src/app/actions/messages.ts",
    orchestratorKey: "messages.generate",
    commercialOperationType: "alert message",
    expectedTaskClass: "generic",
    expectedTier: "standard",
    expectedWeight: 1,
    isHeavy: false,
  },
  {
    entrypointId: 7,
    productSurface: "Monthly Planning",
    entrypointName: "analyzeMonthlyPlanDocument",
    sourceFile: "src/app/actions/monthly-planning.ts",
    orchestratorKey: "monthly_planning.analyze_document",
    commercialOperationType: "monthly planning",
    expectedTaskClass: "heavy_planning_monthly",
    expectedTier: "advanced",
    expectedWeight: 6,
    isHeavy: true,
  },
  {
    entrypointId: 8,
    productSurface: "Monthly Planning",
    entrypointName: "generateMonthlyPlanWeekMaterials",
    sourceFile: "src/app/actions/monthly-planning.ts",
    orchestratorKey: "monthly_planning.generate_materials",
    commercialOperationType: "weekly planning",
    expectedTaskClass: "heavy_planning_weekly",
    expectedTier: "advanced",
    expectedWeight: 3,
    isHeavy: true,
  },
  {
    entrypointId: 9,
    productSurface: "Monthly Planning",
    entrypointName: "adjustMonthlyPlanMaterial",
    sourceFile: "src/app/actions/monthly-planning.ts",
    orchestratorKey: "monthly_planning.adjust_material",
    commercialOperationType: "weekly planning",
    expectedTaskClass: "heavy_planning_weekly",
    expectedTier: "advanced",
    expectedWeight: 3,
    isHeavy: true,
  },
  {
    entrypointId: 10,
    productSurface: "Quality Checks",
    entrypointName: "runQualityCheck",
    sourceFile: "src/app/actions/quality-checks.ts",
    orchestratorKey: "quality_checks.run",
    commercialOperationType: "quality check",
    expectedTaskClass: "rubric",
    expectedTier: "standard",
    expectedWeight: 2,
    isHeavy: false,
  },
  {
    entrypointId: 11,
    productSurface: "Question Bank",
    entrypointName: "generateQuestionBankItems",
    sourceFile: "src/app/actions/question-bank.ts",
    orchestratorKey: "question_bank.generate",
    commercialOperationType: "question bank",
    expectedTaskClass: "simple_questions",
    expectedTier: "standard",
    expectedWeight: 1,
    isHeavy: false,
  },
  {
    entrypointId: 12,
    productSurface: "Reinforcement",
    entrypointName: "generateReinforcementSuggestion",
    sourceFile: "src/app/actions/reinforcement.ts",
    orchestratorKey: "reinforcement.generate",
    commercialOperationType: "reinforcement suggestion",
    expectedTaskClass: "generic",
    expectedTier: "standard",
    expectedWeight: 1,
    isHeavy: false,
  },
  {
    entrypointId: 13,
    productSurface: "Resources",
    entrypointName: "generateTeachingResource",
    sourceFile: "src/app/actions/resources.ts",
    orchestratorKey: "resources.generate",
    commercialOperationType: "teaching resource",
    expectedTaskClass: "generic",
    expectedTier: "standard",
    expectedWeight: 1,
    isHeavy: false,
  },
  {
    entrypointId: 14,
    productSurface: "Style",
    entrypointName: "generateStyleProfile",
    sourceFile: "src/app/actions/style.ts",
    orchestratorKey: "style.generate",
    commercialOperationType: "style profile",
    expectedTaskClass: "generic",
    expectedTier: "standard",
    expectedWeight: 1,
    isHeavy: false,
  },
  {
    entrypointId: 15,
    productSurface: "Test Prep",
    entrypointName: "suggestTestPrepBlueprint",
    sourceFile: "src/app/actions/test-prep.ts",
    orchestratorKey: "test_prep.suggest_blueprint",
    commercialOperationType: "test prep blueprint",
    expectedTaskClass: "test_prep",
    expectedTier: "advanced",
    expectedWeight: 4,
    isHeavy: false,
  },
  {
    entrypointId: 16,
    productSurface: "Test Prep",
    entrypointName: "generateTestPrepQuestions",
    sourceFile: "src/app/actions/test-prep.ts",
    orchestratorKey: "test_prep.generate_document",
    commercialOperationType: "test prep questions",
    expectedTaskClass: "test_prep",
    expectedTier: "advanced",
    expectedWeight: 4,
    isHeavy: false,
  },
  {
    entrypointId: 17,
    productSurface: "Weekly Summary",
    entrypointName: "generateWeeklySummaryNarrative",
    sourceFile: "src/app/actions/weekly-summary.ts",
    orchestratorKey: "weekly_summary.generate",
    commercialOperationType: "weekly summary",
    expectedTaskClass: "generic",
    expectedTier: "standard",
    expectedWeight: 1,
    isHeavy: false,
  },
  {
    entrypointId: 18,
    productSurface: "Institutional Documents",
    entrypointName: "generateInstitutionalDocumentAction",
    sourceFile: "src/app/actions/institutional-documents.ts",
    orchestratorKey: "institutional_documents.generate",
    commercialOperationType: "institutional document",
    expectedTaskClass: "generic",
    expectedTier: "standard",
    expectedWeight: 1,
    isHeavy: false,
  },
];

describe("C08 — Canonical AI Operation & Task Taxonomy Suite", () => {
  // ── 1. CANONICAL PRODUCT AI DENOMINATOR ─────────────────────────────────────
  it("1. exactly 18 canonical Product AI entrypoints are defined and represented without helper double-counting", () => {
    expect(CANONICAL_PRODUCT_AI_ENTRYPOINTS.length).toBe(18);
  });

  // ── 2. MATRIX TEST: ALL 18 CANONICAL ENTRYPOINTS EXPLICITLY MAPPED ──────────
  describe("2. Matrix Verification: Each of the 18 entrypoints resolves explicitly", () => {
    for (const ep of CANONICAL_PRODUCT_AI_ENTRYPOINTS) {
      it(`Entrypoint #${ep.entrypointId} [${ep.productSurface}: ${ep.entrypointName}] -> "${ep.commercialOperationType}"`, () => {
        const def = getTaskDefinition(ep.commercialOperationType);

        expect(def.isExplicit).toBe(true);
        expect(def.taskClass).toBe(ep.expectedTaskClass);
        expect(def.defaultTier).toBe(ep.expectedTier);
        expect(def.weight).toBe(ep.expectedWeight);
        expect(def.isHeavy).toBe(ep.isHeavy);
      });
    }
  });

  // ── 3. UNIQUE COMMERCIAL OPERATION TYPES NO ACCIDENTAL FALLBACK ─────────────
  it("3. every unique live commercial operationType is explicitly registered in TASK_MAPPING", () => {
    const uniqueCommercialTypes = Array.from(
      new Set(CANONICAL_PRODUCT_AI_ENTRYPOINTS.map((ep) => ep.commercialOperationType))
    );

    const fallbacks: string[] = [];

    for (const opType of uniqueCommercialTypes) {
      const isDirectlyRegistered = Object.prototype.hasOwnProperty.call(TASK_MAPPING, opType);
      const def = getTaskDefinition(opType);
      if (!isDirectlyRegistered || !def.isExplicit) {
        fallbacks.push(opType);
      }
    }

    expect(fallbacks).toEqual([]);
    expect(uniqueCommercialTypes.length).toBe(17);
  });

  // ── 4. MATERIAL MISACCOUNTING NEGATIVE TESTS ────────────────────────────────
  describe("4. Material Misaccounting Negative Tests", () => {
    it("grading resolves to evaluation (tier advanced, weight 4) and NOT generic fallback", () => {
      const def = getTaskDefinition("grading");
      expect(def.isExplicit).toBe(true);
      expect(def.taskClass).toBe("evaluation");
      expect(def.defaultTier).toBe("advanced");
      expect(def.weight).toBe(4);
      expect(def.taskClass).not.toBe("generic");
    });

    it("test prep blueprint resolves to test_prep (tier advanced, weight 4) and NOT generic fallback", () => {
      const def = getTaskDefinition("test prep blueprint");
      expect(def.isExplicit).toBe(true);
      expect(def.taskClass).toBe("test_prep");
      expect(def.defaultTier).toBe("advanced");
      expect(def.weight).toBe(4);
      expect(def.taskClass).not.toBe("generic");
    });

    it("test prep questions resolves to test_prep (tier advanced, weight 4) and NOT generic fallback", () => {
      const def = getTaskDefinition("test prep questions");
      expect(def.isExplicit).toBe(true);
      expect(def.taskClass).toBe("test_prep");
      expect(def.defaultTier).toBe("advanced");
      expect(def.weight).toBe(4);
      expect(def.taskClass).not.toBe("generic");
    });

    it("quality check resolves to rubric (tier standard, weight 2) and NOT generic fallback", () => {
      const def = getTaskDefinition("quality check");
      expect(def.isExplicit).toBe(true);
      expect(def.taskClass).toBe("rubric");
      expect(def.defaultTier).toBe("standard");
      expect(def.weight).toBe(2);
      expect(def.taskClass).not.toBe("generic");
    });

    it("question bank resolves to simple_questions (tier standard, weight 1) and NOT generic fallback", () => {
      const def = getTaskDefinition("question bank");
      expect(def.isExplicit).toBe(true);
      expect(def.taskClass).toBe("simple_questions");
      expect(def.defaultTier).toBe("standard");
      expect(def.weight).toBe(1);
    });

    it("institutional document resolves explicitly to generic (tier standard, weight 1)", () => {
      const def = getTaskDefinition("institutional document");
      expect(def.isExplicit).toBe(true);
      expect(def.taskClass).toBe("generic");
      expect(def.defaultTier).toBe("standard");
      expect(def.weight).toBe(1);
      expect(def.isHeavy).toBe(false);
    });
  });

  // ── 5. PRESERVE HISTORICAL CANONICAL DEFINITIONS ────────────────────────────
  describe("5. Historical & Core Operation Preservation", () => {
    it("monthly planning maps to heavy_planning_monthly (weight 6, advanced, heavy: true)", () => {
      const def = getTaskDefinition("monthly planning");
      expect(def.isExplicit).toBe(true);
      expect(def.taskClass).toBe("heavy_planning_monthly");
      expect(def.defaultTier).toBe("advanced");
      expect(def.weight).toBe(6);
      expect(def.isHeavy).toBe(true);
    });

    it("weekly planning maps to heavy_planning_weekly (weight 3, advanced, heavy: true)", () => {
      const def = getTaskDefinition("weekly planning");
      expect(def.isExplicit).toBe(true);
      expect(def.taskClass).toBe("heavy_planning_weekly");
      expect(def.defaultTier).toBe("advanced");
      expect(def.weight).toBe(3);
      expect(def.isHeavy).toBe(true);
    });

    it("reports maps to report (weight 3, advanced, heavy: false)", () => {
      const def = getTaskDefinition("reports");
      expect(def.isExplicit).toBe(true);
      expect(def.taskClass).toBe("report");
      expect(def.defaultTier).toBe("advanced");
      expect(def.weight).toBe(3);
      expect(def.isHeavy).toBe(false);
    });
  });

  // ── 6. REVERSE SUBSTRING REMOVED & UNKNOWN NEGATIVE TESTS ───────────────────
  describe("6. Reverse Substring Match Removal & Defensive Fallback Proofs", () => {
    it("empty string does not map to any key and falls back safely (isExplicit=false)", () => {
      const def = getTaskDefinition("");
      expect(def.isExplicit).toBe(false);
      expect(def.taskClass).toBe("generic");
      expect(def.defaultTier).toBe("standard");
      expect(def.weight).toBe(1);
    });

    it("partial 'planning' does not map to monthly or weekly planning (isExplicit=false)", () => {
      const def = getTaskDefinition("planning");
      expect(def.isExplicit).toBe(false);
      expect(def.taskClass).toBe("generic");
      expect(def.taskClass).not.toBe("heavy_planning_monthly");
      expect(def.taskClass).not.toBe("heavy_planning_weekly");
    });

    it("partial 'report' does not map to reports (isExplicit=false)", () => {
      const def = getTaskDefinition("report");
      expect(def.isExplicit).toBe(false);
      expect(def.taskClass).toBe("generic");
      expect(def.taskClass).not.toBe("report");
    });

    it("synthetic unknown operation uses defensive fallback with isExplicit=false", () => {
      const def = getTaskDefinition("__c08_unknown_test_operation__");
      expect(def.isExplicit).toBe(false);
      expect(def.taskClass).toBe("generic");
      expect(def.defaultTier).toBe("standard");
      expect(def.weight).toBe(1);
    });

    it("one-directional long-form string containing 'reports' matches reports", () => {
      const def = getTaskDefinition("generate reports for grade 8");
      expect(def.isExplicit).toBe(true);
      expect(def.taskClass).toBe("report");
      expect(def.defaultTier).toBe("advanced");
      expect(def.weight).toBe(3);
    });
  });

  // ── 7. SEPARATE NON-AI EXPORT ACCOUNTING ────────────────────────────────────
  it("7. non-AI export operation is recognized in C07 domain and not conflated with AI keys", () => {
    const nonAiExport = "export_document";
    expect(Object.prototype.hasOwnProperty.call(TASK_MAPPING, nonAiExport)).toBe(false);
  });
});
