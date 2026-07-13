import { AulaGuardSettlementOutcome } from "./types";

export interface CalculateSettlementInput {
  outcome: AulaGuardSettlementOutcome;
  reservedUnits: number;
  actualCostUnits: number;
  usableOutputConfirmed: boolean;
}

export interface SettlementCalculation {
  settledUnits: number;
  releasedUnits: number;
  reasonCode?: "estimator_drift_detected";
}

export function calculateSettlement(input: CalculateSettlementInput): SettlementCalculation {
  if (
    input.outcome === "cancelled_before_provider" ||
    input.outcome === "internal_error" ||
    input.outcome === "timeout_no_usable_output" ||
    input.outcome === "expired" ||
    input.outcome === "provider_error_no_usable_output"
  ) {
    return {
      settledUnits: 0,
      releasedUnits: input.reservedUnits,
    };
  }

  if (input.outcome === "partial_usable_output" && !input.usableOutputConfirmed) {
    return {
      settledUnits: 0,
      releasedUnits: input.reservedUnits,
    };
  }

  let finalCost = input.actualCostUnits;
  let reasonCode: "estimator_drift_detected" | undefined;

  if (finalCost > input.reservedUnits) {
    // Estimator drift detected - absorb difference, max bill is reservedUnits
    finalCost = input.reservedUnits;
    reasonCode = "estimator_drift_detected";
  }

  return {
    settledUnits: finalCost,
    releasedUnits: input.reservedUnits - finalCost,
    reasonCode,
  };
}
