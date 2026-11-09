/**
 * PROFE A+ — AI ORCHESTRATION (AIORCH-MP05)
 * Market Discovery Repository & Evidence Authority
 *
 * Implements append-only discovery runs, immutable evidence persistence,
 * point-in-time historical reconstruction, and deterministic market diffing.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AiMarketDiscoveryRun,
  CreateDiscoveryRunInput,
  AiMarketEvidenceItem,
  IngestMarketEvidenceInput,
  PointInTimeMarketState,
  MarketDiffResult,
  MarketChangeEvent,
  FactDomain,
  FactFreshnessState,
  EvidenceResolutionState,
  ModelIdentityDescriptor,
  ModelReconciliationResult,
  FactFreshnessPolicy,
  GenericPriceRate,
  ContextualPrivacyClaim,
  DiscoverySourceType,
  EvidenceConfidence,
} from "./types";
import { DEFAULT_FACT_FRESHNESS_POLICY, parseGenericPriceRate } from "./types";

export class MarketDiscoveryRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  // ---------------------------------------------------------------------------
  // 1. Discovery Run Lifecycle (Append-Only)
  // ---------------------------------------------------------------------------
  async createDiscoveryRun(input: CreateDiscoveryRunInput): Promise<AiMarketDiscoveryRun> {
    const environment = input.environment ?? "local";
    const { data, error } = await this.supabase
      .from("ai_market_discovery_runs")
      .insert({
        source_type: input.sourceType,
        source_identifier: input.sourceIdentifier,
        source_snapshot_hash: input.sourceSnapshotHash,
        parser_version: input.parserVersion,
        environment,
        status: "RUNNING",
        metadata: input.metadata ?? {},
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to create discovery run: ${error?.message ?? "unknown error"}`);
    }

    return this.mapDiscoveryRunRow(data);
  }

  async completeDiscoveryRun(
    discoveryRunId: string,
    summary: {
      status: "COMPLETED" | "FAILED";
      evidenceItemCount: number;
      createdCandidateCount: number;
      changedCandidateCount: number;
      unchangedCandidateCount: number;
      failureCode?: string | null;
      metadata?: Readonly<Record<string, unknown>>;
    }
  ): Promise<AiMarketDiscoveryRun> {
    const { data, error } = await this.supabase
      .from("ai_market_discovery_runs")
      .update({
        completed_at: new Date().toISOString(),
        status: summary.status,
        evidence_item_count: summary.evidenceItemCount,
        created_candidate_count: summary.createdCandidateCount,
        changed_candidate_count: summary.changedCandidateCount,
        unchanged_candidate_count: summary.unchangedCandidateCount,
        failure_code: summary.failureCode ?? null,
        metadata: summary.metadata ?? {},
      })
      .eq("discovery_run_id", discoveryRunId)
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to complete discovery run: ${error?.message ?? "unknown error"}`);
    }

    return this.mapDiscoveryRunRow(data);
  }

  // ---------------------------------------------------------------------------
  // 2. Market Evidence Ingestion (Idempotent & Immutable)
  // ---------------------------------------------------------------------------
  async ingestEvidenceBatch(
    items: readonly IngestMarketEvidenceInput[]
  ): Promise<readonly AiMarketEvidenceItem[]> {
    if (items.length === 0) return [];

    const environment = items[0].environment ?? "local";

    // Deduplication check: for the given source_snapshot_hash, if exact evidence
    // with identical (source_snapshot_hash, canonical_model_id, fact_key) is already persisted,
    // we preserve idempotency and do not create duplicate semantic facts.
    const snapshotHashes = Array.from(new Set(items.map((i) => i.sourceSnapshotHash)));
    const { data: existingRows } = await this.supabase
      .from("ai_market_evidence")
      .select("source_snapshot_hash, canonical_model_id, fact_key, evidence_id")
      .in("source_snapshot_hash", snapshotHashes)
      .eq("environment", environment);

    const existingKeys = new Set(
      (existingRows ?? []).map((r) => `${r.source_snapshot_hash}::${r.canonical_model_id}::${r.fact_key}`)
    );

    const itemsToInsert = items.filter(
      (i) => !existingKeys.has(`${i.sourceSnapshotHash}::${i.canonicalModelId}::${i.factKey}`)
    );

    if (itemsToInsert.length === 0) {
      // All items were already ingested from this exact snapshot -> return existing
      return this.fetchEvidenceBySnapshotHashes(snapshotHashes, environment);
    }

    const rowsToInsert = itemsToInsert.map((item) => ({
      discovery_run_id: item.discoveryRunId,
      canonical_model_candidate_id: item.canonicalModelCandidateId ?? null,
      canonical_model_id: item.canonicalModelId,
      fact_domain: item.factDomain,
      fact_key: item.factKey,
      normalized_value: item.normalizedValue,
      raw_evidence_summary: item.rawEvidenceSummary ?? {},
      source_type: item.sourceType,
      source_identifier: item.sourceIdentifier,
      observed_at: item.observedAt ?? new Date().toISOString(),
      effective_at: item.effectiveAt ?? null,
      stale_after: item.staleAfter ?? null,
      source_snapshot_hash: item.sourceSnapshotHash,
      evidence_confidence: item.evidenceConfidence ?? "HIGH",
      supersedes_evidence_id: item.supersedesEvidenceId ?? null,
      environment,
    }));

    const { data, error } = await this.supabase
      .from("ai_market_evidence")
      .insert(rowsToInsert)
      .select();

    if (error || !data) {
      throw new Error(`Failed to ingest evidence batch: ${error?.message ?? "unknown error"}`);
    }

    return data.map((r) => this.mapEvidenceRow(r));
  }

  // ---------------------------------------------------------------------------
  // 3. Point-In-Time Market Evidence Reconstruction
  // ---------------------------------------------------------------------------
  async reconstructMarketEvidenceAtTime(
    canonicalModelId: string,
    timestamp: string,
    environment = "local",
    policy: FactFreshnessPolicy = DEFAULT_FACT_FRESHNESS_POLICY
  ): Promise<PointInTimeMarketState> {
    const { data, error } = await this.supabase
      .from("ai_market_evidence")
      .select("*")
      .eq("canonical_model_id", canonicalModelId)
      .eq("environment", environment)
      .lte("observed_at", timestamp)
      .order("observed_at", { ascending: false });

    if (error) {
      throw new Error(`Failed to query point-in-time evidence: ${error.message}`);
    }

    const allItems = (data ?? []).map((r) => this.mapEvidenceRow(r));

    // Group items by fact_key to detect conflicts and resolve latest facts
    const factKeyGroups = new Map<string, AiMarketEvidenceItem[]>();
    for (const item of allItems) {
      const group = factKeyGroups.get(item.factKey) ?? [];
      group.push(item);
      factKeyGroups.set(item.factKey, group);
    }

    const resolutionStates: Record<string, EvidenceResolutionState> = {};
    const prices: GenericPriceRate[] = [];
    const capabilities: Record<string, unknown> = {};
    const privacyClaims: ContextualPrivacyClaim[] = [];
    const inferenceProviders = new Set<string>();

    let worstFreshness: FactFreshnessState = "FRESH";

    for (const [key, group] of factKeyGroups.entries()) {
      const latest = group[0]; // ordered desc by observed_at
      const freshness = this.evaluateFactFreshness(
        latest.observedAt,
        latest.factDomain,
        latest.staleAfter,
        timestamp,
        policy
      );

      if (freshness === "EXPIRED" || (freshness === "STALE" && worstFreshness === "FRESH")) {
        worstFreshness = freshness;
      }

      // Check conflict across multiple sources observed at the same freshness horizon
      if (group.length > 1) {
        const distinctValues = new Set(group.map((g) => JSON.stringify(g.normalizedValue)));
        if (distinctValues.size > 1) {
          resolutionStates[key] = "CONFLICTING";
        } else {
          resolutionStates[key] = "RESOLVED";
        }
      } else {
        resolutionStates[key] = "RESOLVED";
      }

      // Populate domain specifics from normalized value
      if (latest.factDomain === "PRICE" && latest.normalizedValue.price) {
        prices.push(parseGenericPriceRate(latest.normalizedValue.price));
      } else if (latest.factDomain === "CAPABILITY") {
        Object.assign(capabilities, latest.normalizedValue);
      } else if (latest.factDomain === "PRIVACY_CLAIM" && latest.normalizedValue.claim) {
        privacyClaims.push(latest.normalizedValue.claim as ContextualPrivacyClaim);
      } else if (latest.factDomain === "PROVIDER_AVAILABILITY" && Array.isArray(latest.normalizedValue.providers)) {
        for (const p of latest.normalizedValue.providers) {
          if (typeof p === "string") inferenceProviders.add(p);
        }
      }
    }

    return {
      canonicalModelId,
      timestamp,
      evidenceItems: allItems,
      prices,
      capabilities,
      privacyClaims,
      availableInferenceProviders: Array.from(inferenceProviders),
      factResolutionStates: resolutionStates,
      overallFreshness: allItems.length === 0 ? "UNKNOWN_FRESHNESS" : worstFreshness,
    };
  }

  // ---------------------------------------------------------------------------
  // 4. Deterministic Market Diffing
  // ---------------------------------------------------------------------------
  computeMarketDiff(
    previousEvidence: readonly AiMarketEvidenceItem[],
    currentEvidence: readonly AiMarketEvidenceItem[]
  ): MarketDiffResult {
    const prevSnapshotHash = previousEvidence[0]?.sourceSnapshotHash ?? "none";
    const currSnapshotHash = currentEvidence[0]?.sourceSnapshotHash ?? "none";

    const prevByModel = new Map<string, Map<string, AiMarketEvidenceItem>>();
    for (const e of previousEvidence) {
      const modelMap = prevByModel.get(e.canonicalModelId) ?? new Map<string, AiMarketEvidenceItem>();
      modelMap.set(e.factKey, e);
      prevByModel.set(e.canonicalModelId, modelMap);
    }

    const currByModel = new Map<string, Map<string, AiMarketEvidenceItem>>();
    for (const e of currentEvidence) {
      const modelMap = currByModel.get(e.canonicalModelId) ?? new Map<string, AiMarketEvidenceItem>();
      modelMap.set(e.factKey, e);
      currByModel.set(e.canonicalModelId, modelMap);
    }

    const changes: MarketChangeEvent[] = [];

    // 1. Detect new models and changed facts in current
    for (const [modelId, currFacts] of currByModel.entries()) {
      const prevFacts = prevByModel.get(modelId);
      if (!prevFacts) {
        changes.push({
          eventType: "NEW_MODEL",
          canonicalModelId: modelId,
          detail: `Model ${modelId} discovered in snapshot ${currSnapshotHash}`,
        });
        continue;
      }

      for (const [factKey, currItem] of currFacts.entries()) {
        const prevItem = prevFacts.get(factKey);
        if (!prevItem) {
          changes.push({
            eventType: this.domainToChangeType(currItem.factDomain),
            canonicalModelId: modelId,
            factDomain: currItem.factDomain,
            factKey,
            currentValue: currItem.normalizedValue,
            detail: `New fact ${factKey} in domain ${currItem.factDomain}`,
          });
          continue;
        }

        if (JSON.stringify(prevItem.normalizedValue) !== JSON.stringify(currItem.normalizedValue)) {
          changes.push({
            eventType: this.domainToChangeType(currItem.factDomain),
            canonicalModelId: modelId,
            factDomain: currItem.factDomain,
            factKey,
            previousValue: prevItem.normalizedValue,
            currentValue: currItem.normalizedValue,
            detail: `Fact ${factKey} value changed between snapshots`,
          });
        }
      }
    }

    // 2. Detect models present in previous but missing from current
    // Invariant: absence from one catalog != confirmed retired!
    for (const [modelId] of prevByModel.entries()) {
      if (!currByModel.has(modelId)) {
        changes.push({
          eventType: "MODEL_REMOVED_FROM_SOURCE",
          canonicalModelId: modelId,
          detail: `Model ${modelId} absent from snapshot ${currSnapshotHash} (retained as unretired)`,
        });
      }
    }

    if (changes.length === 0) {
      changes.push({
        eventType: "NO_MATERIAL_CHANGE",
        canonicalModelId: "*",
        detail: "Identical market state across snapshots",
      });
    }

    return {
      previousSnapshotHash: prevSnapshotHash,
      currentSnapshotHash: currSnapshotHash,
      changeEvents: changes,
      hasMaterialChanges: changes.some((c) => c.eventType !== "NO_MATERIAL_CHANGE"),
    };
  }

  // ---------------------------------------------------------------------------
  // 5. Fact Freshness Evaluation
  // ---------------------------------------------------------------------------
  evaluateFactFreshness(
    observedAt: string,
    factDomain: FactDomain,
    staleAfter: string | null,
    referenceTime = new Date().toISOString(),
    policy: FactFreshnessPolicy = DEFAULT_FACT_FRESHNESS_POLICY
  ): FactFreshnessState {
    const refMs = new Date(referenceTime).getTime();
    if (isNaN(refMs)) return "UNKNOWN_FRESHNESS";

    if (staleAfter) {
      const staleMs = new Date(staleAfter).getTime();
      if (!isNaN(staleMs) && refMs >= staleMs) {
        return "EXPIRED";
      }
    }

    const obsMs = new Date(observedAt).getTime();
    if (isNaN(obsMs)) return "UNKNOWN_FRESHNESS";

    const horizonHours = policy.domainFreshnessHorizonHours[factDomain] ?? 24 * 7;
    const maxAgeMs = horizonHours * 60 * 60 * 1000;

    if (refMs - obsMs > maxAgeMs) {
      return "STALE";
    }

    return "FRESH";
  }

  // ---------------------------------------------------------------------------
  // 6. Canonical Model Identity Reconciliation
  // ---------------------------------------------------------------------------
  reconcileModelIdentity(
    descriptor: ModelIdentityDescriptor,
    knownCandidates: readonly { candidateId: string; provider: string; providerModelId: string }[]
  ): ModelReconciliationResult {
    // 1. Exact match on provider + canonicalModelId
    const exact = knownCandidates.find(
      (c) => c.provider === descriptor.modelOwner && c.providerModelId === descriptor.canonicalModelId
    );
    if (exact) {
      return {
        matched: true,
        reconciliationType: "EXACT_KNOWN_MATCH",
        canonicalModelId: descriptor.canonicalModelId,
        candidateId: exact.candidateId,
        confidence: 1.0,
      };
    }

    // 2. Gateway model slug match (e.g. "google/gemini-2.5-pro")
    if (descriptor.gatewayModelSlug) {
      const slugParts = descriptor.gatewayModelSlug.split("/");
      const slugModel = slugParts.length > 1 ? slugParts[1] : slugParts[0];
      const aliasMatch = knownCandidates.find(
        (c) => c.providerModelId === slugModel || c.providerModelId === descriptor.gatewayModelSlug
      );
      if (aliasMatch) {
        return {
          matched: true,
          reconciliationType: "ALIAS_MATCH",
          canonicalModelId: aliasMatch.providerModelId,
          candidateId: aliasMatch.candidateId,
          confidence: 0.9,
        };
      }
    }

    // 3. Unresolved: Invariant: NO fuzzy auto-merging!
    return {
      matched: false,
      reconciliationType: "UNRESOLVED_CANDIDATE",
      canonicalModelId: descriptor.canonicalModelId,
      candidateId: null,
      confidence: 0.0,
    };
  }

  // ---------------------------------------------------------------------------
  // Helper Mappers
  // ---------------------------------------------------------------------------
  private async fetchEvidenceBySnapshotHashes(
    hashes: readonly string[],
    environment: string
  ): Promise<readonly AiMarketEvidenceItem[]> {
    const { data } = await this.supabase
      .from("ai_market_evidence")
      .select("*")
      .in("source_snapshot_hash", hashes as string[])
      .eq("environment", environment);

    return (data ?? []).map((r) => this.mapEvidenceRow(r));
  }

  private domainToChangeType(domain: FactDomain): MarketChangeEvent["eventType"] {
    switch (domain) {
      case "PRICE":
        return "PRICE_CHANGED";
      case "CAPABILITY":
        return "CAPABILITY_CHANGED";
      case "PRIVACY_CLAIM":
        return "PRIVACY_CLAIM_CHANGED";
      case "PROVIDER_AVAILABILITY":
        return "PROVIDER_AVAILABILITY_CHANGED";
      case "RELEASE_LIFECYCLE":
        return "DEPRECATION_ANNOUNCED";
      case "MODEL_METADATA":
      default:
        return "MODEL_METADATA_CHANGED";
    }
  }

  private mapDiscoveryRunRow(row: Record<string, unknown>): AiMarketDiscoveryRun {
    return {
      discoveryRunId: String(row.discovery_run_id),
      sourceType: row.source_type as DiscoverySourceType,
      sourceIdentifier: String(row.source_identifier),
      startedAt: String(row.started_at),
      completedAt: row.completed_at ? String(row.completed_at) : null,
      status: row.status as "RUNNING" | "COMPLETED" | "FAILED",
      evidenceItemCount: Number(row.evidence_item_count),
      createdCandidateCount: Number(row.created_candidate_count),
      changedCandidateCount: Number(row.changed_candidate_count),
      unchangedCandidateCount: Number(row.unchanged_candidate_count),
      sourceSnapshotHash: String(row.source_snapshot_hash),
      parserVersion: String(row.parser_version),
      failureCode: row.failure_code ? String(row.failure_code) : null,
      environment: String(row.environment),
      metadata: (row.metadata as Record<string, unknown>) ?? {},
      createdAt: String(row.created_at),
    };
  }

  private mapEvidenceRow(row: Record<string, unknown>): AiMarketEvidenceItem {
    return {
      evidenceId: String(row.evidence_id),
      discoveryRunId: String(row.discovery_run_id),
      canonicalModelCandidateId: row.canonical_model_candidate_id ? String(row.canonical_model_candidate_id) : null,
      canonicalModelId: String(row.canonical_model_id),
      factDomain: row.fact_domain as FactDomain,
      factKey: String(row.fact_key),
      normalizedValue: (row.normalized_value as Record<string, unknown>) ?? {},
      rawEvidenceSummary: (row.raw_evidence_summary as Record<string, unknown>) ?? {},
      sourceType: row.source_type as DiscoverySourceType,
      sourceIdentifier: String(row.source_identifier),
      observedAt: String(row.observed_at),
      effectiveAt: row.effective_at ? String(row.effective_at) : null,
      staleAfter: row.stale_after ? String(row.stale_after) : null,
      sourceSnapshotHash: String(row.source_snapshot_hash),
      evidenceConfidence: row.evidence_confidence as EvidenceConfidence,
      supersedesEvidenceId: row.supersedes_evidence_id ? String(row.supersedes_evidence_id) : null,
      environment: String(row.environment),
      createdAt: String(row.created_at),
    };
  }
}
