import { AiModelAliasDefinition, AiModelAlias, AiUserTier, AiStepRole, AiModelCapability, AiDataSensitivityClass, AiModelDefinition } from "./types";
import { getAiModelDefinition, isAiModelEnabled, listAiModels, AI_MODEL_REGISTRY } from "./model-registry";
import { getAiProviderDefinition, isAiProviderEnabled, AI_PROVIDER_REGISTRY } from "./provider-registry";

export const AI_MODEL_ALIAS_REGISTRY: readonly AiModelAliasDefinition[] = [
  {
    alias: "budget_text_current",
    defaultModelKey: "mock.budget_text",
    fallbackModelKeys: ["google_gemini.budget_text", "deepseek.budget_text"],
    allowedRoles: ["generator", "formatter", "json_repair", "context_distiller"],
    description: "Lowest cost, fastest model for simple tasks."
  },
  {
    alias: "balanced_text_current",
    defaultModelKey: "mock.balanced_text",
    fallbackModelKeys: ["google_gemini.balanced_text"],
    allowedRoles: ["generator", "reviewer", "validator", "safety_reviewer", "rubric_evaluator"],
    description: "Balanced cost and quality for typical educational content."
  },
  {
    alias: "premium_text_current",
    defaultModelKey: "mock.premium_text",
    fallbackModelKeys: ["google_gemini.premium_text", "openai.premium_text"],
    allowedRoles: ["generator", "critic", "validator", "safety_reviewer", "rubric_evaluator", "finalizer"],
    description: "Highest quality reasoning model for complex evaluations."
  },
  {
    alias: "json_repair_current",
    defaultModelKey: "mock.budget_text",
    fallbackModelKeys: ["google_gemini.budget_text", "deepseek.budget_text"],
    allowedRoles: ["json_repair"],
    description: "Model optimized for fixing broken JSON output."
  },
  {
    alias: "long_context_current",
    defaultModelKey: "mock.premium_text",
    fallbackModelKeys: ["google_gemini.premium_text", "anthropic.long_context"],
    allowedRoles: ["generator", "context_distiller"],
    description: "Model capable of handling very large documents."
  },
  {
    alias: "safety_review_current",
    defaultModelKey: "mock.balanced_text",
    fallbackModelKeys: ["google_gemini.balanced_text", "openai.premium_text"],
    allowedRoles: ["safety_reviewer"],
    description: "Model specialized in content safety filtering."
  },
  {
    alias: "context_distiller_current",
    defaultModelKey: "mock.budget_text",
    fallbackModelKeys: ["google_gemini.budget_text", "anthropic.long_context"],
    allowedRoles: ["context_distiller"],
    description: "Model for compressing large context into summaries."
  }
] as const;

export function listAiModelAliases(): readonly AiModelAliasDefinition[] {
  return AI_MODEL_ALIAS_REGISTRY;
}

export function validateAiProviderRegistry(): readonly string[] {
  const errors: string[] = [];
  const keys = new Set<string>();
  for (const p of AI_PROVIDER_REGISTRY) {
    if (keys.has(p.key)) errors.push(`Duplicate provider key: ${p.key}`);
    keys.add(p.key);
    
    if (p.envKeyName === "") errors.push(`Empty envKeyName for provider: ${p.key}`);
    if (p.envKeyName.includes("sk-") || p.envKeyName.includes("AIza") || p.envKeyName.includes("eyJ") || p.envKeyName.includes("postgresql://") || p.envKeyName.includes("=") || p.envKeyName.includes(" ")) {
      errors.push(`Suspicious envKeyName (contains secret or invalid chars) for provider: ${p.key}`);
    }
    
    if (p.privacyScore < 0 || p.privacyScore > 10) errors.push(`Invalid privacyScore for provider: ${p.key}`);
    if (p.reliabilityScore < 0 || p.reliabilityScore > 10) errors.push(`Invalid reliabilityScore for provider: ${p.key}`);
  }
  return errors;
}

export function validateAiModelRegistry(): readonly string[] {
  const errors: string[] = [];
  const keys = new Set<string>();
  const providerKeys = new Set(AI_PROVIDER_REGISTRY.map(p => p.key));
  
  for (const m of AI_MODEL_REGISTRY) {
    if (keys.has(m.key)) errors.push(`Duplicate model key: ${m.key}`);
    keys.add(m.key);
    
    if (!providerKeys.has(m.provider)) errors.push(`Model ${m.key} points to unknown provider: ${m.provider}`);
    
    if (m.enabled) {
      try {
        if (!getAiProviderDefinition(m.provider).enabled) {
          errors.push(`Model ${m.key} is enabled but its provider ${m.provider} is disabled`);
        }
      } catch {
        // Handled by unknown provider check
      }
    }
    
    if (m.providerModelId === "") errors.push(`Empty providerModelId for model: ${m.key}`);
    
    if (m.inputCostUsdPer1M < 0) errors.push(`Negative inputCostUsdPer1M for model: ${m.key}`);
    if (m.outputCostUsdPer1M < 0) errors.push(`Negative outputCostUsdPer1M for model: ${m.key}`);
    if (m.cachedInputCostUsdPer1M !== undefined && m.cachedInputCostUsdPer1M < 0) {
      errors.push(`Negative cachedInputCostUsdPer1M for model: ${m.key}`);
    }
    
    if (m.maxContextTokens <= 0) errors.push(`Invalid maxContextTokens for model: ${m.key}`);
    if (m.maxOutputTokens <= 0) errors.push(`Invalid maxOutputTokens for model: ${m.key}`);
    if (m.defaultTemperature < 0 || m.defaultTemperature > 2) errors.push(`Invalid defaultTemperature for model: ${m.key}`);
    
    if (m.qualityScore < 0 || m.qualityScore > 10) errors.push(`Invalid qualityScore for model: ${m.key}`);
    if (m.speedScore < 0 || m.speedScore > 10) errors.push(`Invalid speedScore for model: ${m.key}`);
    if (m.safetyScore < 0 || m.safetyScore > 10) errors.push(`Invalid safetyScore for model: ${m.key}`);
    if (m.jsonScore < 0 || m.jsonScore > 10) errors.push(`Invalid jsonScore for model: ${m.key}`);
  }
  return errors;
}

