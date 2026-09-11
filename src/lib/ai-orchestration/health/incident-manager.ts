/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS
 * MP04: Incident Authority & Deterministic Deduplication
 */

import {
  type AiModelIncident,
  type IncidentFingerprintInput,
  type IncidentSeverity,
  computeIncidentFingerprint,
} from "./types";
import { randomUUID } from "crypto";

export class IncidentManager {
  /**
   * Computes appropriate incident severity based on failure scope, category, breadth, and backup availability.
   */
  computeSeverity(
    input: IncidentFingerprintInput & { readonly hasHealthyBackup?: boolean },
    occurrenceCount: number = 1,
    affectedKeysCount: number = 1,
    affectedModelsCount: number = 1
  ): IncidentSeverity {
    const isBroadScope =
      input.primaryScopeType === "TRANSPORT" ||
      input.primaryScopeType === "REGION" ||
      input.primaryScopeType === "MODEL_OWNER" ||
      input.primaryScopeType === "INFERENCE_PROVIDER";

    // 1. Broad infrastructure outage with NO healthy backup is CRITICAL
    if (isBroadScope && input.hasHealthyBackup === false) {
      return "CRITICAL";
    }

    // 2. Transport or Regional outages affecting multiple models/routing keys
    if (input.primaryScopeType === "TRANSPORT" || input.primaryScopeType === "REGION") {
      if (affectedModelsCount >= 2 || affectedKeysCount >= 2 || occurrenceCount >= 10) {
        return "CRITICAL";
      }
      return "HIGH";
    }

    // 3. Model owner or inference provider outages
    if (input.primaryScopeType === "MODEL_OWNER" || input.primaryScopeType === "INFERENCE_PROVIDER") {
      if (affectedModelsCount >= 3 || affectedKeysCount >= 3) {
        return input.hasHealthyBackup ? "HIGH" : "CRITICAL";
      }
      return affectedModelsCount >= 2 || occurrenceCount >= 10 ? "HIGH" : "WARNING";
    }

    // 4. High severity failure categories at model level
    if (input.failureCategory === "PROVIDER_5XX" || input.failureCategory === "REGION_OR_DEPLOYMENT_UNAVAILABLE") {
      return occurrenceCount >= 10 || affectedKeysCount >= 3 ? "HIGH" : "WARNING";
    }

    // 5. Rate limits and timeouts
    if (input.failureCategory === "RATE_LIMIT" || input.failureCategory === "TIMEOUT") {
      return occurrenceCount >= 20 ? "HIGH" : "WARNING";
    }

    // 6. Default baseline
    return occurrenceCount >= 5 ? "WARNING" : "INFO";
  }

