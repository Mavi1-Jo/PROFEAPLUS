import { 
  evaluateGeminiRealExecutionGuard, 
  assertNoProviderSecretLeak 
} from "./gemini-runtime-guard";
import { executeAiProviderAdapter } from "./provider-adapter-registry";
import { GeminiRealTransport, classifyProviderError, GeminiTransportError } from "./gemini-real-transport";

async function runTests() {
  const errors: string[] = [];
  
  // Fake transport for testing
  const fakeTransport: GeminiRealTransport = {
    async generate(input) {
      if (!input.apiKey) {
        throw new Error("Missing apiKey in fake transport");
      }
      return {
        outputText: "Fake real output",
        inputTokens: 10,
        outputTokens: 20
      };
    }
  };

  try {
    // 1. guard permite dry_run sin runtime.
    const dryRunGuard = evaluateGeminiRealExecutionGuard({
      executionMode: "dry_run",
      dryRun: true,
      provider: "google_gemini"
    });
    if (!dryRunGuard.allowed) errors.push("Guard failed to allow dry_run");

    // 2. guard permite mock sin runtime.
    const mockGuard = evaluateGeminiRealExecutionGuard({
      executionMode: "mock",
      dryRun: true,
      provider: "google_gemini"
    });
    if (!mockGuard.allowed) errors.push("Guard failed to allow mock");

    // 3. guard bloquea real sin runtime.
    const realNoRuntime = evaluateGeminiRealExecutionGuard({
      executionMode: "real",
      dryRun: false,
      provider: "google_gemini"
    });
    if (realNoRuntime.allowed) errors.push("Guard failed to block real without runtime");

    // 4. guard bloquea real con allowRealProviderExecution false.
    const realFalseFlag = evaluateGeminiRealExecutionGuard({
      executionMode: "real",
      dryRun: false,
      provider: "google_gemini",
      runtime: {
        allowRealProviderExecution: false,
        provider: "google_gemini",
        apiKey: "FAKE_API_KEY_FOR_TEST_ONLY",
        authorizedBy: "developer_local_test",
        authorizationReason: "test",
        requestedAt: new Date().toISOString()
      }
    });
    if (realFalseFlag.allowed) errors.push("Guard failed to block allowRealProviderExecution false");

    // 5. guard bloquea real con provider incorrecto.
    const realWrongProvider = evaluateGeminiRealExecutionGuard({
      executionMode: "real",
      dryRun: false,
      provider: "google_gemini",
      runtime: {
        allowRealProviderExecution: true,
        provider: "openai",
        apiKey: "FAKE_API_KEY_FOR_TEST_ONLY",
        authorizedBy: "developer_local_test",
        authorizationReason: "test",
        requestedAt: new Date().toISOString()
      }
    });
    if (realWrongProvider.allowed) errors.push("Guard failed to block wrong provider");

    // 6. guard bloquea real sin apiKey.
    const realNoApiKey = evaluateGeminiRealExecutionGuard({
      executionMode: "real",
      dryRun: false,
      provider: "google_gemini",
      runtime: {
        allowRealProviderExecution: true,
        provider: "google_gemini",
        apiKey: "",
        authorizedBy: "developer_local_test",
        authorizationReason: "test",
        requestedAt: new Date().toISOString()
      }
    });
    if (realNoApiKey.allowed) errors.push("Guard failed to block empty API key");

    // 7. guard bloquea real con requestedAt inválido.
    const realInvalidDate = evaluateGeminiRealExecutionGuard({
      executionMode: "real",
      dryRun: false,
      provider: "google_gemini",
      runtime: {
        allowRealProviderExecution: true,
        provider: "google_gemini",
        apiKey: "FAKE_API_KEY_FOR_TEST_ONLY",
        authorizedBy: "developer_local_test",
        authorizationReason: "test",
        requestedAt: "invalid date"
      }
    });
    if (realInvalidDate.allowed) errors.push("Guard failed to block invalid requestedAt");

    // 8. guard permite real con runtime explícito válido.
    const realValid = evaluateGeminiRealExecutionGuard({
      executionMode: "real",
      dryRun: false,
      provider: "google_gemini",
      runtime: {
        allowRealProviderExecution: true,
        provider: "google_gemini",
        apiKey: "FAKE_API_KEY_FOR_TEST_ONLY",
        authorizedBy: "developer_local_test",
        authorizationReason: "test",
        requestedAt: new Date().toISOString()
      }
    });
    if (!realValid.allowed) errors.push("Guard failed to allow valid real runtime");

    // 9. adapter dry_run sigue devolviendo mock output.
    const dryRunResult = await executeAiProviderAdapter({
      provider: "google_gemini",
      modelKey: "google_gemini.budget_text",
      modelAlias: "budget_text_current",
      operationKey: "monthly_planning.generate_weeks",
      role: "generator",
      pipelineMode: "single",
      executionMode: "dry_run",
      dryRun: true,
      promptSummary: "test"
    });
    if (!dryRunResult.ok || !dryRunResult.output?.outputText.includes("mock")) {
      errors.push("Adapter failed to return mock output for dry_run");
    }

    // 10. adapter mock sigue devolviendo mock output.
    const mockResult = await executeAiProviderAdapter({
      provider: "google_gemini",
      modelKey: "google_gemini.budget_text",
      modelAlias: "budget_text_current",
      operationKey: "monthly_planning.generate_weeks",
      role: "generator",
      pipelineMode: "single",
      executionMode: "mock",
      dryRun: true,
      promptSummary: "test"
    });
    if (!mockResult.ok || !mockResult.output?.outputText.includes("mock")) {
      errors.push("Adapter failed to return mock output for mock");
    }

    // 11. adapter real sin runtime devuelve real_execution_blocked.
    const realBlocked = await executeAiProviderAdapter({
      provider: "google_gemini",
      modelKey: "google_gemini.budget_text",
      modelAlias: "budget_text_current",
      operationKey: "monthly_planning.generate_weeks",
      role: "generator",
      pipelineMode: "single",
      executionMode: "real",
      dryRun: false,
      promptSummary: "test"
    });
    if (realBlocked.ok || realBlocked.errorCode !== "real_execution_blocked") {
      errors.push("Adapter failed to block real execution without runtime");
    }

    // 13. adapter real con fake transport válido devuelve output.
    const realSuccess = await executeAiProviderAdapter({
      provider: "google_gemini",
      modelKey: "google_gemini.budget_text",
      modelAlias: "budget_text_current",
      operationKey: "monthly_planning.generate_weeks",
      role: "generator",
      pipelineMode: "single",
      executionMode: "real",
      dryRun: false,
      promptSummary: "test",
      runtime: {
        allowRealProviderExecution: true,
        provider: "google_gemini",
        apiKey: "FAKE_API_KEY_FOR_TEST_ONLY",
        authorizedBy: "developer_local_test",
        authorizationReason: "test",
        requestedAt: new Date().toISOString()
      }
    }, { geminiRealTransport: fakeTransport });
    if (!realSuccess.ok || realSuccess.output?.outputText !== "Fake real output") {
      errors.push("Adapter failed to execute real fake transport");
    }

    // 16. adapter result no contiene apiKey.
    const strResult = JSON.stringify(realSuccess);
    if (strResult.includes("FAKE_API_KEY_FOR_TEST_ONLY")) {
      errors.push("API key leaked in adapter result serialization");
    }

    // 17. adapter warnings no contienen apiKey.
    const leakCheck = assertNoProviderSecretLeak(realSuccess);
    if (leakCheck.length > 0) {
      errors.push("Secret leak check failed on result object");
    }

    // 32. real execution requiere authorizationReason.
    const realNoReason = evaluateGeminiRealExecutionGuard({
      executionMode: "real",
      dryRun: false,
      provider: "google_gemini",
      runtime: {
        allowRealProviderExecution: true,
        provider: "google_gemini",
        apiKey: "FAKE_API_KEY_FOR_TEST_ONLY",
        authorizedBy: "developer_local_test",
        authorizationReason: "",
        requestedAt: new Date().toISOString()
      }
    });
    if (realNoReason.allowed) errors.push("Guard failed to block empty authorizationReason");

    // 33. Error classification taxonomy tests
    const errAuth = { status: 401, message: "API key not valid (leaked_key_here)" };
    if (classifyProviderError(errAuth) !== "invalid_api_key") errors.push("Failed to classify invalid_api_key");
    
    const errPerm = { status: 403, message: "permission denied" };
    if (classifyProviderError(errPerm) !== "permission_denied") errors.push("Failed to classify permission_denied");
    
    const errQuota = { status: 429, message: "quota exceeded" };
    if (classifyProviderError(errQuota) !== "quota_exceeded") errors.push("Failed to classify quota_exceeded");
    
    const errModel = { status: 404, message: "model not found" };
    if (classifyProviderError(errModel) !== "model_not_available") errors.push("Failed to classify model_not_available");
    
    const errSafety = { status: 400, message: "blocked by safety settings" };
    if (classifyProviderError(errSafety) !== "safety_block") errors.push("Failed to classify safety_block");

    const errGeneric = new Error("something failed");
    if (classifyProviderError(errGeneric) !== "sdk_error") errors.push("Failed to classify sdk_error");

    // 34. Adapter preserves secure errorCode
    const failingTransport: GeminiRealTransport = {
      async generate() {
         throw new GeminiTransportError("quota_exceeded", "Quota test sanitized message");
      }
    };
    
    const realQuotaFail = await executeAiProviderAdapter({
      provider: "google_gemini",
      modelKey: "google_gemini.budget_text",
      modelAlias: "budget_text_current",
      operationKey: "monthly_planning.generate_weeks",
      role: "generator",
      pipelineMode: "single",
      executionMode: "real",
      dryRun: false,
      promptSummary: "test",
      runtime: {
        allowRealProviderExecution: true,
        provider: "google_gemini",
        apiKey: "FAKE_API_KEY_FOR_TEST_ONLY",
        authorizedBy: "developer_local_test",
        authorizationReason: "test",
        requestedAt: new Date().toISOString()
      }
    }, { geminiRealTransport: failingTransport });
    
    if (realQuotaFail.ok || realQuotaFail.errorCode !== "quota_exceeded") {
      errors.push("Adapter failed to preserve errorCode from transport");
    }

    if (JSON.stringify(realQuotaFail).includes("FAKE_API_KEY")) {
      errors.push("API Key leaked in failed adapter response");
    }

  } catch (e: unknown) {
    errors.push(`Unhandled exception: ${e instanceof Error ? e.message : String(e)}`);
  }

  if (errors.length > 0) {
    console.error("❌ Gemini real adapter tests failed:");
    errors.forEach(e => console.error(`  - ${e}`));
    process.exit(1);
  } else {
    console.log("All gemini-real-adapter tests passed! ✅");
  }
}

runTests();
