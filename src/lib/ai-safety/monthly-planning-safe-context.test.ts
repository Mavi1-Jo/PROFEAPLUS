import { describe, it, expect } from "vitest";
import { buildMonthlyPlanningAiSafeContext } from "./monthly-planning-safe-context";

import assert from "assert";

function testAnalyzeDocumentBlockedByPII() {
  const result = buildMonthlyPlanningAiSafeContext({
    action: "analyze_document",
    plan: {
      subject: "Matemática",
      level: "5 Básico",
      monthYear: "2026-07",
      generalObjective: "Objetivo general: Juan Pérez tiene TDAH", // Red flag
      inclusiveFocus: false,
    },
  });
  assert(result.blocked === true, "Debería bloquear por PII (diagnóstico + nombre)");
}

function testAnalyzeDocumentSafe() {
  const result = buildMonthlyPlanningAiSafeContext({
    action: "analyze_document",
    plan: {
      subject: "Matemática",
      level: "5 Básico",
      monthYear: "2026-07",
      weeksCount: 4,
      generalObjective: "Aprender fracciones",
      inclusiveFocus: true,
      hoursPerWeek: 4,
    },
    docText: "Fracciones propias e impropias.",
    docIsShort: true,
  });

  assert(result.blocked === false, "No debería bloquear");
  assert(result.safePromptContext.includes("Matemática"), "Debe incluir la asignatura");
  assert(result.safePromptContext.includes("Fracciones propias"), "Debe incluir el documento");
  assert(result.safePromptContext.includes("teacherReviewRequired: true"), "Debe incluir reglas de seguridad");
  assert(result.safePromptContext.includes("No mencionar nombres reales"), "Debe incluir reglas de seguridad");
}

function testGenerateMaterialsBlocked() {
  const result = buildMonthlyPlanningAiSafeContext({
    action: "generate_materials",
    plan: {
      subject: "Matemática",
      level: "5 Básico",
      monthYear: "2026-07",
      generalObjective: "Fracciones",
      inclusiveFocus: false,
    },
    week: {
      weekNumber: 1,
      weekLabel: "Intro",
      proposedObjectives: "Introducir fracciones",
      proposedContent: "Fracciones para Juan Pérez que tiene TDAH", // Red flag
      proposedActivities: "Juegos",
    },
  });

  assert(result.blocked === true, "Debería bloquear por diagnóstico en los contenidos propuestos");
}

function testGenerateMaterialsSafe() {
  const result = buildMonthlyPlanningAiSafeContext({
    action: "generate_materials",
    plan: {
      subject: "Lenguaje",
      level: "2 Básico",
      monthYear: "2026-07",
      generalObjective: "Lectura",
      inclusiveFocus: false,
    },
    week: {
      weekNumber: 1,
      weekLabel: "Sílabas",
      proposedObjectives: "Aprender sílabas complejas",
      proposedContent: "Bla bla bla",
      proposedActivities: "Juegos",
    },
  });

  assert(result.blocked === false);
  assert(result.safePromptContext.includes("Lenguaje"));
  assert(result.safePromptContext.includes("Sílabas"));
  assert(result.safePromptContext.includes("Aprender sílabas"));
}

function testAdjustMaterialBlocked() {
  const result = buildMonthlyPlanningAiSafeContext({
    action: "adjust_material",
    plan: {
      subject: "Ciencias",
      level: "8 Básico",
      monthYear: "2026-07",
      generalObjective: "Química",
      inclusiveFocus: false,
    },
    material: {
      instruction: "Hazlo más fácil para el alumno Juan Pérez que tiene TDAH", // Red flag
    },
  });

  assert(result.blocked === true, "Debería bloquear por PII en la instrucción");
}

function runTests() {
  testAnalyzeDocumentBlockedByPII();
  testAnalyzeDocumentSafe();
  testGenerateMaterialsBlocked();
  testGenerateMaterialsSafe();
  testAdjustMaterialBlocked();
  console.log("All monthly-planning-safe-context tests passed! ✅");
}

describe("monthly-planning-safe-context", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
