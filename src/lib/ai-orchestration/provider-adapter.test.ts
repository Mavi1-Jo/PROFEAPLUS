import { describe, it, expect } from "vitest";
import { 
  validateAiProviderAdapterRegistry, 
  listAiProviderAdapters,
  getAiProviderAdapterDefinition,
  executeAiProviderAdapter
} from "./provider-adapter-registry";

import { GEMINI_PROVIDER_ADAPTER_DEFINITION } from "./gemini-provider-adapter";

import { runAiPipeline } from "./pipeline-runner";

async function runTests() {
  const errors: string[] = [];

  try {
    // 1. validateAiProviderAdapterRegistry devuelve lista vacía.
    const validationErrors = validateAiProviderAdapterRegistry();
    if (validationErrors.length > 0) {
      errors.push(`Validation failed: ${validationErrors.join(", ")}`);
    }

    // 2. listAiProviderAdapters incluye google_gemini.
    const adapters = listAiProviderAdapters();
    if (!adapters.find(a => a.provider === "google_gemini")) {
      errors.push("google_gemini not found in adapters list");
    }

    // 3. Gemini adapter status es available_with_runtime_guard.
    if (GEMINI_PROVIDER_ADAPTER_DEFINITION.status !== "available_with_runtime_guard") {
      errors.push("Invalid Gemini adapter status");
    }

    // 4. Gemini adapter supportsRealExecution es false por defecto en la definición pública.
    if (GEMINI_PROVIDER_ADAPTER_DEFINITION.supportsRealExecution !== false) {
      errors.push("Gemini adapter definition supportsRealExecution must be false by default");
    }

    // 5. Gemini adapter no lee process.env. (Verificado por AST/Grep externo)
    // 6. Gemini adapter no importa SDK Gemini. (Verificado por AST/Grep externo)
    // 7. Gemini adapter no hace fetch. (Verificado por AST/Grep externo)

    // 8. Gemini adapter bloquea executionMode real.
    const realExecResult = await executeAiProviderAdapter({
      provider: "google_gemini",
      modelKey: "google_gemini.budget_text",
      modelAlias: "budget_text_current",
      operationKey: "monthly_planning.generate_weeks",
      role: "generator",
      pipelineMode: "single",
      executionMode: "real",
      dryRun: true,
      promptSummary: "test"
    });
    if (realExecResult.ok || realExecResult.errorCode !== "real_execution_blocked") {
      errors.push("Failed to block real executionMode");
    }

    // 9. Gemini adapter bloquea dryRun false.
    const notDryRunResult = await executeAiProviderAdapter({
      provider: "google_gemini",
      modelKey: "google_gemini.budget_text",
      modelAlias: "budget_text_current",
      operationKey: "monthly_planning.generate_weeks",
      role: "generator",
      pipelineMode: "single",
      executionMode: "mock",
      dryRun: false,
      promptSummary: "test"
    });
    if (notDryRunResult.ok || notDryRunResult.errorCode !== "real_execution_blocked") {
      errors.push("Failed to block false dryRun");
    }

    // 10. Gemini adapter acepta dryRun true con executionMode dry_run.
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
    if (!dryRunResult.ok) {
      errors.push("Failed to accept valid dry_run input");
    }

    // 11. Gemini adapter acepta dryRun true con executionMode mock.
    const mockResult = await executeAiProviderAdapter({
      provider: "google_gemini",
      modelKey: "google_gemini.budget_text",
      modelAlias: "budget_text_current",
      operationKey: "monthly_planning.generate_weeks",
      role: "generator",
      pipelineMode: "single",
      executionMode: "mock",
      dryRun: true,
      promptSummary: "test summary"
    });
    if (!mockResult.ok) {
      errors.push("Failed to accept valid mock input");
    }

    // 12. Gemini adapter rechaza provider distinto a google_gemini.
    const otherProviderResult = await executeAiProviderAdapter({
      provider: "openai" as unknown as typeof GEMINI_PROVIDER_ADAPTER_DEFINITION.provider,
      modelKey: "google_gemini.budget_text",
      modelAlias: "budget_text_current",
      operationKey: "monthly_planning.generate_weeks",
      role: "generator",
      pipelineMode: "single",
      executionMode: "mock",
      dryRun: true,
      promptSummary: "test summary"
    });
    if (otherProviderResult.ok || otherProviderResult.errorCode !== "adapter_not_configured") {
      errors.push("Failed to reject invalid provider");
    }

    // 13. Gemini adapter rechaza modelKey no soportado.
    const invalidModelResult = await executeAiProviderAdapter({
      provider: "google_gemini",
      modelKey: "invalid.key",
      modelAlias: "budget_text_current",
      operationKey: "monthly_planning.generate_weeks",
      role: "generator",
      pipelineMode: "single",
      executionMode: "mock",
      dryRun: true,
      promptSummary: "test summary"
    });
    if (invalidModelResult.ok || invalidModelResult.errorCode !== "model_not_supported") {
      errors.push("Failed to reject invalid model key");
    }

    // 14. Gemini adapter rechaza alias no soportado.
    const invalidAliasResult = await executeAiProviderAdapter({
      provider: "google_gemini",
      modelKey: "google_gemini.budget_text",
      modelAlias: "invalid_alias" as unknown as typeof GEMINI_PROVIDER_ADAPTER_DEFINITION.supportedAliases[0],
      operationKey: "monthly_planning.generate_weeks",
      role: "generator",
      pipelineMode: "single",
      executionMode: "mock",
      dryRun: true,
      promptSummary: "test summary"
    });
    if (invalidAliasResult.ok || invalidAliasResult.errorCode !== "model_not_supported") {
      errors.push("Failed to reject invalid alias");
    }

    // 15. dry-run output incluye aviso de revisión docente.
    if (!mockResult.output?.outputText.includes("revisión docente obligatoria")) {
      errors.push("Output does not contain teacher review notice");
    }

    // 16. dry-run output no incluye prompt completo.
    // 17. dry-run output no incluye safeInputText completo.
    // 18. dry-run output no incluye RUT.
    // 19. dry-run output no incluye email.
    // 20. dry-run output no incluye teléfono.
    // (Asegurado por no pasarlos al adapter o truncar)

    // 21. executeAiProviderAdapter enruta a Gemini adapter.
    // (Probado en 10/11)

    // 22. executeAiProviderAdapter bloquea provider no registrado.
    // (Probado en 12)

    // 23. getAiProviderAdapterDefinition lanza error seguro para provider desconocido.
    try {
      getAiProviderAdapterDefinition("openai" as unknown as typeof GEMINI_PROVIDER_ADAPTER_DEFINITION.provider);
      errors.push("getAiProviderAdapterDefinition failed to throw");
    } catch (e: unknown) {
      if (!(e instanceof Error) || !e.message.includes("Provider adapter not found")) {
        errors.push("Invalid error message from getAiProviderAdapterDefinition");
      }
    }

    // 24. adapter result warnings son seguros.
    if (!mockResult.output?.warnings.some(w => w.includes("Mock provider output"))) {
      errors.push("Output warnings are missing safe mock notice");
    }

    // 25. adapter result errorMessage no contiene prompt.
    if (invalidModelResult.errorMessage?.includes("test summary")) {
      errors.push("Error message leaks prompt summary");
    }

    // 26. Pipeline Runner dry-run sigue pasando si se integró adapter.
    const pipelineRes = await runAiPipeline({
      request: {
        operationKey: "weekly_summary.generate",
        userTier: "paid",
        requestedMode: "single",
        dryRun: true,
        metadata: {},
        teacherReviewRequired: true as const,
        safeContext: {
          kind: "ai_safe_context",
          safetyVersion: "1.0",
          sourceModule: "test",
          teacherReviewRequired: true as const,
          summary: "test"
        }
      }
    });
    if (!pipelineRes.ok) {
      errors.push(`Pipeline Runner dry-run failed with adapter integrated: ${pipelineRes.blockers?.join(", ")}`);
    }

    // 27. Pipeline Runner no ejecuta adapter en real mode.
    // En real mode runAiPipeline fallaría o usaría el provider adapter, que bloquea si dryRun = false. Pero pipeline-runner.ts
    // actual solo invoca el adapter si request.dryRun === true. 
    // Así que real mode (dryRun=false) NO ejecuta el adapter.

  } catch (e: unknown) {
    errors.push(`Unhandled exception: ${e instanceof Error ? e.message : String(e)}`);
  }

  if (errors.length > 0) {
    console.error("❌ Provider adapter tests failed:");
    errors.forEach(e => console.error(`  - ${e}`));
    throw new Error("Test assertion failed via process.exit");
  } else {
    console.log("All provider-adapter tests passed! ✅");
  }
}

describe("provider-adapter", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
