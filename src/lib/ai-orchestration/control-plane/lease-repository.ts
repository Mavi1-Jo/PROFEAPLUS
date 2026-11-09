/**
 * @file lease-repository.ts
 * @description Distributed lease & fencing token management authority.
 *              Guarantees at-most-one worker concurrency and rejects stale fencing tokens.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type ControlPlaneJobClass,
  type ControlPlaneJobLease,
  DISTRIBUTED_JOB_LEASES,
  JOB_LEASE_ACQUIRE_ATOMIC,
  SAME_JOB_CONCURRENT_OWNERS_ALLOWED,
  LEASE_FENCING_TOKEN_REQUIRED,
  STALE_WORKER_CAN_COMMIT_AFTER_LEASE_REACQUIRE,
  LEASE_EXPIRY_USES_DATABASE_TIME,
} from "./types";
import { CadenceAuthority } from "./cadence-authority";

export interface AcquireLeaseResult {
  readonly acquired: boolean;
  readonly fencingToken: number;
  readonly leaseExpiresAt: string;
  readonly rejectionReason: string | null;
}

export class ControlPlaneLeaseRepository {
  // In-memory fallback / mock store for zero-database fast unit tests
  private readonly memoryLeases = new Map<string, ControlPlaneJobLease>();

  constructor(private readonly client?: SupabaseClient) {}

  private getScopeKey(environment: string, jobClass: ControlPlaneJobClass, jobKey: string): string {
    return `${environment}:${jobClass}:${jobKey}`;
  }

  /**
   * Atomically acquires or reclaims a distributed job lease.
   */
  async acquireLease(
    environment: string,
    jobClass: ControlPlaneJobClass,
    jobKey: string,
    workerId: string,
    runId?: string,
    now: Date = new Date(),
    overrideTtlSeconds?: number
  ): Promise<AcquireLeaseResult> {
    const policy = CadenceAuthority.getPolicy(jobClass);
    const ttl = overrideTtlSeconds ?? policy.leaseDurationSeconds;

    // 1. If Supabase client is available, use database-backed atomic RPC
    if (this.client) {
      const { data, error } = await this.client.rpc("acquire_control_plane_job_lease_rpc", {
        p_environment: environment,
        p_job_class: jobClass,
        p_job_key: jobKey,
        p_worker_id: workerId,
        p_lease_ttl_seconds: ttl,
        p_run_id: runId ?? null,
      });

      if (error) {
        throw new Error(`FAILED_TO_ACQUIRE_LEASE_RPC: ${error.message}`);
      }

      const row = Array.isArray(data) ? data[0] : data;
      if (!row) {
        throw new Error("EMPTY_LEASE_RPC_RESPONSE");
      }

      return Object.freeze({
        acquired: Boolean(row.acquired),
        fencingToken: Number(row.fencing_token),
        leaseExpiresAt: row.lease_expires_at,
        rejectionReason: row.rejection_reason ?? null,
      });
    }

    // 2. In-memory simulated atomic acquisition (for deterministic unit tests)
    const scopeKey = this.getScopeKey(environment, jobClass, jobKey);
    const existing = this.memoryLeases.get(scopeKey);
    const expiresAt = new Date(now.getTime() + ttl * 1000).toISOString();

    if (!existing) {
      const initialToken = 1;
      const newLease: ControlPlaneJobLease = Object.freeze({
        leaseId: `mem-lease-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        environment,
        jobClass,
        jobKey,
        workerId,
        fencingToken: initialToken,
        leasedAt: now.toISOString(),
        leaseExpiresAt: expiresAt,
        currentRunId: runId ?? null,
        updatedAt: now.toISOString(),
      });
      this.memoryLeases.set(scopeKey, newLease);

      return Object.freeze({
        acquired: true,
        fencingToken: initialToken,
        leaseExpiresAt: expiresAt,
        rejectionReason: null,
      });
    }

    // Check if currently held and unexpired by another worker
    const isExpired = new Date(existing.leaseExpiresAt).getTime() <= now.getTime();
    if (!isExpired && existing.workerId !== workerId) {
      return Object.freeze({
        acquired: false,
        fencingToken: existing.fencingToken,
        leaseExpiresAt: existing.leaseExpiresAt,
        rejectionReason: "LEASE_HELD_BY_ANOTHER_WORKER",
      });
    }

    // Advance fencing token monotonically upon renewal / reclaim
    const nextToken = existing.fencingToken + 1;
    const updatedLease: ControlPlaneJobLease = Object.freeze({
      ...existing,
      workerId,
      fencingToken: nextToken,
      leasedAt: now.toISOString(),
      leaseExpiresAt: expiresAt,
      currentRunId: runId ?? null,
      updatedAt: now.toISOString(),
    });
    this.memoryLeases.set(scopeKey, updatedLease);

    return Object.freeze({
      acquired: true,
      fencingToken: nextToken,
      leaseExpiresAt: expiresAt,
      rejectionReason: null,
    });
  }

  /**
   * Verifies that the worker still holds the lease with the exact matching fencing token.
   */
  async verifyFencingToken(
    environment: string,
    jobClass: ControlPlaneJobClass,
    jobKey: string,
    workerId: string,
    fencingToken: number
  ): Promise<boolean> {
    if (this.client) {
      const { data, error } = await this.client
        .from("ai_control_plane_job_leases")
        .select("fencing_token, worker_id")
        .eq("environment", environment)
        .eq("job_class", jobClass)
        .eq("job_key", jobKey)
        .maybeSingle();

      if (error || !data) return false;
      return data.fencing_token === fencingToken && data.worker_id === workerId;
    }

    const scopeKey = this.getScopeKey(environment, jobClass, jobKey);
    const existing = this.memoryLeases.get(scopeKey);
    if (!existing) return false;
    return existing.fencingToken === fencingToken && existing.workerId === workerId;
  }

  /**
   * Releases an active lease upon job completion or failure.
   */
  async releaseLease(
    environment: string,
    jobClass: ControlPlaneJobClass,
    jobKey: string,
    workerId: string,
    fencingToken: number
  ): Promise<void> {
    if (this.client) {
      await this.client
        .from("ai_control_plane_job_leases")
        .update({
          lease_expires_at: new Date().toISOString(),
          current_run_id: null,
          updated_at: new Date().toISOString(),
        })
        .eq("environment", environment)
        .eq("job_class", jobClass)
        .eq("job_key", jobKey)
        .eq("worker_id", workerId)
        .eq("fencing_token", fencingToken);
      return;
    }

    const scopeKey = this.getScopeKey(environment, jobClass, jobKey);
    const existing = this.memoryLeases.get(scopeKey);
    if (existing && existing.workerId === workerId && existing.fencingToken === fencingToken) {
      this.memoryLeases.set(
        scopeKey,
        Object.freeze({
          ...existing,
          leaseExpiresAt: new Date(0).toISOString(),
          currentRunId: null,
        })
      );
    }
  }
}
