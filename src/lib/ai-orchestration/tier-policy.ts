import { 
  AiUserTier, 
  AiTierLimits, 
  AiTierOperationPolicy, 
  AiTierPolicyRequest, 
  AiTierPolicyDecision, 
  AiTierPolicyDecisionCode 
} from "./types";
import { AiOperationKey } from "./operation-keys";
import { AI_MODEL_ALIAS_REGISTRY } from "./model-alias-resolver";

const BASE_FREE_LIMITS: AiTierLimits = {
  maxInputTokens: 6000,
  maxOutputTokens: 2000,
  maxEstimatedCostUsd: 0.01,
  maxPipelineSteps: 1,
  allowBatch: false,
  allowLongDocuments: false,
  allowPremiumFinalizer: false,
  allowModelOverride: false,
  allowBenchmarks: false,
};

const BASE_PAID_LIMITS: AiTierLimits = {
  maxInputTokens: 128000,
  maxOutputTokens: 8192,
  maxEstimatedCostUsd: 0.20,
  maxPipelineSteps: 3,
  allowBatch: false,
  allowLongDocuments: true,
  allowPremiumFinalizer: true,
  allowModelOverride: false,
  allowBenchmarks: false,
};

const BASE_ADMIN_LIMITS: AiTierLimits = {
  maxInputTokens: 2000000,
  maxOutputTokens: 16384,
  maxEstimatedCostUsd: 2.00,
  maxPipelineSteps: 5,
  allowBatch: true,
  allowLongDocuments: true,
  allowPremiumFinalizer: true,
  allowModelOverride: true,
  allowBenchmarks: true,
};

const BASE_INSTITUTIONAL_LIMITS: AiTierLimits = {
  maxInputTokens: 500000,
  maxOutputTokens: 8192,
  maxEstimatedCostUsd: 0.50,
  maxPipelineSteps: 3,
  allowBatch: true,
  allowLongDocuments: true,
  allowPremiumFinalizer: true,
  allowModelOverride: false,
  allowBenchmarks: false,
};

const BASE_INSTITUTIONAL_STRICT_LIMITS: AiTierLimits = {
  maxInputTokens: 250000,
  maxOutputTokens: 8192,
  maxEstimatedCostUsd: 0.30,
  maxPipelineSteps: 3,
  allowBatch: true,
  allowLongDocuments: true,
  allowPremiumFinalizer: true,
  allowModelOverride: false,
  allowBenchmarks: false,
};

function buildLimitsByTier(overrides: Partial<Record<AiUserTier, Partial<AiTierLimits>>> = {}): Record<AiUserTier, AiTierLimits> {
  return {
    free_trial: { ...BASE_FREE_LIMITS, ...(overrides.free_trial || {}) },
    paid: { ...BASE_PAID_LIMITS, ...(overrides.paid || {}) },
    admin: { ...BASE_ADMIN_LIMITS, ...(overrides.admin || {}) },
    institutional: { ...BASE_INSTITUTIONAL_LIMITS, ...(overrides.institutional || {}) },
    institutional_strict: { ...BASE_INSTITUTIONAL_STRICT_LIMITS, ...(overrides.institutional_strict || {}) }
  };
}

