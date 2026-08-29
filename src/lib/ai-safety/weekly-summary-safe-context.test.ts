import { describe, it, expect } from "vitest";
import { buildWeeklySummaryAiSafeContext } from "./weekly-summary-safe-context";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`TEST FAILED: ${message} | Expected: ${expected}, Actual: ${actual}`);
  }
}

async function runTests() {
  console.log("Running weekly-summary-safe-context tests...");

  const baseInput = {
    weekStart: "2023-10-01",
    weekEnd: "2023-10-07",
    styleTone: "neutral",
    modeInstructions: "",
    counts: { evaluationsTotal: 5 },
    logros: ["Todos entregaron la tarea"],
    riesgos: ["Faltan notas por subir"],
    topAlerts: [{ title: "Falta de atención general", severity: "warning" }],
    topTasks: [{ title: "Corregir pruebas", priority: "high" }],
  };

  // Test 1: Permite información segura
  const result1 = buildWeeklySummaryAiSafeContext(baseInput);
  assertEqual(result1.safePromptContext.includes("Falta de atención general"), true, "Debe incluir alerta segura");
  assertEqual(result1.safePromptContext.includes("Todos entregaron la tarea"), true, "Debe incluir logro seguro");

  // Test 2: Bloquea datos rojos en títulos
  const inputWithRed = {
    ...baseInput,
    topAlerts: [{ title: "Juan Pérez tiene autismo y pelea mucho", severity: "critical" }]
  };
  const result2 = buildWeeklySummaryAiSafeContext(inputWithRed);
  assertEqual(result2.safePromptContext.includes("Juan"), false, "No debe incluir nombres propios de nivel rojo");
  assertEqual(result2.safePromptContext.includes("autismo"), false, "No debe incluir diagnósticos");
  // Como era roja, toda la alerta fue dropeada
  assertEqual(result2.safePromptContext.includes("Sin alertas abiertas destacadas"), true, "Debe indicar que no hay alertas destacadas porque la única fue dropeada");

  // Test 3: Minimiza datos amarillos
  const inputWithYellow = {
    ...baseInput,
    topAlerts: [{ title: "El estudiante Felipe Lopez no rindió la prueba", severity: "warning" }]
  };
  const result3 = buildWeeklySummaryAiSafeContext(inputWithYellow);
  assertEqual(result3.safePromptContext.includes("Felipe"), false, "Debe anonimizar el estudiante individual en lo posible");

  // Test 4: Incluye la directiva teacherReviewRequired
  assertEqual(result1.safePromptContext.includes("teacherReviewRequired: true"), true, "Debe incluir mandato de teacher review");
  assertEqual(result1.safePromptContext.includes("No mencionar nombres reales"), true, "Debe incluir instrucciones de privacidad");

  console.log("All weekly-summary-safe-context tests passed! ✅");
}

describe("weekly-summary-safe-context", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
