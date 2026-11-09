/**
 * @file run-ledger-repository.ts
 * @description Durable ledger authority for AI control-plane job runs.
 *              Enforces run idempotency, claim tracking, fencing token binding, and state transitions.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type ControlPlaneJobClass,
  type ControlPlaneRunStatus,
  type ControlPlaneJobRun,
  type ControlPlaneJobDefinition,
  type ControlPlaneSkipReason,
  type ControlPlaneFailureReason,
  CONTROL_PLANE_LOGICAL_RUN_AT_MOST_ONCE,
  DUPLICATE_TICK_DUPLICATE_RUN_ALLOWED,
} from "./types";

interface RunRow {
  run_id: string;
  environment: string;
  job_class: string;
  job_key: string;
  idempotency_key: string;
  policy_version: number;
  scheduled_for: string;
  eligible_at: string;
  claimed_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  status: string;
  attempt: number;
  max_attempts: number;
  worker_id: string | null;
  fencing_token: number | null;
  skip_reason_code: string | null;
  failure_reason_code: string | null;
  error_message: string | null;
  result_metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export class ControlPlaneRunLedgerRepository {
  private readonly memoryRuns = new Map<string, ControlPlaneJobRun>();

  constructor(private readonly client?: SupabaseClient) {}

  private mapRow(row: RunRow): ControlPlaneJobRun {
    return Object.freeze({
      runId: row.run_id,
      environment: row.environment,
      jobClass: row.job_class as ControlPlaneJobClass,
      jobKey: row.job_key,
      idempotencyKey: row.idempotency_key,
      policyVersion: row.policy_version,
      scheduledFor: row.scheduled_for,
      eligibleAt: row.eligible_at,
      claimedAt: row.claimed_at,
      startedAt: row.started_at,
      completedAt: row.completed_at,
      status: row.status as ControlPlaneRunStatus,
      attempt: row.attempt,
      maxAttempts: row.max_attempts,
      workerId: row.worker_id,
      fencingToken: row.fencing_token !== null ? Number(row.fencing_token) : null,
      skipReasonCode: row.skip_reason_code as ControlPlaneSkipReason | null,
      failureReasonCode: row.failure_reason_code as ControlPlaneFailureReason | null,
      errorMessage: row.error_message,
      resultMetadata: row.result_metadata ?? {},
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
  }

  /**
   * Idempotently schedules or gets an existing run record.
   * Duplicate ticks return the existing logical run.
   */
  async getOrCreateRun(
    def: ControlPlaneJobDefinition,
    now: Date = new Date()
  ): Promise<{ readonly run: ControlPlaneJobRun; readonly isNew: boolean }> {
    if (this.client) {
      // Check existing run by idempotency_key
      const { data: existing } = await this.client
        .from("ai_control_plane_job_runs")
        .select("*")
        .eq("environment", def.environment)
        .eq("idempotency_key", def.idempotencyKey)
        .maybeSingle();

      if (existing) {
        return Object.freeze({
          run: this.mapRow(existing as RunRow),
          isNew: false,
        });
      }

      // Insert new run
      const { data, error } = await this.client
        .from("ai_control_plane_job_runs")
        .insert({
          environment: def.environment,
          job_class: def.jobClass,
          job_key: def.jobKey,
          idempotency_key: def.idempotencyKey,
          policy_version: def.policyVersion,
          scheduled_for: def.scheduledFor,
          eligible_at: def.eligibleAt,
          status: "DUE",
          attempt: 1,
          max_attempts: 3,
          created_at: now.toISOString(),
          updated_at: now.toISOString(),
        })
        .select("*")
        .single();

      if (error || !data) {
        // Handle race condition on duplicate tick
        if (error?.code === "23505") {
          const { data: reloaded } = await this.client
            .from("ai_control_plane_job_runs")
            .select("*")
            .eq("environment", def.environment)
            .eq("idempotency_key", def.idempotencyKey)
            .single();

          if (reloaded) {
            return Object.freeze({
              run: this.mapRow(reloaded as RunRow),
              isNew: false,
            });
          }
        }
        throw new Error(`FAILED_TO_CREATE_JOB_RUN: ${error?.message}`);
      }

      return Object.freeze({
        run: this.mapRow(data as RunRow),
        isNew: true,
      });
    }

    // In-memory implementation
    const key = `${def.environment}:${def.idempotencyKey}`;
    const existing = this.memoryRuns.get(key);
    if (existing) {
      return Object.freeze({ run: existing, isNew: false });
    }

    const newRun: ControlPlaneJobRun = Object.freeze({
      runId: `mem-run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      environment: def.environment,
      jobClass: def.jobClass,
      jobKey: def.jobKey,
      idempotencyKey: def.idempotencyKey,
      policyVersion: def.policyVersion,
      scheduledFor: def.scheduledFor,
      eligibleAt: def.eligibleAt,
      claimedAt: null,
      startedAt: null,
      completedAt: null,
      status: "DUE",
      attempt: 1,
      maxAttempts: 3,
      workerId: null,
      fencingToken: null,
      skipReasonCode: null,
      failureReasonCode: null,
      errorMessage: null,
      resultMetadata: {},
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });
    this.memoryRuns.set(key, newRun);

    return Object.freeze({ run: newRun, isNew: true });
  }

  /**
   * Marks a run as CLAIMED and RUNNING with worker identity and fencing token.
   */
  async claimRun(
    runId: string,
    workerId: string,
    fencingToken: number,
    now: Date = new Date()
  ): Promise<ControlPlaneJobRun> {
    if (this.client) {
      const { data, error } = await this.client
        .from("ai_control_plane_job_runs")
        .update({
          status: "RUNNING",
          claimed_at: now.toISOString(),
          started_at: now.toISOString(),
          worker_id: workerId,
          fencing_token: fencingToken,
          updated_at: now.toISOString(),
        })
        .eq("run_id", runId)
        .select("*")
        .single();

      if (error || !data) {
        throw new Error(`FAILED_TO_CLAIM_RUN: ${error?.message}`);
      }

      return this.mapRow(data as RunRow);
    }

    // In-memory
    for (const [key, r] of this.memoryRuns.entries()) {
      if (r.runId === runId) {
        const updated: ControlPlaneJobRun = Object.freeze({
          ...r,
          status: "RUNNING",
          claimedAt: now.toISOString(),
          startedAt: now.toISOString(),
          workerId,
          fencingToken,
          updatedAt: now.toISOString(),
        });
        this.memoryRuns.set(key, updated);
        return updated;
      }
    }
    throw new Error(`RUN_NOT_FOUND: ${runId}`);
  }

  /**
   * Completes a run successfully, verifying fencing token via RPC if on DB.
   */
  async completeRun(
    runId: string,
    workerId: string,
    fencingToken: number,
    resultMetadata: Record<string, unknown> = {},
    now: Date = new Date()
  ): Promise<ControlPlaneJobRun> {
    if (this.client) {
      const { error } = await this.client.rpc("complete_control_plane_job_run_rpc", {
        p_run_id: runId,
        p_worker_id: workerId,
        p_fencing_token: fencingToken,
        p_status: "SUCCEEDED",
        p_result_metadata: resultMetadata,
      });

      if (error) {
        throw new Error(`FAILED_TO_COMPLETE_RUN: ${error.message}`);
      }

      const { data: updated } = await this.client
        .from("ai_control_plane_job_runs")
        .select("*")
        .eq("run_id", runId)
        .single();

      return this.mapRow(updated as RunRow);
    }

    // In-memory
    for (const [key, r] of this.memoryRuns.entries()) {
      if (r.runId === runId) {
        if (r.fencingToken !== fencingToken) {
          throw new Error(`STALE_FENCING_TOKEN: token ${fencingToken} does not match ${r.fencingToken}`);
        }
        const updated: ControlPlaneJobRun = Object.freeze({
          ...r,
          status: "SUCCEEDED",
          completedAt: now.toISOString(),
          resultMetadata,
          updatedAt: now.toISOString(),
        });
        this.memoryRuns.set(key, updated);
        return updated;
      }
    }
    throw new Error(`RUN_NOT_FOUND: ${runId}`);
  }

  /**
   * Fails a run, either retryable or terminal.
   */
  async failRun(
    runId: string,
    workerId: string,
    fencingToken: number,
    failureReason: ControlPlaneFailureReason,
    errorMessage: string,
    retryable: boolean,
    nextEligibleAt?: string,
    now: Date = new Date()
  ): Promise<ControlPlaneJobRun> {
    const status: ControlPlaneRunStatus =
      failureReason === "STALE_FENCING_TOKEN" || failureReason === "LEASE_EXPIRED"
        ? "STALE_LEASE"
        : retryable
        ? "FAILED_RETRYABLE"
        : "FAILED_TERMINAL";

    if (this.client) {
      const { error } = await this.client.rpc("complete_control_plane_job_run_rpc", {
        p_run_id: runId,
        p_worker_id: workerId,
        p_fencing_token: fencingToken,
        p_status: status,
        p_result_metadata: { retryable, nextEligibleAt: nextEligibleAt ?? null },
        p_failure_reason: failureReason,
        p_error_message: errorMessage,
      });

      if (error) {
        throw new Error(`FAILED_TO_FAIL_RUN: ${error.message}`);
      }

      if (retryable && nextEligibleAt) {
        await this.client
          .from("ai_control_plane_job_runs")
          .update({
            eligible_at: nextEligibleAt,
          })
          .eq("run_id", runId);
      }

      const { data: updated } = await this.client
        .from("ai_control_plane_job_runs")
        .select("*")
        .eq("run_id", runId)
        .single();

      return this.mapRow(updated as RunRow);
    }

    // In-memory
    for (const [key, r] of this.memoryRuns.entries()) {
      if (r.runId === runId) {
        const updated: ControlPlaneJobRun = Object.freeze({
          ...r,
          status,
          failureReasonCode: failureReason,
          errorMessage,
          eligibleAt: nextEligibleAt ?? r.eligibleAt,
          completedAt: now.toISOString(),
          updatedAt: now.toISOString(),
        });
        this.memoryRuns.set(key, updated);
        return updated;
      }
    }
    throw new Error(`RUN_NOT_FOUND: ${runId}`);
  }

  /**
   * Marks a run as SKIPPED (e.g. Safe Mode, budget exhausted, disabled).
   */
  async skipRun(
    runId: string,
    skipReason: ControlPlaneSkipReason,
    now: Date = new Date()
  ): Promise<ControlPlaneJobRun> {
    let status: ControlPlaneRunStatus = "SKIPPED_DISABLED";
    if (skipReason === "SAFE_MODE_ACTIVE" || skipReason === "OPTIMIZER_FROZEN") {
      status = "SKIPPED_SAFE_MODE";
    } else if (skipReason === "BUDGET_EXHAUSTED") {
      status = "SKIPPED_BUDGET";
    } else if (skipReason === "NOT_YET_DUE") {
      status = "SKIPPED_NOT_DUE";
    }

    if (this.client) {
      const { data, error } = await this.client
        .from("ai_control_plane_job_runs")
        .update({
          status,
          skip_reason_code: skipReason,
          completed_at: now.toISOString(),
          updated_at: now.toISOString(),
        })
        .eq("run_id", runId)
        .select("*")
        .single();

      if (error || !data) {
        throw new Error(`FAILED_TO_SKIP_RUN: ${error?.message}`);
      }

      return this.mapRow(data as RunRow);
    }

    // In-memory
    for (const [key, r] of this.memoryRuns.entries()) {
      if (r.runId === runId) {
        const updated: ControlPlaneJobRun = Object.freeze({
          ...r,
          status,
          skipReasonCode: skipReason,
          completedAt: now.toISOString(),
          updatedAt: now.toISOString(),
        });
        this.memoryRuns.set(key, updated);
        return updated;
      }
    }
    throw new Error(`RUN_NOT_FOUND: ${runId}`);
  }

  /**
   * Retrieves a run by ID.
   */
  async getRunById(runId: string): Promise<ControlPlaneJobRun | null> {
    if (this.client) {
      const { data } = await this.client
        .from("ai_control_plane_job_runs")
        .select("*")
        .eq("run_id", runId)
        .maybeSingle();

      return data ? this.mapRow(data as RunRow) : null;
    }

    for (const r of this.memoryRuns.values()) {
      if (r.runId === runId) return r;
    }
    return null;
  }
}
