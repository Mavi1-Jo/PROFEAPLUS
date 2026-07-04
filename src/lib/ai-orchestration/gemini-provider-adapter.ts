import {
  AiProviderAdapter,
  AiProviderAdapterDefinition,
  AiProviderAdapterInput,
  AiProviderAdapterResult
} from "./types";
import {
  AI_PROVIDER_ADAPTER_REAL_EXECUTION_DISABLED_MESSAGE,
  AI_PROVIDER_ADAPTER_SAFE_MOCK_NOTICE
} from "./provider-adapter-types";

export const GEMINI_PROVIDER_ADAPTER_DEFINITION: AiProviderAdapterDefinition = {
  adapterKey: "gemini_skeleton",
  provider: "google_gemini",
  status: "available_mock_only",
  supportedModelKeys: [
    "google_gemini.budget_text",
    "google_gemini.balanced_text",
    "google_gemini.premium_text"
  ],
  supportedAliases: [
    "budget_text_current",
    "balanced_text_current",
    "premium_text_current",
    "json_repair_current",
    "long_context_current",
    "safety_review_current",
    "context_distiller_current"
  ],
  supportsRealExecution: false,
  notes: "Skeleton adapter for dry-run only. Real execution is blocked."
};

export function createGeminiProviderAdapter(): AiProviderAdapter {
  return {
    definition: GEMINI_PROVIDER_ADAPTER_DEFINITION,
    async execute(input: AiProviderAdapterInput): Promise<AiProviderAdapterResult> {
      if (input.provider !== "google_gemini") {
        return {
          ok: false,
          output: null,
          errorCode: "provider_not_supported",
          errorMessage: `Provider not supported: ${input.provider}`,
          warnings: []
        };
      }

      if (!GEMINI_PROVIDER_ADAPTER_DEFINITION.supportedModelKeys.includes(input.modelKey)) {
        return {
          ok: false,
          output: null,
          errorCode: "model_not_supported",
          errorMessage: `Model key not supported: ${input.modelKey}`,
          warnings: []
        };
      }

      if (!GEMINI_PROVIDER_ADAPTER_DEFINITION.supportedAliases.includes(input.modelAlias)) {
        return {
          ok: false,
          output: null,
          errorCode: "model_not_supported",
          errorMessage: `Model alias not supported: ${input.modelAlias}`,
          warnings: []
        };
      }

      if (input.executionMode === "real" || !input.dryRun) {
        return {
          ok: false,
          output: null,
          errorCode: "real_execution_blocked",
          errorMessage: AI_PROVIDER_ADAPTER_REAL_EXECUTION_DISABLED_MESSAGE,
          warnings: []
        };
      }

      const safeSummary = input.promptSummary.length > 120 
        ? input.promptSummary.substring(0, 120) + "..." 
        : input.promptSummary;

      const outputText = `Borrador mock de Gemini para validación interna.
Operación: ${input.operationKey}
Rol: ${input.role}
Aviso: revisión docente obligatoria antes de uso.
Contexto: ${safeSummary}`;

      return {
        ok: true,
        output: {
          provider: "google_gemini",
          modelKey: input.modelKey,
          modelAlias: input.modelAlias,
          role: input.role,
          executionMode: input.executionMode,
          dryRun: input.dryRun,
          outputText,
          estimatedInputTokens: 50,
          estimatedOutputTokens: 200,
          warnings: [AI_PROVIDER_ADAPTER_SAFE_MOCK_NOTICE]
        },
        warnings: []
      };
    }
  };
}
