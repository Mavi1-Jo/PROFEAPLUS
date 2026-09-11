/**
 * @file activation-request-repository.ts
 * @description Repository authority for AI Portfolio Activation Requests.
 *              Maintains human-governed activation workflows, approvals, and immutable provenance.
 */

import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AiPortfolioActivationRequest,
  CreateActivationRequestInput,
  ApproveActivationRequestInput,
  RejectActivationRequestInput,
  ActivationRequestStatus,
} from "./types";
import type { PortfolioEnvironment } from "../../ai-orchestrator-economics/portfolio/types";

interface ActivationRequestRow {
  activation_request_id: string;
  environment: string;
  recommendation_id: string;
  promotion_guard_evaluation_id: string;
  expected_champion_portfolio_id: string;
  expected_champion_portfolio_version: number;
  proposed_portfolio_id: string;
  routing_decision_key: string;
  promotion_policy_id: string;
  policy_version: number;
  canary_id: string;
  privacy_approval_id: string | null;
  privacy_profile_version: string;
  requested_at: string;
  requested_by: string;
  approved_at: string | null;
  approved_by: string | null;
  executed_at: string | null;
  executed_by: string | null;
  rejection_reason: string | null;
  status: string;
  evidence_hash: string;
  created_at: string;
}

export class AiPortfolioActivationRequestRepository {
  constructor(private readonly client: SupabaseClient) {}

  private mapRow(row: ActivationRequestRow): AiPortfolioActivationRequest {
    return Object.freeze({
      activationRequestId: row.activation_request_id,
      environment: row.environment as PortfolioEnvironment,
      recommendationId: row.recommendation_id,
      promotionGuardEvaluationId: row.promotion_guard_evaluation_id,
      expectedChampionPortfolioId: row.expected_champion_portfolio_id,
      expectedChampionPortfolioVersion: row.expected_champion_portfolio_version,
      proposedPortfolioId: row.proposed_portfolio_id,
      routingDecisionKey: row.routing_decision_key,
      promotionPolicyId: row.promotion_policy_id,
      policyVersion: row.policy_version,
      canaryId: row.canary_id,
      privacyApprovalId: row.privacy_approval_id,
      privacyProfileVersion: row.privacy_profile_version,
      requestedAt: row.requested_at,
      requestedBy: row.requested_by,
      approvedAt: row.approved_at,
      approvedBy: row.approved_by,
      executedAt: row.executed_at,
      executedBy: row.executed_by,
      rejectionReason: row.rejection_reason,
      status: row.status as ActivationRequestStatus,
      evidenceHash: row.evidence_hash,
      createdAt: row.created_at,
    });
  }

  /**
   * Computes a deterministic SHA-256 hash representing the exact activation request payload.
   */
  private computeEvidenceHash(payload: Record<string, unknown>): string {
    const serialized = JSON.stringify(payload, Object.keys(payload).sort());
    return createHash("sha256").update(serialized).digest("hex");
  }

  /**
   * Creates a new governed activation request in status 'REQUESTED'.
   * Does NOT auto-authorize or auto-execute.
   */
  async createActivationRequest(
    input: CreateActivationRequestInput
  ): Promise<AiPortfolioActivationRequest> {
    // 1. Verify that requestedBy is an active admin
    const { data: adminUser, error: adminErr } = await this.client
      .from("admin_users")
      .select("id, is_active")
      .eq("id", input.requestedBy)
      .single();

    if (adminErr || !adminUser || !adminUser.is_active) {
      throw new Error(
        `UNAUTHORIZED_ADMIN_REQUESTER: Requester '${input.requestedBy}' is not an active admin.`
      );
    }

    const nowIso = new Date().toISOString();
    const evidenceHash = this.computeEvidenceHash({
      environment: input.environment,
      recommendationId: input.recommendationId,
      promotionGuardEvaluationId: input.promotionGuardEvaluationId,
      expectedChampionPortfolioId: input.expectedChampionPortfolioId,
      expectedChampionPortfolioVersion: input.expectedChampionPortfolioVersion,
      proposedPortfolioId: input.proposedPortfolioId,
      routingDecisionKey: input.routingDecisionKey,
      promotionPolicyId: input.promotionPolicyId,
      policyVersion: input.policyVersion,
      canaryId: input.canaryId,
      privacyProfileVersion: input.privacyProfileVersion,
      requestedBy: input.requestedBy,
      requestedAt: nowIso,
    });

    const { data, error } = await this.client
      .from("ai_portfolio_activation_requests")
      .insert({
        environment: input.environment,
        recommendation_id: input.recommendationId,
        promotion_guard_evaluation_id: input.promotionGuardEvaluationId,
        expected_champion_portfolio_id: input.expectedChampionPortfolioId,
        expected_champion_portfolio_version: input.expectedChampionPortfolioVersion,
        proposed_portfolio_id: input.proposedPortfolioId,
        routing_decision_key: input.routingDecisionKey,
        promotion_policy_id: input.promotionPolicyId,
        policy_version: input.policyVersion,
        canary_id: input.canaryId,
        privacy_approval_id: input.privacyApprovalId ?? null,
        privacy_profile_version: input.privacyProfileVersion,
        requested_by: input.requestedBy,
        requested_at: nowIso,
        status: "REQUESTED",
        evidence_hash: evidenceHash,
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(
        `FAILED_TO_CREATE_ACTIVATION_REQUEST: ${error?.message ?? "Unknown database error"}`
      );
    }

    return this.mapRow(data as ActivationRequestRow);
  }

  /**
   * Retrieves an activation request by primary ID.
   */
  async getActivationRequest(
    activationRequestId: string
  ): Promise<AiPortfolioActivationRequest | null> {
    const { data, error } = await this.client
      .from("ai_portfolio_activation_requests")
      .select("*")
      .eq("activation_request_id", activationRequestId)
      .maybeSingle();

    if (error) {
      throw new Error(
        `FAILED_TO_GET_ACTIVATION_REQUEST: ${error.message}`
      );
    }

    return data ? this.mapRow(data as ActivationRequestRow) : null;
  }

  /**
   * Lists activation requests with optional filtering.
   */
  async listActivationRequests(filters?: {
    readonly environment?: PortfolioEnvironment;
    readonly status?: ActivationRequestStatus;
    readonly recommendationId?: string;
  }): Promise<readonly AiPortfolioActivationRequest[]> {
    let query = this.client
      .from("ai_portfolio_activation_requests")
      .select("*")
      .order("requested_at", { ascending: false });

    if (filters?.environment) {
      query = query.eq("environment", filters.environment);
    }
    if (filters?.status) {
      query = query.eq("status", filters.status);
    }
    if (filters?.recommendationId) {
      query = query.eq("recommendation_id", filters.recommendationId);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`FAILED_TO_LIST_ACTIVATION_REQUESTS: ${error.message}`);
    }

    return (data ?? []).map((r) => this.mapRow(r as ActivationRequestRow));
  }

