/**
 * @file budget-guard.ts
 * @description Operational budget circuit breaker & atomic cost reservation guard.
 *              Prevents concurrent overspend, respects development $5 cap, and guarantees
 *              zero-cost jobs are never blocked.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  AIORCH_BUDGET_CHECK_BEFORE_EXTERNAL_WORK,
  BUDGET_EXHAUSTED_EXTERNAL_WORK_ALLOWED,
  CONCURRENT_BUDGET_RESERVATION_OVERRUN_ALLOWED,
  ZERO_EXTERNAL_COST_JOB_BLOCKED_BY_PROVIDER_BUDGET,
} from "./types";

export interface BudgetReservationResult {
  readonly reserved: boolean;
  readonly reservationId: string | null;
  readonly remainingBudgetUsd: number;
  readonly rejectionReason: string | null;
}

export class ControlPlaneBudgetGuard {
  // In-memory budget simulator for fast isolated unit tests
  private memoryMonthlyBudgetUsd: number = 5.0; // Development cap
  private memorySpentUsd: number = 0;
  private memoryActiveReservations = new Map<string, number>();
  private memoryDispatchedReservations = new Set<string>();

  constructor(private readonly client?: SupabaseClient) {}

  /**
   * Configures simulated in-memory budget for unit testing.
   */
  setSimulatedBudget(monthlyBudgetUsd: number, spentUsd = 0): void {
    this.memoryMonthlyBudgetUsd = monthlyBudgetUsd;
    this.memorySpentUsd = spentUsd;
    this.memoryActiveReservations.clear();
    this.memoryDispatchedReservations.clear();
  }

  /**
   * Atomically reserves budget for a scheduled job.
   * If estimatedCostUsd <= 0, unconditionally returns reserved = true.
   */
  async reserveBudget(
    environment: string,
    workerId: string,
    runId: string | null,
    estimatedCostUsd: number,
    reservationTtlSeconds = 120
  ): Promise<BudgetReservationResult> {
    // Invariant: Zero-cost jobs are never blocked by external provider budget
    if (estimatedCostUsd <= 0) {
      return Object.freeze({
        reserved: true,
        reservationId: null,
        remainingBudgetUsd: 999999.0,
        rejectionReason: null,
      });
    }

    // 1. Database-backed atomic reservation RPC
    if (this.client) {
      const { data, error } = await this.client.rpc("reserve_control_plane_budget_rpc", {
        p_environment: environment,
        p_worker_id: workerId,
        p_run_id: runId,
        p_amount_usd: estimatedCostUsd,
        p_reservation_ttl_seconds: reservationTtlSeconds,
      });

      if (error) {
        throw new Error(`FAILED_TO_RESERVE_BUDGET_RPC: ${error.message}`);
      }

      const row = Array.isArray(data) ? data[0] : data;
      if (!row) {
        throw new Error("EMPTY_BUDGET_RPC_RESPONSE");
      }

      return Object.freeze({
        reserved: Boolean(row.reserved),
        reservationId: row.reservation_id ?? null,
        remainingBudgetUsd: Number(row.remaining_budget_usd),
        rejectionReason: row.rejection_reason ?? null,
      });
    }

    // 2. In-memory atomic reservation simulation
    let activeReservedTotal = 0;
    for (const amt of this.memoryActiveReservations.values()) {
      activeReservedTotal += amt;
    }

    const available = this.memoryMonthlyBudgetUsd - (this.memorySpentUsd + activeReservedTotal);

    if (available < estimatedCostUsd) {
      return Object.freeze({
        reserved: false,
        reservationId: null,
        remainingBudgetUsd: Math.max(0, Number(available.toFixed(6))),
        rejectionReason: "BUDGET_EXHAUSTED",
      });
    }

    const resId = `mem-res-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    this.memoryActiveReservations.set(resId, estimatedCostUsd);

    return Object.freeze({
      reserved: true,
      reservationId: resId,
      remainingBudgetUsd: Number((available - estimatedCostUsd).toFixed(6)),
      rejectionReason: null,
    });
  }

  /**
   * Atomically transitions a pre-dispatch reservation to irreversible DISPATCHED exposure.
   * Enforces that post-dispatch exposure never expires due to passive TTL.
   */
  async dispatchReservation(reservationId: string, workerId: string): Promise<void> {
    if (this.client) {
      const { error } = await this.client.rpc("dispatch_control_plane_budget_rpc", {
        p_reservation_id: reservationId,
        p_worker_id: workerId,
      });

      if (error) {
        throw new Error(`FAILED_TO_DISPATCH_BUDGET_RPC: ${error.message}`);
      }
      return;
    }

    if (!this.memoryActiveReservations.has(reservationId)) {
      throw new Error(`RESERVATION_NOT_FOUND: ${reservationId}`);
    }
    this.memoryDispatchedReservations.add(reservationId);
  }

  /**
   * Releases or settles a budget reservation.
   * commit = true settles into committed spend; commit = false returns un-dispatched capacity.
   */
  async releaseReservation(
    reservationId: string,
    commit = false,
    actualCostUsd?: number
  ): Promise<void> {
    if (this.client) {
      const { error } = await this.client.rpc("release_control_plane_budget_rpc", {
        p_reservation_id: reservationId,
        p_commit: commit,
        p_actual_cost_usd: actualCostUsd ?? null,
      });

      if (error) {
        throw new Error(`FAILED_TO_RELEASE_BUDGET_RPC: ${error.message}`);
      }
      return;
    }

    const amount = this.memoryActiveReservations.get(reservationId);
    if (amount !== undefined) {
      this.memoryActiveReservations.delete(reservationId);
      this.memoryDispatchedReservations.delete(reservationId);
      if (commit) {
        this.memorySpentUsd += actualCostUsd !== undefined ? actualCostUsd : amount;
      }
    }
  }
}

let sharedBudgetGuard: ControlPlaneBudgetGuard | null = null;

export function getControlPlaneBudgetGuard(client?: SupabaseClient): ControlPlaneBudgetGuard {
  if (client) {
    return new ControlPlaneBudgetGuard(client);
  }
  if (!sharedBudgetGuard) {
    sharedBudgetGuard = new ControlPlaneBudgetGuard();
  }
  return sharedBudgetGuard;
}

export function resetSharedBudgetGuard(): void {
  sharedBudgetGuard = null;
}
