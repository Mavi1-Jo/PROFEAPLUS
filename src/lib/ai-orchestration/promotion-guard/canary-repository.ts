/**
 * PROFE A+ — AI ORCHESTRATION (AIORCH-MP06)
 * Canary Evidence Foundation Repository
 *
 * Persists and validates synthetic & future canary evidence.
 * Strict privacy & holdout constraints:
 * - NO raw prompts
 * - NO raw outputs
 * - NO student PII
 * - Append-only immutable evidence
 *
 * Invariant: Canary evidence fails closed (FAILED, ABORTED, INSUFFICIENT, UNKNOWN = not pass).
 * Canary evidence expires: CANARY_PASS_NEVER_EXPIRES = False.
 * Origin explicit: CANARY_EVIDENCE_ORIGIN_EXPLICIT = True.
 * Synthetic canary firewall: SYNTHETIC_CANARY_CAN_SATISFY_PRODUCTION_GATE = False.
 * Environment scoped: CANARY_EVIDENCE_ENVIRONMENT_SCOPED = True.
 * Cross environment: CROSS_ENVIRONMENT_CANARY_PROMOTION_ALLOWED = False.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { createServiceClient } from "@/lib/supabase/service";
import {
  CanaryEvidenceRecord,
  CanaryEvidenceOrigin,
  CanaryStatus,
  GateResultItem,
  PromotionGateState,
  PRODUCTION_CANARY_ACCEPTED_ORIGINS,
  MANUAL_IMPORTED_VERIFIED_CAN_SATISFY_PRODUCTION_GATE,
  ARBITRARY_MANUAL_CANARY_VALUES_CAN_AUTHORIZE_PRODUCTION,
  CANARY_BINDS_EXPECTED_CHAMPION,
  CANARY_BINDS_EXACT_CHALLENGER_VERSION,
  CANARY_BINDS_ROUTING_DECISION_KEY,
  CANARY_BINDS_TARGET_ENVIRONMENT,
  CANARY_BINDS_PROMOTION_POLICY,
  CANARY_BINDS_PRIVACY_AUTHORITY,
  CROSS_CHAMPION_CANARY_REUSE_ALLOWED,
  CROSS_CHALLENGER_VERSION_CANARY_REUSE_ALLOWED,
  CROSS_ROUTING_KEY_CANARY_REUSE_ALLOWED,
  CROSS_POLICY_CANARY_REUSE_ALLOWED,
  CROSS_PRIVACY_PROFILE_CANARY_REUSE_ALLOWED,
  CHAMPION_CHANGE_STALES_CANARY,
  CHALLENGER_VERSION_CHANGE_STALES_CANARY,
  POLICY_CHANGE_STALES_CANARY,
  PRIVACY_AUTHORITY_CHANGE_STALES_CANARY,
} from "./types";

export const CANARY_PASS_NEVER_EXPIRES = false;
export const CANARY_EVIDENCE_ORIGIN_EXPLICIT = true;
export const SYNTHETIC_CANARY_CAN_SATISFY_PRODUCTION_GATE = false;
export const TEST_CANARY_CAN_AUTHORIZE_PRODUCT_PROMOTION = false;
export const CANARY_EVIDENCE_ENVIRONMENT_SCOPED = true;
export const CROSS_ENVIRONMENT_CANARY_PROMOTION_ALLOWED = false;

export {
  PRODUCTION_CANARY_ACCEPTED_ORIGINS,
  MANUAL_IMPORTED_VERIFIED_CAN_SATISFY_PRODUCTION_GATE,
  ARBITRARY_MANUAL_CANARY_VALUES_CAN_AUTHORIZE_PRODUCTION,
  CANARY_BINDS_EXPECTED_CHAMPION,
  CANARY_BINDS_EXACT_CHALLENGER_VERSION,
  CANARY_BINDS_ROUTING_DECISION_KEY,
  CANARY_BINDS_TARGET_ENVIRONMENT,
  CANARY_BINDS_PROMOTION_POLICY,
  CANARY_BINDS_PRIVACY_AUTHORITY,
  CROSS_CHAMPION_CANARY_REUSE_ALLOWED,
  CROSS_CHALLENGER_VERSION_CANARY_REUSE_ALLOWED,
  CROSS_ROUTING_KEY_CANARY_REUSE_ALLOWED,
  CROSS_POLICY_CANARY_REUSE_ALLOWED,
  CROSS_PRIVACY_PROFILE_CANARY_REUSE_ALLOWED,
  CHAMPION_CHANGE_STALES_CANARY,
  CHALLENGER_VERSION_CHANGE_STALES_CANARY,
  POLICY_CHANGE_STALES_CANARY,
  PRIVACY_AUTHORITY_CHANGE_STALES_CANARY,
};

export interface CanaryValidationContext {
  readonly targetEnvironment?: string;
  readonly expectedChampionCandidateId?: string;
  readonly expectedChampionRegistryVersionId?: string;
  readonly expectedChampionPortfolioId?: string;
  readonly expectedChampionPortfolioVersion?: number;
  readonly expectedChallengerCandidateId?: string;
  readonly expectedChallengerRegistryVersionId?: string;
  readonly expectedRoutingDecisionKey?: string;
  readonly expectedPolicyVersion?: number;
  readonly expectedPromotionPolicyId?: string;
  readonly expectedPrivacyApprovalId?: string | null;
  readonly expectedPrivacyProfileVersion?: string;
  readonly atTime?: string;
}

export interface RecordCanaryEvidenceInput {
  readonly routingDecisionKey: string;
  readonly championCandidateId: string;
  readonly championRegistryVersionId: string;
  readonly championPortfolioId?: string | null;
  readonly championPortfolioVersion?: number | null;
  readonly challengerCandidateId: string;
  readonly challengerRegistryVersionId: string;
  readonly challengerTransport: string;
  readonly challengerInferenceProvider?: string | null;
  readonly origin?: CanaryEvidenceOrigin;
  readonly trafficScope?: string;
  readonly sampleCount: number;
  readonly errorCount?: number;
  readonly schemaFailureCount?: number;
  readonly fallbackCount?: number;
  readonly latencyP50Ms?: number | null;
  readonly latencyP95Ms?: number | null;
  readonly costPerSuccessUsd?: number | null;
  readonly qualityScore?: number | null;
  readonly promotionPolicyId?: string | null;
  readonly policyVersion: number;
  readonly privacyApprovalId?: string | null;
  readonly privacyProfileVersion: string;
  readonly sourceExecutionId?: string | null;
  readonly importedBy?: string | null;
  readonly importedAt?: string | null;
  readonly verifiedBy?: string | null;
  readonly verifiedAt?: string | null;
  readonly sourceSystem?: string | null;
  readonly status: CanaryStatus;
  readonly startedAt: string;
  readonly completedAt: string;
  readonly expiresAt: string;
  readonly environment?: string;
}

export function evaluateCanaryValidity(
  evidence: CanaryEvidenceRecord | null | undefined,
  contextOrAtTime?: CanaryValidationContext | string,
  targetEnvironmentArg = "local",
  contextArg?: CanaryValidationContext
): {
  readonly state: PromotionGateState;
  readonly gateItem: GateResultItem;
} {
  let context: CanaryValidationContext;
  if (typeof contextOrAtTime === "object" && contextOrAtTime !== null) {
    context = contextOrAtTime;
  } else {
    context = {
      atTime: contextOrAtTime,
      targetEnvironment: targetEnvironmentArg,
      ...contextArg,
    };
  }

  const targetEnv = context.targetEnvironment ?? "local";
  const now = context.atTime ? new Date(context.atTime).getTime() : Date.now();
  const nowIso = new Date(now).toISOString();

  if (!evidence) {
    return {
      state: "NOT_EVALUATED",
      gateItem: Object.freeze({
        gateName: "CANARY_PASS",
        state: "NOT_EVALUATED",
        evaluatedAt: nowIso,
        policyVersion: context.expectedPolicyVersion ?? 1,
        evidenceRefs: [],
        evidenceTimestamps: [],
        reasonCode: "CANARY_NOT_EVALUATED",
        reasonDetail: "No canary evidence found for candidate.",
        evaluatorVersion: "MP06-V1.0",
      }),
    };
  }

  // 1. Environment Scoping Check
  if (evidence.environment && targetEnv && evidence.environment !== targetEnv) {
    return {
      state: "FAIL",
      gateItem: Object.freeze({
        gateName: "CANARY_PASS",
        state: "FAIL",
        evaluatedAt: nowIso,
        policyVersion: evidence.policyVersion,
        evidenceRefs: [`canary:${evidence.canaryId}`],
        evidenceTimestamps: [evidence.completedAt],
        reasonCode: "CANARY_ENVIRONMENT_MISMATCH",
        reasonDetail: `Canary evidence was executed in environment '${evidence.environment}' but target environment is '${targetEnv}'. Cross-environment canary promotion is prohibited.`,
        evaluatorVersion: "MP06-V1.0",
      }),
    };
  }

  // 2. Production Canary Firewall (Blocker D & Attempt 3 Hardening)
  if (targetEnv === "production") {
    if (evidence.origin === "SYNTHETIC_TEST") {
      return {
        state: "INSUFFICIENT_EVIDENCE",
        gateItem: Object.freeze({
          gateName: "CANARY_PASS",
          state: "INSUFFICIENT_EVIDENCE",
          evaluatedAt: nowIso,
          policyVersion: evidence.policyVersion,
          evidenceRefs: [`canary:${evidence.canaryId}`, `origin:${evidence.origin}`],
          evidenceTimestamps: [evidence.completedAt],
          reasonCode: "CANARY_SYNTHETIC_BLOCKED_FOR_PRODUCTION",
          reasonDetail: "Synthetic test canary evidence cannot authorize Production promotion. Real Product canary evidence is strictly required.",
          evaluatorVersion: "MP06-V1.0",
        }),
      };
    }

    if (evidence.origin === "MANUAL_IMPORTED_VERIFIED") {
      return {
        state: "INSUFFICIENT_EVIDENCE",
        gateItem: Object.freeze({
          gateName: "CANARY_PASS",
          state: "INSUFFICIENT_EVIDENCE",
          evaluatedAt: nowIso,
          policyVersion: evidence.policyVersion,
          evidenceRefs: [`canary:${evidence.canaryId}`, `origin:${evidence.origin}`],
          evidenceTimestamps: [evidence.completedAt],
          reasonCode: "CANARY_MANUAL_IMPORT_BLOCKED_FOR_PRODUCTION",
          reasonDetail: "Manual imported canary evidence cannot satisfy Production promotion. Real Product canary evidence is strictly required.",
          evaluatorVersion: "MP06-V1.0",
        }),
      };
    }

    if (evidence.origin !== "REAL_PRODUCT_CANARY") {
      return {
        state: "INSUFFICIENT_EVIDENCE",
        gateItem: Object.freeze({
          gateName: "CANARY_PASS",
          state: "INSUFFICIENT_EVIDENCE",
          evaluatedAt: nowIso,
          policyVersion: evidence.policyVersion,
          evidenceRefs: [`canary:${evidence.canaryId}`, `origin:${evidence.origin}`],
          evidenceTimestamps: [evidence.completedAt],
          reasonCode: "CANARY_ORIGIN_NOT_ACCEPTED_FOR_PRODUCTION",
          reasonDetail: `Origin '${evidence.origin}' is not authorized to satisfy Production CANARY_PASS. Only REAL_PRODUCT_CANARY is accepted.`,
          evaluatorVersion: "MP06-V1.0",
        }),
      };
    }
  }

  // 3. Exact Identity Binding (Attempt 3 Defects 4)
  // 3a. Routing Decision Key Match
  if (context.expectedRoutingDecisionKey && evidence.routingDecisionKey !== context.expectedRoutingDecisionKey) {
    return {
      state: "FAIL",
      gateItem: Object.freeze({
        gateName: "CANARY_PASS",
        state: "FAIL",
        evaluatedAt: nowIso,
        policyVersion: evidence.policyVersion,
        evidenceRefs: [`canary:${evidence.canaryId}`, `key:${evidence.routingDecisionKey}`],
        evidenceTimestamps: [evidence.completedAt],
        reasonCode: "CANARY_ROUTING_KEY_MISMATCH",
        reasonDetail: `Canary routing key '${evidence.routingDecisionKey}' does not match expected '${context.expectedRoutingDecisionKey}'. Cross-routing-key canary reuse is prohibited.`,
        evaluatorVersion: "MP06-V1.0",
      }),
    };
  }

  // 3b. Champion Candidate ID Match
  if (context.expectedChampionCandidateId && evidence.championCandidateId !== context.expectedChampionCandidateId) {
    return {
      state: "FAIL",
      gateItem: Object.freeze({
        gateName: "CANARY_PASS",
        state: "FAIL",
        evaluatedAt: nowIso,
        policyVersion: evidence.policyVersion,
        evidenceRefs: [`canary:${evidence.canaryId}`, `champion:${evidence.championCandidateId}`],
        evidenceTimestamps: [evidence.completedAt],
        reasonCode: "CANARY_CHAMPION_MISMATCH",
        reasonDetail: `Canary champion '${evidence.championCandidateId}' does not match expected champion '${context.expectedChampionCandidateId}'. Champion change stales canary.`,
        evaluatorVersion: "MP06-V1.0",
      }),
    };
  }

  // 3c. Champion Registry Version Match
  if (context.expectedChampionRegistryVersionId && evidence.championRegistryVersionId !== context.expectedChampionRegistryVersionId) {
    return {
      state: "FAIL",
      gateItem: Object.freeze({
        gateName: "CANARY_PASS",
        state: "FAIL",
        evaluatedAt: nowIso,
        policyVersion: evidence.policyVersion,
        evidenceRefs: [`canary:${evidence.canaryId}`],
        evidenceTimestamps: [evidence.completedAt],
        reasonCode: "CANARY_CHAMPION_VERSION_MISMATCH",
        reasonDetail: `Canary champion registry version '${evidence.championRegistryVersionId}' does not match expected '${context.expectedChampionRegistryVersionId}'.`,
        evaluatorVersion: "MP06-V1.0",
      }),
    };
  }

  // 3d. Challenger Candidate ID Match
  if (context.expectedChallengerCandidateId && evidence.challengerCandidateId !== context.expectedChallengerCandidateId) {
    return {
      state: "FAIL",
      gateItem: Object.freeze({
        gateName: "CANARY_PASS",
        state: "FAIL",
        evaluatedAt: nowIso,
        policyVersion: evidence.policyVersion,
        evidenceRefs: [`canary:${evidence.canaryId}`, `challenger:${evidence.challengerCandidateId}`],
        evidenceTimestamps: [evidence.completedAt],
        reasonCode: "CANARY_CHALLENGER_MISMATCH",
        reasonDetail: `Canary challenger '${evidence.challengerCandidateId}' does not match expected challenger '${context.expectedChallengerCandidateId}'.`,
        evaluatorVersion: "MP06-V1.0",
      }),
    };
  }

  // 3e. Challenger Registry Version Match
  if (context.expectedChallengerRegistryVersionId && evidence.challengerRegistryVersionId !== context.expectedChallengerRegistryVersionId) {
    return {
      state: "FAIL",
      gateItem: Object.freeze({
        gateName: "CANARY_PASS",
        state: "FAIL",
        evaluatedAt: nowIso,
        policyVersion: evidence.policyVersion,
        evidenceRefs: [`canary:${evidence.canaryId}`],
        evidenceTimestamps: [evidence.completedAt],
        reasonCode: "CANARY_CHALLENGER_VERSION_MISMATCH",
        reasonDetail: `Canary challenger registry version '${evidence.challengerRegistryVersionId}' does not match expected '${context.expectedChallengerRegistryVersionId}'. Challenger version change stales canary.`,
        evaluatorVersion: "MP06-V1.0",
      }),
    };
  }

  // 3f. Promotion Policy Version Match
  if (context.expectedPolicyVersion != null && evidence.policyVersion !== context.expectedPolicyVersion) {
    return {
      state: "FAIL",
      gateItem: Object.freeze({
        gateName: "CANARY_PASS",
        state: "FAIL",
        evaluatedAt: nowIso,
        policyVersion: evidence.policyVersion,
        evidenceRefs: [`canary:${evidence.canaryId}`, `policy_v:${evidence.policyVersion}`],
        evidenceTimestamps: [evidence.completedAt],
        reasonCode: "CANARY_POLICY_MISMATCH",
        reasonDetail: `Canary policy version ${evidence.policyVersion} does not match expected policy version ${context.expectedPolicyVersion}. Policy change stales canary.`,
        evaluatorVersion: "MP06-V1.0",
      }),
    };
  }

  // 3g. Privacy Profile / Authority Match
  if (context.expectedPrivacyProfileVersion && evidence.privacyProfileVersion !== context.expectedPrivacyProfileVersion) {
    return {
      state: "FAIL",
      gateItem: Object.freeze({
        gateName: "CANARY_PASS",
        state: "FAIL",
        evaluatedAt: nowIso,
        policyVersion: evidence.policyVersion,
        evidenceRefs: [`canary:${evidence.canaryId}`],
        evidenceTimestamps: [evidence.completedAt],
        reasonCode: "CANARY_PRIVACY_PROFILE_MISMATCH",
        reasonDetail: `Canary privacy profile '${evidence.privacyProfileVersion}' does not match expected '${context.expectedPrivacyProfileVersion}'.`,
        evaluatorVersion: "MP06-V1.0",
      }),
    };
  }

  if (context.expectedPrivacyApprovalId && evidence.privacyApprovalId && evidence.privacyApprovalId !== context.expectedPrivacyApprovalId) {
    return {
      state: "FAIL",
      gateItem: Object.freeze({
        gateName: "CANARY_PASS",
        state: "FAIL",
        evaluatedAt: nowIso,
        policyVersion: evidence.policyVersion,
        evidenceRefs: [`canary:${evidence.canaryId}`, `privacy_appr:${evidence.privacyApprovalId}`],
        evidenceTimestamps: [evidence.completedAt],
        reasonCode: "CANARY_PRIVACY_AUTHORITY_MISMATCH",
        reasonDetail: `Canary privacy authority '${evidence.privacyApprovalId}' does not match expected authority '${context.expectedPrivacyApprovalId}'. Privacy authority change stales canary.`,
        evaluatorVersion: "MP06-V1.0",
      }),
    };
  }

  // 4. Expiration Check
  const expiryMs = new Date(evidence.expiresAt).getTime();
  if (now >= expiryMs) {
    return {
      state: "STALE_EVIDENCE",
      gateItem: Object.freeze({
        gateName: "CANARY_PASS",
        state: "STALE_EVIDENCE",
        evaluatedAt: nowIso,
        policyVersion: evidence.policyVersion,
        evidenceRefs: [`canary:${evidence.canaryId}`],
        evidenceTimestamps: [evidence.completedAt],
        reasonCode: "CANARY_EXPIRED",
        reasonDetail: `Canary evidence expired at ${evidence.expiresAt}. An old canary cannot permanently authorize promotion.`,
        evaluatorVersion: "MP06-V1.0",
      }),
    };
  }

  // 5. Status Check
  if (evidence.status === "FAILED" || evidence.status === "ABORTED") {
    return {
      state: "FAIL",
      gateItem: Object.freeze({
        gateName: "CANARY_PASS",
        state: "FAIL",
        evaluatedAt: nowIso,
        policyVersion: evidence.policyVersion,
        evidenceRefs: [`canary:${evidence.canaryId}`],
        evidenceTimestamps: [evidence.completedAt],
        reasonCode: `CANARY_${evidence.status}`,
        reasonDetail: `Canary execution completed with status '${evidence.status}'. Errors: ${evidence.errorCount}, Schema failures: ${evidence.schemaFailureCount}.`,
        evaluatorVersion: "MP06-V1.0",
      }),
    };
  }

  // 6. Sample Sufficiency Check
  if (evidence.status === "INSUFFICIENT_EVIDENCE" || evidence.sampleCount < 10) {
    return {
      state: "INSUFFICIENT_EVIDENCE",
      gateItem: Object.freeze({
        gateName: "CANARY_PASS",
        state: "INSUFFICIENT_EVIDENCE",
        evaluatedAt: nowIso,
        policyVersion: evidence.policyVersion,
        evidenceRefs: [`canary:${evidence.canaryId}`],
        evidenceTimestamps: [evidence.completedAt],
        reasonCode: "CANARY_INSUFFICIENT_SAMPLES",
        reasonDetail: `Canary sample count ${evidence.sampleCount} is insufficient for promotion. Minimum required: 10.`,
        evaluatorVersion: "MP06-V1.0",
      }),
    };
  }

  // 7. Passed Canary Check
  if (evidence.status === "PASSED") {
    return {
      state: "PASS",
      gateItem: Object.freeze({
        gateName: "CANARY_PASS",
        state: "PASS",
        evaluatedAt: nowIso,
        policyVersion: evidence.policyVersion,
        evidenceRefs: [
          `canary:${evidence.canaryId}`,
          `hash:${evidence.evidenceHash}`,
          `origin:${evidence.origin}`,
        ],
        evidenceTimestamps: [evidence.completedAt],
        reasonCode: "CANARY_SUCCESS",
        reasonDetail: `Canary passed with sample count ${evidence.sampleCount}, error count ${evidence.errorCount}, origin '${evidence.origin}'.`,
        evaluatorVersion: "MP06-V1.0",
      }),
    };
  }

  return {
    state: "FAIL",
    gateItem: Object.freeze({
      gateName: "CANARY_PASS",
      state: "FAIL",
      evaluatedAt: nowIso,
      policyVersion: evidence.policyVersion,
      evidenceRefs: [`canary:${evidence.canaryId}`],
      evidenceTimestamps: [evidence.completedAt],
      reasonCode: "CANARY_UNKNOWN_STATUS",
      reasonDetail: `Unrecognized canary status '${evidence.status}'.`,
      evaluatorVersion: "MP06-V1.0",
    }),
  };
}

export class CanaryEvidenceRepository {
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
   * Persists immutable canary evidence record with origin and identity binding.
   */
  async recordCanaryEvidence(input: RecordCanaryEvidenceInput): Promise<CanaryEvidenceRecord> {
    const errorCount = input.errorCount ?? 0;
    const schemaFailureCount = input.schemaFailureCount ?? 0;
    const fallbackCount = input.fallbackCount ?? 0;
    const environment = input.environment ?? "local";
    const origin: CanaryEvidenceOrigin = input.origin ?? "SYNTHETIC_TEST";

    // Deterministic hash without raw content
    const hashPayload = [
      input.routingDecisionKey,
      input.championCandidateId,
      input.challengerCandidateId,
      input.sampleCount,
      errorCount,
      schemaFailureCount,
      fallbackCount,
      input.qualityScore ?? "null",
      origin,
      input.status,
      input.completedAt,
    ].join("|");

    const evidenceHash = createHash("sha256").update(hashPayload).digest("hex");

    const { data, error } = await this.getClient()
      .from("ai_model_canary_evidence")
      .insert({
        routing_decision_key: input.routingDecisionKey,
        champion_candidate_id: input.championCandidateId,
        champion_registry_version_id: input.championRegistryVersionId,
        champion_portfolio_id: input.championPortfolioId ?? null,
        champion_portfolio_version: input.championPortfolioVersion ?? null,
        challenger_candidate_id: input.challengerCandidateId,
        challenger_registry_version_id: input.challengerRegistryVersionId,
        challenger_transport: input.challengerTransport,
        challenger_inference_provider: input.challengerInferenceProvider ?? null,
        origin,
        traffic_scope: input.trafficScope ?? "SYNTHETIC_CANARY",
        sample_count: input.sampleCount,
        error_count: errorCount,
        schema_failure_count: schemaFailureCount,
        fallback_count: fallbackCount,
        latency_p50_ms: input.latencyP50Ms ?? null,
        latency_p95_ms: input.latencyP95Ms ?? null,
        cost_per_success_usd: input.costPerSuccessUsd ?? null,
        quality_score: input.qualityScore ?? null,
        promotion_policy_id: input.promotionPolicyId ?? null,
        policy_version: input.policyVersion,
        privacy_approval_id: input.privacyApprovalId ?? null,
        privacy_profile_version: input.privacyProfileVersion,
        source_execution_id: input.sourceExecutionId ?? null,
        imported_by: input.importedBy ?? null,
        imported_at: input.importedAt ?? null,
        verified_by: input.verifiedBy ?? null,
        verified_at: input.verifiedAt ?? null,
        source_system: input.sourceSystem ?? null,
        status: input.status,
        started_at: input.startedAt,
        completed_at: input.completedAt,
        expires_at: input.expiresAt,
        evidence_hash: evidenceHash,
        environment,
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to record canary evidence: ${error?.message ?? "unknown error"}`);
    }

    return this.mapRow(data);
  }

  /**
   * Retrieves the latest canary evidence for a specific challenger and routing key.
   */
  async getLatestCanaryEvidence(
    routingDecisionKey: string,
    challengerCandidateId: string,
    championCandidateId?: string,
    environment = "local"
  ): Promise<CanaryEvidenceRecord | null> {
    let query = this.getClient()
      .from("ai_model_canary_evidence")
      .select()
      .eq("routing_decision_key", routingDecisionKey)
      .eq("challenger_candidate_id", challengerCandidateId)
      .eq("environment", environment)
      .order("completed_at", { ascending: false })
      .limit(1);

    if (championCandidateId) {
      query = query.eq("champion_candidate_id", championCandidateId);
    }

    const { data, error } = await query.maybeSingle();

    if (error || !data) return null;
    return this.mapRow(data);
  }

  /**
   * Evaluates validity of canary evidence at timestamp T with target environment.
   */
  evaluateCanaryValidity(
    evidence: CanaryEvidenceRecord | null | undefined,
    contextOrAtTime?: CanaryValidationContext | string,
    targetEnvironment = "local",
    contextArg?: CanaryValidationContext
  ): {
    readonly state: PromotionGateState;
    readonly gateItem: GateResultItem;
  } {
    return evaluateCanaryValidity(evidence, contextOrAtTime, targetEnvironment, contextArg);
  }

  private mapRow(row: Record<string, unknown>): CanaryEvidenceRecord {
    return Object.freeze({
      canaryId: row.canary_id as string,
      routingDecisionKey: row.routing_decision_key as string,
      championCandidateId: row.champion_candidate_id as string,
      championRegistryVersionId: row.champion_registry_version_id as string,
      championPortfolioId: (row.champion_portfolio_id as string) ?? null,
      championPortfolioVersion: row.champion_portfolio_version != null ? Number(row.champion_portfolio_version) : null,
      challengerCandidateId: row.challenger_candidate_id as string,
      challengerRegistryVersionId: row.challenger_registry_version_id as string,
      challengerTransport: row.challenger_transport as string,
      challengerInferenceProvider: (row.challenger_inference_provider as string) ?? null,
      origin: (row.origin as CanaryEvidenceOrigin) ?? "SYNTHETIC_TEST",
      trafficScope: row.traffic_scope as string,
      sampleCount: row.sample_count as number,
      errorCount: row.error_count as number,
      schemaFailureCount: row.schema_failure_count as number,
      fallbackCount: row.fallback_count as number,
      latencyP50Ms: row.latency_p50_ms ? Number(row.latency_p50_ms) : null,
      latencyP95Ms: row.latency_p95_ms ? Number(row.latency_p95_ms) : null,
      costPerSuccessUsd: row.cost_per_success_usd ? Number(row.cost_per_success_usd) : null,
      qualityScore: row.quality_score ? Number(row.quality_score) : null,
      promotionPolicyId: (row.promotion_policy_id as string) ?? null,
      policyVersion: row.policy_version as number,
      privacyApprovalId: (row.privacy_approval_id as string) ?? null,
      privacyProfileVersion: row.privacy_profile_version as string,
      sourceExecutionId: (row.source_execution_id as string) ?? null,
      importedBy: (row.imported_by as string) ?? null,
      importedAt: (row.imported_at as string) ?? null,
      verifiedBy: (row.verified_by as string) ?? null,
      verifiedAt: (row.verified_at as string) ?? null,
      sourceSystem: (row.source_system as string) ?? null,
      status: row.status as CanaryStatus,
      startedAt: row.started_at as string,
      completedAt: row.completed_at as string,
      expiresAt: row.expires_at as string,
      evidenceHash: row.evidence_hash as string,
      environment: row.environment as string,
      createdAt: row.created_at as string,
    });
  }
}

