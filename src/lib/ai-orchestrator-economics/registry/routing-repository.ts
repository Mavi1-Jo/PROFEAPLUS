/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P1)
 * Server-Authoritative Routing Assignment & Fallback Repository
 *
 * Append-only data access for effective-dated model routing assignments,
 * preapproved fallback chains, and routing audit events.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import { parseBenchmarkRoutingKey } from "../benchmark/routing-keys";
import { createBenchmarkCanonicalHash } from "../benchmark/hashing";
import type {
  BenchmarkRoutingKey,
  AiModelRoutingAssignment,
  AiModelRoutingFallback,
  CreateRoutingAssignmentInput,
  AiRoutingAuditEvent,
} from "./types";

export class RoutingRepository {
  private readonly client: SupabaseClient;

  constructor(client?: SupabaseClient) {
    this.client = client ?? createServiceClient();
  }

  /**
   * Creates an authorized routing assignment snapshot atomically via database RPC.
   */
  async createAuthorizedRoutingAssignment(
    input: CreateRoutingAssignmentInput
  ): Promise<AiModelRoutingAssignment> {
    // 1. Validate canonical routing key
    const parsedKey = parseBenchmarkRoutingKey(input.routingDecisionKey);
    if (!parsedKey.valid) {
      throw new Error(
        `Invalid or unreachable canonical routing decision key: '${input.routingDecisionKey}'`
      );
    }

    // 2. Validate payload matching assignment kind
    if (input.assignmentKind === "CONFIGURATION") {
      if (!input.primaryCandidateId || !input.primaryRegistryVersionId) {
        throw new Error(
          "CONFIGURATION assignment requires primaryCandidateId and primaryRegistryVersionId."
        );
      }
    }

    // 3. Determine next assignment version for routing key
    const { data: latestVersionData } = await this.client
      .from("ai_model_routing_assignments")
      .select("assignment_version")
      .eq("routing_decision_key", input.routingDecisionKey)
      .order("assignment_version", { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextVersion = (latestVersionData?.assignment_version ?? 0) + 1;
    const effectiveFrom = input.effectiveFrom ?? new Date().toISOString();
    const authorizedAt = input.authorizedAt ?? new Date().toISOString();

    const assignmentPayload = {
      routingDecisionKey: input.routingDecisionKey,
      assignmentVersion: nextVersion,
      assignmentKind: input.assignmentKind,
      primaryCandidateId: input.primaryCandidateId ?? null,
      primaryRegistryVersionId: input.primaryRegistryVersionId ?? null,
      effectiveFrom,
      authorizedBy: input.authorizedBy,
      authorizedAt,
      supersedesAssignmentId: input.supersedesAssignmentId ?? null,
      reason: input.reason ?? null,
      fallbacks: input.fallbacks ?? [],
    };

    const assignmentHash = createBenchmarkCanonicalHash(assignmentPayload);
    const auditEventHash = createBenchmarkCanonicalHash({
      routingDecisionKey: input.routingDecisionKey,
      assignmentVersion: nextVersion,
      actor: input.authorizedBy,
      kind: input.assignmentKind,
      hash: assignmentHash,
    });

    const fallbacksPayload =
      input.fallbacks && input.fallbacks.length > 0
        ? input.fallbacks.map((f) => ({
            priority_order: f.priorityOrder,
            candidate_id: f.candidateId,
            registry_version_id: f.registryVersionId,
            approved_by: f.approvedBy ?? input.authorizedBy,
            approved_at: f.approvedAt ?? authorizedAt,
            supporting_scorecard_id: f.supportingScorecardId ?? null,
            approval_policy_version: f.approvalPolicyVersion ?? null,
            configured_expiry: f.configuredExpiry ?? null,
          }))
        : null;

    const { data: assignmentId, error } = await this.client.rpc(
      "create_authorized_routing_assignment_rpc",
      {
        p_routing_decision_key: input.routingDecisionKey,
        p_assignment_version: nextVersion,
        p_assignment_kind: input.assignmentKind,
        p_primary_candidate_id: input.primaryCandidateId ?? null,
        p_primary_registry_version_id: input.primaryRegistryVersionId ?? null,
        p_effective_from: effectiveFrom,
        p_authorized_by: input.authorizedBy,
        p_authorized_at: authorizedAt,
        p_supersedes_assignment_id: input.supersedesAssignmentId ?? null,
        p_reason: input.reason ?? null,
        p_assignment_hash: assignmentHash,
        p_fallbacks: fallbacksPayload,
        p_audit_event_hash: auditEventHash,
      }
    );

    if (error || !assignmentId) {
      throw new Error(`Failed to create authorized routing assignment: ${error?.message}`);
    }

    const created = await this.getAssignmentById(assignmentId);
    if (!created) {
      throw new Error("Created routing assignment could not be retrieved.");
    }
    return created;
  }

  /**
   * Retrieves an assignment snapshot by ID.
   */
  async getAssignmentById(
    assignmentId: string
  ): Promise<AiModelRoutingAssignment | null> {
    const { data, error } = await this.client
      .from("ai_model_routing_assignments")
      .select()
      .eq("assignment_id", assignmentId)
      .maybeSingle();

    if (error || !data) return null;

    return Object.freeze({
      assignmentId: data.assignment_id,
      routingDecisionKey: data.routing_decision_key as BenchmarkRoutingKey,
      assignmentVersion: data.assignment_version,
      assignmentKind: data.assignment_kind,
      primaryCandidateId: data.primary_candidate_id,
      primaryRegistryVersionId: data.primary_registry_version_id,
      effectiveFrom: data.effective_from,
      authorizedBy: data.authorized_by,
      authorizedAt: data.authorized_at,
      supersedesAssignmentId: data.supersedes_assignment_id,
      reason: data.reason,
      assignmentHash: data.assignment_hash,
      createdAt: data.created_at,
    });
  }

  /**
   * Resolves the active routing assignment for a decision key at evaluation timestamp.
   * If latest applicable assignment is REVOCATION, returns null (no active assignment).
   */
  async getActiveAssignment(
    routingDecisionKey: BenchmarkRoutingKey,
    atTime?: string
  ): Promise<AiModelRoutingAssignment | null> {
    const targetTime = atTime ?? new Date().toISOString();

    const { data, error } = await this.client
      .from("ai_model_routing_assignments")
      .select()
      .eq("routing_decision_key", routingDecisionKey)
      .lte("effective_from", targetTime)
      .order("effective_from", { ascending: false })
      .order("assignment_version", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) return null;

    if (data.assignment_kind === "REVOCATION") {
      return null;
    }

    return Object.freeze({
      assignmentId: data.assignment_id,
      routingDecisionKey: data.routing_decision_key as BenchmarkRoutingKey,
      assignmentVersion: data.assignment_version,
      assignmentKind: data.assignment_kind,
      primaryCandidateId: data.primary_candidate_id,
      primaryRegistryVersionId: data.primary_registry_version_id,
      effectiveFrom: data.effective_from,
      authorizedBy: data.authorized_by,
      authorizedAt: data.authorized_at,
      supersedesAssignmentId: data.supersedes_assignment_id,
      reason: data.reason,
      assignmentHash: data.assignment_hash,
      createdAt: data.created_at,
    });
  }

  /**
   * Retrieves all preapproved fallback entries for an assignment, ordered by priority.
   */
  async getAssignmentFallbacks(
    assignmentId: string
  ): Promise<readonly AiModelRoutingFallback[]> {
    const { data, error } = await this.client
      .from("ai_model_routing_fallbacks")
      .select()
      .eq("assignment_id", assignmentId)
      .order("priority_order", { ascending: true });

    if (error || !data) return [];

    return Object.freeze(
      data.map((f) =>
        Object.freeze({
          fallbackId: f.fallback_id,
          assignmentId: f.assignment_id,
          priorityOrder: f.priority_order,
          candidateId: f.candidate_id,
          registryVersionId: f.registry_version_id,
          approvedBy: f.approved_by,
          approvedAt: f.approved_at,
          supportingScorecardId: f.supporting_scorecard_id,
          approvalPolicyVersion: f.approval_policy_version,
          configuredExpiry: f.configured_expiry,
          createdAt: f.created_at,
        })
      )
    );
  }

  /**
   * Retrieves audit events for a routing key.
   */
  async getAuditEvents(
    routingDecisionKey: string
  ): Promise<readonly AiRoutingAuditEvent[]> {
    const { data, error } = await this.client
      .from("ai_routing_audit_events")
      .select()
      .eq("routing_decision_key", routingDecisionKey)
      .order("created_at", { ascending: true });

    if (error || !data) return [];

    return Object.freeze(
      data.map((e) =>
        Object.freeze({
          eventId: e.event_id,
          routingDecisionKey: e.routing_decision_key,
          assignmentId: e.assignment_id,
          actorId: e.actor_id,
          eventType: e.event_type,
          reason: e.reason,
          metadata: Object.freeze(e.metadata ?? {}),
          eventHash: e.event_hash,
          createdAt: e.created_at,
        })
      )
    );
  }
}
