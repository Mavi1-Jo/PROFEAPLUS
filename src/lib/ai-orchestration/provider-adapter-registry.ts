import { AiProviderKey } from "./types";
import { AiProviderAdapter, AiProviderAdapterDefinition, AiProviderAdapterInput, AiProviderAdapterResult } from "./types";
import { createGeminiProviderAdapter } from "./gemini-provider-adapter";

const ADAPTER_REGISTRY = new Map<AiProviderKey, AiProviderAdapter>();

// Register Gemini adapter
const geminiAdapter = createGeminiProviderAdapter();
ADAPTER_REGISTRY.set("google_gemini", geminiAdapter);

export function listAiProviderAdapters(): readonly AiProviderAdapterDefinition[] {
  const definitions: AiProviderAdapterDefinition[] = [];
  ADAPTER_REGISTRY.forEach(adapter => definitions.push(adapter.definition));
  return definitions;
}

export function getAiProviderAdapterDefinition(
  provider: AiProviderKey
): AiProviderAdapterDefinition {
  const adapter = ADAPTER_REGISTRY.get(provider);
  if (!adapter) {
    throw new Error(`Provider adapter not found for provider: ${provider}`);
  }
  return adapter.definition;
}

export function getAiProviderAdapter(
  provider: AiProviderKey
): AiProviderAdapter {
  const adapter = ADAPTER_REGISTRY.get(provider);
  if (!adapter) {
    throw new Error(`Provider adapter not found for provider: ${provider}`);
  }
  return adapter;
}

export async function executeAiProviderAdapter(
  input: AiProviderAdapterInput
): Promise<AiProviderAdapterResult> {
  let adapter: AiProviderAdapter;
  try {
    adapter = getAiProviderAdapter(input.provider);
  } catch (error) {
    return {
      ok: false,
      output: null,
      errorCode: "adapter_not_configured",
      errorMessage: error instanceof Error ? error.message : String(error),
      warnings: []
    };
  }
  
  return adapter.execute(input);
}

export function validateAiProviderAdapterRegistry(): readonly string[] {
  const errors: string[] = [];
  
  ADAPTER_REGISTRY.forEach((adapter, key) => {
    if (adapter.definition.provider !== key) {
      errors.push(`Adapter key mismatch: ${key} vs ${adapter.definition.provider}`);
    }
    if (adapter.definition.supportsRealExecution !== false) {
      errors.push(`Adapter ${key} must have supportsRealExecution = false`);
    }
    if (adapter.definition.status === "not_configured") {
      errors.push(`Adapter ${key} is not configured correctly`);
    }
  });

  return errors;
}
