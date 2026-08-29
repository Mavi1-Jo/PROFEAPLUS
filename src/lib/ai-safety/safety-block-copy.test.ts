import { describe, it, expect } from "vitest";
import { getSafetyBlockCopy, SafetyBlockReason } from "./safety-block-copy";

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`TEST FAILED: ${message}`);
  }
}

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`TEST FAILED: ${message} | Expected: ${expected}, Actual: ${actual}`);
  }
}

async function main() {
  console.log("Running safety-block-copy.test.ts...");

  // 1. Cada reason devuelve title/description/suggestion/example no vacíos.
  const reasons: SafetyBlockReason[] = [
    "personal_data",
    "health_or_diagnosis",
    "family_or_judicial",
    "automatic_decision",
    "ranking_or_prediction",
    "sensitive_document",
    "unknown"
  ];

  for (const reason of reasons) {
    const copy = getSafetyBlockCopy(reason);
    assert(!!copy.title, `Title missing for ${reason}`);
    assert(!!copy.description, `Description missing for ${reason}`);
    assert(!!copy.suggestion, `Suggestion missing for ${reason}`);
    assert(!!copy.example, `Example missing for ${reason}`);

    // 2. Ningún copy dice "riesgo cero" o "riesgo nulo".
    const allText = `${copy.title} ${copy.description} ${copy.suggestion} ${copy.example}`.toLowerCase();
    assertEqual(allText.includes("riesgo cero"), false, `Should not claim zero risk in ${reason}`);
    assertEqual(allText.includes("riesgo nulo"), false, `Should not claim zero risk in ${reason}`);

    // 3. Ningún copy permite enviar datos sensibles (revisamos afirmaciones erróneas).
    assertEqual(allText.includes("enviaremos tu rut"), false, `Should not allow sending RUT in ${reason}`);
  }

  // 4. health_or_diagnosis recomienda apoyos observables, no diagnósticos.
  const healthCopy = getSafetyBlockCopy("health_or_diagnosis");
  assert(healthCopy.suggestion.includes("observables"), "Should suggest observable supports");
  assertEqual(healthCopy.suggestion.includes("diagnósticos"), false, "Should not suggest using diagnosis");

  // 5. automatic_decision conserva decisión docente.
  const decisionCopy = getSafetyBlockCopy("automatic_decision");
  assert(decisionCopy.description.includes("no debe decidir"), "Should state AI must not decide");

  // 6. unknown devuelve fallback seguro.
  const unknownCopy = getSafetyBlockCopy();
  assert(unknownCopy.title.includes("Contenido sensible detectado"), "Should fallback securely");

  console.log("All safety-block-copy tests passed!");
}

main().catch(console.error);

describe("safety-block-copy", () => {
  it("runs all test assertions", async () => {
    await main();
  });
});
