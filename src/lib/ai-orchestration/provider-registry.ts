import { AiProviderDefinition, AiProviderKey } from "./types";

export const AI_PROVIDER_REGISTRY: readonly AiProviderDefinition[] = [
  {
    key: "google_gemini",
    displayName: "Google Gemini",
    enabled: true,
    isTestOnly: false,
    isProductEnabled: true,
    transportImplemented: true,
    protocol: "gemini_sdk",
    defaultTransport: "direct_provider",
    envKeyName: "GOOGLE_GENERATIVE_AI_API_KEY",
    supportsOpenAiCompatibleApi: false,
    allowedForTiers: ["free_trial", "paid", "admin", "institutional", "institutional_strict"],
    allowedSensitivityClasses: [
      "public_curricular",
      "educational_context",
      "student_safe_alias",
      "institutional_document"
    ],
    privacyScore: 8,
    reliabilityScore: 8,
    notes: "Primary live Product provider. API key is not read in registry."
  },
  {
    key: "openai",
    displayName: "OpenAI",
    enabled: false,
    isTestOnly: false,
    isProductEnabled: false,
    transportImplemented: false,
    protocol: "openai_compatible",
    envKeyName: "OPENAI_API_KEY",
    supportsOpenAiCompatibleApi: true,
    allowedForTiers: ["paid", "admin"],
    allowedSensitivityClasses: [
      "public_curricular",
      "educational_context",
      "student_safe_alias"
    ],
    privacyScore: 7,
    reliabilityScore: 9,
    notes: "Known provider identity. Transport not implemented."
  },
  {
    key: "deepseek",
    displayName: "DeepSeek",
    enabled: false,
    isTestOnly: false,
    isProductEnabled: false,
    transportImplemented: false,
    protocol: "openai_compatible",
    envKeyName: "DEEPSEEK_API_KEY",
    supportsOpenAiCompatibleApi: true,
    allowedForTiers: ["admin"],
    allowedSensitivityClasses: ["public_curricular"],
    privacyScore: 6,
    reliabilityScore: 7,
    notes: "Known provider identity. Transport not implemented."
  },
  {
    key: "anthropic",
    displayName: "Anthropic Claude",
    enabled: false,
    isTestOnly: false,
    isProductEnabled: false,
    transportImplemented: false,
    protocol: "anthropic_native",
    envKeyName: "ANTHROPIC_API_KEY",
    supportsOpenAiCompatibleApi: false,
    allowedForTiers: ["paid", "admin"],
    allowedSensitivityClasses: [
      "public_curricular",
      "educational_context",
      "student_safe_alias",
      "institutional_document"
    ],
    privacyScore: 9,
    reliabilityScore: 9,
    notes: "Known provider identity. Transport not implemented."
  },
  {
    key: "mistral",
    displayName: "Mistral AI",
    enabled: false,
    isTestOnly: false,
    isProductEnabled: false,
    transportImplemented: false,
    protocol: "openai_compatible",
    envKeyName: "MISTRAL_API_KEY",
    supportsOpenAiCompatibleApi: true,
    allowedForTiers: ["admin"],
    allowedSensitivityClasses: ["public_curricular"],
    privacyScore: 7,
    reliabilityScore: 8,
    notes: "Known provider identity. Transport not implemented."
  },
  {
    key: "alibaba_qwen",
    displayName: "Alibaba Cloud Qwen",
    enabled: false,
    isTestOnly: false,
    isProductEnabled: false,
    transportImplemented: false,
    protocol: "openai_compatible",
    envKeyName: "DASHSCOPE_API_KEY",
    supportsOpenAiCompatibleApi: true,
    allowedForTiers: ["admin"],
    allowedSensitivityClasses: ["public_curricular"],
    privacyScore: 6,
    reliabilityScore: 7,
    notes: "Known provider identity. Transport not implemented."
  },
  {
    key: "minimax",
    displayName: "MiniMax",
    enabled: false,
    isTestOnly: false,
    isProductEnabled: false,
    transportImplemented: false,
    protocol: "openai_compatible",
    envKeyName: "MINIMAX_API_KEY",
    supportsOpenAiCompatibleApi: true,
    allowedForTiers: ["admin"],
    allowedSensitivityClasses: ["public_curricular"],
    privacyScore: 5,
    reliabilityScore: 6,
    notes: "Known provider identity. Transport not implemented."
  },
  {
    key: "xai",
    displayName: "xAI",
    enabled: false,
    isTestOnly: false,
    isProductEnabled: false,
    transportImplemented: false,
    protocol: "openai_compatible",
    envKeyName: "XAI_API_KEY",
    supportsOpenAiCompatibleApi: true,
    allowedForTiers: ["admin"],
    allowedSensitivityClasses: ["public_curricular"],
    privacyScore: 6,
    reliabilityScore: 7,
    notes: "Known provider identity. Transport not implemented."
  },
  {
    key: "cohere",
    displayName: "Cohere",
    enabled: false,
    isTestOnly: false,
    isProductEnabled: false,
    transportImplemented: false,
    protocol: "cohere_native",
    envKeyName: "COHERE_API_KEY",
    supportsOpenAiCompatibleApi: false,
    allowedForTiers: ["admin"],
    allowedSensitivityClasses: ["public_curricular"],
    privacyScore: 8,
    reliabilityScore: 8,
    notes: "Known provider identity. Transport not implemented."
  },
  {
    key: "moonshot",
    displayName: "Moonshot AI",
    enabled: false,
    isTestOnly: false,
    isProductEnabled: false,
    transportImplemented: false,
    protocol: "openai_compatible",
    envKeyName: "MOONSHOT_API_KEY",
    supportsOpenAiCompatibleApi: true,
    allowedForTiers: ["admin"],
    allowedSensitivityClasses: ["public_curricular"],
    privacyScore: 5,
    reliabilityScore: 6,
    notes: "Known provider identity. Transport not implemented."
  },
  {
    key: "zai",
    displayName: "Zhipu AI (GLM)",
    enabled: false,
    isTestOnly: false,
    isProductEnabled: false,
    transportImplemented: false,
    protocol: "openai_compatible",
    envKeyName: "ZHIPU_API_KEY",
    supportsOpenAiCompatibleApi: true,
    allowedForTiers: ["admin"],
    allowedSensitivityClasses: ["public_curricular"],
    privacyScore: 5,
    reliabilityScore: 6,
    notes: "Known provider identity. Transport not implemented."
  },
  {
    key: "custom_openai_compatible",
    displayName: "Custom OpenAI Compatible",
    enabled: false,
    isTestOnly: true,
    isProductEnabled: false,
    transportImplemented: false,
    protocol: "openai_compatible",
    envKeyName: "CUSTOM_LLM_API_KEY",
    baseUrlEnvKeyName: "CUSTOM_LLM_BASE_URL",
    supportsOpenAiCompatibleApi: true,
    allowedForTiers: ["admin"],
    allowedSensitivityClasses: ["public_curricular"],
    privacyScore: 5,
    reliabilityScore: 5,
    notes: "Protocol compatibility descriptor for testing. Not a legal/commercial provider."
  },
  {
    key: "mock_provider",
    displayName: "Mock Provider",
    enabled: true,
    isTestOnly: true,
    isProductEnabled: false,
    transportImplemented: true,
    protocol: "mock",
    envKeyName: "__MOCK_PROVIDER_NO_ENV__",
    supportsOpenAiCompatibleApi: false,
    allowedForTiers: ["free_trial", "paid", "admin", "institutional", "institutional_strict"],
    allowedSensitivityClasses: [
      "public_curricular",
      "educational_context",
      "student_safe_alias",
      "institutional_document",
      "sensitive_student_data",
      "blocked_sensitive_data"
    ],
    privacyScore: 10,
    reliabilityScore: 10,
    notes: "Internal mock for tests and dry-run execution. Strictly non-Product."
  }
] as const;

export function listAiProviders(): readonly AiProviderDefinition[] {
  return AI_PROVIDER_REGISTRY;
}

export function getAiProviderDefinition(providerKey: AiProviderKey): AiProviderDefinition {
  const provider = AI_PROVIDER_REGISTRY.find(p => p.key === providerKey);
  if (!provider) {
    throw new Error(`AI Provider not found: ${providerKey}`);
  }
  return provider;
}

export function isAiProviderEnabled(providerKey: AiProviderKey): boolean {
  try {
    return getAiProviderDefinition(providerKey).enabled;
  } catch {
    return false;
  }
}

export function isAiProviderProductEnabled(providerKey: AiProviderKey): boolean {
  try {
    const def = getAiProviderDefinition(providerKey);
    return def.isProductEnabled === true && def.isTestOnly !== true;
  } catch {
    return false;
  }
}