  /**
   * Explicitly approves an activation request.
   * Requires authorized Admin approval. Ordinary teachers or invalid admins fail closed.
   */
  async approveActivationRequest(
    input: ApproveActivationRequestInput
  ): Promise<AiPortfolioActivationRequest> {
    // 1. Verify admin user
    const { data: adminUser, error: adminErr } = await this.client
      .from("admin_users")
      .select("id, is_active")
      .eq("id", input.approvedBy)
      .single();

    if (adminErr || !adminUser || !adminUser.is_active) {
      throw new Error(
        `UNAUTHORIZED_ADMIN_APPROVER: Approver '${input.approvedBy}' is not an active admin.`
      );
    }

    // 2. Fetch current request
    const existing = await this.getActivationRequest(input.activationRequestId);
    if (!existing) {
      throw new Error(
        `ACTIVATION_REQUEST_NOT_FOUND: Request '${input.activationRequestId}' not found.`
      );
    }

    if (existing.status !== "REQUESTED") {
      throw new Error(
        `INVALID_ACTIVATION_STATUS_TRANSITION: Cannot approve request in status '${existing.status}'. Only 'REQUESTED' requests can be approved.`
      );
    }

    const nowIso = new Date().toISOString();
    const { data, error } = await this.client
      .from("ai_portfolio_activation_requests")
      .update({
        status: "APPROVED",
        approved_by: input.approvedBy,
        approved_at: nowIso,
      })
      .eq("activation_request_id", input.activationRequestId)
      .eq("status", "REQUESTED")
      .select()
      .single();

    if (error || !data) {
      throw new Error(
        `FAILED_TO_APPROVE_ACTIVATION_REQUEST: ${error?.message ?? "Unknown database error"}`
      );
    }

    return this.mapRow(data as ActivationRequestRow);
  }

  /**
   * Rejects an activation request with an explicit reason.
   */
  async rejectActivationRequest(
    input: RejectActivationRequestInput
  ): Promise<AiPortfolioActivationRequest> {
    // Verify admin
    const { data: adminUser, error: adminErr } = await this.client
      .from("admin_users")
      .select("id, is_active")
      .eq("id", input.rejectedBy)
      .single();

    if (adminErr || !adminUser || !adminUser.is_active) {
      throw new Error(
        `UNAUTHORIZED_ADMIN_ACTOR: Actor '${input.rejectedBy}' is not an active admin.`
      );
    }

    const { data, error } = await this.client
      .from("ai_portfolio_activation_requests")
      .update({
        status: "REJECTED",
        rejection_reason: input.reason,
      })
      .eq("activation_request_id", input.activationRequestId)
      .in("status", ["REQUESTED", "APPROVED"])
      .select()
      .single();

    if (error || !data) {
      throw new Error(
        `FAILED_TO_REJECT_ACTIVATION_REQUEST: ${error?.message ?? "Request not found or not in rejectable status"}`
      );
    }

    return this.mapRow(data as ActivationRequestRow);
  }

  /**
   * Marks an activation request as STALE (e.g. on Champion CAS mismatch, policy drift, or canary expiry).
   */
  async markActivationRequestStale(
    activationRequestId: string,
    reason: string
  ): Promise<AiPortfolioActivationRequest> {
    const { data, error } = await this.client
      .from("ai_portfolio_activation_requests")
      .update({
        status: "STALE",
        rejection_reason: reason,
      })
      .eq("activation_request_id", activationRequestId)
      .in("status", ["REQUESTED", "APPROVED"])
      .select()
      .single();

    if (error || !data) {
      throw new Error(
        `FAILED_TO_MARK_ACTIVATION_REQUEST_STALE: ${error?.message ?? "Request not found or not in mutable status"}`
      );
    }

    return this.mapRow(data as ActivationRequestRow);
  }
}
