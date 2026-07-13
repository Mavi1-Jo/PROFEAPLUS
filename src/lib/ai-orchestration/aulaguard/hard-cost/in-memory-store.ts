import {
  AulaGuardHardCostStore,
  AulaGuardUsageReservation,
  AulaGuardAtomicReservationInput,
  AulaGuardAtomicReservationResult,
  AulaGuardSettlementInput,
  AulaGuardReleaseInput
} from "./store";

export class InMemoryHardCostStore implements AulaGuardHardCostStore {
  private reservations: Map<string, AulaGuardUsageReservation> = new Map();

  async findByIdempotencyKey(input: {
    userKey: string;
    operationKey: string;
    idempotencyKey: string;
  }): Promise<AulaGuardUsageReservation | null> {
    const key = `${input.userKey}:${input.operationKey}:${input.idempotencyKey}`;
    return this.reservations.get(key) || null;
  }

  async reserveAtomic(
    input: AulaGuardAtomicReservationInput
  ): Promise<AulaGuardAtomicReservationResult> {
    const key = `${input.userKey}:${input.operationKey}:${input.idempotencyKey}`;

    if (this.reservations.has(key)) {
      return {
        success: false,
        reservation: this.reservations.get(key) || null,
        reason: "already_exists",
      };
    }

    const reservation: AulaGuardUsageReservation = {
      reservationId: input.reservationId,
      requestId: input.requestId,
      idempotencyKey: input.idempotencyKey,
      userKey: input.userKey,
      tenantKey: input.tenantKey,
      operationKey: input.operationKey,
      planTier: input.planTier,
      reservedUnits: input.reservedUnits,
      settledUnits: 0,
      releasedUnits: 0,
      status: "reserved",
      createdAtMs: input.nowMs,
      expiresAtMs: input.nowMs + input.ttlMs,
      settledAtMs: null,
      releasedAtMs: null,
    };

    this.reservations.set(key, reservation);
    this.reservations.set(input.reservationId, reservation); // Allow lookup by both

    return {
      success: true,
      reservation,
      reason: "created",
    };
  }

  async settleAtomic(
    input: AulaGuardSettlementInput
  ): Promise<AulaGuardUsageReservation> {
    const reservation = this.reservations.get(input.reservationId);

    if (!reservation) {
      throw new Error("Reservation not found");
    }

    if (reservation.status !== "reserved") {
      if (reservation.status === "settled" && reservation.settledUnits === input.settledUnits) {
        return reservation; // Idempotent
      }
      throw new Error(`Invalid state transition: Cannot settle reservation in state ${reservation.status}`);
    }

    reservation.status = "settled";
    reservation.settledUnits = input.settledUnits;
    reservation.releasedUnits = input.releasedUnits;
    reservation.settledAtMs = input.nowMs;

    return reservation;
  }

  async releaseAtomic(
    input: AulaGuardReleaseInput
  ): Promise<AulaGuardUsageReservation> {
    const reservation = this.reservations.get(input.reservationId);

    if (!reservation) {
      throw new Error("Reservation not found");
    }

    if (reservation.status !== "reserved") {
      throw new Error(`Invalid state transition: Cannot release reservation in state ${reservation.status}`);
    }

    reservation.status = "released";
    reservation.releasedUnits = reservation.reservedUnits;
    reservation.releasedAtMs = input.nowMs;

    return reservation;
  }

  async expireReservations(input: { nowMs: number }): Promise<number> {
    let expiredCount = 0;
    for (const reservation of Array.from(this.reservations.values())) {
      if (reservation.status === "reserved" && input.nowMs >= reservation.expiresAtMs) {
        reservation.status = "expired";
        expiredCount++;
      }
    }
    return expiredCount;
  }
}
