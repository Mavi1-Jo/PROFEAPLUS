/**
 * @file change-impact-scheduler.ts
 * @description Change-impact scheduled execution bridge.
 *              Makes MP07 change-impact windows (+15m, +1h, +6h, +24h, +7d) executable by the
 *              governed operational scheduler. Preserves MP07 authority, missed window recovery,
 *              and at-most-once execution.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type ControlPlaneJobClass,
  type ControlPlaneJobDefinition,
  CHANGE_IMPACT_AUTHORITY_REMAINS_MP07,
  CHANGE_IMPACT_WINDOW_AT_MOST_ONCE,
  MISSED_CHANGE_IMPACT_WINDOW_SILENTLY_DROPPED,
  CHANGE_IMPACT_REGRESSION_AUTO_PERMANENT_ROLLBACK,
} from "./types";
import { CadenceAuthority } from "./cadence-authority";
import { AiPortfolioChangeImpactRepository } from "@/lib/ai-orchestration/promotion-activation/change-impact-repository";
import type {
  ChangeImpactWindowType,
  AiPortfolioChangeImpact,
} from "@/lib/ai-orchestration/promotion-activation/types";

export function mapWindowTypeToJobClass(windowType: ChangeImpactWindowType): ControlPlaneJobClass {
  switch (windowType) {
    case "+15m":
      return "CHANGE_IMPACT_15M";
    case "+1h":
      return "CHANGE_IMPACT_1H";
    case "+6h":
      return "CHANGE_IMPACT_6H";
    case "+24h":
      return "CHANGE_IMPACT_24H";
    case "+7d":
      return "CHANGE_IMPACT_7D";
    default:
      throw new Error(`UNKNOWN_CHANGE_IMPACT_WINDOW: ${String(windowType)}`);
  }
}

export class ChangeImpactSchedulerBridge {
  private readonly impactRepo?: AiPortfolioChangeImpactRepository;

  constructor(private readonly client?: SupabaseClient) {
    if (client) {
      this.impactRepo = new AiPortfolioChangeImpactRepository(client);
    }
  }

  /**
   * Discovers unevaluated change-impact records whose window_end has passed.
   * If scheduler was down, missed windows are returned without silent loss.
   */
  async discoverDueChangeImpactJobs(
    environment = "local",
    now: Date = new Date()
  ): Promise<readonly ControlPlaneJobDefinition[]> {
    if (!this.client) {
      return [];
    }

    // Query pending/unevaluated impact records whose window_end <= now
    const { data, error } = await this.client
      .from("ai_portfolio_change_impacts")
      .select("*")
      .eq("evaluation_status", "PENDING_WINDOW")
      .lte("window_end", now.toISOString())
      .order("window_end", { ascending: true });

    if (error || !data) {
      return [];
    }

    const definitions: ControlPlaneJobDefinition[] = [];

    for (const row of data) {
      const jobClass = mapWindowTypeToJobClass(row.window_type as ChangeImpactWindowType);
      const idempotencyKey = CadenceAuthority.buildIdempotencyKey(
        environment,
        jobClass,
        row.impact_id,
        row.transition_id
      );

      definitions.push(
        Object.freeze({
          environment,
          jobClass,
          jobKey: row.impact_id,
          scheduledFor: row.window_end,
          eligibleAt: row.window_end,
          idempotencyKey,
          policyVersion: 1,
          estimatedCostUsd: 0, // Zero-cost local DB analysis
          payload: {
            impactId: row.impact_id,
            transitionId: row.transition_id,
            windowType: row.window_type,
          },
        })
      );
    }

    return Object.freeze(definitions);
  }

  /**
   * Executes change-impact evaluation using canonical MP07 repository.
   */
  async executeChangeImpactEvaluation(
    impactId: string,
    sampleMetrics: {
      observedErrorRate?: number;
      observedSchemaFailureRate?: number;
      observedLatencyP95Ms?: number;
      observedFallbackRate?: number;
      observedCostPerSuccessUsd?: number;
      observedQualityScore?: number;
      sampleCount?: number;
      evaluatedBy?: string;
    } = {}
  ): Promise<AiPortfolioChangeImpact> {
    if (!this.impactRepo) {
      throw new Error("CANNOT_EXECUTE_IMPACT_WITHOUT_DATABASE_CLIENT");
    }

    const res = await this.impactRepo.evaluateChangeImpact({
      impactId,
      evaluatedBy: sampleMetrics.evaluatedBy ?? "00000000-0000-0000-0000-000000000001",
      baselineAvailable: false,
      // PROFEA-944: sin mediciones no se inventan metricas. Cero muestras => INSUFFICIENT_EVIDENCE.
      observedErrorRate: sampleMetrics.observedErrorRate,
      observedSchemaFailureRate: sampleMetrics.observedSchemaFailureRate,
      observedLatencyP95Ms: sampleMetrics.observedLatencyP95Ms,
      observedFallbackRate: sampleMetrics.observedFallbackRate,
      observedCostPerSuccessUsd: sampleMetrics.observedCostPerSuccessUsd,
      observedQualityScore: sampleMetrics.observedQualityScore,
      sampleCount: sampleMetrics.sampleCount ?? 0,
    });

    return res.changeImpact;
  }
}
