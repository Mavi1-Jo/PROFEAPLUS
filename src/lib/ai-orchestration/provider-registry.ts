import { AiProviderDefinition, AiProviderKey } from "./types";

export const AI_PROVIDER_REGISTRY: readonly AiProviderDefinition[] = [
  {
    key: "google_gemini",
    displayName: "Google Gemini",
    enabled: true,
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
    notes: "Provider entry only. API key is not read in registry."
  },
  {
    key: "openai",
    displayName: "OpenAI",
    enabled: false,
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
    notes: "Currently disabled in pilot."
  },
  {
    key: "deepseek",
    displayName: "DeepSeek",
    enabled: false,
    envKeyName: "DEEPSEEK_API_KEY",
    supportsOpenAiCompatibleApi: true,
    allowedForTiers: ["admin"],
    allowedSensitivityClasses: ["public_curricular"],
    privacyScore: 6,
    reliabilityScore: 7,
    notes: "Testing tier only."
  },
  {
    key: "anthropic",
    displayName: "Anthropic Claude",
    enabled: false,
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
    notes: "Reserved for high-end reasoning."
  },
  {
    key: "custom_openai_compatible",
    displayName: "Custom OpenAI Compatible",
    enabled: false,
    envKeyName: "CUSTOM_LLM_API_KEY",
    baseUrlEnvKeyName: "CUSTOM_LLM_BASE_URL",
    supportsOpenAiCompatibleApi: true,
    allowedForTiers: ["admin"],
    allowedSensitivityClasses: ["public_curricular"],
    privacyScore: 5,
    reliabilityScore: 5,
    notes: "For self-hosted or other proxy testing."
  },
  {
    key: "mock_provider",
    displayName: "Mock Provider",
    enabled: true,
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
    notes: "Internal mock for tests and dry-run execution."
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
