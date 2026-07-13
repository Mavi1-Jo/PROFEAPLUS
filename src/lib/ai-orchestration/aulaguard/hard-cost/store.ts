import { AulaGuardReservationStatus } from "./types";

export interface AulaGuardUsageReservation {
  reservationId: string;
  requestId: string;
  idempotencyKey: string;

  userKey: string;
  tenantKey?: string;

  operationKey: string;
  planTier: string;

  reservedUnits: number;
  settledUnits: number;
  releasedUnits: number;

  status: AulaGuardReservationStatus;

  createdAtMs: number;
  expiresAtMs: number;
  settledAtMs: number | null;
  releasedAtMs: number | null;
}

export interface AulaGuardAtomicReservationInput {
  reservationId: string;
  requestId: string;
  idempotencyKey: string;

  userKey: string;
  tenantKey?: string;

  operationKey: string;
  planTier: string;

  reservedUnits: number;

  nowMs: number;
  ttlMs: number;
}

export interface AulaGuardAtomicReservationResult {
  success: boolean;
  reservation: AulaGuardUsageReservation | null;
  reason: "created" | "already_exists" | "insufficient_capacity";
}

export interface AulaGuardSettlementInput {
  reservationId: string;
  idempotencyKey: string;
  userKey: string;
  settledUnits: number;
  releasedUnits: number;
  nowMs: number;
}

export interface AulaGuardReleaseInput {
  reservationId: string;
  idempotencyKey: string;
  userKey: string;
  nowMs: number;
}

export interface AulaGuardHardCostStore {
  findByIdempotencyKey(input: {
    userKey: string;
    operationKey: string;
    idempotencyKey: string;
  }): Promise<AulaGuardUsageReservation | null>;

  reserveAtomic(input: AulaGuardAtomicReservationInput):
    Promise<AulaGuardAtomicReservationResult>;

  settleAtomic(input: AulaGuardSettlementInput):
    Promise<AulaGuardUsageReservation>;

  releaseAtomic(input: AulaGuardReleaseInput):
    Promise<AulaGuardUsageReservation>;

  expireReservations(input: {
    nowMs: number;
  }): Promise<number>;
}
