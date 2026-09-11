import { AiProviderKey } from "./types";
import { AiProviderAdapter, AiProviderAdapterDefinition, AiProviderAdapterInput, AiProviderAdapterResult } from "./types";
import { createGeminiProviderAdapter } from "./gemini-provider-adapter";
import { GeminiRealTransport } from "./gemini-real-transport";

const ADAPTER_REGISTRY = new Map<AiProviderKey, AiProviderAdapter>();

// Register Gemini adapter skeleton initially (no real transport injected by default)
const geminiAdapter = createGeminiProviderAdapter();
ADAPTER_REGISTRY.set("google_gemini", geminiAdapter);

export function listAiProviderAdapters(): readonly AiProviderAdapterDefinition[] {
  const definitions: AiProviderAdapterDefinition[] = [];
  ADAPTER_REGISTRY.forEach(adapter => definitions.push(adapter.definition));
  return definitions;
}

export function registerAiProviderAdapter(adapter: AiProviderAdapter): void {
  if (!adapter || !adapter.definition || !adapter.definition.provider) {
    throw new Error("Invalid adapter: provider definition with valid provider key is required");
  }
  ADAPTER_REGISTRY.set(adapter.definition.provider, adapter);
}

export function unregisterAiProviderAdapter(provider: AiProviderKey): boolean {
  if (provider === "google_gemini") {
    throw new Error("Cannot unregister primary google_gemini adapter");
  }
  return ADAPTER_REGISTRY.delete(provider);
}

export function hasAiProviderAdapter(provider: AiProviderKey): boolean {
  return ADAPTER_REGISTRY.has(provider);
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
  provider: AiProviderKey,
  options?: { readonly geminiRealTransport?: GeminiRealTransport }
): AiProviderAdapter {
  if (provider === "google_gemini" && options?.geminiRealTransport) {
    return createGeminiProviderAdapter({ realTransport: options.geminiRealTransport });
  }
  
  const adapter = ADAPTER_REGISTRY.get(provider);
  if (!adapter) {
    throw new Error(`Provider adapter not found for provider: ${provider}`);
  }
  return adapter;
}

export async function executeAiProviderAdapter(
  input: AiProviderAdapterInput,
  options?: { readonly geminiRealTransport?: GeminiRealTransport }
): Promise<AiProviderAdapterResult> {
  let adapter: AiProviderAdapter;
  try {
    adapter = getAiProviderAdapter(input.provider, options);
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
    // Now supportsRealExecution can be true via cast, so we skip that check or adjust it
    if (adapter.definition.status === "not_configured") {
      errors.push(`Adapter ${key} is not configured correctly`);
    }
  });

  return errors;
}
