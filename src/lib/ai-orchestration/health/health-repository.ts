/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS
 * MP04: Health & Incident Repository for Supabase Persistence
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type AiModelHealthStateRecord,
  type AiModelIncident,
  type IncidentFingerprintInput,
  type ProbeType,
  computeIncidentFingerprint,
} from "./types";
import { IncidentManager } from "./incident-manager";
import { createHash } from "crypto";

export class HealthRepository {
  private readonly incidentManager = new IncidentManager();

  constructor(private readonly client: SupabaseClient) {}

  /**
   * Retrieves health state for a single target.
   */
  async getHealthState(targetKey: string): Promise<AiModelHealthStateRecord | null> {
    const { data, error } = await this.client
      .from("ai_model_health_state")
      .select()
      .eq("target_key", targetKey)
      .maybeSingle();

    if (error || !data) return null;
    return this.mapHealthStateRow(data);
  }

  /**
   * Retrieves all health states for an environment.
   */
  async getAllHealthStates(
    environment: "local" | "staging" | "production" = "local"
  ): Promise<readonly AiModelHealthStateRecord[]> {
    const { data, error } = await this.client
      .from("ai_model_health_state")
      .select()
      .eq("environment", environment);

    if (error || !data) return [];
    return Object.freeze(data.map((row) => this.mapHealthStateRow(row)));
  }

  /**
   * Upserts health state for a target.
   */
  async upsertHealthState(record: AiModelHealthStateRecord): Promise<void> {
    const { error } = await this.client.from("ai_model_health_state").upsert(
      {
        target_key: record.targetKey,
        environment: record.environment,
        scope_type: record.scopeType,
        scope_key: record.scopeKey,
        model_owner: record.modelOwner ?? null,
        canonical_model: record.canonicalModel ?? null,
        exact_model_version: record.exactModelVersion ?? null,
        inference_provider: record.inferenceProvider ?? null,
        provider_region: record.providerRegion ?? null,
        transport: record.transport ?? null,
        endpoint_scope: record.endpointScope ?? null,
        health_state: record.healthState,
        consecutive_failures: record.consecutiveFailures,
        consecutive_successes: record.consecutiveSuccesses,
        failure_count_window: record.failureCountWindow,
        total_requests_window: record.totalRequestsWindow,
        last_failure_category: record.lastFailureCategory ?? null,
        last_failure_at: record.lastFailureAt ?? null,
        last_success_at: record.lastSuccessAt ?? null,
        circuit_opened_at: record.circuitOpenedAt ?? null,
        cooldown_until: record.cooldownUntil ?? null,
        recovery_confirmations: record.recoveryConfirmations,
        metadata: record.metadata,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "target_key" }
    );

    if (error) {
      throw new Error(`Failed to upsert health state: ${error.message}`);
    }
  }

  /**
   * Records a probe sample in ai_model_health_probes.
   */
  async recordProbeSample(input: {
    readonly environment: "local" | "staging" | "production";
    readonly targetKey: string;
    readonly probeType: ProbeType;
    readonly success: boolean;
    readonly durationMs: number;
    readonly failureCategory?: string | null;
    readonly errorCode?: string | null;
  }): Promise<string> {
    const { data, error } = await this.client
      .from("ai_model_health_probes")
      .insert({
        environment: input.environment,
        target_key: input.targetKey,
        probe_type: input.probeType,
        success: input.success,
        duration_ms: input.durationMs,
        failure_category: input.failureCategory ?? null,
        error_code: input.errorCode ?? null,
      })
      .select("probe_id")
      .single();

    if (error || !data) {
      throw new Error(`Failed to record probe sample: ${error?.message}`);
    }

    return data.probe_id;
  }

