import { describe, it, expect } from "vitest";
import { 
  validateAiTierPolicyRegistry, 
  evaluateAiTierPolicy, 
  listAllowedOperationsForTier, 
  listBlockedOperationsForTier,
  assertAiTierPolicyAllowed,
  AI_TIER_OPERATION_POLICIES
} from "./tier-policy";

import { AI_OPERATION_KEYS } from "./operation-keys";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`TEST FAILED: ${message} | Expected: ${expected}, Actual: ${actual}`);
  }
}

async function runTests() {
  console.log("Running tier-policy tests...");

  // 1. validateAiTierPolicyRegistry devuelve lista vacía.
  const errors = validateAiTierPolicyRegistry();
  assertEqual(errors.length, 0, `Registry errors: ${errors.join(", ")}`);

  // 2. todas las operation keys tienen política.
  const registeredKeys = new Set(AI_TIER_OPERATION_POLICIES.map(p => p.operationKey));
  for (const key of AI_OPERATION_KEYS) {
    if (!registeredKeys.has(key)) {
      throw new Error(`Missing policy for operation key: ${key}`);
    }
  }

  // 3. free_trial puede usar monthly_planning.adjust_material limitado.
  const res3 = evaluateAiTierPolicy({
    userTier: "free_trial",
    operationKey: "monthly_planning.adjust_material"
  });
  assertEqual(res3.allowed, true, "free_trial should use adjust_material");

  // 4. free_trial puede usar reports.generate con policy limitada.
  const res4 = evaluateAiTierPolicy({
    userTier: "free_trial",
    operationKey: "reports.generate"
  });
  assertEqual(res4.allowed, true, "free_trial can use reports.generate");

  // 5. free_trial puede usar institutional_documents.generate (PROFEA-31).
  const res5 = evaluateAiTierPolicy({
    userTier: "free_trial",
    operationKey: "institutional_documents.generate"
  });
  assertEqual(res5.allowed, true, "free_trial can use institutional_documents.generate");

  // 6. free_trial puede usar evaluations.analyze_results.
  const res6 = evaluateAiTierPolicy({
    userTier: "free_trial",
    operationKey: "evaluations.analyze_results"
  });
  assertEqual(res6.allowed, true, "free_trial can use evaluations.analyze_results");

  // 7. paid puede usar reports.generate.
  const res7 = evaluateAiTierPolicy({
    userTier: "paid",
    operationKey: "reports.generate"
  });
  assertEqual(res7.allowed, true, "paid should use reports.generate");

  // 8. paid puede usar evaluations.analyze_results.
  const res8 = evaluateAiTierPolicy({
    userTier: "paid",
    operationKey: "evaluations.analyze_results"
  });
  assertEqual(res8.allowed, true, "paid can use evaluations.analyze_results");

  // 9. admin puede acceder a operaciones QA bloqueadas para usuarios normales si la política lo permite.
  const res9 = evaluateAiTierPolicy({
    userTier: "admin",
    operationKey: "evaluations.analyze_results"
  });
  assertEqual(res9.allowed, true, "admin should access evaluations.analyze_results despite pending ai safety");

  // 10. institutional puede usar operaciones pagadas permitidas.
  const res10 = evaluateAiTierPolicy({
    userTier: "institutional",
    operationKey: "reports.generate"
  });
  assertEqual(res10.allowed, true, "institutional should use reports.generate");

  // 11. institutional_strict bloquea sensitivityClass sensitive_student_data si corresponde.
  // reports.generate only allows ["public_curricular", "educational_context", "student_safe_alias"]
  const res11 = evaluateAiTierPolicy({
    userTier: "institutional_strict",
    operationKey: "reports.generate",
    sensitivityClass: "sensitive_student_data"
  });
  assertEqual(res11.allowed, false, "institutional_strict should block unallowed sensitivity");

  // 12. requestedMode no permitido devuelve pipeline_mode_not_allowed.
  const res12 = evaluateAiTierPolicy({
    userTier: "paid",
    operationKey: "monthly_planning.adjust_material",
    requestedMode: "validated"
  });
  assertEqual(res12.code, "pipeline_mode_not_allowed", "Should block unallowed pipeline mode");

  // 13. requestedModelAlias no permitido devuelve model_alias_not_allowed.
  const res13 = evaluateAiTierPolicy({
    userTier: "paid",
    operationKey: "monthly_planning.adjust_material",
    requestedModelAlias: "premium_text_current"
  });
  assertEqual(res13.code, "model_alias_not_allowed", "Should block unallowed model alias");

  // 14. premium finalizer en free_trial devuelve premium_finalizer_not_allowed.
  const res14 = evaluateAiTierPolicy({
    userTier: "free_trial",
    operationKey: "monthly_planning.analyze_document",
    requiresPremiumFinalizer: true
  });
  assertEqual(res14.code, "premium_finalizer_not_allowed", "Should block premium finalizer on free");

  // 15. long document en free_trial devuelve document_too_large.
  const res15 = evaluateAiTierPolicy({
    userTier: "free_trial",
    operationKey: "monthly_planning.analyze_document",
    requiresLongDocument: true
  });
  assertEqual(res15.code, "document_too_large", "Should block long document on free");

  // 16. batch en free_trial devuelve batch_not_allowed.
  const res16 = evaluateAiTierPolicy({
    userTier: "free_trial",
    operationKey: "monthly_planning.analyze_document",
    requiresBatch: true
  });
  assertEqual(res16.code, "batch_not_allowed", "Should block batch on free");

  // 17. estimatedCostUsd sobre límite devuelve estimated_cost_exceeds_limit.
  const res17 = evaluateAiTierPolicy({
    userTier: "free_trial",
    operationKey: "monthly_planning.analyze_document",
    estimatedCostUsd: 100
  });
  assertEqual(res17.code, "estimated_cost_exceeds_limit", "Should block cost limit exceed");

  // 18. estimatedInputTokens sobre límite devuelve estimated_tokens_exceed_limit.
  const res18 = evaluateAiTierPolicy({
    userTier: "free_trial",
    operationKey: "monthly_planning.analyze_document",
    estimatedInputTokens: 9999999
  });
  assertEqual(res18.code, "estimated_tokens_exceed_limit", "Should block input tokens exceed");

  // 19. estimatedOutputTokens sobre límite devuelve estimated_tokens_exceed_limit.
  const res19 = evaluateAiTierPolicy({
    userTier: "free_trial",
    operationKey: "monthly_planning.analyze_document",
    estimatedOutputTokens: 9999999
  });
  assertEqual(res19.code, "estimated_tokens_exceed_limit", "Should block output tokens exceed");

  // 20. allowed decision mantiene requiresHumanReview true.
  assertEqual(res3.requiresHumanReview, true, "Should require human review");

  // 21. allowed decision mantiene requiresAiSafety true.
  assertEqual(res3.requiresAiSafety, true, "Should require ai safety");

  // 22. listAllowedOperationsForTier no incluye operations bloqueadas.
  const allowedForFree = listAllowedOperationsForTier("free_trial");
  assertEqual(allowedForFree.includes("institutional_documents.generate"), true, "Free trial should have institutional_documents.generate");

  // 23. listBlockedOperationsForTier no incluye institutional_documents.generate para free_trial.
  const blockedForFree = listBlockedOperationsForTier("free_trial");
  assertEqual(blockedForFree.includes("institutional_documents.generate"), false, "Free trial should not block institutional_documents.generate");

  // 24. assertAiTierPolicyAllowed no lanza para operación permitida.
  assertAiTierPolicyAllowed({
    userTier: "paid",
    operationKey: "reports.generate"
  }); // Should not throw

  // 25. assertAiTierPolicyAllowed lanza error seguro para operación bloqueada.
  try {
    assertAiTierPolicyAllowed({
      userTier: "free_trial",
      operationKey: "test_prep.generate_document"
    });
    throw new Error("Should have thrown");
  } catch (e: unknown) {
    assertEqual((e as Error).message.includes("AI Operation Blocked: tier_not_allowed"), true, "Should throw safe error");
  }

  console.log("All tier-policy tests passed! ✅");
}

describe("tier-policy", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
