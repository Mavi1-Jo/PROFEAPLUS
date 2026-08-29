import { describe, it, expect } from "vitest";
import { buildMessageAiSafeContext } from "./message-safe-context";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`TEST FAILED: ${message} | Expected: ${expected}, Actual: ${actual}`);
  }
}

async function runTests() {
  console.log("Running message-safe-context tests...");

  // Test 1: No filtra nombre real del estudiante en la salida, lo ofusca.
  const student = { id: "std_123", name: "Juan Pérez" };
  const course = { id: "crs_456", name: "4B", level: "Básico" };
  const contextText = "No trajo materiales de lenguaje.";

  const result1 = buildMessageAiSafeContext(student, course, contextText, "aviso", "neutral", "");
  if (result1.safePromptContext.includes("Juan Pérez")) {
    throw new Error("TEST FAILED: Juan Pérez filtrado a la salida cruda");
  }
  assertEqual(result1.safePromptContext.includes("std_123"), false, "No debe incluir studentId");

  // Test 2: Bloquea diagnóstico
  try {
    buildMessageAiSafeContext(student, course, "El alumno tiene diagnóstico de TDAH", "aviso", "neutral", "");
    throw new Error("TEST FAILED: Should have blocked TDAH");
  } catch (e: unknown) {
    const error = e as Error;
    assertEqual(error.message.includes("Información sensible detectada"), true, "Debe lanzar error de información sensible");
  }

  // Test 3: Permite observación pedagógica
  const result3 = buildMessageAiSafeContext(null, course, "Le cuesta concentrarse en la lectura", "aviso", "neutral", "");
  assertEqual(result3.safePromptContext.includes("concentrarse en la lectura"), true, "Debe conservar observación pedagógica");
  assertEqual(result3.safePromptContext.includes("Estudiante:"), false, "Sin estudiante no debe haber bloque estudiante");

  console.log("All message-safe-context tests passed! ✅");
}

describe("message-safe-context", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
