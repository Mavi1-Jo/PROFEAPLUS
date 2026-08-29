import { describe, it, expect } from "vitest";
import {
  buildAiSafePayload,
  serializeAiSafePayloadForPrompt,
  assertAiSafePayloadHasNoTeacherOnlyFields
} from "./ai-safe-payload";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`TEST FAILED: ${message} | Expected: ${expected}, Actual: ${actual}`);
  }
}

function runTests() {
  console.log("Running ai-safe-payload tests...");

  // 1. buildAiSafePayload no incluye studentId ni teacherDisplayName.
  // 3. buildAiSafePayload conserva safeAlias.
  // 4. buildAiSafePayload conserva contexto pedagógico permitido.
  const payload = buildAiSafePayload({
    studentAlias: {
      studentId: "student-demo-1",
      safeAlias: "Estudiante 4B-001",
      teacherDisplayName: "Estudiante Demo Uno",
      courseLabel: "4B"
    },
    subject: "Lenguaje",
    observedLearningNeed: "dificultad para inferencias simples",
    safetyLevel: "yellow"
  });

  const studentRef = payload.student as Record<string, unknown> | undefined;
  assertEqual(studentRef?.safeAlias, "Estudiante 4B-001", "Conserva safeAlias");
  assertEqual((payload as Record<string, unknown>).studentId, undefined, "No incluye studentId a nivel raiz");
  assertEqual(studentRef?.studentId, undefined, "No incluye studentId en student");
  assertEqual(studentRef?.teacherDisplayName, undefined, "No incluye teacherDisplayName en student");
  assertEqual(payload.pedagogicalContext.subject, "Lenguaje", "Conserva subject");
  assertEqual(payload.pedagogicalContext.observedLearningNeed, "dificultad para inferencias simples", "Conserva need");

  // 5. teacherReviewRequired siempre es true.
  assertEqual(payload.teacherReviewRequired, true, "teacherReviewRequired es true");

  // 6. safetyLevel no permite red.
  let errorThrown = false;
  try {
    buildAiSafePayload({ safetyLevel: "red" });
  } catch (e) {
    errorThrown = true;
  }
  assertEqual(errorThrown, true, "safetyLevel red lanza error");

  // 7. extraSafetyInstructions se agregan sin duplicados.
  const payloadExtra = buildAiSafePayload({
    extraSafetyInstructions: ["Regla extra 1", "Regla extra 1", "  Regla extra 1  "]
  });
  const defaultLen = 6;
  assertEqual(payloadExtra.safetyInstructions.length, defaultLen + 1, "Agrega extra instruction sin duplicar");

  // 8. serializeAiSafePayloadForPrompt no filtra nombre real 
  // (porque el payload es seguro por definicion, y serialize no aplica sanitizacion extra destructiva)
  const prompt = serializeAiSafePayloadForPrompt(payload);
  if (prompt.includes("Estudiante Demo Uno")) {
    throw new Error("El prompt incluye nombre real!");
  }
  if (!prompt.includes("Estudiante 4B-001")) {
    throw new Error("El prompt no incluye el alias!");
  }

  // 9. assertAiSafePayloadHasNoTeacherOnlyFields lanza error con campos prohibidos.
  let assertErrorThrown = false;
  try {
    assertAiSafePayloadHasNoTeacherOnlyFields({
      data: {
        rut: "11.111.111-1"
      }
    });
  } catch (e) {
    assertErrorThrown = true;
  }
  assertEqual(assertErrorThrown, true, "assertAiSafePayloadHasNoTeacherOnlyFields lanza error si detecta 'rut'");

  // 10. payload grupal sin estudiante funciona.
  const payloadGroup = buildAiSafePayload({
    courseLabel: "Curso Demo"
  });
  assertEqual(payloadGroup.group?.courseLabel, "Curso Demo", "Guarda contexto de grupo");
  assertEqual(payloadGroup.student, undefined, "No existe estudiante");

  console.log("All tests passed! ✅");
}

describe("ai-safe-payload", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
