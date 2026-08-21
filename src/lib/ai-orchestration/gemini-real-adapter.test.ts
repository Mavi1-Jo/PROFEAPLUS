import { describe, it, expect } from "vitest";
import { 
  evaluateGeminiRealExecutionGuard, 
  assertNoProviderSecretLeak 
} from "./gemini-runtime-guard";
import { executeAiProviderAdapter, getAiProviderAdapter } from "./provider-adapter-registry";
import { 
  GeminiRealTransport, 
  classifyProviderError, 
  GeminiTransportError,
  createGeminiSdkTransport 
} from "./gemini-real-transport";
import * as fs from "fs";
import * as path from "path";

describe("GATE 2 / S01: Provider Adapter & SDK Uniqueness Suite", () => {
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

  it("1. guard permite dry_run sin runtime", () => {
    const dryRunGuard = evaluateGeminiRealExecutionGuard({
      executionMode: "dry_run",
      dryRun: true,
      provider: "google_gemini"
    });
    expect(dryRunGuard.allowed).toBe(true);
  });

  it("2. guard permite mock sin runtime", () => {
    const mockGuard = evaluateGeminiRealExecutionGuard({
      executionMode: "mock",
      dryRun: true,
      provider: "google_gemini"
    });
    expect(mockGuard.allowed).toBe(true);
  });

  it("3. guard bloquea real sin runtime", () => {
    const realNoRuntime = evaluateGeminiRealExecutionGuard({
      executionMode: "real",
      dryRun: false,
      provider: "google_gemini"
    });
    expect(realNoRuntime.allowed).toBe(false);
  });

  it("4. guard bloquea real con allowRealProviderExecution false", () => {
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
    expect(realFalseFlag.allowed).toBe(false);
  });

  it("5. guard bloquea real con provider incorrecto", () => {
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
    expect(realWrongProvider.allowed).toBe(false);
  });

  it("6. guard bloquea real sin apiKey", () => {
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
    expect(realNoApiKey.allowed).toBe(false);
  });

  it("7. guard bloquea real con requestedAt inválido", () => {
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
    expect(realInvalidDate.allowed).toBe(false);
  });

  it("8. guard permite real con runtime explícito válido", () => {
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
    expect(realValid.allowed).toBe(true);
  });

  it("9. adapter dry_run sigue devolviendo mock output", async () => {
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
    expect(dryRunResult.ok).toBe(true);
    expect(dryRunResult.output?.outputText).toContain("mock");
  });

  it("10. adapter mock sigue devolviendo mock output", async () => {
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
    expect(mockResult.ok).toBe(true);
    expect(mockResult.output?.outputText).toContain("mock");
  });

  it("11. adapter real sin runtime devuelve real_execution_blocked", async () => {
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
    expect(realBlocked.ok).toBe(false);
    expect(realBlocked.errorCode).toBe("real_execution_blocked");
  });

  it("12. default createGeminiSdkTransport fails closed with real_execution_blocked", async () => {
    const transport = createGeminiSdkTransport();
    await expect(
      transport.generate({
        apiKey: "FAKE_API_KEY",
        modelKey: "google_gemini.budget_text",
        promptText: "test"
      })
    ).rejects.toThrowError(/Direct SDK transport is retired/);
  });

  it("13. adapter real con fake transport válido devuelve output", async () => {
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
    expect(realSuccess.ok).toBe(true);
    expect(realSuccess.output?.outputText).toBe("Fake real output");
  });

  it("14. adapter result no contiene apiKey", async () => {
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
    const strResult = JSON.stringify(realSuccess);
    expect(strResult.includes("FAKE_API_KEY_FOR_TEST_ONLY")).toBe(false);
  });

  it("15. adapter warnings no contienen apiKey", async () => {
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
    const leakCheck = assertNoProviderSecretLeak(realSuccess);
    expect(leakCheck.length).toBe(0);
  });

  it("16. real execution requiere authorizationReason", () => {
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
    expect(realNoReason.allowed).toBe(false);
  });

  it("17. Error classification taxonomy tests", () => {
    const errAuth = { status: 401, message: "API key not valid (leaked_key_here)" };
    expect(classifyProviderError(errAuth)).toBe("invalid_api_key");
    
    const errPerm = { status: 403, message: "permission denied" };
    expect(classifyProviderError(errPerm)).toBe("permission_denied");
    
    const errQuota = { status: 429, message: "quota exceeded" };
    expect(classifyProviderError(errQuota)).toBe("quota_exceeded");
    
    const errModel = { status: 404, message: "model not found" };
    expect(classifyProviderError(errModel)).toBe("model_not_available");
    
    const errSafety = { status: 400, message: "blocked by safety settings" };
    expect(classifyProviderError(errSafety)).toBe("safety_block");

    const errGeneric = new Error("something failed");
    expect(classifyProviderError(errGeneric)).toBe("sdk_error");
  });

  it("18. Adapter preserves secure errorCode and does not leak secrets on failure", async () => {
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
    
    expect(realQuotaFail.ok).toBe(false);
    expect(realQuotaFail.errorCode).toBe("quota_exceeded");
    expect(JSON.stringify(realQuotaFail).includes("FAKE_API_KEY")).toBe(false);
  });

  it("19. S01: gemini-real-transport.ts does NOT import or instantiate provider SDK", () => {
    const transportPath = path.resolve(process.cwd(), "src/lib/ai-orchestration/gemini-real-transport.ts");
    const content = fs.readFileSync(transportPath, "utf-8");
    expect(content).not.toMatch(/@google\/genai/);
    expect(content).not.toMatch(/@google\/generative-ai/);
    expect(content).not.toMatch(/GoogleGenAI/);
    expect(content).not.toMatch(/generateContent/);
  });

  it("20. S01: provider adapter registered definition supportsRealExecution is false", () => {
    const adapter = getAiProviderAdapter("google_gemini");
    expect(adapter.definition.supportsRealExecution).toBe(false);
  });
});
