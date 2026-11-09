/**
 * PROFE A+ — AI ORCHESTRATION (AIORCH-MP05)
 * Human-Governed Contextual Privacy Approval Authority Repository
 *
 * Implements versioned, effective-dated, revocable privacy approvals
 * per model candidate, registry version, model owner, transport, inference provider,
 * region, and Profe A+ data class.
 *
 * Distinguishes:
 * - Historical Human Approval Decision: PENDING | APPROVED | REJECTED | REVOKED
 * - Current Effective Privacy State: ELIGIBLE | REVIEW_REQUIRED | EXPIRED | REVOKED | NOT_APPROVED | CONDITION_MISMATCH
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AiModelPrivacyApprovalRecord,
  CreatePrivacyApprovalInput,
  PointInTimePrivacyApprovalState,
  DataClassKey,
  HumanApprovalStatus,
  EffectivePrivacyState,
  EffectivePrivacyEvaluationResult,
  AiMarketEvidenceItem,
  ContextualPrivacyClaim,
  FactDomain,
  DiscoverySourceType,
  EvidenceConfidence,
} from "./types";
import { createApprovalBasisHash } from "./types";

export class PrivacyApprovalRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  // ---------------------------------------------------------------------------
  // 1. Create Human-Governed Privacy Approval Record
  // ---------------------------------------------------------------------------
  async createPrivacyApproval(input: CreatePrivacyApprovalInput): Promise<AiModelPrivacyApprovalRecord> {
    const environment = input.environment ?? "local";
    const status: HumanApprovalStatus = input.approvalStatus ?? "APPROVED";
    const evidenceIds = input.evidenceIds ?? [];

    const basisHash =
      input.approvalBasisHash ??
      createApprovalBasisHash(evidenceIds, {
        modelOwner: input.modelOwner,
        canonicalModelId: input.canonicalModelId,
        transport: input.transport,
        zeroDataRetentionRequired: input.zeroDataRetentionRequired ?? true,
        noPromptTrainingRequired: input.noPromptTrainingRequired ?? true,
        allowedDataClasses: input.allowedDataClasses,
      });

    const { data, error } = await this.supabase
      .from("ai_model_privacy_approvals")
      .insert({
        candidate_id: input.candidateId ?? null,
        registry_version_id: input.registryVersionId ?? null,
        model_owner: input.modelOwner,
        canonical_model_id: input.canonicalModelId,
        exact_model_version: input.exactModelVersion ?? null,
        transport: input.transport,
        inference_provider: input.inferenceProvider ?? null,
        provider_region: input.providerRegion ?? null,
        deployment_scope: input.deploymentScope ?? null,
        upstream_credential_type: input.upstreamCredentialType ?? null,
        zero_data_retention_required: input.zeroDataRetentionRequired ?? true,
        no_prompt_training_required: input.noPromptTrainingRequired ?? true,
        allowed_data_classes: input.allowedDataClasses,
        approval_status: status,
        evidence_reference: input.evidenceReference ?? null,
        evidence_ids: evidenceIds,
        approval_basis_hash: basisHash,
        approved_by: input.approvedBy ?? null,
        approved_at: input.approvedAt ?? new Date().toISOString(),
        effective_from: input.effectiveFrom ?? new Date().toISOString(),
        effective_until: input.effectiveUntil ?? null,
        environment,
        metadata: input.metadata ?? {},
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to create privacy approval: ${error?.message ?? "unknown error"}`);
    }

    return this.mapRow(data);
  }

  // ---------------------------------------------------------------------------
  // 2. Revoke Privacy Approval Explicitly
  // ---------------------------------------------------------------------------
  async revokePrivacyApproval(
    approvalId: string,
    revokedBy: string,
    reason?: string
  ): Promise<AiModelPrivacyApprovalRecord> {
    const { data, error } = await this.supabase
      .from("ai_model_privacy_approvals")
      .update({
        approval_status: "REVOKED",
        revoked_by: revokedBy,
        revoked_at: new Date().toISOString(),
        revocation_reason: reason ?? "Manual human administrative revocation",
      })
      .eq("privacy_approval_id", approvalId)
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to revoke privacy approval: ${error?.message ?? "unknown error"}`);
    }

    return this.mapRow(data);
  }

  // ---------------------------------------------------------------------------
  // 3. Reconstruct Historical Human Privacy Approval at Timestamp T
  // Preserves human approval decision: MARKET_EVIDENCE_CHANGE_REWRITES_HUMAN_APPROVAL=False
  // ---------------------------------------------------------------------------
  async reconstructHumanPrivacyApprovalAtTime(
    modelOwner: string,
    canonicalModelId: string,
    transport: string,
    timestamp: string,
    inferenceProvider?: string | null,
    environment = "local"
  ): Promise<{
    humanApproval: AiModelPrivacyApprovalRecord | null;
    historicalStatus: HumanApprovalStatus | "NOT_APPROVED";
  }> {
    let query = this.supabase
      .from("ai_model_privacy_approvals")
      .select("*")
      .eq("model_owner", modelOwner)
      .eq("canonical_model_id", canonicalModelId)
      .eq("transport", transport)
      .eq("environment", environment)
      .lte("effective_from", timestamp)
      .order("effective_from", { ascending: false });

    if (inferenceProvider) {
      query = query.or(`inference_provider.eq.${inferenceProvider},inference_provider.is.null`);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`Failed to query human privacy approvals: ${error.message}`);
    }

    const rows = (data ?? []).map((r) => this.mapRow(r));
    if (rows.length === 0) {
      return { humanApproval: null, historicalStatus: "NOT_APPROVED" };
    }

    const targetMs = new Date(timestamp).getTime();

    for (const record of rows) {
      // Check if it was revoked at or before timestamp T
      const isRevokedBeforeT = record.revokedAt && targetMs >= new Date(record.revokedAt).getTime();
      if (isRevokedBeforeT) {
        return { humanApproval: record, historicalStatus: "REVOKED" };
      }

      // Check if it was approved before timestamp T
      const isApprovedBeforeT = record.approvedAt ? targetMs >= new Date(record.approvedAt).getTime() : true;
      if (isApprovedBeforeT) {
        // Even if later revoked at T2 > T, at timestamp T the human decision was APPROVED!
        const statusAtT: HumanApprovalStatus = record.approvalStatus === "REVOKED" ? "APPROVED" : record.approvalStatus;
        return { humanApproval: record, historicalStatus: statusAtT };
      }
    }

    return { humanApproval: rows[0], historicalStatus: rows[0].approvalStatus };
  }

  // ---------------------------------------------------------------------------
  // 4. Evaluate Effective Privacy State at Timestamp T
  // Compares human approval with current applicable evidence and requested context.
  // ---------------------------------------------------------------------------
  async evaluateEffectivePrivacyAtTime(
    modelOwner: string,
    canonicalModelId: string,
    transport: string,
    dataClass: DataClassKey,
    timestamp: string,
    options?: {
      inferenceProvider?: string | null;
      providerRegion?: string | null;
      deploymentScope?: string | null;
      candidateId?: string | null;
      environment?: string;
      currentEvidence?: readonly AiMarketEvidenceItem[];
    }
  ): Promise<EffectivePrivacyEvaluationResult> {
    const environment = options?.environment ?? "local";

    const { humanApproval, historicalStatus } = await this.reconstructHumanPrivacyApprovalAtTime(
      modelOwner,
      canonicalModelId,
      transport,
      timestamp,
      options?.inferenceProvider,
      environment
    );

    // Case 1: No human approval exists
    if (!humanApproval || historicalStatus === "NOT_APPROVED") {
      return {
        effectiveState: "NOT_APPROVED",
        eligible: false,
        humanApprovalStatus: "PENDING",
        approvalId: null,
        modelOwner,
        canonicalModelId,
        candidateId: options?.candidateId ?? null,
        dataClass,
        reason: `No human privacy approval exists for model '${canonicalModelId}' (owner: '${modelOwner}') on transport '${transport}'`,
        evidenceBasisHash: null,
        applicableEvidenceIds: [],
      };
    }

    // Case 2: Approval was revoked at timestamp T
    if (historicalStatus === "REVOKED") {
      return {
        effectiveState: "REVOKED",
        eligible: false,
        humanApprovalStatus: "REVOKED",
        approvalId: humanApproval.privacyApprovalId,
        modelOwner,
        canonicalModelId,
        candidateId: humanApproval.candidateId ?? options?.candidateId ?? null,
        dataClass,
        reason: `Human privacy approval ${humanApproval.privacyApprovalId} was revoked: ${humanApproval.revocationReason ?? "revoked"}`,
        evidenceBasisHash: humanApproval.approvalBasisHash,
        applicableEvidenceIds: humanApproval.evidenceIds,
      };
    }

    // Case 3: Rejected or Pending
    if (historicalStatus === "REJECTED" || historicalStatus === "PENDING") {
      return {
        effectiveState: "NOT_APPROVED",
        eligible: false,
        humanApprovalStatus: historicalStatus,
        approvalId: humanApproval.privacyApprovalId,
        modelOwner,
        canonicalModelId,
        candidateId: humanApproval.candidateId ?? options?.candidateId ?? null,
        dataClass,
        reason: `Human privacy approval is in status '${historicalStatus}'`,
        evidenceBasisHash: humanApproval.approvalBasisHash,
        applicableEvidenceIds: humanApproval.evidenceIds,
      };
    }

    // Case 4: Candidate ID binding mismatch (strict identity verification)
    if (humanApproval.candidateId && options?.candidateId && humanApproval.candidateId !== options.candidateId) {
      return {
        effectiveState: "CONDITION_MISMATCH",
        eligible: false,
        humanApprovalStatus: historicalStatus,
        approvalId: humanApproval.privacyApprovalId,
        modelOwner,
        canonicalModelId,
        candidateId: options.candidateId,
        dataClass,
        reason: `Approval candidateId '${humanApproval.candidateId}' does not match requested candidateId '${options.candidateId}'`,
        evidenceBasisHash: humanApproval.approvalBasisHash,
        applicableEvidenceIds: humanApproval.evidenceIds,
      };
    }

    // Case 5: Expired effective window
    const targetMs = new Date(timestamp).getTime();
    if (humanApproval.effectiveUntil && targetMs >= new Date(humanApproval.effectiveUntil).getTime()) {
      return {
        effectiveState: "EXPIRED",
        eligible: false,
        humanApprovalStatus: historicalStatus,
        approvalId: humanApproval.privacyApprovalId,
        modelOwner,
        canonicalModelId,
        candidateId: humanApproval.candidateId,
        dataClass,
        reason: `Privacy approval expired on ${humanApproval.effectiveUntil}`,
        evidenceBasisHash: humanApproval.approvalBasisHash,
        applicableEvidenceIds: humanApproval.evidenceIds,
      };
    }

    // Case 6: Contextual Scope Mismatch (Inference Provider, Region, Deployment)
    if (humanApproval.inferenceProvider && options?.inferenceProvider && humanApproval.inferenceProvider !== options.inferenceProvider) {
      return {
        effectiveState: "CONDITION_MISMATCH",
        eligible: false,
        humanApprovalStatus: historicalStatus,
        approvalId: humanApproval.privacyApprovalId,
        modelOwner,
        canonicalModelId,
        candidateId: humanApproval.candidateId,
        dataClass,
        reason: `Approval is scoped to inference provider '${humanApproval.inferenceProvider}', does not match requested '${options.inferenceProvider}'`,
        evidenceBasisHash: humanApproval.approvalBasisHash,
        applicableEvidenceIds: humanApproval.evidenceIds,
      };
    }

    if (humanApproval.providerRegion && options?.providerRegion && humanApproval.providerRegion !== options.providerRegion) {
      return {
        effectiveState: "CONDITION_MISMATCH",
        eligible: false,
        humanApprovalStatus: historicalStatus,
        approvalId: humanApproval.privacyApprovalId,
        modelOwner,
        canonicalModelId,
        candidateId: humanApproval.candidateId,
        dataClass,
        reason: `Approval is scoped to region '${humanApproval.providerRegion}', does not match requested '${options.providerRegion}'`,
        evidenceBasisHash: humanApproval.approvalBasisHash,
        applicableEvidenceIds: humanApproval.evidenceIds,
      };
    }

    if (humanApproval.deploymentScope && options?.deploymentScope && humanApproval.deploymentScope !== options.deploymentScope) {
      return {
        effectiveState: "CONDITION_MISMATCH",
        eligible: false,
        humanApprovalStatus: historicalStatus,
        approvalId: humanApproval.privacyApprovalId,
        modelOwner,
        canonicalModelId,
        candidateId: humanApproval.candidateId,
        dataClass,
        reason: `Approval is scoped to deployment '${humanApproval.deploymentScope}', does not match requested '${options.deploymentScope}'`,
        evidenceBasisHash: humanApproval.approvalBasisHash,
        applicableEvidenceIds: humanApproval.evidenceIds,
      };
    }

    // Case 7: Data Class Permission
    const isDataClassAllowed = Boolean(humanApproval.allowedDataClasses[dataClass]);
    if (!isDataClassAllowed) {
      return {
        effectiveState: "CONDITION_MISMATCH",
        eligible: false,
        humanApprovalStatus: historicalStatus,
        approvalId: humanApproval.privacyApprovalId,
        modelOwner,
        canonicalModelId,
        candidateId: humanApproval.candidateId,
        dataClass,
        reason: `Privacy profile approved for model, but data class ${dataClass} is NOT permitted`,
        evidenceBasisHash: humanApproval.approvalBasisHash,
        applicableEvidenceIds: humanApproval.evidenceIds,
      };
    }

    // Case 8: Material Evidence Change Verification
    // Non-material changes (PRICE, MODEL_METADATA, etc.) do NOT invalidate privacy approval!
    let evidenceList = options?.currentEvidence;
    if (!evidenceList) {
      const { data: evData } = await this.supabase
        .from("ai_market_evidence")
        .select("*")
        .eq("canonical_model_id", canonicalModelId)
        .eq("environment", environment)
        .lte("observed_at", timestamp)
        .order("observed_at", { ascending: false });

      if (evData) {
        evidenceList = evData.map((e: Record<string, unknown>) => ({
          evidenceId: String(e.evidence_id),
          discoveryRunId: String(e.discovery_run_id),
          canonicalModelCandidateId: e.canonical_model_candidate_id ? String(e.canonical_model_candidate_id) : null,
          canonicalModelId: String(e.canonical_model_id),
          factDomain: e.fact_domain as FactDomain,
          factKey: String(e.fact_key),
          normalizedValue: (e.normalized_value as Record<string, unknown>) ?? {},
          rawEvidenceSummary: (e.raw_evidence_summary as Record<string, unknown>) ?? {},
          sourceType: e.source_type as DiscoverySourceType,
          sourceIdentifier: String(e.source_identifier),
          observedAt: String(e.observed_at),
          effectiveAt: e.effective_at ? String(e.effective_at) : null,
          staleAfter: e.stale_after ? String(e.stale_after) : null,
          sourceSnapshotHash: String(e.source_snapshot_hash),
          evidenceConfidence: (e.evidence_confidence as EvidenceConfidence) ?? "HIGH",
          supersedesEvidenceId: e.supersedes_evidence_id ? String(e.supersedes_evidence_id) : null,
          environment: String(e.environment),
          createdAt: String(e.created_at),
        }));
      }
    }

    if (evidenceList && evidenceList.length > 0) {
      // Find newer PRIVACY_CLAIM evidence that materially contradicts required conditions
      const approvalTimeMs = humanApproval.approvedAt ? new Date(humanApproval.approvedAt).getTime() : 0;
      const privacyClaims = evidenceList.filter(
        (ev) => ev.factDomain === "PRIVACY_CLAIM" && new Date(ev.observedAt).getTime() > approvalTimeMs
      );

      for (const ev of privacyClaims) {
        const claim = (ev.normalizedValue.claim as ContextualPrivacyClaim) ?? (ev.normalizedValue as unknown as ContextualPrivacyClaim);
        if (claim) {
          // Contradiction 1: Zero Data Retention required, but claim states false
          if (humanApproval.zeroDataRetentionRequired && claim.zeroDataRetentionClaimed === false) {
            return {
              effectiveState: "REVIEW_REQUIRED",
              eligible: false, // REVIEW_REQUIRED is ineligible for protected traffic
              humanApprovalStatus: historicalStatus, // Historical decision remains APPROVED!
              approvalId: humanApproval.privacyApprovalId,
              modelOwner,
              canonicalModelId,
              candidateId: humanApproval.candidateId,
              dataClass,
              reason: "Material change in privacy claim evidence: zeroDataRetentionClaimed is false, contradicting approval requirements",
              evidenceBasisHash: humanApproval.approvalBasisHash,
              applicableEvidenceIds: [ev.evidenceId, ...humanApproval.evidenceIds],
            };
          }

          // Contradiction 2: No Prompt Training required, but claim states false
          if (humanApproval.noPromptTrainingRequired && claim.noPromptTrainingClaimed === false) {
            return {
              effectiveState: "REVIEW_REQUIRED",
              eligible: false,
              humanApprovalStatus: historicalStatus,
              approvalId: humanApproval.privacyApprovalId,
              modelOwner,
              canonicalModelId,
              candidateId: humanApproval.candidateId,
              dataClass,
              reason: "Material change in privacy claim evidence: noPromptTrainingClaimed is false, contradicting approval requirements",
              evidenceBasisHash: humanApproval.approvalBasisHash,
              applicableEvidenceIds: [ev.evidenceId, ...humanApproval.evidenceIds],
            };
          }
        }
      }
    }

    // All contextual checks passed
    return {
      effectiveState: "ELIGIBLE",
      eligible: true,
      humanApprovalStatus: historicalStatus,
      approvalId: humanApproval.privacyApprovalId,
      modelOwner,
      canonicalModelId,
      candidateId: humanApproval.candidateId,
      dataClass,
      reason: `Contextual privacy approval active for ${canonicalModelId} on ${transport} for ${dataClass}`,
      evidenceBasisHash: humanApproval.approvalBasisHash,
      applicableEvidenceIds: humanApproval.evidenceIds,
    };
  }

  // ---------------------------------------------------------------------------
  // 5. Evaluate Data-Class Eligibility (Convenience API)
  // ---------------------------------------------------------------------------
  async evaluateDataClassEligibility(
    canonicalModelId: string,
    transport: string,
    inferenceProvider: string | null,
    dataClass: DataClassKey,
    environment = "local",
    timestamp = new Date().toISOString(),
    options?: {
      modelOwner?: string;
      providerRegion?: string | null;
      deploymentScope?: string | null;
      candidateId?: string | null;
      currentEvidence?: readonly AiMarketEvidenceItem[];
    }
  ): Promise<{
    eligible: boolean;
    status: HumanApprovalStatus | "INELIGIBLE_NO_APPROVAL";
    effectiveState: EffectivePrivacyState;
    approvalId: string | null;
    reason: string;
  }> {
    let owner: string = options?.modelOwner ?? "";

    // If modelOwner not explicitly passed, look up from approvals for this canonicalModelId
    if (!owner) {
      const { data } = await this.supabase
        .from("ai_model_privacy_approvals")
        .select("model_owner")
        .eq("canonical_model_id", canonicalModelId)
        .eq("transport", transport)
        .eq("environment", environment)
        .limit(1)
        .maybeSingle();

      owner = (data?.model_owner as string | undefined) ?? "unknown_owner";
    }

    const evaluation = await this.evaluateEffectivePrivacyAtTime(
      owner,
      canonicalModelId,
      transport,
      dataClass,
      timestamp,
      {
        inferenceProvider,
        providerRegion: options?.providerRegion,
        deploymentScope: options?.deploymentScope,
        candidateId: options?.candidateId,
        environment,
        currentEvidence: options?.currentEvidence,
      }
    );

    return {
      eligible: evaluation.eligible,
      status: evaluation.humanApprovalStatus === "PENDING" && !evaluation.approvalId ? "INELIGIBLE_NO_APPROVAL" : evaluation.humanApprovalStatus,
      effectiveState: evaluation.effectiveState,
      approvalId: evaluation.approvalId,
      reason: evaluation.reason,
    };
  }

  // ---------------------------------------------------------------------------
  // 6. Point-In-Time Privacy Approval Reconstruction
  // Reconstructs both human approval decision and effective state.
  // ---------------------------------------------------------------------------
  async reconstructPrivacyApprovalAtTime(
    canonicalModelId: string,
    transport: string,
    timestamp: string,
    inferenceProvider?: string | null,
    environment = "local",
    modelOwner?: string
  ): Promise<PointInTimePrivacyApprovalState> {
    let query = this.supabase
      .from("ai_model_privacy_approvals")
      .select("*")
      .eq("canonical_model_id", canonicalModelId)
      .eq("transport", transport)
      .eq("environment", environment)
      .lte("effective_from", timestamp)
      .order("effective_from", { ascending: false });

    if (modelOwner) {
      query = query.eq("model_owner", modelOwner);
    }

    if (inferenceProvider) {
      query = query.or(`inference_provider.eq.${inferenceProvider},inference_provider.is.null`);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`Failed to query point-in-time privacy approvals: ${error.message}`);
    }

    const rows = (data ?? []).map((r) => this.mapRow(r));
    const emptyClassEligibility: Record<DataClassKey, boolean> = {
      PUBLIC_PEDAGOGICAL: false,
      TEACHER_INTERNAL: false,
      PSEUDONYMIZED_STUDENT: false,
      SENSITIVE_STUDENT: false,
    };

    if (rows.length === 0) {
      return {
        modelOwner: modelOwner ?? "unknown",
        canonicalModelId,
        candidateId: null,
        transport,
        inferenceProvider: inferenceProvider ?? null,
        timestamp,
        activeApproval: null,
        isEligibleForDataClass: emptyClassEligibility,
        humanApprovalStatus: "INELIGIBLE_NO_APPROVAL",
        effectivePrivacyState: "NOT_APPROVED",
      };
    }

    const targetTimeMs = new Date(timestamp).getTime();

    // Find the latest record effective at timestamp
    for (const record of rows) {
      const isRevokedAtT = record.revokedAt && targetTimeMs >= new Date(record.revokedAt).getTime();
      const isExpiredAtT = record.effectiveUntil && targetTimeMs >= new Date(record.effectiveUntil).getTime();

      if (isRevokedAtT) {
        return {
          modelOwner: record.modelOwner,
          canonicalModelId,
          candidateId: record.candidateId,
          transport,
          inferenceProvider: inferenceProvider ?? null,
          timestamp,
          activeApproval: record,
          isEligibleForDataClass: emptyClassEligibility,
          humanApprovalStatus: "REVOKED",
          effectivePrivacyState: "REVOKED",
        };
      }

      if (isExpiredAtT) {
        return {
          modelOwner: record.modelOwner,
          canonicalModelId,
          candidateId: record.candidateId,
          transport,
          inferenceProvider: inferenceProvider ?? null,
          timestamp,
          activeApproval: record,
          isEligibleForDataClass: emptyClassEligibility,
          humanApprovalStatus: record.approvalStatus,
          effectivePrivacyState: "EXPIRED",
        };
      }

      // If at timestamp T it was not revoked or expired
      const isHistoricallyApproved = record.approvalStatus === "APPROVED" || Boolean(record.revokedAt);

      if (isHistoricallyApproved) {
        return {
          modelOwner: record.modelOwner,
          canonicalModelId,
          candidateId: record.candidateId,
          transport,
          inferenceProvider: inferenceProvider ?? null,
          timestamp,
          activeApproval: record,
          isEligibleForDataClass: record.allowedDataClasses,
          humanApprovalStatus: "APPROVED",
          effectivePrivacyState: "ELIGIBLE",
        };
      }

      return {
        modelOwner: record.modelOwner,
        canonicalModelId,
        candidateId: record.candidateId,
        transport,
        inferenceProvider: inferenceProvider ?? null,
        timestamp,
        activeApproval: record,
        isEligibleForDataClass: emptyClassEligibility,
        humanApprovalStatus: record.approvalStatus,
        effectivePrivacyState: "NOT_APPROVED",
      };
    }

    const latestHistorical = rows[0];
    return {
      modelOwner: latestHistorical.modelOwner,
      canonicalModelId,
      candidateId: latestHistorical.candidateId,
      transport,
      inferenceProvider: inferenceProvider ?? null,
      timestamp,
      activeApproval: latestHistorical,
      isEligibleForDataClass: emptyClassEligibility,
      humanApprovalStatus: latestHistorical.approvalStatus === "APPROVED" ? "REVOKED" : latestHistorical.approvalStatus,
      effectivePrivacyState: "REVOKED",
    };
  }

  // ---------------------------------------------------------------------------
  // Helper Mapper
  // ---------------------------------------------------------------------------
  private mapRow(row: Record<string, unknown>): AiModelPrivacyApprovalRecord {
    const rawClasses = (row.allowed_data_classes as Record<string, unknown>) ?? {};
    const allowedDataClasses: Record<DataClassKey, boolean> = {
      PUBLIC_PEDAGOGICAL: Boolean(rawClasses.PUBLIC_PEDAGOGICAL),
      TEACHER_INTERNAL: Boolean(rawClasses.TEACHER_INTERNAL),
      PSEUDONYMIZED_STUDENT: Boolean(rawClasses.PSEUDONYMIZED_STUDENT),
      SENSITIVE_STUDENT: Boolean(rawClasses.SENSITIVE_STUDENT),
    };

    const evidenceIds: string[] = Array.isArray(row.evidence_ids) ? (row.evidence_ids as string[]) : [];

    return {
      privacyApprovalId: String(row.privacy_approval_id),
      candidateId: row.candidate_id ? String(row.candidate_id) : null,
      registryVersionId: row.registry_version_id ? String(row.registry_version_id) : null,
      modelOwner: String(row.model_owner),
      canonicalModelId: String(row.canonical_model_id),
      exactModelVersion: row.exact_model_version ? String(row.exact_model_version) : null,
      transport: String(row.transport),
      inferenceProvider: row.inference_provider ? String(row.inference_provider) : null,
      providerRegion: row.provider_region ? String(row.provider_region) : null,
      deploymentScope: row.deployment_scope ? String(row.deployment_scope) : null,
      upstreamCredentialType: row.upstream_credential_type ? String(row.upstream_credential_type) : null,
      zeroDataRetentionRequired: Boolean(row.zero_data_retention_required),
      noPromptTrainingRequired: Boolean(row.no_prompt_training_required),
      allowedDataClasses,
      approvalStatus: row.approval_status as HumanApprovalStatus,
      evidenceReference: row.evidence_reference ? String(row.evidence_reference) : null,
      evidenceIds,
      approvalBasisHash: row.approval_basis_hash ? String(row.approval_basis_hash) : null,
      approvedBy: row.approved_by ? String(row.approved_by) : null,
      approvedAt: row.approved_at ? String(row.approved_at) : null,
      effectiveFrom: String(row.effective_from),
      effectiveUntil: row.effective_until ? String(row.effective_until) : null,
      revokedBy: row.revoked_by ? String(row.revoked_by) : null,
      revokedAt: row.revoked_at ? String(row.revoked_at) : null,
      revocationReason: row.revocation_reason ? String(row.revocation_reason) : null,
      environment: String(row.environment),
      metadata: (row.metadata as Record<string, unknown>) ?? {},
      createdAt: String(row.created_at),
    };
  }
}
