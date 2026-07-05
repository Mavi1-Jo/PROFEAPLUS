import { 
  AiProviderAdapterExecutionMode, 
  AiProviderKey, 
  AiProviderRealExecutionRuntime, 
  AiProviderRuntimeGuardResult 
} from "./types";
import { AI_PROVIDER_ADAPTER_REAL_EXECUTION_DISABLED_MESSAGE } from "./provider-adapter-types";

export function evaluateGeminiRealExecutionGuard(input: {
  readonly executionMode: AiProviderAdapterExecutionMode
  readonly dryRun: boolean
  readonly provider: AiProviderKey
  readonly runtime?: AiProviderRealExecutionRuntime
}): AiProviderRuntimeGuardResult {
  // Always allow dry_run/mock
  if (input.executionMode !== "real" && input.dryRun) {
    return { allowed: true, warnings: [] };
  }

  // If real mode, validate runtime
  if (input.executionMode === "real" && !input.dryRun) {
    if (!input.runtime) {
      return {
        allowed: false,
        errorCode: "real_execution_blocked",
        errorMessage: "Real execution blocked: missing runtime configuration",
        warnings: []
      };
    }

    if (!input.runtime.allowRealProviderExecution) {
      return {
        allowed: false,
        errorCode: "real_execution_blocked",
        errorMessage: AI_PROVIDER_ADAPTER_REAL_EXECUTION_DISABLED_MESSAGE,
        warnings: []
      };
    }

    if (input.provider !== "google_gemini" || input.runtime.provider !== "google_gemini") {
      return {
        allowed: false,
        errorCode: "provider_not_supported",
        errorMessage: "Real execution blocked: provider mismatch or not supported",
        warnings: []
      };
    }

    if (!input.runtime.apiKey || input.runtime.apiKey.trim() === "") {
      return {
        allowed: false,
        errorCode: "real_execution_blocked",
        errorMessage: "Real execution blocked: missing API key in runtime configuration",
        warnings: []
      };
    }

    if (!input.runtime.authorizedBy) {
      return {
        allowed: false,
        errorCode: "real_execution_blocked",
        errorMessage: "Real execution blocked: missing authorization source",
        warnings: []
      };
    }

    if (!input.runtime.authorizationReason || input.runtime.authorizationReason.trim() === "") {
      return {
        allowed: false,
        errorCode: "real_execution_blocked",
        errorMessage: "Real execution blocked: missing authorization reason",
        warnings: []
      };
    }

    if (!input.runtime.requestedAt || isNaN(Date.parse(input.runtime.requestedAt))) {
      return {
        allowed: false,
        errorCode: "real_execution_blocked",
        errorMessage: "Real execution blocked: invalid requestedAt timestamp",
        warnings: []
      };
    }

    // All conditions met for real execution
    return { allowed: true, warnings: [] };
  }

  return {
    allowed: false,
    errorCode: "real_execution_blocked",
    errorMessage: "Invalid execution configuration",
    warnings: []
  };
}

export function assertNoProviderSecretLeak(value: unknown): readonly string[] {
  const leaks: string[] = [];
  
  if (typeof value === "string") {
    const valLower = value.toLowerCase();
    if (valLower.includes("apikey") || valLower.includes("api_key")) {
      leaks.push("Potential API key field leak detected");
    }
    if (value.includes("AIza")) {
      leaks.push("Potential Google API key leak detected");
    }
    if (value.includes("sk-")) {
      leaks.push("Potential OpenAI API key leak detected");
    }
    if (valLower.includes("bearer ")) {
      leaks.push("Potential Bearer token leak detected");
    }
    if (valLower.includes("secret")) {
      leaks.push("Potential secret leak detected");
    }
  } else if (value && typeof value === "object") {
    try {
      const strVal = JSON.stringify(value);
      const strValLower = strVal.toLowerCase();
      if (strValLower.includes("apikey") || strValLower.includes("api_key")) {
        leaks.push("Potential API key field leak detected in object");
      }
      if (strVal.includes("AIza")) {
        leaks.push("Potential Google API key leak detected in object");
      }
      if (strVal.includes("sk-")) {
        leaks.push("Potential OpenAI API key leak detected in object");
      }
      if (strValLower.includes("bearer ")) {
        leaks.push("Potential Bearer token leak detected in object");
      }
    } catch {
      // Ignore circular reference errors
    }
  }

  return leaks;
}
