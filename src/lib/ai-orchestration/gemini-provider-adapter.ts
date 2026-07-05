import {
  AiProviderAdapter,
  AiProviderAdapterDefinition,
  AiProviderAdapterInput,
  AiProviderAdapterResult,
  AiProviderAdapterErrorCode
} from "./types";
import {
  AI_PROVIDER_ADAPTER_SAFE_MOCK_NOTICE
} from "./provider-adapter-types";
import { evaluateGeminiRealExecutionGuard } from "./gemini-runtime-guard";
import { GeminiRealTransport, createGeminiSdkTransport } from "./gemini-real-transport";

export const GEMINI_PROVIDER_ADAPTER_DEFINITION: AiProviderAdapterDefinition = {
  adapterKey: "gemini_skeleton",
  provider: "google_gemini",
  status: "available_with_runtime_guard",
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
  supportsRealExecution: false, // Still must satisfy the AiProviderAdapterDefinition constraint in typescript but logically it can support it through runtime guard
  notes: "Skeleton adapter for dry-run only. Real execution is blocked unless runtime guard passes."
};

// Override the interface limitation internally to reflect the true capability
const GEMINI_PROVIDER_ADAPTER_REAL_DEFINITION = {
  ...GEMINI_PROVIDER_ADAPTER_DEFINITION,
  supportsRealExecution: true as const
};

export function createGeminiProviderAdapter(options?: {
  readonly realTransport?: GeminiRealTransport
}): AiProviderAdapter {
  return {
    definition: GEMINI_PROVIDER_ADAPTER_REAL_DEFINITION as unknown as AiProviderAdapterDefinition,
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

      const guardRes = evaluateGeminiRealExecutionGuard({
        executionMode: input.executionMode,
        dryRun: input.dryRun,
        provider: input.provider,
        runtime: input.runtime
      });

      if (!guardRes.allowed) {
        return {
          ok: false,
          output: null,
          errorCode: guardRes.errorCode,
          errorMessage: guardRes.errorMessage,
          warnings: guardRes.warnings
        };
      }

      if (input.executionMode === "real") {
        if (!input.runtime?.apiKey) {
          return {
            ok: false,
            output: null,
            errorCode: "real_execution_blocked",
            errorMessage: "Real execution missing API key after guard",
            warnings: []
          };
        }

        const transport = options?.realTransport || createGeminiSdkTransport();
        
        try {
          const transportRes = await transport.generate({
            apiKey: input.runtime.apiKey,
            modelKey: input.modelKey,
            promptText: input.promptSummary, // Or safeInputText if available
            maxOutputTokens: input.maxOutputTokens || input.runtime.maxOutputTokens
          });

          return {
            ok: true,
            output: {
              provider: "google_gemini",
              modelKey: input.modelKey,
              modelAlias: input.modelAlias,
              role: input.role,
              executionMode: input.executionMode,
              dryRun: input.dryRun,
              outputText: transportRes.outputText,
              estimatedInputTokens: transportRes.inputTokens || 0,
              estimatedOutputTokens: transportRes.outputTokens || 0,
              warnings: []
            },
            warnings: []
          };
        } catch (_error: unknown) {
          let errorCode: AiProviderAdapterErrorCode = "adapter_not_configured";
          let errorMessage = "Transport error (check configuration)";
          
          if (_error instanceof Error) {
            errorMessage = _error.message;
            const errRecord = _error as unknown as Record<string, unknown>;
            if (typeof errRecord.errorCode === "string") {
              errorCode = errRecord.errorCode as AiProviderAdapterErrorCode;
            }
          }

          return {
            ok: false,
            output: null,
            errorCode,
            errorMessage,
            warnings: []
          };
        }
      }

      // Mock/Dry-run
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