  /**
   * Processes and persists an incident observation with deduplication.
   */
  async recordIncidentObservation(
    input: IncidentFingerprintInput & {
      readonly configuredPortfolioId?: string | null;
      readonly routingDecisionKey?: string | null;
      readonly summaryCode?: string;
    }
  ): Promise<{
    readonly incident: AiModelIncident;
    readonly isNew: boolean;
  }> {
    const fingerprint = computeIncidentFingerprint(input);

    // 1. Check for existing active incident
    const { data: existingRow } = await this.client
      .from("ai_model_incidents")
      .select()
      .eq("environment", input.environment)
      .eq("fingerprint", fingerprint)
      .in("status", ["OPEN", "MONITORING"])
      .maybeSingle();

    const existingIncident = existingRow ? this.mapIncidentRow(existingRow) : null;
    const processed = this.incidentManager.processIncidentObservation(existingIncident, input);

    if (processed.isNew) {
      // Insert brand new incident
      const { error: insErr } = await this.client.from("ai_model_incidents").insert({
        incident_id: processed.incident.incidentId,
        fingerprint: processed.incident.fingerprint,
        status: processed.incident.status,
        severity: processed.incident.severity,
        environment: processed.incident.environment,
        primary_scope_type: processed.incident.primaryScopeType,
        primary_scope_key: processed.incident.primaryScopeKey,
        provider: processed.incident.provider,
        model: processed.incident.model,
        inference_provider: processed.incident.inferenceProvider,
        region: processed.incident.region,
        transport: processed.incident.transport,
        failure_category: processed.incident.failureCategory,
        occurrence_count: processed.incident.occurrenceCount,
        affected_routing_key_count: processed.incident.affectedRoutingKeyCount,
        summary_code: processed.incident.summaryCode,
        configured_portfolio_id: processed.incident.configuredPortfolioId,
        routing_decision_key: processed.incident.routingDecisionKey,
        opened_at: processed.incident.openedAt,
        last_observed_at: processed.incident.lastObservedAt,
        metadata: processed.incident.metadata,
      });

      if (insErr) {
        throw new Error(`Failed to create incident: ${insErr.message}`);
      }
    } else {
      // Update existing incident counters and affected metadata
      const { error: upErr } = await this.client
        .from("ai_model_incidents")
        .update({
          occurrence_count: processed.incident.occurrenceCount,
          affected_routing_key_count: processed.incident.affectedRoutingKeyCount,
          severity: processed.incident.severity,
          metadata: processed.incident.metadata,
          last_observed_at: processed.incident.lastObservedAt,
        })
        .eq("incident_id", processed.incident.incidentId);

      if (upErr) {
        throw new Error(`Failed to update incident: ${upErr.message}`);
      }
    }

    return processed;
  }

  /**
   * Resolves an incident explicitly.
   */
  async resolveIncident(
    incidentId: string,
    actorId: string,
    reason: string
  ): Promise<AiModelIncident> {
    const { data: row, error: fetchErr } = await this.client
      .from("ai_model_incidents")
      .select()
      .eq("incident_id", incidentId)
      .single();

    if (fetchErr || !row) {
      throw new Error(`Incident not found: ${fetchErr?.message}`);
    }

    const current = this.mapIncidentRow(row);
    const resolved = this.incidentManager.resolveIncident(current, actorId, reason);

    const { error: updateErr } = await this.client
      .from("ai_model_incidents")
      .update({
        status: resolved.status,
        resolved_at: resolved.resolvedAt,
        resolved_by: resolved.resolvedBy,
        resolution_reason: resolved.resolutionReason,
      })
      .eq("incident_id", incidentId);

    if (updateErr) {
      throw new Error(`Failed to resolve incident: ${updateErr.message}`);
    }

    return resolved;
  }

