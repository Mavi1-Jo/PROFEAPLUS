import { describe, it, expect } from "vitest";
import {
  resolveCanonicalAiOperation,
  isOperationSensitive,
} from "@/lib/ai-orchestrator-economics/benchmark/operation-mapping";

describe("AIORCH-ECO: Canonical Operation Mapping Tests (B04, B03)", () => {
  it("A. maps monthly_planning.analyze_document to monthly_planning_analyze", () => {
    const op = resolveCanonicalAiOperation("monthly_planning.analyze_document:ahorro:generator");
    expect(op).toBe("monthly_planning_analyze");
  });

  it("B. maps all canonical AI operations exhaustively", () => {
    expect(resolveCanonicalAiOperation("reinforcement.generate:ahorro:generator")).toBe("reinforcement_generate");
    expect(resolveCanonicalAiOperation("question_bank.generate:standard:generator")).toBe("question_bank_generate");
    expect(resolveCanonicalAiOperation("monthly_planning.generate_materials:completo:generator")).toBe("monthly_planning_generate_materials");
    expect(resolveCanonicalAiOperation("monthly_planning.adjust_material:standard:generator")).toBe("monthly_planning_adjust_material");
    expect(resolveCanonicalAiOperation("report.generate:standard:generator")).toBe("report_generate");
    expect(resolveCanonicalAiOperation("message.generate:standard:generator")).toBe("message_generate");
    expect(resolveCanonicalAiOperation("weekly_summary.generate:standard:generator")).toBe("weekly_summary_generate");
    expect(resolveCanonicalAiOperation("test_prep.suggest_blueprint:standard:generator")).toBe("test_prep_suggest_blueprint");
    expect(resolveCanonicalAiOperation("test_prep.generate_document:standard:generator")).toBe("test_prep_generate_document");
    expect(resolveCanonicalAiOperation("test_prep.adjust_document:standard:generator")).toBe("test_prep_adjust_document");
    expect(resolveCanonicalAiOperation("test_prep.regenerate_section:standard:generator")).toBe("test_prep_regenerate_section");
    expect(resolveCanonicalAiOperation("test_prep.rebuild_answers:standard:generator")).toBe("test_prep_rebuild_answers");
    expect(resolveCanonicalAiOperation("institutional_document.generate:standard:generator")).toBe("institutional_document_generate");
    expect(resolveCanonicalAiOperation("memory.generate:standard:generator")).toBe("memory_generate");
    expect(resolveCanonicalAiOperation("quality_check:standard:generator")).toBe("quality_check");
    expect(resolveCanonicalAiOperation("grading.feedback:standard:generator")).toBe("grading_feedback");
    expect(resolveCanonicalAiOperation("resource.generate:standard:generator")).toBe("resource_generate");
    expect(resolveCanonicalAiOperation("style.generate:standard:generator")).toBe("style_generate");
    expect(resolveCanonicalAiOperation("admin.ai_diagnostic:standard:generator")).toBe("admin_diagnostic");
  });

  it("C. fails closed on unknown operation without string replacement fallback", () => {
    expect(() => resolveCanonicalAiOperation("unknown_custom_op.generate:standard:generator")).toThrowError(
      /UNKNOWN_ROUTING_OPERATION/
    );
    expect(() => resolveCanonicalAiOperation("")).toThrowError(/INVALID_ROUTING_KEY/);
  });

  it("D. correctly classifies sensitive operations requiring safe context and teacher review", () => {
    expect(isOperationSensitive("monthly_planning_analyze")).toBe(true);
    expect(isOperationSensitive("reinforcement_generate")).toBe(true);
    expect(isOperationSensitive("grading_feedback")).toBe(true);
    expect(isOperationSensitive("quality_check")).toBe(false);
    expect(isOperationSensitive("style_generate")).toBe(false);
  });
});
