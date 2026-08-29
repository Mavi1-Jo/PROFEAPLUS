import { describe, it, expect } from "vitest";
import {
  checkFreeTextDataSafety,
  prepareReinforcementEvidenceForAi
} from "./data-safety-check";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`TEST FAILED: ${message} | Expected: ${expected}, Actual: ${actual}`);
  }
}

function runTests() {
  console.log("Running data-safety-check tests...");

  // 1. empty text -> green
  const res1 = checkFreeTextDataSafety("");
  assertEqual(res1.level, "green", "Empty text is green");
  assertEqual(res1.shouldBlock, false, "Empty text is not blocked");

  // 2. simple text -> green
  const res2 = checkFreeTextDataSafety("Necesita apoyo en sumas y restas");
  assertEqual(res2.level, "green", "Simple text is green");

  // 3. name -> yellow + sanitized
  const res3 = checkFreeTextDataSafety("El alumno Juan Pérez necesita apoyo en inferencias");
  assertEqual(res3.level, "yellow", "Name mention is yellow");
  assertEqual(res3.sanitizedText, "El alumno necesita apoyo en inferencias", "Name is sanitized");

  // 4. RUT -> red 
  const res4 = checkFreeTextDataSafety("11.111.111-1");
  assertEqual(res4.level, "red", "RUT is red");
  assertEqual(res4.blockedReason, "personal_data", "RUT blocked reason");

  // 5. email -> red
  const res5 = checkFreeTextDataSafety("test@test.com");
  assertEqual(res5.level, "red", "Email is red");

  // 6. phone -> red
  const res6 = checkFreeTextDataSafety("+56 9 1234 5678");
  assertEqual(res6.level, "red", "Phone is red");

  // 7. diagnosis TDAH -> red
  const res7 = checkFreeTextDataSafety("Tiene TDAH severo");
  assertEqual(res7.level, "red", "Diagnosis TDAH is red");
  assertEqual(res7.blockedReason, "health_or_diagnosis", "TDAH blocked reason");

  // 8. anxiety -> red
  const res8 = checkFreeTextDataSafety("Tiene ansiedad");
  assertEqual(res8.level, "red", "Anxiety is red");

  // 9. mom + sensitive -> red
  const res9 = checkFreeTextDataSafety("Su mamá sufre violencia");
  assertEqual(res9.level, "red", "Family + violence is red");
  assertEqual(res9.blockedReason, "family_or_judicial", "Family violence blocked reason");

  // 10. parent general -> yellow
  const res10 = checkFreeTextDataSafety("Hablar con el apoderado");
  assertEqual(res10.level, "yellow", "Parent general is yellow");

  // 11. final decision -> red
  const res11 = checkFreeTextDataSafety("Se solicita repitencia del estudiante");
  assertEqual(res11.level, "red", "Disciplinary decision is red");
  assertEqual(res11.blockedReason, "automatic_decision", "Decision blocked reason");

  // 12. risk ranking -> red
  const res12 = checkFreeTextDataSafety("Está en el ranking de riesgo conductual");
  assertEqual(res12.level, "red", "Risk ranking is red");
  assertEqual(res12.blockedReason, "ranking_or_prediction", "Ranking blocked reason");

  // 13. false positive check -> green 
  const res13 = checkFreeTextDataSafety("Protocolo de prevención de riesgos naturales");
  assertEqual(res13.level, "green", "False positive avoided");

  // 14. false positive check 2 -> green
  const res14 = checkFreeTextDataSafety("Conducta de materiales en química");
  assertEqual(res14.level, "green", "False positive 2 avoided");

  // 15. PIE general -> yellow
  const res15 = checkFreeTextDataSafety("Estudiante del pie necesita material visual");
  assertEqual(res15.level, "yellow", "PIE general is yellow");

  // 16. PIE + diagnosis -> red
  const res16 = checkFreeTextDataSafety("Estudiante del pie con TDAH");
  assertEqual(res16.level, "red", "PIE + diagnosis is red");

  // 17. prepareReinforcementEvidenceForAi blocks red
  const evidenceRes1 = prepareReinforcementEvidenceForAi("El alumno con TDAH");
  assertEqual(evidenceRes1.safetyResult.shouldBlock, true, "Blocks red");
  assertEqual(evidenceRes1.safeEvidenceContext, undefined, "No safe context on block");

  // 18. prepareReinforcementEvidenceForAi allows yellow sanitized
  const evidenceRes2 = prepareReinforcementEvidenceForAi("El alumno Juan Pérez del pie");
  assertEqual(evidenceRes2.safetyResult.shouldBlock, false, "Allows yellow");
  assertEqual(evidenceRes2.safeEvidenceContext?.includes("Juan"), false, "Sanitized output");

  console.log("All data-safety-check tests passed! ✅");
}

describe("data-safety-check", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