  /**
   * Records an operational routing event (OUTAGE_FAILOVER or OUTAGE_RECOVERY) in ai_routing_audit_events.
   * INVARIANT: Never creates an ai_portfolio_transitions record.
   */
  async logOperationalRoutingEvent(input: {
    readonly environment: "local" | "staging" | "production";
    readonly eventType: "OUTAGE_FAILOVER" | "OUTAGE_RECOVERY";
    readonly actorId: string;
    readonly routingDecisionKey: string;
    readonly assignmentId?: string | null;
    readonly incidentId?: string | null;
    readonly reason: string;
    readonly metadata?: Record<string, unknown>;
  }): Promise<string> {
    const eventHash = createHash("sha256")
      .update(
        `${input.environment}:${input.eventType}:${input.routingDecisionKey}:${input.incidentId || "none"}:${Date.now()}`
      )
      .digest("hex");

    const { data, error } = await this.client
      .from("ai_routing_audit_events")
      .insert({
        routing_decision_key: input.routingDecisionKey,
        assignment_id: input.assignmentId ?? null,
        actor_id: input.actorId,
        event_type: input.eventType,
        reason: input.reason,
        incident_id: input.incidentId ?? null,
        metadata: {
          environment: input.environment,
          ...(input.metadata || {}),
        },
        event_hash: eventHash,
      })
      .select("event_id")
      .single();

    if (error || !data) {
      throw new Error(`Failed to log operational routing event: ${error?.message}`);
    }

    return data.event_id;
  }

  private mapHealthStateRow(row: Record<string, unknown>): AiModelHealthStateRecord {
    return Object.freeze({
      targetKey: row.target_key as string,
      environment: row.environment as "local" | "staging" | "production",
      scopeType: row.scope_type as AiModelHealthStateRecord["scopeType"],
      scopeKey: row.scope_key as string,
      modelOwner: (row.model_owner as string) ?? null,
      canonicalModel: (row.canonical_model as string) ?? null,
      exactModelVersion: (row.exact_model_version as string) ?? null,
      inferenceProvider: (row.inference_provider as string) ?? null,
      providerRegion: (row.provider_region as string) ?? null,
      transport: (row.transport as string) ?? null,
      endpointScope: (row.endpoint_scope as string) ?? null,
      healthState: row.health_state as AiModelHealthStateRecord["healthState"],
      consecutiveFailures: Number(row.consecutive_failures ?? 0),
      consecutiveSuccesses: Number(row.consecutive_successes ?? 0),
      failureCountWindow: Number(row.failure_count_window ?? 0),
      totalRequestsWindow: Number(row.total_requests_window ?? 0),
      lastFailureCategory: (row.last_failure_category as AiModelHealthStateRecord["lastFailureCategory"]) ?? null,
      lastFailureAt: (row.last_failure_at as string) ?? null,
      lastSuccessAt: (row.last_success_at as string) ?? null,
      circuitOpenedAt: (row.circuit_opened_at as string) ?? null,
      cooldownUntil: (row.cooldown_until as string) ?? null,
      recoveryConfirmations: Number(row.recovery_confirmations ?? 0),
      metadata: (row.metadata as Record<string, unknown>) ?? {},
      updatedAt: row.updated_at as string,
    });
  }

  private mapIncidentRow(row: Record<string, unknown>): AiModelIncident {
    return Object.freeze({
      incidentId: row.incident_id as string,
      fingerprint: row.fingerprint as string,
      status: row.status as AiModelIncident["status"],
      severity: row.severity as AiModelIncident["severity"],
      environment: row.environment as "local" | "staging" | "production",
      primaryScopeType: row.primary_scope_type as AiModelIncident["primaryScopeType"],
      primaryScopeKey: row.primary_scope_key as string,
      provider: (row.provider as string) ?? null,
      model: (row.model as string) ?? null,
      inferenceProvider: (row.inference_provider as string) ?? null,
      region: (row.region as string) ?? null,
      transport: (row.transport as string) ?? null,
      failureCategory: row.failure_category as AiModelIncident["failureCategory"],
      occurrenceCount: Number(row.occurrence_count ?? 1),
      affectedRoutingKeyCount: Number(row.affected_routing_key_count ?? 1),
      summaryCode: row.summary_code as string,
      configuredPortfolioId: (row.configured_portfolio_id as string) ?? null,
      routingDecisionKey: (row.routing_decision_key as string) ?? null,
      openedAt: row.opened_at as string,
      lastObservedAt: row.last_observed_at as string,
      resolvedAt: (row.resolved_at as string) ?? null,
      resolvedBy: (row.resolved_by as string) ?? null,
      resolutionReason: (row.resolution_reason as string) ?? null,
      metadata: (row.metadata as Record<string, unknown>) ?? {},
      createdAt: row.created_at as string,
    });
  }
}
