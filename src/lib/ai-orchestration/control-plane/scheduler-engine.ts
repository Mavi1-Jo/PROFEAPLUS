/**
 * @file scheduler-engine.ts
 * @description Canonical control-plane scheduler engine implementing runDueControlPlaneCycle.
 *              Guarantees at-most-once execution, lease/fencing safety, Safe Mode governance,
 *              budget circuit breaking, and deterministic cycle results.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type ControlPlaneJobClass,
  type ControlPlaneJobDefinition,
  type ControlPlaneJobRun,
  type ControlPlaneCycleOptions,
  type ControlPlaneCycleResult,
  CONTROL_PLANE_JOB_CLASSES,
  ONE_CANONICAL_CONTROL_PLANE_SCHEDULER,
  CONTROL_PLANE_NOT_IN_REQUEST_CRITICAL_PATH,
  MARKET_DISCOVERY_NOT_IN_REQUEST_PATH,
  PRODUCT_MODULE_SPECIFIC_SCHEDULERS_ALLOWED,
  AIORCH_OPERATIONAL_SCHEDULER_DEFAULT_ENABLED,
  MP08_PRODUCTION_SCHEDULER_ENABLED,
  MP08_STAGING_SCHEDULER_ENABLED,
  SAFE_MODE_STOPS_HEALTH_SCHEDULING,
  SAFE_MODE_STOPS_PERMANENT_PROMOTION_WORK,
} from "./types";
import { CadenceAuthority } from "./cadence-authority";
import { ControlPlaneLeaseRepository } from "./lease-repository";
import { ControlPlaneRunLedgerRepository } from "./run-ledger-repository";
import { ControlPlaneBudgetGuard } from "./budget-guard";
import { ChangeImpactSchedulerBridge } from "./change-impact-scheduler";
import {
  ControlPlaneHandlerRegistry,
  buildCanonicalHandlerRegistry,
  type GovernedJobHandler,
  type JobExecutionContext,
  type JobExecutionResult,
} from "./job-handlers";

export type JobHandler = (
  job: ControlPlaneJobDefinition,
  run: ControlPlaneJobRun,
  now: Date
) => Promise<Record<string, unknown>>;

export class ControlPlaneSchedulerEngine {
  readonly leaseRepo: ControlPlaneLeaseRepository;
  readonly runRepo: ControlPlaneRunLedgerRepository;
  readonly budgetGuard: ControlPlaneBudgetGuard;
  readonly impactBridge: ChangeImpactSchedulerBridge;
  readonly handlerRegistry: ControlPlaneHandlerRegistry;

  private isSafeModeActive = false;
  private isSchedulerEnabled = false;

  constructor(private readonly client?: SupabaseClient) {
    this.leaseRepo = new ControlPlaneLeaseRepository(client);
    this.runRepo = new ControlPlaneRunLedgerRepository(client);
    this.budgetGuard = new ControlPlaneBudgetGuard(client);
    this.impactBridge = new ChangeImpactSchedulerBridge(client);
    this.handlerRegistry = buildCanonicalHandlerRegistry(client);
  }

  setSafeMode(active: boolean): void {
    this.isSafeModeActive = active;
  }

  setSchedulerEnabled(enabled: boolean): void {
    this.isSchedulerEnabled = enabled;
  }

  registerHandler(jobClass: ControlPlaneJobClass, handler: JobHandler | GovernedJobHandler): void {
    // Adapter wrapping JobHandler to GovernedJobHandler if needed
    const governed: GovernedJobHandler = async (ctx) => {
      // If handler accepts 1 arg, pass context directly; if 3 args, pass legacy (job, run, now)
      if (handler.length === 1) {
        return (handler as GovernedJobHandler)(ctx);
      }

      const legacyJob: ControlPlaneJobDefinition = {
        environment: ctx.environment,
        jobClass: ctx.jobClass,
        jobKey: ctx.jobKey,
        scheduledFor: ctx.scheduledFor,
        eligibleAt: ctx.scheduledFor,
        idempotencyKey: ctx.jobKey,
        policyVersion: ctx.policyVersion,
        estimatedCostUsd: 0,
        payload: ctx.payload,
      };

      const legacyRun: ControlPlaneJobRun = {
        runId: ctx.runId,
        environment: ctx.environment,
        jobClass: ctx.jobClass,
        jobKey: ctx.jobKey,
        idempotencyKey: ctx.jobKey,
        policyVersion: ctx.policyVersion,
        scheduledFor: ctx.scheduledFor,
        eligibleAt: ctx.scheduledFor,
        claimedAt: ctx.now.toISOString(),
        startedAt: ctx.now.toISOString(),
        completedAt: null,
        status: "RUNNING",
        attempt: 1,
        maxAttempts: 3,
        workerId: ctx.workerId,
        fencingToken: ctx.fencingToken,
        skipReasonCode: null,
        failureReasonCode: null,
        errorMessage: null,
        resultMetadata: {},
        createdAt: ctx.now.toISOString(),
        updatedAt: ctx.now.toISOString(),
      };

      const res = await (handler as JobHandler)(legacyJob, legacyRun, ctx.now);

      // If returned object is already a JobExecutionResult
      if (res && typeof res === "object" && "status" in res && "resultMetadata" in res) {
        return res as unknown as JobExecutionResult;
      }

      return {
        status: "SUCCESS",
        resultMetadata: res as Record<string, unknown>,
      };
    };

    this.handlerRegistry.overrideHandler(jobClass, governed);
  }

  /**
   * Main canonical control plane scheduler cycle execution.
   */
  async runDueControlPlaneCycle(
    options: ControlPlaneCycleOptions
  ): Promise<ControlPlaneCycleResult> {
    const environment = options.environment ?? "local";

    // Enforce Production/Staging runtime firewall before ANY side effect or candidate discovery
    if (environment === "production" && !MP08_PRODUCTION_SCHEDULER_ENABLED) {
      throw new Error(
        "PRODUCTION_SCHEDULER_DISABLED: AIORCH operational scheduler is disabled in production during MP08."
      );
    }
    if (environment === "staging" && !MP08_STAGING_SCHEDULER_ENABLED) {
      throw new Error(
        "STAGING_SCHEDULER_DISABLED: AIORCH operational scheduler is disabled in staging during MP08."
      );
    }

    const workerId = options.workerId;
    const now = options.now ?? new Date();
    const cycleTimestamp = now.toISOString();

    const allowedClasses = options.allowedJobClasses ?? CONTROL_PLANE_JOB_CLASSES;

    // Check Safe Mode from DB if available
    let safeModeActive = this.isSafeModeActive;
    if (this.client) {
      try {
        const { data: rt } = await this.client
          .from("ai_portfolio_runtime_state")
          .select("safe_mode_active")
          .eq("environment", environment)
          .maybeSingle();

        if (rt?.safe_mode_active) {
          safeModeActive = true;
        }
      } catch {
        // Fall back to local flag
      }
    }

    // 1. Discover all candidate jobs
    const candidates: ControlPlaneJobDefinition[] = [];

    // Periodic Cadence Jobs
    for (const jc of allowedClasses) {
      if (jc.startsWith("CHANGE_IMPACT_")) {
        continue; // Change-impact windows discovered dynamically from transition records
      }

      const policy = CadenceAuthority.getPolicy(jc);
      if (policy.cadenceSeconds <= 0) {
        continue; // Event-driven jobs require external trigger
      }

      // Canonical scope / jobKey for standard periodic jobs
      const jobKey = `${environment}-default`;
      const idempotencyKey = CadenceAuthority.buildIdempotencyKey(
        environment,
        jc,
        jobKey,
        now.toISOString().slice(0, 13) // Hourly / window bucket
      );

      candidates.push(
        Object.freeze({
          environment,
          jobClass: jc,
          jobKey,
          scheduledFor: now.toISOString(),
          eligibleAt: now.toISOString(),
          idempotencyKey,
          policyVersion: 1,
          estimatedCostUsd: policy.estimatedCostUsd,
        })
      );
    }

    // Discover Due Change-Impact Windows
    if (allowedClasses.some((c) => c.startsWith("CHANGE_IMPACT_"))) {
      const dueImpactJobs = await this.impactBridge.discoverDueChangeImpactJobs(environment, now);
      for (const dij of dueImpactJobs) {
        if (allowedClasses.includes(dij.jobClass)) {
          candidates.push(dij);
        }
      }
    }

    let dueJobsCount = 0;
    let claimedJobsCount = 0;
    let skippedJobsCount = 0;
    let completedJobsCount = 0;
    let failedJobsCount = 0;
    const processedRuns: ControlPlaneJobRun[] = [];

    for (const job of candidates) {
      dueJobsCount++;

      // 2. Safe Mode Filter
      const policy = CadenceAuthority.getPolicy(job.jobClass);
      if (safeModeActive && !policy.permitsSafeModeExecution) {
        // Safe mode stops permanent promotion, optimizer, challenger, and market work
        const { run } = await this.runRepo.getOrCreateRun(job, now);
        const skipped = await this.runRepo.skipRun(run.runId, "SAFE_MODE_ACTIVE", now);
        skippedJobsCount++;
        processedRuns.push(skipped);
        continue;
      }

      // 3. Idempotent Run Ledger Lookup/Creation
      const { run, isNew } = await this.runRepo.getOrCreateRun(job, now);
      if (!isNew && run.status === "SUCCEEDED") {
        // Already completed in a duplicate tick: skip
        skippedJobsCount++;
        processedRuns.push(run);
        continue;
      }

      // 4. Lease & Fencing Acquisition
      const leaseRes = await this.leaseRepo.acquireLease(
        environment,
        job.jobClass,
        job.jobKey,
        workerId,
        run.runId,
        now
      );

      if (!leaseRes.acquired) {
        // Lease held by another worker: skip claiming
        skippedJobsCount++;
        continue;
      }

      // Mark run claimed & running
      const claimedRun = await this.runRepo.claimRun(run.runId, workerId, leaseRes.fencingToken, now);
      claimedJobsCount++;

      // 5. Budget Check & Reservation
      const budgetRes = await this.budgetGuard.reserveBudget(
        environment,
        workerId,
        claimedRun.runId,
        job.estimatedCostUsd
      );

      if (!budgetRes.reserved) {
        // Budget circuit breaker tripped
        await this.leaseRepo.releaseLease(environment, job.jobClass, job.jobKey, workerId, leaseRes.fencingToken);
        const skipped = await this.runRepo.skipRun(claimedRun.runId, "BUDGET_EXHAUSTED", now);
        skippedJobsCount++;
        processedRuns.push(skipped);
        continue;
      }

      // 5b. Irreversible Budget Dispatch (crossed before external handler invocation)
      let budgetDispatched = false;
      if (budgetRes.reservationId) {
        try {
          await this.budgetGuard.dispatchReservation(budgetRes.reservationId, workerId);
          budgetDispatched = true;
        } catch {
          // Pre-dispatch failure (e.g. reservation expired before dispatch): release lease and skip
          await this.leaseRepo.releaseLease(environment, job.jobClass, job.jobKey, workerId, leaseRes.fencingToken);
          const skipped = await this.runRepo.skipRun(claimedRun.runId, "BUDGET_EXHAUSTED", now);
          skippedJobsCount++;
          processedRuns.push(skipped);
          continue;
        }
      }

      // 6. Governance Recheck & Execute Handler
      // Immediately before execution, re-evaluate current canonical Safe Mode / freeze state
      if (this.client) {
        try {
          const { data: currentRt } = await this.client
            .from("ai_portfolio_runtime_state")
            .select("safe_mode_enabled, optimizer_frozen")
            .eq("environment", environment)
            .maybeSingle();

          if (currentRt?.safe_mode_enabled || currentRt?.optimizer_frozen) {
            safeModeActive = true;
          }
        } catch {
          // Keep current flag
        }
      }

      if (safeModeActive && !policy.permitsSafeModeExecution) {
        // Safe mode activated after claim but before execution: fail safe without running domain work
        await this.leaseRepo.releaseLease(environment, job.jobClass, job.jobKey, workerId, leaseRes.fencingToken);
        if (budgetRes.reservationId) {
          await this.budgetGuard.releaseReservation(budgetRes.reservationId, false);
        }
        const skipped = await this.runRepo.skipRun(claimedRun.runId, "SAFE_MODE_ACTIVE", now);
        skippedJobsCount++;
        processedRuns.push(skipped);
        continue;
      }

      const handler = this.handlerRegistry.getHandler(job.jobClass);
      try {
        const executionContext: JobExecutionContext = {
          environment,
          runId: claimedRun.runId,
          jobClass: job.jobClass,
          jobKey: job.jobKey,
          scheduledFor: job.scheduledFor,
          policyVersion: job.policyVersion,
          workerId,
          fencingToken: leaseRes.fencingToken,
          now,
          payload: job.payload,
        };

        const executionResult = await handler(executionContext);

        // Verify fencing token before terminal commit
        const tokenValid = await this.leaseRepo.verifyFencingToken(
          environment,
          job.jobClass,
          job.jobKey,
          workerId,
          leaseRes.fencingToken
        );

        if (!tokenValid) {
          throw new Error(`STALE_FENCING_TOKEN: Worker ${workerId} lease expired or reclaimed by another`);
        }

        if (executionResult.status === "BLOCKED_SAFE_MODE" || executionResult.status === "BLOCKED_GOVERNANCE") {
          if (budgetRes.reservationId) {
            await this.budgetGuard.releaseReservation(budgetRes.reservationId, false);
          }
          const skipped = await this.runRepo.skipRun(claimedRun.runId, "SAFE_MODE_ACTIVE", now);
          skippedJobsCount++;
          processedRuns.push(skipped);
          continue;
        }

        if (executionResult.status === "RETRYABLE_FAILURE" || executionResult.status === "TERMINAL_FAILURE") {
          throw new Error(executionResult.errorMessage ?? executionResult.errorCode ?? "HANDLER_EXECUTION_FAILURE");
        }

        // Commit/settle budget reservation
        if (budgetRes.reservationId) {
          await this.budgetGuard.releaseReservation(
            budgetRes.reservationId,
            true,
            executionResult.actualCostUsd
          );
        }

        // Complete run in ledger
        const completed = await this.runRepo.completeRun(
          claimedRun.runId,
          workerId,
          leaseRes.fencingToken,
          executionResult.resultMetadata,
          now
        );

        completedJobsCount++;
        processedRuns.push(completed);
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        const isStale = errorMsg.includes("STALE_FENCING_TOKEN");
        const retryable = !isStale && !errorMsg.includes("POLICY_REJECTION");

        // If budget was NOT yet dispatched, release reservation safely.
        // If budget WAS dispatched, external call may have incurred cost; keep exposure accounted as committed.
        if (budgetRes.reservationId) {
          if (!budgetDispatched) {
            await this.budgetGuard.releaseReservation(budgetRes.reservationId, false);
          } else {
            await this.budgetGuard.releaseReservation(budgetRes.reservationId, true);
          }
        }

        const failureReason = isStale
          ? "STALE_FENCING_TOKEN"
          : errorMsg.includes("TIMEOUT")
          ? "NETWORK_TIMEOUT"
          : "UNKNOWN_ERROR";

        const backoffSec = CadenceAuthority.computeRetryBackoffSeconds(claimedRun.attempt);
        const nextEligible = new Date(now.getTime() + backoffSec * 1000).toISOString();

        const failed = await this.runRepo.failRun(
          claimedRun.runId,
          workerId,
          leaseRes.fencingToken,
          failureReason,
          errorMsg,
          retryable,
          nextEligible,
          now
        );

        failedJobsCount++;
        processedRuns.push(failed);
      } finally {
        await this.leaseRepo.releaseLease(environment, job.jobClass, job.jobKey, workerId, leaseRes.fencingToken);
      }
    }

    return Object.freeze({
      environment,
      workerId,
      cycleTimestamp,
      dueJobsCount,
      claimedJobsCount,
      skippedJobsCount,
      completedJobsCount,
      failedJobsCount,
      nextEligibleAt: new Date(now.getTime() + 60 * 1000).toISOString(),
      processedRuns: Object.freeze(processedRuns),
    });
  }
}

/**
 * Top-level convenience export matching Section 5 entry point.
 */
export async function runDueControlPlaneCycle(
  options: ControlPlaneCycleOptions,
  client?: SupabaseClient
): Promise<ControlPlaneCycleResult> {
  const engine = new ControlPlaneSchedulerEngine(client);
  return engine.runDueControlPlaneCycle(options);
}
