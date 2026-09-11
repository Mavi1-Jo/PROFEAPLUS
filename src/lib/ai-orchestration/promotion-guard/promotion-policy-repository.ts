/**
 * PROFE A+ — AI ORCHESTRATION (AIORCH-MP06)
 * Versioned Promotion Policy Repository
 *
 * Implements:
 * - Versioned, immutable threshold authority for Promotion Guard
 * - Scoped by environment ('local', 'staging', 'production') and routingDecisionKey
 * - Explicit threshold units ('normalized_0_1', 'percentage_points', 'ratio')
 * - Fail-closed: missing policy prevents promotion (MISSING_PROMOTION_POLICY_CAN_PROMOTE = False)
 * - Zero production auto-seeding (PRODUCTION_PROMOTION_POLICY_AUTOSEEDED = False)
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import {
  PromotionPolicyRecord,
  ThresholdUnit,
  LatencyMetric,
  ConfidenceLevel,
  PolicyApprovalStatus,
  PROMOTION_POLICY_REQUIRES_EXPLICIT_APPROVAL,
  UNAPPROVED_POLICY_CAN_GOVERN_PROMOTION,
  INVALID_APPROVER_CAN_GOVERN_PROMOTION,
  FUTURE_POLICY_CAN_GOVERN_BEFORE_EFFECTIVE_FROM,
  EXPIRED_POLICY_CAN_GOVERN_PROMOTION,
  REVOKED_POLICY_CAN_GOVERN_PROMOTION,
  CROSS_ENVIRONMENT_POLICY_MATCH_ALLOWED,
  CROSS_ROUTING_KEY_POLICY_MATCH_ALLOWED,
  PROMOTION_POLICY_APPROVER_IS_ADMIN_GOVERNED,
  ACTIVE_POLICY_RESOLUTION_REQUIRES_APPROVED_POLICY,
  MISSING_APPROVED_PROMOTION_POLICY_CAN_PROMOTE,
  AMBIGUOUS_ACTIVE_PROMOTION_POLICIES_CAN_PROMOTE,
} from "./types";

export const PROMOTION_THRESHOLDS_HARDCODED_AS_PRODUCTION_POLICY = false;
export const MISSING_PROMOTION_POLICY_CAN_PROMOTE = false;
export const PRODUCTION_PROMOTION_POLICY_AUTOSEEDED = false;
export const PROMOTION_THRESHOLD_UNITS_EXPLICIT = true;

export {
  PROMOTION_POLICY_REQUIRES_EXPLICIT_APPROVAL,
  UNAPPROVED_POLICY_CAN_GOVERN_PROMOTION,
  INVALID_APPROVER_CAN_GOVERN_PROMOTION,
  FUTURE_POLICY_CAN_GOVERN_BEFORE_EFFECTIVE_FROM,
  EXPIRED_POLICY_CAN_GOVERN_PROMOTION,
  REVOKED_POLICY_CAN_GOVERN_PROMOTION,
  CROSS_ENVIRONMENT_POLICY_MATCH_ALLOWED,
  CROSS_ROUTING_KEY_POLICY_MATCH_ALLOWED,
  PROMOTION_POLICY_APPROVER_IS_ADMIN_GOVERNED,
  ACTIVE_POLICY_RESOLUTION_REQUIRES_APPROVED_POLICY,
  MISSING_APPROVED_PROMOTION_POLICY_CAN_PROMOTE,
  AMBIGUOUS_ACTIVE_PROMOTION_POLICIES_CAN_PROMOTE,
};

export interface CreatePromotionPolicyInput {
  readonly policyVersion: number;
  readonly environment: "local" | "staging" | "production";
  readonly routingDecisionKey?: string;
  readonly qualityNonInferiorityThreshold?: number;
  readonly qualityThresholdUnit?: ThresholdUnit;
  readonly reliabilityMinimum?: number;
  readonly latencyMetric?: LatencyMetric;
  readonly latencyAllowedRatio?: number;
  readonly economicsMaterialImprovementRatio?: number;
  readonly minQualitySampleCount?: number;
  readonly minReliabilitySampleCount?: number;
  readonly minLatencySampleCount?: number;
  readonly requiredConfidence?: ConfidenceLevel;
  readonly minimumDwellMs?: number;
  readonly promotionCooldownMs?: number;
  readonly maxRecentReversals?: number;
  readonly canaryValidityDurationMs?: number;
  readonly approvalStatus?: PolicyApprovalStatus;
  readonly effectiveFrom?: string;
  readonly effectiveUntil?: string | null;
  readonly approvedBy?: string | null;
  readonly approvedAt?: string | null;
  readonly revokedAt?: string | null;
  readonly revocationReason?: string | null;
  readonly createdBy: string;
}

export class PromotionPolicyRepository {
  private client?: SupabaseClient;

  constructor(client?: SupabaseClient) {
    this.client = client;
  }

  private getClient(): SupabaseClient {
    if (!this.client) {
      this.client = createServiceClient();
    }
    return this.client;
  }

  /**
   * Creates an immutable versioned promotion policy with explicit approval lifecycle.
   */
  async createPolicy(input: CreatePromotionPolicyInput): Promise<PromotionPolicyRecord> {
    const routingDecisionKey = input.routingDecisionKey ?? "*";
    const qualityNonInferiorityThreshold = input.qualityNonInferiorityThreshold ?? 0.02;
    const qualityThresholdUnit = input.qualityThresholdUnit ?? "ratio";
    const reliabilityMinimum = input.reliabilityMinimum ?? 0.95;
    const latencyMetric = input.latencyMetric ?? "p95_ms";
    const latencyAllowedRatio = input.latencyAllowedRatio ?? 1.25;
    const economicsMaterialImprovementRatio = input.economicsMaterialImprovementRatio ?? 0.05;
    const minQualitySampleCount = input.minQualitySampleCount ?? 20;
    const minReliabilitySampleCount = input.minReliabilitySampleCount ?? 20;
    const minLatencySampleCount = input.minLatencySampleCount ?? 20;
    const requiredConfidence = input.requiredConfidence ?? "MEDIUM";
    const minimumDwellMs = input.minimumDwellMs ?? 86400000;
    const promotionCooldownMs = input.promotionCooldownMs ?? 43200000;
    const maxRecentReversals = input.maxRecentReversals ?? 2;
    const canaryValidityDurationMs = input.canaryValidityDurationMs ?? 604800000;

    const approvalStatus: PolicyApprovalStatus = input.approvalStatus ?? (input.approvedBy ? "APPROVED" : "DRAFT");
    const approvedBy = input.approvedBy ?? null;
    const approvedAt = approvalStatus === "APPROVED" ? (input.approvedAt ?? new Date().toISOString()) : null;

    if (approvalStatus === "APPROVED" && !approvedBy) {
      throw new Error("Cannot create an APPROVED promotion policy without approvedBy admin identity.");
    }

    const { data, error } = await this.getClient()
      .from("ai_model_promotion_policies")
      .insert({
        policy_version: input.policyVersion,
        environment: input.environment,
        routing_decision_key: routingDecisionKey,
        quality_non_inferiority_threshold: qualityNonInferiorityThreshold,
        quality_threshold_unit: qualityThresholdUnit,
        reliability_minimum: reliabilityMinimum,
        latency_metric: latencyMetric,
        latency_allowed_ratio: latencyAllowedRatio,
        economics_material_improvement_ratio: economicsMaterialImprovementRatio,
        min_quality_sample_count: minQualitySampleCount,
        min_reliability_sample_count: minReliabilitySampleCount,
        min_latency_sample_count: minLatencySampleCount,
        required_confidence: requiredConfidence,
        minimum_dwell_ms: minimumDwellMs,
        promotion_cooldown_ms: promotionCooldownMs,
        max_recent_reversals: maxRecentReversals,
        canary_validity_duration_ms: canaryValidityDurationMs,
        approval_status: approvalStatus,
        effective_from: input.effectiveFrom ?? new Date().toISOString(),
        effective_until: input.effectiveUntil ?? null,
        approved_by: approvedBy,
        approved_at: approvedAt,
        revoked_at: input.revokedAt ?? null,
        revocation_reason: input.revocationReason ?? null,
        created_by: input.createdBy,
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to create promotion policy: ${error?.message ?? "unknown error"}`);
    }

    return this.mapRow(data);
  }

  /**
   * Retrieves policy by primary key ID.
   */
  async getPolicyById(promotionPolicyId: string): Promise<PromotionPolicyRecord | null> {
    const { data, error } = await this.getClient()
      .from("ai_model_promotion_policies")
      .select()
      .eq("promotion_policy_id", promotionPolicyId)
      .maybeSingle();

    if (error || !data) return null;
    return this.mapRow(data);
  }

  /**
   * Retrieves specific version of promotion policy for an environment.
   */
  async getPolicyByVersion(
    version: number,
    environment: string,
    routingDecisionKey = "*"
  ): Promise<PromotionPolicyRecord | null> {
    const { data, error } = await this.getClient()
      .from("ai_model_promotion_policies")
      .select()
      .eq("environment", environment)
      .eq("policy_version", version)
      .eq("routing_decision_key", routingDecisionKey)
      .maybeSingle();

    if (error || !data) return null;
    return this.mapRow(data);
  }

  /**
   * Resolves the active APPROVED promotion policy for an environment and routing key.
   * Only returns a policy if approval_status = 'APPROVED' and within valid effective interval.
   * If none found or ambiguous, returns null (fails closed).
   */
  async getActivePolicy(
    environment: string,
    routingDecisionKey = "*",
    atTime?: string
  ): Promise<PromotionPolicyRecord | null> {
    const targetTime = atTime ?? new Date().toISOString();

    // Query active APPROVED policies within effective interval
    const { data, error } = await this.getClient()
      .from("ai_model_promotion_policies")
      .select()
      .eq("environment", environment)
      .eq("approval_status", "APPROVED")
      .eq("routing_decision_key", routingDecisionKey)
      .lte("effective_from", targetTime)
      .or(`effective_until.is.null,effective_until.gt.${targetTime}`)
      .is("revoked_at", null)
      .order("policy_version", { ascending: false });

    if (error || !data || data.length === 0) return null;

    if (data.length > 1) {
      // Defense against ambiguous policies (Section 9)
      const top = data[0];
      const second = data[1];
      if (top.policy_version === second.policy_version) {
        // Ambiguous active policies cannot promote (fail closed)
        return null;
      }
    }

    const selected = data[0];
    if (!selected.approved_by || !selected.approved_at) {
      return null;
    }

    return this.mapRow(selected);
  }

  /**
   * Validates whether a policy record meets all governance requirements to govern promotion.
   */
  static isPolicyApprovedAndApplicable(
    policy: PromotionPolicyRecord | null | undefined,
    context: {
      readonly environment: string;
      readonly routingDecisionKey: string;
      readonly atTime?: string;
    }
  ): { readonly valid: boolean; readonly reasonCode?: string; readonly reasonDetail?: string } {
    if (!policy) {
      return {
        valid: false,
        reasonCode: "POLICY_MISSING",
        reasonDetail: "Promotion policy is required but was not provided.",
      };
    }

    if (policy.approvalStatus === "REVOKED" || policy.revokedAt) {
      return {
        valid: false,
        reasonCode: "POLICY_REVOKED",
        reasonDetail: `Policy ${policy.promotionPolicyId} has been revoked.`,
      };
    }

    if (policy.approvalStatus !== "APPROVED" || !policy.approvedBy || !policy.approvedAt) {
      return {
        valid: false,
        reasonCode: "POLICY_NOT_APPROVED",
        reasonDetail: `Policy ${policy.promotionPolicyId} is in status '${policy.approvalStatus ?? "UNAPPROVED"}'. Only explicitly APPROVED policies can govern permanent promotion.`,
      };
    }

    const now = context.atTime ? new Date(context.atTime).getTime() : Date.now();

    if (now < new Date(policy.effectiveFrom).getTime()) {
      return {
        valid: false,
        reasonCode: "POLICY_NOT_YET_EFFECTIVE",
        reasonDetail: `Policy ${policy.promotionPolicyId} is not effective until ${policy.effectiveFrom}.`,
      };
    }

    if (policy.effectiveUntil && now >= new Date(policy.effectiveUntil).getTime()) {
      return {
        valid: false,
        reasonCode: "POLICY_EXPIRED",
        reasonDetail: `Policy ${policy.promotionPolicyId} expired at ${policy.effectiveUntil}.`,
      };
    }

    if (policy.environment !== context.environment) {
      return {
        valid: false,
        reasonCode: "POLICY_ENVIRONMENT_MISMATCH",
        reasonDetail: `Policy environment '${policy.environment}' does not match target environment '${context.environment}'. Cross-environment policy match is prohibited.`,
      };
    }

    if (policy.routingDecisionKey !== "*" && policy.routingDecisionKey !== context.routingDecisionKey) {
      return {
        valid: false,
        reasonCode: "POLICY_ROUTING_KEY_MISMATCH",
        reasonDetail: `Policy routing key '${policy.routingDecisionKey}' does not match target '${context.routingDecisionKey}'. Cross-routing-key policy match is prohibited.`,
      };
    }

    return { valid: true };
  }

  private mapRow(row: Record<string, unknown>): PromotionPolicyRecord {
    return Object.freeze({
      promotionPolicyId: row.promotion_policy_id as string,
      policyVersion: row.policy_version as number,
      environment: row.environment as string,
      routingDecisionKey: row.routing_decision_key as string,
      qualityNonInferiorityThreshold: Number(row.quality_non_inferiority_threshold),
      qualityThresholdUnit: row.quality_threshold_unit as ThresholdUnit,
      reliabilityMinimum: Number(row.reliability_minimum),
      latencyMetric: row.latency_metric as LatencyMetric,
      latencyAllowedRatio: Number(row.latency_allowed_ratio),
      economicsMaterialImprovementRatio: Number(row.economics_material_improvement_ratio),
      minQualitySampleCount: row.min_quality_sample_count as number,
      minReliabilitySampleCount: row.min_reliability_sample_count as number,
      minLatencySampleCount: row.min_latency_sample_count as number,
      requiredConfidence: row.required_confidence as ConfidenceLevel,
      minimumDwellMs: Number(row.minimum_dwell_ms),
      promotionCooldownMs: Number(row.promotion_cooldown_ms),
      maxRecentReversals: row.max_recent_reversals as number,
      canaryValidityDurationMs: Number(row.canary_validity_duration_ms),
      approvalStatus: (row.approval_status as PolicyApprovalStatus) ?? "DRAFT",
      effectiveFrom: row.effective_from as string,
      effectiveUntil: (row.effective_until as string) ?? null,
      approvedBy: (row.approved_by as string) ?? null,
      approvedAt: (row.approved_at as string) ?? null,
      revokedAt: (row.revoked_at as string) ?? null,
      revocationReason: (row.revocation_reason as string) ?? null,
      createdBy: row.created_by as string,
      createdAt: row.created_at as string,
    });
  }
}
