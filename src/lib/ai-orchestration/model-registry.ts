import { AiModelDefinition, AiProviderKey, AiUserTier, AiModelCapability } from "./types";

export const AI_MODEL_REGISTRY: readonly AiModelDefinition[] = [
  {
    key: "mock.budget_text",
    provider: "mock_provider",
    providerModelId: "mock-budget-v1",
    displayName: "Mock Budget Text",
    enabled: true,
    stability: "stable",
    roles: ["generator", "formatter", "json_repair", "context_distiller"],
    capabilities: ["text", "json", "fast", "low_cost"],
    allowedForTiers: ["free_trial", "paid", "admin", "institutional", "institutional_strict"],
    allowedSensitivityClasses: [
      "public_curricular",
      "educational_context",
      "student_safe_alias",
      "institutional_document"
    ],
    inputCostUsdPer1M: 0,
    outputCostUsdPer1M: 0,
    maxContextTokens: 8192,
    maxOutputTokens: 2048,
    defaultTemperature: 0.7,
    qualityScore: 5,
    speedScore: 10,
    safetyScore: 10,
    jsonScore: 8,
    lastPricingReviewAt: "2026-07-04",
    notes: "Manual placeholder. Mock model for testing."
  },
  {
    key: "mock.balanced_text",
    provider: "mock_provider",
    providerModelId: "mock-balanced-v1",
    displayName: "Mock Balanced Text",
    enabled: true,
    stability: "stable",
    roles: ["generator", "reviewer", "validator", "safety_reviewer", "rubric_evaluator"],
    capabilities: ["text", "json", "spanish_latam", "high_quality"],
    allowedForTiers: ["free_trial", "paid", "admin", "institutional", "institutional_strict"],
    allowedSensitivityClasses: [
      "public_curricular",
      "educational_context",
      "student_safe_alias",
      "institutional_document"
    ],
    inputCostUsdPer1M: 0,
    outputCostUsdPer1M: 0,
    maxContextTokens: 32768,
    maxOutputTokens: 4096,
    defaultTemperature: 0.5,
    qualityScore: 8,
    speedScore: 8,
    safetyScore: 10,
    jsonScore: 9,
    lastPricingReviewAt: "2026-07-04",
    notes: "Manual placeholder. Mock model for testing."
  },
  {
    key: "mock.premium_text",
    provider: "mock_provider",
    providerModelId: "mock-premium-v1",
    displayName: "Mock Premium Text",
    enabled: true,
    stability: "stable",
    roles: ["generator", "critic", "validator", "safety_reviewer", "rubric_evaluator", "finalizer"],
    capabilities: ["text", "json", "reasoning", "high_quality", "long_context"],
    allowedForTiers: ["paid", "admin", "institutional", "institutional_strict"],
    allowedSensitivityClasses: [
      "public_curricular",
      "educational_context",
      "student_safe_alias",
      "institutional_document"
    ],
    inputCostUsdPer1M: 0,
    outputCostUsdPer1M: 0,
    maxContextTokens: 128000,
    maxOutputTokens: 8192,
    defaultTemperature: 0.3,
    qualityScore: 10,
    speedScore: 5,
    safetyScore: 10,
    jsonScore: 10,
    lastPricingReviewAt: "2026-07-04",
    notes: "Manual placeholder. Mock premium model."
  },
  {
    key: "google_gemini.budget_text",
    provider: "google_gemini",
    providerModelId: "gemini-1.5-flash-8b",
    displayName: "Gemini 1.5 Flash-8B",
    enabled: false,
    stability: "stable",
    roles: ["generator", "formatter", "json_repair", "context_distiller"],
    capabilities: ["text", "json", "fast", "low_cost"],
    allowedForTiers: ["free_trial", "paid", "admin", "institutional", "institutional_strict"],
    allowedSensitivityClasses: [
      "public_curricular",
      "educational_context",
      "student_safe_alias"
    ],
    inputCostUsdPer1M: 0.0375,
    outputCostUsdPer1M: 0.15,
    maxContextTokens: 1000000,
    maxOutputTokens: 8192,
    defaultTemperature: 0.7,
    qualityScore: 6,
    speedScore: 9,
    safetyScore: 8,
    jsonScore: 8,
    lastPricingReviewAt: "2026-07-04",
    notes: "Pricing must be reviewed manually before production use."
  },
  {
    key: "google_gemini.balanced_text",
    provider: "google_gemini",
    providerModelId: "gemini-1.5-flash",
    displayName: "Gemini 1.5 Flash",
    enabled: false,
    stability: "stable",
    roles: ["generator", "reviewer", "validator", "safety_reviewer", "rubric_evaluator"],
    capabilities: ["text", "json", "spanish_latam", "high_quality", "long_context"],
    allowedForTiers: ["free_trial", "paid", "admin", "institutional", "institutional_strict"],
    allowedSensitivityClasses: [
      "public_curricular",
      "educational_context",
      "student_safe_alias",
      "institutional_document"
    ],
    inputCostUsdPer1M: 0.075,
    outputCostUsdPer1M: 0.30,
    maxContextTokens: 1000000,
    maxOutputTokens: 8192,
    defaultTemperature: 0.5,
    qualityScore: 8,
    speedScore: 8,
    safetyScore: 9,
    jsonScore: 9,
    lastPricingReviewAt: "2026-07-04",
    notes: "Pricing must be reviewed manually before production use."
  },
  {
    key: "google_gemini.premium_text",
    provider: "google_gemini",
    providerModelId: "gemini-1.5-pro",
    displayName: "Gemini 1.5 Pro",
    enabled: false,
    stability: "stable",
    roles: ["generator", "critic", "validator", "safety_reviewer", "rubric_evaluator", "finalizer"],
    capabilities: ["text", "json", "reasoning", "high_quality", "long_context"],
    allowedForTiers: ["paid", "admin", "institutional_strict"],
    allowedSensitivityClasses: [
      "public_curricular",
      "educational_context",
      "student_safe_alias",
      "institutional_document"
    ],
    inputCostUsdPer1M: 1.25,
    outputCostUsdPer1M: 5.0,
    maxContextTokens: 2000000,
    maxOutputTokens: 8192,
    defaultTemperature: 0.3,
    qualityScore: 10,
    speedScore: 5,
    safetyScore: 10,
    jsonScore: 10,
    lastPricingReviewAt: "2026-07-04",
    notes: "Pricing must be reviewed manually before production use."
  },
  {
    key: "deepseek.budget_text",
    provider: "deepseek",
    providerModelId: "deepseek-chat",
    displayName: "DeepSeek V3",
    enabled: false,
    stability: "experimental",
    roles: ["generator", "formatter", "json_repair"],
    capabilities: ["text", "json", "fast", "low_cost"],
    allowedForTiers: ["admin"],
    allowedSensitivityClasses: ["public_curricular"],
    inputCostUsdPer1M: 0.14,
    outputCostUsdPer1M: 0.28,
    maxContextTokens: 64000,
    maxOutputTokens: 8192,
    defaultTemperature: 0.7,
    qualityScore: 7,
    speedScore: 8,
    safetyScore: 7,
    jsonScore: 8,
    lastPricingReviewAt: "2026-07-04",
    notes: "Pricing must be reviewed manually before production use."
  },
  {
    key: "deepseek.balanced_text",
    provider: "deepseek",
    providerModelId: "deepseek-reasoner",
    displayName: "DeepSeek R1",
    enabled: false,
    stability: "experimental",
    roles: ["critic", "validator", "rubric_evaluator"],
    capabilities: ["text", "reasoning", "high_quality"],
    allowedForTiers: ["admin"],
    allowedSensitivityClasses: ["public_curricular"],
    inputCostUsdPer1M: 0.55,
    outputCostUsdPer1M: 2.19,
    maxContextTokens: 64000,
    maxOutputTokens: 8192,
    defaultTemperature: 0.6,
    qualityScore: 9,
    speedScore: 6,
    safetyScore: 8,
    jsonScore: 8,
    lastPricingReviewAt: "2026-07-04",
    notes: "Pricing must be reviewed manually before production use."
  },
  {
    key: "openai.premium_text",
    provider: "openai",
    providerModelId: "gpt-4o",
    displayName: "GPT-4o",
    enabled: false,
    stability: "stable",
    roles: ["generator", "critic", "validator", "rubric_evaluator"],
    capabilities: ["text", "json", "reasoning", "high_quality", "spanish_latam"],
    allowedForTiers: ["admin"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias"],
    inputCostUsdPer1M: 2.50,
    outputCostUsdPer1M: 10.0,
    maxContextTokens: 128000,
    maxOutputTokens: 4096,
    defaultTemperature: 0.5,
    qualityScore: 10,
    speedScore: 7,
    safetyScore: 9,
    jsonScore: 10,
    lastPricingReviewAt: "2026-07-04",
    notes: "Pricing must be reviewed manually before production use."
  },
  {
    key: "anthropic.long_context",
    provider: "anthropic",
    providerModelId: "claude-3-5-sonnet-20241022",
    displayName: "Claude 3.5 Sonnet",
    enabled: false,
    stability: "stable",
    roles: ["generator", "critic", "context_distiller"],
    capabilities: ["text", "json", "long_context", "high_quality"],
    allowedForTiers: ["admin"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias"],
    inputCostUsdPer1M: 3.0,
    outputCostUsdPer1M: 15.0,
    maxContextTokens: 200000,
    maxOutputTokens: 8192,
    defaultTemperature: 0.5,
    qualityScore: 10,
    speedScore: 7,
    safetyScore: 9,
    jsonScore: 9,
    lastPricingReviewAt: "2026-07-04",
    notes: "Pricing must be reviewed manually before production use."
  },
  {
    key: "custom_openai_compatible.generic_text",
    provider: "custom_openai_compatible",
    providerModelId: "custom-generic-v1",
    displayName: "Custom Generic LLM",
    enabled: false,
    stability: "experimental",
    roles: ["generator"],
    capabilities: ["text"],
    allowedForTiers: ["admin"],
    allowedSensitivityClasses: ["public_curricular"],
    inputCostUsdPer1M: 0,
    outputCostUsdPer1M: 0,
    maxContextTokens: 8192,
    maxOutputTokens: 2048,
    defaultTemperature: 0.7,
    qualityScore: 5,
    speedScore: 5,
    safetyScore: 5,
    jsonScore: 5,
    lastPricingReviewAt: "2026-07-04",
    notes: "Fallback manual testing entry."
  }
] as const;

export function listAiModels(): readonly AiModelDefinition[] {
  return AI_MODEL_REGISTRY;
}

export function getAiModelDefinition(modelKey: string): AiModelDefinition {
  const model = AI_MODEL_REGISTRY.find(m => m.key === modelKey);
  if (!model) {
    throw new Error(`AI Model not found: ${modelKey}`);
  }
  return model;
}

export function listAiModelsByProvider(providerKey: AiProviderKey): readonly AiModelDefinition[] {
  return AI_MODEL_REGISTRY.filter(m => m.provider === providerKey);
}

export function listAiModelsForTier(tier: AiUserTier): readonly AiModelDefinition[] {
  return AI_MODEL_REGISTRY.filter(m => m.allowedForTiers.includes(tier));
}

export function listAiModelsByCapability(capability: AiModelCapability): readonly AiModelDefinition[] {
  return AI_MODEL_REGISTRY.filter(m => m.capabilities.includes(capability));
}

export function isAiModelEnabled(modelKey: string): boolean {
  try {
    return getAiModelDefinition(modelKey).enabled;
  } catch {
    return false;
  }
}
