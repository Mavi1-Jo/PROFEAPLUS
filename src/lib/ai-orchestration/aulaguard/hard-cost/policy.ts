export interface AulaGuardOperationCostPolicy {
  policyVersion: string;
  planTier: string;
  operationKey: string;

  enabled: boolean;

  maximumInputCharacters: number;
  maximumOutputUnits: number;

  maximumFiles: number;
  maximumPages: number;
  maximumImages: number;

  maximumEstimatedCostUnits: number;
  minimumReservationUnits: number;

  maximumRetries: number;
  timeoutMs: number;

  maximumConcurrentOperations: number;

  burstWindowMs: number;
  maximumRequestsPerBurst: number;

  hourlyWindowMs: number;
  maximumRequestsPerHour: number;

  dailyWindowMs: number;
  maximumCostUnitsPerDay: number;

  monthlyWindowMs: number;
  maximumCostUnitsPerMonth: number;

  reservationTtlMs: number;

  allowBoundedOutput: boolean;
}
