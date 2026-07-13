import { AulaGuardOperationManifestEntry } from "./operation-manifest";
import { AulaGuardOperationCostPolicy } from "../hard-cost/policy";
import { getAiTierOperationPolicy, getAiTierLimits } from "../../tier-policy";
import { AiOperationKey } from "../../operation-keys";
import { AiUserTier } from "../../types";

export function resolveAulaGuardPlanPolicy(input: {
  planTier: string;
  operationKey: string;
  operation: AulaGuardOperationManifestEntry;
}): AulaGuardOperationCostPolicy | null {
  try {
    const userTier = input.planTier as AiUserTier;
    
    // Convert generic operationKey to the specific AiOperationKey if possible,
    // actually they might not exactly match (e.g. `test_prep_suggest_blueprint` vs `test_prep.suggest_blueprint`).
    // So we need to map it.
    let mappedOperationKey = input.operationKey.replace(/_/g, ".");
    if (input.operationKey === "monthly_planning_analyze") mappedOperationKey = "monthly_planning.analyze_document";
    if (input.operationKey === "monthly_planning_generate_materials") mappedOperationKey = "monthly_planning.generate_weeks";
    
    const policy = getAiTierOperationPolicy(mappedOperationKey as AiOperationKey);
    const limits = policy.limitsByTier[userTier];

    if (!limits) {
      return null;
    }

    return {
      policyVersion: "1.0",
      planTier: userTier,
      operationKey: input.operationKey,
      
      enabled: policy.enabledForTiers.includes(userTier),
      
      maximumInputCharacters: limits.maxInputTokens * 4, // Approx 4 chars per token
      maximumOutputUnits: limits.maxOutputTokens,
      
      maximumFiles: limits.allowLongDocuments ? 5 : 1,
      maximumPages: limits.allowLongDocuments ? 50 : 5,
      maximumImages: 0, // Not explicitly defined in legacy
      
      maximumEstimatedCostUnits: limits.maxEstimatedCostUsd * 100, // Convert to cents? No, just raw units.
      minimumReservationUnits: 1,
      
      maximumRetries: 3,
      timeoutMs: 60000,
      
      maximumConcurrentOperations: userTier === "free_trial" ? 1 : 5,
      
      burstWindowMs: 60000,
      maximumRequestsPerBurst: userTier === "free_trial" ? 5 : 20,
      
      hourlyWindowMs: 3600000,
      maximumRequestsPerHour: userTier === "free_trial" ? 20 : 100,
      
      dailyWindowMs: 86400000,
      maximumCostUnitsPerDay: userTier === "free_trial" ? 1000 : 10000,
      
      monthlyWindowMs: 2592000000,
      maximumCostUnitsPerMonth: userTier === "free_trial" ? 5000 : 50000,
      
      reservationTtlMs: 120000,
      
      allowBoundedOutput: true,
    };
  } catch (e) {
    return null;
  }
}