export function validateAiModelAliasRegistry(): readonly string[] {
  const errors: string[] = [];
  const aliases = new Set<string>();
  const modelKeys = new Set(AI_MODEL_REGISTRY.map(m => m.key));
  
  for (const a of AI_MODEL_ALIAS_REGISTRY) {
    if (aliases.has(a.alias)) errors.push(`Duplicate alias: ${a.alias}`);
    aliases.add(a.alias);
    
    if (!modelKeys.has(a.defaultModelKey)) {
      errors.push(`Alias ${a.alias} defaultModelKey points to unknown model: ${a.defaultModelKey}`);
    }
    
    for (const f of a.fallbackModelKeys) {
      if (!modelKeys.has(f)) {
        errors.push(`Alias ${a.alias} fallbackModelKey points to unknown model: ${f}`);
      }
    }
  }
  return errors;
}

export interface AiModelAliasResolutionOptions {
  readonly userTier?: AiUserTier;
  readonly requiredRole?: AiStepRole;
  readonly requiredCapabilities?: readonly AiModelCapability[];
  readonly sensitivityClass?: AiDataSensitivityClass;
  readonly allowFallback?: boolean;
}

export interface AiModelAliasResolutionTrace {
  readonly alias: AiModelAlias;
  readonly selectedModel: AiModelDefinition;
  readonly attemptedModelKeys: readonly string[];
  readonly fallbackUsed: boolean;
  readonly reason: string;
}

function modelMeetsRequirements(model: AiModelDefinition, options?: AiModelAliasResolutionOptions): boolean {
  if (!model.enabled) return false;
  
  try {
    const provider = getAiProviderDefinition(model.provider);
    if (!provider.enabled) return false;
    
    if (options?.userTier) {
      if (!model.allowedForTiers.includes(options.userTier)) return false;
      if (!provider.allowedForTiers.includes(options.userTier)) return false;
    }
    
    if (options?.sensitivityClass) {
      if (!model.allowedSensitivityClasses.includes(options.sensitivityClass)) return false;
      if (!provider.allowedSensitivityClasses.includes(options.sensitivityClass)) return false;
    }
    
  } catch {
    return false;
  }
  
  if (options?.requiredRole) {
    if (!model.roles.includes(options.requiredRole)) return false;
  }
  
  if (options?.requiredCapabilities) {
    for (const cap of options.requiredCapabilities) {
      if (!model.capabilities.includes(cap)) return false;
    }
  }
  
  return true;
}

export function resolveAiModelAliasWithTrace(
  alias: AiModelAlias,
  options?: AiModelAliasResolutionOptions
): AiModelAliasResolutionTrace {
  const aliasDef = AI_MODEL_ALIAS_REGISTRY.find(a => a.alias === alias);
  if (!aliasDef) {
    throw new Error(`AI Model Alias not found: ${alias}`);
  }
  
  const attemptedModelKeys: string[] = [];
  
  // Try default
  attemptedModelKeys.push(aliasDef.defaultModelKey);
  try {
    const defaultModel = getAiModelDefinition(aliasDef.defaultModelKey);
    if (modelMeetsRequirements(defaultModel, options)) {
      return {
        alias,
        selectedModel: defaultModel,
        attemptedModelKeys,
        fallbackUsed: false,
        reason: "Default model meets all requirements."
      };
    }
  } catch {
    // Model missing
  }
  
  // Try fallbacks if allowed
  if (options?.allowFallback !== false) {
    for (const fallbackKey of aliasDef.fallbackModelKeys) {
      attemptedModelKeys.push(fallbackKey);
      try {
        const fallbackModel = getAiModelDefinition(fallbackKey);
        if (modelMeetsRequirements(fallbackModel, options)) {
          return {
            alias,
            selectedModel: fallbackModel,
            attemptedModelKeys,
            fallbackUsed: true,
            reason: `Default model failed requirements. Fallback ${fallbackKey} used.`
          };
        }
      } catch {
        // Model missing
      }
    }
  }
  
  throw new Error(`Could not resolve alias ${alias}. No models met requirements. Attempted: ${attemptedModelKeys.join(", ")}`);
}

export function resolveAiModelAlias(
  alias: AiModelAlias,
  options?: AiModelAliasResolutionOptions
): AiModelDefinition {
  return resolveAiModelAliasWithTrace(alias, options).selectedModel;
}