  /**
   * Handles incident deduplication in-memory or prepares payload for atomic DB upsert.
   * If an existing active incident (OPEN or MONITORING) exists with the same fingerprint,
   * updates occurrenceCount, affected targets, and lastObservedAt without creating a duplicate row.
   * If existing incident is RESOLVED, creates a brand new incident.
   */
  processIncidentObservation(
    existingActiveIncident: AiModelIncident | null,
    input: IncidentFingerprintInput & {
      readonly configuredPortfolioId?: string | null;
      readonly routingDecisionKey?: string | null;
      readonly summaryCode?: string;
      readonly hasHealthyBackup?: boolean;
    },
    now: Date = new Date()
  ): {
    readonly incident: AiModelIncident;
    readonly isNew: boolean;
  } {
    const fingerprint = computeIncidentFingerprint(input);

    // 1. Deduplicate against active incident
    if (existingActiveIncident && existingActiveIncident.status !== "RESOLVED") {
      const occurrenceCount = existingActiveIncident.occurrenceCount + 1;

      // Update affected targets set in metadata
      const prevMeta = (existingActiveIncident.metadata || {}) as Record<string, unknown>;
      const affectedModelsSet = new Set<string>(
        Array.isArray(prevMeta.affectedModels) ? prevMeta.affectedModels : []
      );
      if (input.model) affectedModelsSet.add(input.model);

      const affectedRoutingKeysSet = new Set<string>(
        Array.isArray(prevMeta.affectedRoutingKeys) ? prevMeta.affectedRoutingKeys : []
      );
      if (input.routingDecisionKey) affectedRoutingKeysSet.add(input.routingDecisionKey);

      const affectedInferenceProvidersSet = new Set<string>(
        Array.isArray(prevMeta.affectedInferenceProviders) ? prevMeta.affectedInferenceProviders : []
      );
      if (input.inferenceProvider) affectedInferenceProvidersSet.add(input.inferenceProvider);

      const affectedRegionsSet = new Set<string>(
        Array.isArray(prevMeta.affectedRegions) ? prevMeta.affectedRegions : []
      );
      if (input.region) affectedRegionsSet.add(input.region);

      const affectedRoutingKeyCount = Math.max(
        existingActiveIncident.affectedRoutingKeyCount,
        affectedRoutingKeysSet.size
      );
      const affectedModelCount = Math.max(1, affectedModelsSet.size);

      const severity = this.computeSeverity(
        input,
        occurrenceCount,
        affectedRoutingKeyCount,
        affectedModelCount
      );

      const updatedMetadata = Object.freeze({
        ...prevMeta,
        affectedModels: Array.from(affectedModelsSet),
        affectedModelCount,
        affectedRoutingKeys: Array.from(affectedRoutingKeysSet),
        affectedRoutingKeyCount,
        affectedInferenceProviders: Array.from(affectedInferenceProvidersSet),
        affectedRegions: Array.from(affectedRegionsSet),
        affectedTransport: input.transport || prevMeta.affectedTransport || null,
      });

      const updatedIncident: AiModelIncident = Object.freeze({
        ...existingActiveIncident,
        occurrenceCount,
        affectedRoutingKeyCount,
        severity,
        metadata: updatedMetadata,
        lastObservedAt: now.toISOString(),
      });

      return {
        incident: updatedIncident,
        isNew: false,
      };
    }

    // 2. Create fresh incident (either first time or previous incident was RESOLVED)
    // Invariant: RESOLVED_INCIDENT_REOPENED_AS_SAME_HISTORICAL_ROW = False
    const incidentId = randomUUID();
    const severity = this.computeSeverity(input, 1, 1, 1);
    const summaryCode =
      input.summaryCode ||
      `${input.primaryScopeType}_${input.failureCategory}`.toUpperCase();

    const initialAffectedModels = input.model ? [input.model] : [];
    const initialAffectedRoutingKeys = input.routingDecisionKey ? [input.routingDecisionKey] : [];
    const initialAffectedInferenceProviders = input.inferenceProvider ? [input.inferenceProvider] : [];
    const initialAffectedRegions = input.region ? [input.region] : [];

    const initialMetadata = Object.freeze({
      affectedModels: initialAffectedModels,
      affectedModelCount: initialAffectedModels.length,
      affectedRoutingKeys: initialAffectedRoutingKeys,
      affectedRoutingKeyCount: initialAffectedRoutingKeys.length,
      affectedInferenceProviders: initialAffectedInferenceProviders,
      affectedRegions: initialAffectedRegions,
      affectedTransport: input.transport ?? null,
    });

    const newIncident: AiModelIncident = Object.freeze({
      incidentId,
      fingerprint,
      status: "OPEN",
      severity,
      environment: input.environment,
      primaryScopeType: input.primaryScopeType,
      primaryScopeKey: input.primaryScopeKey,
      provider: input.provider ?? null,
      model: input.model ?? null,
      inferenceProvider: input.inferenceProvider ?? null,
      region: input.region ?? null,
      transport: input.transport ?? null,
      failureCategory: input.failureCategory,
      occurrenceCount: 1,
      affectedRoutingKeyCount: 1,
      summaryCode,
      configuredPortfolioId: input.configuredPortfolioId ?? null,
      routingDecisionKey: input.routingDecisionKey ?? null,
      openedAt: now.toISOString(),
      lastObservedAt: now.toISOString(),
      resolvedAt: null,
      resolvedBy: null,
      resolutionReason: null,
      metadata: initialMetadata,
      createdAt: now.toISOString(),
    });

    return {
      incident: newIncident,
      isNew: true,
    };
  }

  /**
   * Resolves an incident explicitly, preserving historical audit record.
   */
  resolveIncident(
    incident: AiModelIncident,
    actorId: string,
    reason: string,
    now: Date = new Date()
  ): AiModelIncident {
    return Object.freeze({
      ...incident,
      status: "RESOLVED",
      resolvedAt: now.toISOString(),
      resolvedBy: actorId,
      resolutionReason: reason,
    });
  }
}
