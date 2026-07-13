export type AulaGuardIntegrationMode =
  | "observe_only"
  | "enforce";

export type AulaGuardRuntimePlanStatus =
  | "resolved"
  | "missing"
  | "unsupported";

export type AulaGuardRuntimeUsageStatus =
  | "complete"
  | "partial"
  | "unavailable";

export type AulaGuardOperationSource =
  | "structured_operation"
  | "free_text"
  | "open_instruction"
  | "file_text";

export interface AulaGuardServerOperationContext {
  requestId: string;
  idempotencyKey: string;

  userKey: string;
  tenantKey?: string;

  operationKey: string;
  moduleKey?: string;

  planTier?: string;
  planStatus: AulaGuardRuntimePlanStatus;

  source: AulaGuardOperationSource;

  userText?: string;
  subject?: string;
  courseLevel?: string;
  teachingContext?: string;

  fileMetadata?: {
    fileCount: number;
    totalCharacters: number;
    totalPages: number;
    imageCount: number;
  };

  requestedOutputUnits?: number;
  estimatedCostUnits?: number;
  availableCapacityUnits?: number;

  usageStatus: AulaGuardRuntimeUsageStatus;

  usageSnapshot?: {
    activeReservations: number;
    requestsInBurstWindow: number;
    requestsInHourlyWindow: number;
    consumedUnitsToday: number;
    consumedUnitsThisMonth: number;
    tenantConsumedUnitsToday?: number;
    globalConsumedUnitsToday?: number;
  };

  controls?: {
    killSwitchActive: boolean;
    providerCircuitOpen: boolean;
    tenantBudgetLimitUnits?: number;
    globalBudgetLimitUnits?: number;
  };

  retryCount: number;
  nowMs: number;
}

import { AulaGuardResult } from "../types";
import { AulaGuardHardCostResult } from "../hard-cost/types";

export type AulaGuardIntegrationWarning =
  | "plan_context_missing"
  | "usage_context_partial"
  | "usage_context_unavailable"
  | "operation_policy_missing"
  | "operation_not_in_manifest"
  | "legacy_direct_entrypoint"
  | "observe_only_decision_not_enforced";

export interface AulaGuardIntegratedPreflightResult {
  mode: AulaGuardIntegrationMode;

  operationKey: string;
  planTier: string | null;

  planStatus: AulaGuardRuntimePlanStatus;
  usageStatus: AulaGuardRuntimeUsageStatus;

  scopeResult: AulaGuardResult;
  hardCostResult: AulaGuardHardCostResult | null;

  providerExecutionAllowedByCurrentMode: boolean;
  providerWasCalledByAulaGuard: false;

  containsRawInput: false;
  exposedToClient: false;

  integrationWarnings: AulaGuardIntegrationWarning[];
}
