import { validateAiGatewaySafetyMetadata, AiGatewayRequest } from "./provider-gateway";
import assert from "assert";

console.log("Running provider-gateway tests...");

// Test 1: throws error for sensitive operations without safetyMetadata
let error1: Error | null = null;
try {
  validateAiGatewaySafetyMetadata({
    operation: "memory_generate",
    prompt: "test",
  });
} catch (e) {
  error1 = e as Error;
}
assert(error1 !== null, "It should throw an error");
assert(error1!.message.includes("AI safety metadata is required for sensitive operation: memory_generate"), "It should require safety metadata");

// Test 2: throws error for memory_generate with safeContextApplied=false
let error2: Error | null = null;
try {
  validateAiGatewaySafetyMetadata({
    operation: "memory_generate",
    prompt: "test",
    safetyMetadata: {
      safeContextApplied: false,
      dataSafetyCheckApplied: true,
      teacherReviewRequired: true
    }
  });
} catch (e) {
  error2 = e as Error;
}
assert(error2 !== null, "It should throw an error");
assert(error2!.message.includes("AI safety metadata is required for sensitive operation: memory_generate"), "It should require all safety flags");

// Test 3: allows sensitive operation with all safety flags set to true
try {
  validateAiGatewaySafetyMetadata({
    operation: "memory_generate",
    prompt: "test",
    safetyMetadata: {
      safeContextApplied: true,
      dataSafetyCheckApplied: true,
      teacherReviewRequired: true
    }
  });

  // Not strictly tested here because we'd need a real mocked gemini client to throw an error,
  // but we can test that userId is accepted by type definition.
  const reqWithUserId: AiGatewayRequest = {
    operation: "general",
    prompt: "Test",
    userId: "test-user",
    persistMetrics: true
  };
  assert.strictEqual(reqWithUserId.userId, "test-user");
  assert.strictEqual(reqWithUserId.persistMetrics, true);
} catch (e) {
  assert.fail("It should not throw an error for valid sensitive operation");
}

// Test 4: allows non-sensitive operations without safety metadata
try {
  validateAiGatewaySafetyMetadata({
    operation: "admin_diagnostic",
    prompt: "test",
  });
} catch (e) {
  assert.fail("It should not throw an error for non-sensitive operation");
}

console.log("All provider-gateway tests passed! ✅");