export const AI_TIER_OPERATION_POLICIES: readonly AiTierOperationPolicy[] = [
  {
    operationKey: "monthly_planning.analyze_document",
    riskLevel: "medium",
    enabledForTiers: ["free_trial", "paid", "admin", "institutional", "institutional_strict"],
    allowedPipelineModes: ["single", "adaptive"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias", "institutional_document"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true
  },
  {
    operationKey: "monthly_planning.generate_weeks",
    riskLevel: "medium",
    enabledForTiers: ["free_trial", "paid", "admin", "institutional", "institutional_strict"],
    allowedPipelineModes: ["single", "reviewed", "adaptive"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current", "premium_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias", "institutional_document"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true
  },
  {
    operationKey: "monthly_planning.generate_materials",
    riskLevel: "medium",
    enabledForTiers: ["paid", "admin", "institutional", "institutional_strict"], // Blocked for free_trial
    allowedPipelineModes: ["reviewed", "adaptive"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current", "premium_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias", "institutional_document"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true
  },
  {
    operationKey: "monthly_planning.adjust_material",
    riskLevel: "low",
    enabledForTiers: ["free_trial", "paid", "admin", "institutional", "institutional_strict"],
    allowedPipelineModes: ["single", "adaptive"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias", "institutional_document"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true
  },
  {
    operationKey: "reports.generate",
    riskLevel: "high",
    enabledForTiers: ["free_trial", "paid", "admin", "institutional", "institutional_strict"],
    allowedPipelineModes: ["single", "reviewed", "validated", "adaptive"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current", "premium_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true
  },
  {
    operationKey: "messages.generate",
    riskLevel: "high",
    enabledForTiers: ["free_trial", "paid", "admin", "institutional", "institutional_strict"],
    allowedPipelineModes: ["single", "reviewed", "validated", "adaptive"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias"],
    limitsByTier: buildLimitsByTier({
      free_trial: { maxInputTokens: 2000 }
    }),
    requiresHumanReview: true,
    requiresAiSafety: true
  },
  {
    operationKey: "weekly_summary.generate",
    riskLevel: "medium",
    enabledForTiers: ["free_trial", "paid", "admin", "institutional", "institutional_strict"],
    allowedPipelineModes: ["single", "adaptive"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true
  },
  {
    operationKey: "reinforcement.generate",
    riskLevel: "medium",
    enabledForTiers: ["free_trial", "paid", "admin", "institutional", "institutional_strict"],
    allowedPipelineModes: ["single", "reviewed", "adaptive"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true
  },
  {
    operationKey: "test_prep.suggest_blueprint",
    riskLevel: "medium",
    enabledForTiers: ["free_trial", "paid", "admin", "institutional", "institutional_strict"],
    allowedPipelineModes: ["single", "adaptive"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true
  },
  {
    operationKey: "test_prep.generate_document",
    riskLevel: "high",
    enabledForTiers: ["paid", "admin", "institutional", "institutional_strict"],
    allowedPipelineModes: ["single", "reviewed", "validated", "adaptive"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current", "premium_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true
  },
  {
    operationKey: "test_prep.adjust_document",
    riskLevel: "medium",
    enabledForTiers: ["paid", "admin", "institutional", "institutional_strict"],
    allowedPipelineModes: ["single", "adaptive"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true
  },
  {
    operationKey: "test_prep.regenerate_section",
    riskLevel: "medium",
    enabledForTiers: ["paid", "admin", "institutional", "institutional_strict"],
    allowedPipelineModes: ["single", "adaptive"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true
  },
  {
    operationKey: "test_prep.rebuild_answers",
    riskLevel: "medium",
    enabledForTiers: ["paid", "admin", "institutional", "institutional_strict"],
    allowedPipelineModes: ["single", "adaptive"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true
  },
  {
    operationKey: "institutional_documents.generate",
    riskLevel: "high",
    // Abierta a docentes por decisión del Owner (PROFEA-31); la pantalla genera en modo "single".
    enabledForTiers: ["free_trial", "paid", "admin", "institutional", "institutional_strict"],
    allowedPipelineModes: ["single", "reviewed", "validated", "adaptive"],
    allowedModelAliases: ["balanced_text_current", "premium_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "institutional_document"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true
  },
  {
    operationKey: "evaluations.generate",
    riskLevel: "medium",
    enabledForTiers: ["free_trial", "paid", "institutional", "institutional_strict", "admin"],
    allowedPipelineModes: ["single", "reviewed", "validated"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current", "premium_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true,
  },
  {
    operationKey: "evaluations.analyze_results",
    riskLevel: "medium",
    enabledForTiers: ["free_trial", "paid", "institutional", "institutional_strict", "admin"],
    allowedPipelineModes: ["single", "reviewed", "validated"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current", "premium_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true,
  },
  {
    operationKey: "memory.generate",
    riskLevel: "medium",
    enabledForTiers: ["free_trial", "paid", "institutional", "institutional_strict", "admin"],
    allowedPipelineModes: ["single", "reviewed", "validated"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current", "premium_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true,
  },
  {
    operationKey: "quality_checks.run",
    riskLevel: "low",
    enabledForTiers: ["free_trial", "paid", "institutional", "institutional_strict", "admin"],
    allowedPipelineModes: ["single", "reviewed", "validated"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current", "premium_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true,
  },
  {
    operationKey: "question_bank.generate",
    riskLevel: "low",
    enabledForTiers: ["free_trial", "paid", "institutional", "institutional_strict", "admin"],
    allowedPipelineModes: ["single", "reviewed", "validated"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current", "premium_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true,
  },
  {
    operationKey: "resources.generate",
    riskLevel: "low",
    enabledForTiers: ["free_trial", "paid", "institutional", "institutional_strict", "admin"],
    allowedPipelineModes: ["single", "reviewed", "validated"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current", "premium_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true,
  },
  {
    operationKey: "style.generate",
    riskLevel: "low",
    enabledForTiers: ["free_trial", "paid", "institutional", "institutional_strict", "admin"],
    allowedPipelineModes: ["single", "reviewed", "validated"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current", "premium_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true,
  },
  {
    operationKey: "admin.ai_diagnostic",
    riskLevel: "low",
    enabledForTiers: ["free_trial", "paid", "institutional", "institutional_strict", "admin"],
    allowedPipelineModes: ["single", "reviewed", "validated"],
    allowedModelAliases: ["budget_text_current", "balanced_text_current", "premium_text_current"],
    allowedSensitivityClasses: ["public_curricular", "educational_context", "student_safe_alias"],
    limitsByTier: buildLimitsByTier(),
    requiresHumanReview: true,
    requiresAiSafety: true,
  }
];

export function listAiTierOperationPolicies(): readonly AiTierOperationPolicy[] {
  return AI_TIER_OPERATION_POLICIES;
}

export function getAiTierOperationPolicy(operationKey: AiOperationKey): AiTierOperationPolicy {
  const policy = AI_TIER_OPERATION_POLICIES.find(p => p.operationKey === operationKey);
  if (!policy) {
    throw new Error(`Policy not found for operation key: ${operationKey}`);
  }
  return policy;
}

export function getAiTierLimits(userTier: AiUserTier): AiTierLimits {
  const limits = buildLimitsByTier();
  return limits[userTier];
}

export function evaluateAiTierPolicy(request: AiTierPolicyRequest): AiTierPolicyDecision {
  const { 
    userTier, 
    operationKey, 
    requestedMode, 
    requestedModelAlias, 
    sensitivityClass,
    estimatedInputTokens,
    estimatedOutputTokens,
    estimatedCostUsd,
    requiresPremiumFinalizer,
    requiresLongDocument,
    requiresBatch
  } = request;
  
  let policy: AiTierOperationPolicy;
  try {
    policy = getAiTierOperationPolicy(operationKey);
  } catch (e) {
    return {
      allowed: false,
      code: "operation_not_allowed",
      reason: "Operation policy not found.",
      operationKey,
      userTier,
      requiresHumanReview: true,
      requiresAiSafety: true,
      warnings: []
    };
  }

  // Blocked pending AI safety check
  if (policy.blockedReason === "blocked_pending_ai_safety" && userTier !== "admin") {
    return {
      allowed: false,
      code: "blocked_pending_ai_safety",
      reason: "This operation is temporarily blocked pending AI Safety implementation.",
      operationKey,
      userTier,
      requiresHumanReview: true,
      requiresAiSafety: true,
      warnings: []
    };
  }

  if (!policy.enabledForTiers.includes(userTier)) {
    return {
      allowed: false,
      code: "tier_not_allowed",
      reason: "Operation not allowed for this tier.",
      operationKey,
      userTier,
      requiresHumanReview: true,
      requiresAiSafety: true,
      warnings: []
    };
  }

  if (requestedMode && !policy.allowedPipelineModes.includes(requestedMode)) {
    return {
      allowed: false,
      code: "pipeline_mode_not_allowed",
      reason: "Requested pipeline mode not allowed for this operation.",
      operationKey,
      userTier,
      requiresHumanReview: true,
      requiresAiSafety: true,
      warnings: []
    };
  }

  if (requestedModelAlias && !policy.allowedModelAliases.includes(requestedModelAlias)) {
    return {
      allowed: false,
      code: "model_alias_not_allowed",
      reason: "Requested model alias not allowed for this operation.",
      operationKey,
      userTier,
      requiresHumanReview: true,
      requiresAiSafety: true,
      warnings: []
    };
  }

  if (sensitivityClass && !policy.allowedSensitivityClasses.includes(sensitivityClass)) {
    return {
      allowed: false,
      code: "sensitivity_not_allowed",
      reason: "Requested sensitivity class not allowed for this operation.",
      operationKey,
      userTier,
      requiresHumanReview: true,
      requiresAiSafety: true,
      warnings: []
    };
  }

  const limits = policy.limitsByTier[userTier];
  if (!limits) {
    return {
      allowed: false,
      code: "tier_not_allowed",
      reason: "Limits not defined for this tier.",
      operationKey,
      userTier,
      requiresHumanReview: true,
      requiresAiSafety: true,
      warnings: []
    };
  }

  if (requiresPremiumFinalizer && !limits.allowPremiumFinalizer) {
    return {
      allowed: false,
      code: "premium_finalizer_not_allowed",
      reason: "Premium finalizer not allowed for this tier.",
      operationKey,
      userTier,
      requiresHumanReview: true,
      requiresAiSafety: true,
      warnings: []
    };
  }

  if (requiresLongDocument && !limits.allowLongDocuments) {
    return {
      allowed: false,
      code: "document_too_large",
      reason: "Long documents not allowed for this tier.",
      operationKey,
      userTier,
      requiresHumanReview: true,
      requiresAiSafety: true,
      warnings: []
    };
  }

  if (requiresBatch && !limits.allowBatch) {
    return {
      allowed: false,
      code: "batch_not_allowed",
      reason: "Batch operations not allowed for this tier.",
      operationKey,
      userTier,
      requiresHumanReview: true,
      requiresAiSafety: true,
      warnings: []
    };
  }

  if (estimatedInputTokens !== undefined && estimatedInputTokens > limits.maxInputTokens) {
    return {
      allowed: false,
      code: "estimated_tokens_exceed_limit",
      reason: "Estimated input tokens exceed tier limits.",
      operationKey,
      userTier,
      requiresHumanReview: true,
      requiresAiSafety: true,
      warnings: []
    };
  }

  if (estimatedOutputTokens !== undefined && estimatedOutputTokens > limits.maxOutputTokens) {
    return {
      allowed: false,
      code: "estimated_tokens_exceed_limit",
      reason: "Estimated output tokens exceed tier limits.",
      operationKey,
      userTier,
      requiresHumanReview: true,
      requiresAiSafety: true,
      warnings: []
    };
  }

  if (estimatedCostUsd !== undefined && estimatedCostUsd > limits.maxEstimatedCostUsd) {
    return {
      allowed: false,
      code: "estimated_cost_exceeds_limit",
      reason: "Estimated cost exceeds tier limits.",
      operationKey,
      userTier,
      requiresHumanReview: true,
      requiresAiSafety: true,
      warnings: []
    };
  }

  return {
    allowed: true,
    code: "allowed",
    reason: "Operation allowed.",
    operationKey,
    userTier,
    effectivePipelineMode: requestedMode || policy.allowedPipelineModes[0],
    effectiveModelAlias: requestedModelAlias || policy.allowedModelAliases[0],
    limits,
    requiresHumanReview: true,
    requiresAiSafety: true,
    warnings: []
  };
}

export function assertAiTierPolicyAllowed(request: AiTierPolicyRequest): AiTierPolicyDecision {
  const decision = evaluateAiTierPolicy(request);
  if (!decision.allowed) {
    throw new Error(`AI Operation Blocked: ${decision.code}`);
  }
  return decision;
}

export function listAllowedOperationsForTier(userTier: AiUserTier): readonly AiOperationKey[] {
  const allowedKeys: AiOperationKey[] = [];
  for (const policy of AI_TIER_OPERATION_POLICIES) {
    // blocked_pending_ai_safety blocks it for non-admins entirely
    if (policy.blockedReason === "blocked_pending_ai_safety" && userTier !== "admin") {
      continue;
    }
    if (policy.enabledForTiers.includes(userTier)) {
      allowedKeys.push(policy.operationKey);
    }
  }
  return allowedKeys;
}

export function listBlockedOperationsForTier(userTier: AiUserTier): readonly AiOperationKey[] {
  const allKeys = AI_TIER_OPERATION_POLICIES.map(p => p.operationKey);
  const allowedKeys = new Set(listAllowedOperationsForTier(userTier));
  return allKeys.filter(k => !allowedKeys.has(k));
}

export function validateAiTierPolicyRegistry(): readonly string[] {
  const errors: string[] = [];
  const validAliases = new Set(AI_MODEL_ALIAS_REGISTRY.map(a => a.alias));
  
  // Needs to match all known operation keys.
  // In our case we assume the array defined here is the source of truth, or we could import ALL_KEYS from operation-keys.ts
  const mappedKeys = new Set<string>();
  
  for (const policy of AI_TIER_OPERATION_POLICIES) {
    if (mappedKeys.has(policy.operationKey)) {
      errors.push(`Duplicate policy for operation key: ${policy.operationKey}`);
    }
    mappedKeys.add(policy.operationKey);
    
    if (policy.enabledForTiers.length === 0) {
      errors.push(`enabledForTiers is empty for: ${policy.operationKey}`);
    }
    
    if (policy.allowedPipelineModes.length === 0) {
      errors.push(`allowedPipelineModes is empty for: ${policy.operationKey}`);
    }
    
    if (policy.allowedModelAliases.length === 0) {
      errors.push(`allowedModelAliases is empty for: ${policy.operationKey}`);
    } else {
      for (const alias of policy.allowedModelAliases) {
        if (!validAliases.has(alias)) {
          errors.push(`Invalid model alias ${alias} in policy: ${policy.operationKey}`);
        }
      }
    }
    
    if (policy.allowedSensitivityClasses.length === 0) {
      errors.push(`allowedSensitivityClasses is empty for: ${policy.operationKey}`);
    }
    
    for (const tier of policy.enabledForTiers) {
      if (!policy.limitsByTier[tier]) {
        errors.push(`limitsByTier missing for enabled tier ${tier} in policy: ${policy.operationKey}`);
      } else {
        const limits = policy.limitsByTier[tier]!;
        if (limits.maxInputTokens <= 0) errors.push(`maxInputTokens must be > 0 in tier ${tier} for ${policy.operationKey}`);
        if (limits.maxOutputTokens <= 0) errors.push(`maxOutputTokens must be > 0 in tier ${tier} for ${policy.operationKey}`);
        if (limits.maxEstimatedCostUsd < 0) errors.push(`maxEstimatedCostUsd must be >= 0 in tier ${tier} for ${policy.operationKey}`);
        if (limits.maxPipelineSteps < 1) errors.push(`maxPipelineSteps must be >= 1 in tier ${tier} for ${policy.operationKey}`);
      }
    }
    
    if (policy.requiresHumanReview !== true) {
      errors.push(`requiresHumanReview must be true in policy: ${policy.operationKey}`);
    }
    
    if (policy.requiresAiSafety !== true) {
      errors.push(`requiresAiSafety must be true in policy: ${policy.operationKey}`);
    }
  }
  
  // Note: we're not statically validating that EVERY single operation key defined in operation-keys.ts is mapped here, 
  // but we assume they are. In the test we will enforce it strictly.
  
  return errors;
}
