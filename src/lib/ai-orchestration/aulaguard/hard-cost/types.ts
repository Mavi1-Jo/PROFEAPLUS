export type AulaGuardHardCostMode =
  | "simulate"
  | "enforce";

export type AulaGuardHardCostDecision =
  | "allow"
  | "allow_bounded"
  | "deny";

export type AulaGuardReservationStatus =
  | "reserved"
  | "settled"
  | "released"
  | "expired";

export type AulaGuardSettlementOutcome =
  | "success"
  | "cancelled_before_provider"
  | "provider_error_no_usable_output"
  | "timeout_no_usable_output"
  | "partial_usable_output"
  | "internal_error"
  | "expired";

export type AulaGuardHardCostReasonCode =
  | "within_operation_policy"
  | "bounded_by_operation_policy"
  | "missing_server_policy"
  | "invalid_cost_guard_input"
  | "plan_not_allowed"
  | "operation_not_allowed"
  | "input_limit_exceeded"
  | "output_limit_bounded"
  | "file_limit_exceeded"
  | "page_limit_exceeded"
  | "image_limit_exceeded"
  | "request_cost_limit_exceeded"
  | "insufficient_capacity"
  | "concurrent_operation_limit"
  | "duplicate_request_in_progress"
  | "duplicate_request_completed"
  | "burst_limit_exceeded"
  | "hourly_limit_exceeded"
  | "daily_limit_exceeded"
  | "monthly_limit_exceeded"
  | "tenant_budget_exceeded"
  | "global_budget_exceeded"
  | "provider_circuit_open"
  | "kill_switch_active"
  | "retry_not_allowed"
  | "reservation_created"
  | "reservation_reused"
  | "reservation_released"
  | "reservation_settled"
  | "reservation_expired"
  | "estimator_drift_detected";

export type AulaGuardHardCostMessageKey =
  | "generation_bounded"
  | "capacity_insufficient"
  | "generation_in_progress"
  | "temporary_usage_limit"
  | "service_temporarily_limited"
  | "retry_not_available";

export interface AulaGuardHardCostInput {
  requestId: string;
  idempotencyKey: string;

  userKey: string;
  tenantKey?: string;

  operationKey: string;
  planTier: string;

  inputCharacters: number;
  requestedOutputUnits: number;

  fileCount: number;
  totalPages: number;
  imageCount: number;

  estimatedCostUnits: number;
  availableCapacityUnits: number;

  retryCount: number;

  nowMs: number;

  usageSnapshot: {
    activeReservations: number;
    requestsInBurstWindow: number;
    requestsInHourlyWindow: number;
    consumedUnitsToday: number;
    consumedUnitsThisMonth: number;
    tenantConsumedUnitsToday?: number;
    globalConsumedUnitsToday?: number;
  };

  controls: {
    killSwitchActive: boolean;
    providerCircuitOpen: boolean;
    tenantBudgetLimitUnits?: number;
    globalBudgetLimitUnits?: number;
  };
}

export interface AulaGuardHardCostResult {
  mode: AulaGuardHardCostMode;
  decision: AulaGuardHardCostDecision;

  reasonCodes: AulaGuardHardCostReasonCode[];
  messageKey: AulaGuardHardCostMessageKey | null;

  providerMayBeCalled: boolean;
  providerWasCalled: false;

  reservationRequired: boolean;
  maximumReservableUnits: number;
  estimatedBillableUnits: number;
  boundedOutputUnits: number;

  existingReservationId: string | null;

  containsRawInput: false;

  safeMetrics: {
    inputCharacters: number;
    requestedOutputUnits: number;
    boundedOutputUnits: number;
    estimatedCostUnits: number;
    availableCapacityUnits: number;
    activeReservations: number;
  };
}

export const DEFAULT_HARD_COST_GUARD_MODE: AulaGuardHardCostMode = "simulate";
