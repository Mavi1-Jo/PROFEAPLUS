import assert from 'node:assert';
import { buildEvaluationAiSafeContext } from './evaluation-safe-context';

console.log("Running evaluation-safe-context tests...");

try {
  // Test 1: Blocks sensitive information
  const blockedContext = buildEvaluationAiSafeContext({
    purpose: "grade_response",
    studentResponse: "El alumno tiene TDAH y problemas conductuales. Su respuesta es 4."
  });
  
  assert.strictEqual(blockedContext.blocked, true, "Should block sensitive information");

  // Test 2: Allows clean information and applies context
  const cleanContext = buildEvaluationAiSafeContext({
    purpose: "grade_response",
    studentResponse: "La fotosíntesis es el proceso mediante el cual las plantas hacen su alimento."
  });

  assert.strictEqual(cleanContext.blocked, false, "Should not block clean information");
  assert.ok(cleanContext.safePromptContext.includes("MANTENER ESTRICTAMENTE EL ENFOQUE PEDAGÓGICO"));

  console.log("All evaluation-safe-context tests passed! ✅");
} catch (error) {
  console.error("Test failed:", error);
  process.exit(1);
}
