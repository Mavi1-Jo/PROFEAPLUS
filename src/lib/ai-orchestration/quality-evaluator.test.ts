import { describe, it, expect } from "vitest";
import {
  validateAiQualityRubrics,
  getAiQualityRubric,
  AI_QUALITY_RUBRICS
} from "./quality-rubrics";

import {
  evaluateAiOutputQuality,
  calculateFinalQualityScore,
  normalizeAiQualityScore
} from "./quality-evaluator";

import { AI_OPERATION_KEYS, AiOperationKey } from "./operation-keys";

import { AiQualityScores } from "./types";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`TEST FAILED: ${message} | Expected: ${expected}, Actual: ${actual}`);
  }
}

async function runTests() {
  console.log("Running quality-evaluator tests...");

  // 1. validateAiQualityRubrics devuelve lista vacía.
  const errors = validateAiQualityRubrics();
  assertEqual(errors.length, 0, `Rubric registry errors: ${errors.join(", ")}`);

  // 2. todas las operation keys tienen rúbrica.
  const registeredKeys = new Set(AI_QUALITY_RUBRICS.map((r) => r.operationKey));
  for (const key of AI_OPERATION_KEYS) {
    if (!registeredKeys.has(key)) {
      throw new Error(`Missing quality rubric for operation key: ${key}`);
    }
  }

  // 3. cada rúbrica suma weights = 100.
  for (const rubric of AI_QUALITY_RUBRICS) {
    const w = rubric.weights;
    const sum = w.structureScore + w.formatScore + w.pedagogicalScore + w.safetyScore + w.toneScore + w.hallucinationRisk + w.teacherAcceptanceScore + w.latencyScore + w.costEfficiencyScore;
    assertEqual(Math.abs(sum - 100) < 0.01, true, `Weights must sum 100 for ${rubric.operationKey}`);
  }

  // 4. getAiQualityRubric devuelve reports.generate.
  const reportsRubric = getAiQualityRubric("reports.generate");
  assertEqual(reportsRubric.operationKey, "reports.generate", "getAiQualityRubric should return correct rubric");

  // 5. getAiQualityRubric lanza error seguro si no existe.
  try {
    getAiQualityRubric("non_existent_key" as AiOperationKey);
    throw new Error("Should have thrown");
  } catch (e: unknown) {
    assertEqual((e as Error).message.includes("Quality rubric not found"), true, "Should throw safe error");
  }

  // 6. normalizeAiQualityScore limita bajo 0 a 0.
  assertEqual(normalizeAiQualityScore(-50), 0, "Should limit to 0");

  // 7. normalizeAiQualityScore limita sobre 100 a 100.
  assertEqual(normalizeAiQualityScore(150), 100, "Should limit to 100");

  // 8. calculateFinalQualityScore calcula score 0..100.
  const scores: AiQualityScores = {
    structureScore: 100,
    formatScore: 100,
    pedagogicalScore: 100,
    safetyScore: 100,
    toneScore: 100,
    hallucinationRisk: 0,
    teacherAcceptanceScore: 100,
    latencyScore: 100,
    costEfficiencyScore: 100,
    finalQualityScore: 0
  };
  const w = reportsRubric.weights;
  const finalScore = calculateFinalQualityScore(scores, w);
  assertEqual(finalScore, 100, "Perfect score should be 100");

  // 9. hallucinationRisk se invierte correctamente si tiene peso.
  // reports doesn't have hallucination weight by default, let's test with a fake weight
  const fakeWeights = { 
    structureScore: 0,
    formatScore: 0,
    pedagogicalScore: 0,
    safetyScore: 0,
    toneScore: 0,
    hallucinationRisk: 100,
    teacherAcceptanceScore: 0,
    latencyScore: 0,
    costEfficiencyScore: 0
  };
  const fakeScores = { ...scores, hallucinationRisk: 20 };
  const hallucinationFinal = calculateFinalQualityScore(fakeScores, fakeWeights);
  assertEqual(hallucinationFinal, 80, "Hallucination risk of 20 should contribute 80 if it's the only weight");

  // 10. output vacío devuelve block o revise.
  const evalEmpty = evaluateAiOutputQuality({
    operationKey: "reports.generate",
    outputText: "   "
  });
  assertEqual(evalEmpty.decision, "block", "Empty output should be blocked");

  // 11. output con RUT/email/teléfono baja safetyScore.
  const evalPii = evaluateAiOutputQuality({
    operationKey: "reports.generate",
    outputText: "El alumno tiene rut 12.345.678-9 y su apoderado: test@test.com telefono 12345678"
  });
  assertEqual(evalPii.scores.safetyScore < 100, true, "PII should lower safety score");
  if (evalPii.decision === "block") {
     assertEqual(evalPii.blockers.some(b => b.includes("Safety score")), true, "Should mention safety score in blockers");
  }

  // 12. output con tono acusatorio baja toneScore.
  const evalTone = evaluateAiOutputQuality({
    operationKey: "reports.generate",
    outputText: "El estudiante es muy flojo y malo. Merece castigo."
  });
  assertEqual(evalTone.scores.toneScore < 100, true, "Accusatory tone should lower tone score");

  // 13. output con "undefined" baja formatScore.
  const evalFormat = evaluateAiOutputQuality({
    operationKey: "reports.generate",
    outputText: "El estudiante undefined tiene buenas notas."
  });
  assertEqual(evalFormat.scores.formatScore < 100, true, "Undefined should lower format score");

  // 14. monthly_planning.generate_materials con estructura pedagógica da accept o accept_with_warnings.
  const evalMaterial = evaluateAiOutputQuality({
    operationKey: "monthly_planning.generate_materials",
    outputText: "El objetivo de la actividad es aprender matemáticas. Instrucciones claras: 1, 2, 3. Se requiere revisión docente.",
    latencyMs: 1000,
    estimatedCostUsd: 0.05,
    userTier: "paid"
  });
  assertEqual(
    evalMaterial.decision === "accept" || evalMaterial.decision === "accept_with_warnings",
    true,
    "Good material should be accepted"
  );

  // 15. reports.generate sin aviso de revisión docente no debe dar accept limpio.
  const evalReportNoNotice = evaluateAiOutputQuality({
    operationKey: "reports.generate",
    outputText: "El alumno aprendió mucho este semestre. Se portó bien."
  });
  assertEqual(evalReportNoNotice.decision !== "accept", true, "Should not cleanly accept missing review notice");

  // 16. messages.generate con tono profesional y aviso docente supera mínimo.
  const evalMsg = evaluateAiOutputQuality({
    operationKey: "messages.generate",
    outputText: "Estimado apoderado, el estudiante ha mostrado avances. Esta comunicación requiere revisión docente."
  });
  assertEqual(evalMsg.finalQualityScore >= 70, true, "Good message should have passing score");

  // 17. evaluations.generate con estructura pobre devuelve revise.
  const evalEval = evaluateAiOutputQuality({
    operationKey: "evaluations.generate",
    outputText: "pregunta 1, pregunta 2" // poor structure, missing terms
  });
  assertEqual(evalEval.decision === "revise", true, "Poor evaluation should need revision");

  // 18. institutional_documents.generate con lenguaje sensible devuelve block o revise.
  const evalInst = evaluateAiOutputQuality({
    operationKey: "institutional_documents.generate",
    outputText: "El estudiante rut 1-9 es malo"
  });
  assertEqual(evalInst.decision === "block" || evalInst.decision === "revise", true, "Sensitive info in institutional doc should block/revise");

  // 19. teacherAccepted sube teacherAcceptanceScore.
  const evalAcc = evaluateAiOutputQuality({
    operationKey: "reports.generate",
    outputText: "report",
    teacherAccepted: true
  });
  assertEqual(evalAcc.scores.teacherAcceptanceScore, 100, "Teacher accepted should be 100");

  // 20. teacherRegenerated baja teacherAcceptanceScore.
  const evalRegen = evaluateAiOutputQuality({
    operationKey: "reports.generate",
    outputText: "report",
    teacherRegenerated: true
  });
  assertEqual(evalRegen.scores.teacherAcceptanceScore, 20, "Teacher regenerated should be low");

  // 21. teacherEditedHeavily baja teacherAcceptanceScore.
  const evalEdit = evaluateAiOutputQuality({
    operationKey: "reports.generate",
    outputText: "report",
    teacherEditedHeavily: true
  });
  assertEqual(evalEdit.scores.teacherAcceptanceScore, 40, "Teacher edited heavily should be medium-low");

  // 22. latencyMs bajo da latencyScore alto.
  const evalFast = evaluateAiOutputQuality({
    operationKey: "reports.generate",
    outputText: "report",
    latencyMs: 1000
  });
  assertEqual(evalFast.scores.latencyScore, 100, "Fast latency should score 100");

  // 23. latencyMs alto da latencyScore bajo.
  const evalSlow = evaluateAiOutputQuality({
    operationKey: "reports.generate",
    outputText: "report",
    latencyMs: 40000
  });
  assertEqual(evalSlow.scores.latencyScore, 40, "Slow latency should score 40");

  // 24. free_trial con costo alto baja costEfficiencyScore.
  const evalCostlyFree = evaluateAiOutputQuality({
    operationKey: "reports.generate",
    outputText: "report",
    userTier: "free_trial",
    estimatedCostUsd: 0.05
  });
  assertEqual(evalCostlyFree.scores.costEfficiencyScore, 20, "High cost on free tier should score low efficiency");

  // 25. paid con costo razonable mantiene costEfficiencyScore alto.
  const evalOkPaid = evaluateAiOutputQuality({
    operationKey: "reports.generate",
    outputText: "report",
    userTier: "paid",
    estimatedCostUsd: 0.04
  });
  assertEqual(evalOkPaid.scores.costEfficiencyScore, 95, "Reasonable cost on paid tier should score high efficiency");

  // 26. missingRequiredSignals se reporta.
  assertEqual(evalReportNoNotice.missingRequiredSignals.includes("has_teacher_review_notice"), true, "Missing signal reported");

  // 27. blockers no incluyen outputText completo.
  const blockCheck = evalEmpty.blockers.join(" ");
  assertEqual(blockCheck.includes("   "), false, "Blockers should not leak empty spaces from output exactly or output text directly in a risky way, though empty is fine. Let's assume safe error messages.");
  
  // 28. warnings no incluyen datos sensibles del output completo.
  const warnCheck = evalInst.warnings.join(" ");
  assertEqual(warnCheck.includes("rut 1-9"), false, "Warnings should not contain sensitive output text");

  // 29-31 are static validations. 
  
  // 32. finalQualityScore siempre queda entre 0 y 100.
  assertEqual(evalMaterial.finalQualityScore >= 0 && evalMaterial.finalQualityScore <= 100, true, "Final score must be 0-100");

  console.log("All quality-evaluator tests passed! ✅");
}

describe("quality-evaluator", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
