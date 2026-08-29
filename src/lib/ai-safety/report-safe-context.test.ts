import { describe, it, expect } from "vitest";
import { buildReportAiSafeContext } from "./report-safe-context";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`TEST FAILED: ${message} | Expected: ${expected}, Actual: ${actual}`);
  }
}

async function runTests() {
  console.log("Running report-safe-context tests...");

  // Test 1: No filtra nombre real del estudiante en la salida cruda
  const student = { id: "std_123", name: "Juan Pérez", notes: "Es muy buen alumno" };
  const course = { id: "crs_456", name: "4B", level: "Básico" };
  const contextText = "Participa mucho en clases.";

  const result1 = buildReportAiSafeContext(student, course, contextText, "Informe general");
  if (result1.safePromptContext.includes("Juan Pérez")) {
    throw new Error("TEST FAILED: Juan Pérez filtrado a la salida cruda");
  }
  assertEqual(result1.safePromptContext.includes("std_123"), false, "No debe incluir studentId");
  assertEqual(result1.safePromptContext.includes("Participa mucho en clases"), true, "Conserva contexto");
  assertEqual(result1.safePromptContext.includes("muy buen alumno"), true, "Conserva notas sanitizadas");

  // Test 2: Bloquea diagnóstico en context
  try {
    buildReportAiSafeContext(student, course, "El alumno tiene diagnóstico de TEA", "Informe general");
    throw new Error("TEST FAILED: Should have blocked TEA");
  } catch (e: unknown) {
    const error = e as Error;
    assertEqual(error.message.includes("Información sensible detectada"), true, "Debe lanzar error de información sensible");
  }

  // Test 3: Si notes tiene diagnóstico, lo dropea pero no bloquea si context está ok
  const studentWithRedNotes = { id: "std_123", name: "Maria", notes: "Tiene TEA y toma medicación" };
  const result3 = buildReportAiSafeContext(studentWithRedNotes, course, "Necesita más apoyo en mate.", "Informe de progreso");
  assertEqual(result3.safePromptContext.includes("TEA"), false, "No debe incluir notas sensibles");
  assertEqual(result3.safePromptContext.includes("mate"), true, "Debe incluir contexto limpio");
  assertEqual(result3.safeStudentContext.includes("TEA"), false, "safeStudentContext también debe estar limpio");

  console.log("All report-safe-context tests passed! ✅");
}

describe("report-safe-context", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
