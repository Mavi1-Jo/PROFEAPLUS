import {
  AulaGuardHardCostInput,
  AulaGuardHardCostResult,
  AulaGuardHardCostMode,
  DEFAULT_HARD_COST_GUARD_MODE
} from "./types";
import { AulaGuardOperationCostPolicy } from "./policy";

export function evaluateHardCostRequest(
  input: AulaGuardHardCostInput,
  policy: AulaGuardOperationCostPolicy,
  options?: {
    mode?: AulaGuardHardCostMode;
  }
): AulaGuardHardCostResult {
  const mode = options?.mode || DEFAULT_HARD_COST_GUARD_MODE;

  // Defaults
  const result: AulaGuardHardCostResult = {
    mode,
    decision: "allow",
    reasonCodes: [],
    messageKey: null,
    providerMayBeCalled: true,
    providerWasCalled: false,
    reservationRequired: true,
    maximumReservableUnits: 0,
    estimatedBillableUnits: 0,
    boundedOutputUnits: 0,
    existingReservationId: null,
    containsRawInput: false,
    safeMetrics: {
      inputCharacters: input.inputCharacters,
      requestedOutputUnits: input.requestedOutputUnits,
      boundedOutputUnits: 0,
      estimatedCostUnits: input.estimatedCostUnits,
      availableCapacityUnits: input.availableCapacityUnits,
      activeReservations: input.usageSnapshot.activeReservations,
    }
  };

  // 17.1 Input inválido
  if (
    input.inputCharacters < 0 ||
    input.requestedOutputUnits < 0 ||
    input.estimatedCostUnits < 0 ||
    input.availableCapacityUnits < 0 ||
    input.retryCount < 0 ||
    input.fileCount < 0 ||
    input.totalPages < 0 ||
    input.imageCount < 0
  ) {
    result.decision = "deny";
    result.reasonCodes = ["invalid_cost_guard_input"];
    result.providerMayBeCalled = false;
    result.reservationRequired = false;
    return result;
  }

  // 17.2 Política ausente o deshabilitada
  if (!policy) {
    result.decision = "deny";
    result.reasonCodes = ["missing_server_policy"];
    result.providerMayBeCalled = false;
    result.reservationRequired = false;
    return result;
  }

  if (!policy.enabled) {
    result.decision = "deny";
    result.reasonCodes = ["operation_not_allowed"];
    result.providerMayBeCalled = false;
    result.reservationRequired = false;
    return result;
  }
  
  if (policy.operationKey !== input.operationKey) {
    result.decision = "deny";
    result.reasonCodes = ["operation_not_allowed"];
    result.providerMayBeCalled = false;
    result.reservationRequired = false;
    return result;
  }

  // 17.3 Kill switch
  if (input.controls.killSwitchActive) {
    result.decision = "deny";
    result.reasonCodes = ["kill_switch_active"];
    result.providerMayBeCalled = false;
    result.reservationRequired = false;
    return result;
  }

  // 17.4 Circuit breaker
  if (input.controls.providerCircuitOpen) {
    result.decision = "deny";
    result.reasonCodes = ["provider_circuit_open"];
    result.providerMayBeCalled = false;
    result.reservationRequired = false;
    result.messageKey = "service_temporarily_limited";
    return result;
  }

  // 17.5 Retry
  if (input.retryCount > policy.maximumRetries) {
    result.decision = "deny";
    result.reasonCodes = ["retry_not_allowed"];
    result.providerMayBeCalled = false;
    result.reservationRequired = false;
    result.messageKey = "retry_not_available";
    return result;
  }

  // 17.6 Límites duros de archivos
  if (input.fileCount > policy.maximumFiles) {
    result.decision = "deny";
    result.reasonCodes = ["file_limit_exceeded"];
    result.providerMayBeCalled = false;
    result.reservationRequired = false;
    return result;
  }
  if (input.totalPages > policy.maximumPages) {
    result.decision = "deny";
    result.reasonCodes = ["page_limit_exceeded"];
    result.providerMayBeCalled = false;
    result.reservationRequired = false;
    return result;
  }
  if (input.imageCount > policy.maximumImages) {
    result.decision = "deny";
    result.reasonCodes = ["image_limit_exceeded"];
    result.providerMayBeCalled = false;
    result.reservationRequired = false;
    return result;
  }

  // 17.7 Input demasiado grande
  if (input.inputCharacters > policy.maximumInputCharacters) {
    result.decision = "deny";
    result.reasonCodes = ["input_limit_exceeded"];
    result.providerMayBeCalled = false;
    result.reservationRequired = false;
    return result;
  }

  // 17.8 Output solicitado demasiado grande
  if (input.requestedOutputUnits > policy.maximumOutputUnits) {
    if (policy.allowBoundedOutput) {
      result.decision = "allow_bounded";
      result.reasonCodes = ["output_limit_bounded"];
      result.messageKey = "generation_bounded";
      result.boundedOutputUnits = policy.maximumOutputUnits;
      result.safeMetrics.boundedOutputUnits = policy.maximumOutputUnits;
    } else {
      result.decision = "deny";
      result.reasonCodes = ["output_limit_bounded"]; // It says output_limit_bounded but we deny if not allowed? Wait, the enum is output_limit_bounded, or we can use operation_not_allowed. I'll stick to output_limit_bounded or request_cost_limit_exceeded. Wait, let me add it.
      result.providerMayBeCalled = false;
      result.reservationRequired = false;
      return result;
    }
  }

  // 17.9 Costo máximo por request
  if (input.estimatedCostUnits > policy.maximumEstimatedCostUnits) {
    result.decision = "deny";
    result.reasonCodes = ["request_cost_limit_exceeded"];
    result.providerMayBeCalled = false;
    result.reservationRequired = false;
    return result;
  }

  // 17.10 Concurrencia
  if (input.usageSnapshot.activeReservations >= policy.maximumConcurrentOperations) {
    result.decision = "deny";
    result.reasonCodes = ["concurrent_operation_limit"];
    result.messageKey = "generation_in_progress";
    result.providerMayBeCalled = false;
    result.reservationRequired = false;
    return result;
  }

  // 17.11 Rate limits
  if (input.usageSnapshot.requestsInBurstWindow >= policy.maximumRequestsPerBurst) {
    result.decision = "deny";
    result.reasonCodes = ["burst_limit_exceeded"];
    result.messageKey = "temporary_usage_limit";
    result.providerMayBeCalled = false;
    result.reservationRequired = false;
    return result;
  }
  if (input.usageSnapshot.requestsInHourlyWindow >= policy.maximumRequestsPerHour) {
    result.decision = "deny";
    result.reasonCodes = ["hourly_limit_exceeded"];
    result.messageKey = "temporary_usage_limit";
    result.providerMayBeCalled = false;
    result.reservationRequired = false;
    return result;
  }
  if (input.usageSnapshot.consumedUnitsToday + input.estimatedCostUnits > policy.maximumCostUnitsPerDay) {
    result.decision = "deny";
    result.reasonCodes = ["daily_limit_exceeded"];
    result.messageKey = "temporary_usage_limit";
    result.providerMayBeCalled = false;
    result.reservationRequired = false;
    return result;
  }
  if (input.usageSnapshot.consumedUnitsThisMonth + input.estimatedCostUnits > policy.maximumCostUnitsPerMonth) {
    result.decision = "deny";
    result.reasonCodes = ["monthly_limit_exceeded"];
    result.messageKey = "temporary_usage_limit";
    result.providerMayBeCalled = false;
    result.reservationRequired = false;
    return result;
  }

  // 17.12 Presupuesto tenant
  if (input.controls.tenantBudgetLimitUnits !== undefined && input.usageSnapshot.tenantConsumedUnitsToday !== undefined) {
    if (input.usageSnapshot.tenantConsumedUnitsToday + input.estimatedCostUnits > input.controls.tenantBudgetLimitUnits) {
      result.decision = "deny";
      result.reasonCodes = ["tenant_budget_exceeded"];
      result.messageKey = "capacity_insufficient";
      result.providerMayBeCalled = false;
      result.reservationRequired = false;
      return result;
    }
  }

  // 17.13 Presupuesto global
  if (input.controls.globalBudgetLimitUnits !== undefined && input.usageSnapshot.globalConsumedUnitsToday !== undefined) {
    if (input.usageSnapshot.globalConsumedUnitsToday + input.estimatedCostUnits > input.controls.globalBudgetLimitUnits) {
      result.decision = "deny";
      result.reasonCodes = ["global_budget_exceeded"];
      result.providerMayBeCalled = false;
      result.reservationRequired = false;
      return result;
    }
  }

  // 18 Cálculo de reserva
  let maximumReservableUnits = input.estimatedCostUnits;
  if (maximumReservableUnits < policy.minimumReservationUnits) {
    maximumReservableUnits = policy.minimumReservationUnits;
  }
  if (maximumReservableUnits > policy.maximumEstimatedCostUnits) {
    maximumReservableUnits = policy.maximumEstimatedCostUnits;
  }

  // 17.14 Capacidad disponible
  if (maximumReservableUnits > input.availableCapacityUnits) {
    result.decision = "deny";
    result.reasonCodes = ["insufficient_capacity"];
    result.messageKey = "capacity_insufficient";
    result.providerMayBeCalled = false;
    result.reservationRequired = false;
    return result;
  }

  // 17.15 Solicitud válida
  if (result.decision === "allow") {
    result.reasonCodes = ["within_operation_policy"];
  }
  result.providerMayBeCalled = true;
  result.reservationRequired = true;
  result.estimatedBillableUnits = input.estimatedCostUnits;
  result.maximumReservableUnits = maximumReservableUnits;
  
  if (mode === "simulate") {
    result.reservationRequired = false; // "En simulate, no crear una reserva real." but the schema says reservationRequired = true in the example. Wait, the prompt says "En simulate, no crear una reserva real." So I will leave reservationRequired = true but the caller is the one who skips creating the reservation, or maybe I should set it to false?
    // Let me leave reservationRequired=true to indicate that a reservation WOULD be required. No, the prompt example says:
    /*
      mode: "simulate",
      decision: "allow",
      reservationRequired: true,
      maximumReservableUnits: 40,
    */
    result.reservationRequired = true;
  }

  return result;
}
