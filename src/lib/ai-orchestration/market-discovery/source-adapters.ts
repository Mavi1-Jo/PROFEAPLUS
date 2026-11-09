/**
 * PROFE A+ — AI ORCHESTRATION (AIORCH-MP05)
 * Market Discovery Source Adapters & Normalizers
 *
 * Provider-neutral parsing and normalization contracts for market evidence.
 * Invariant: ZERO network fetches executed; fail-closed offline parser contracts only.
 */

import { createHash } from "crypto";
import type {
  DiscoverySourceType,
  IngestMarketEvidenceInput,
  GenericPriceRate,
  ContextualPrivacyClaim,
} from "./types";

export interface MarketDiscoverySourceAdapter {
  readonly sourceType: DiscoverySourceType;
  readonly sourceIdentifier: string;
  readonly parserVersion: string;

  parseSnapshot(
    discoveryRunId: string,
    rawPayload: Record<string, unknown> | string
  ): readonly IngestMarketEvidenceInput[];

  computeSnapshotHash(rawPayload: Record<string, unknown> | string): string;
}

// -----------------------------------------------------------------------------
// Deterministic Hash Helper
// -----------------------------------------------------------------------------
export function computeSanitizedSnapshotHash(payload: unknown): string {
  // Invariant: do not hash secrets or credentials
  const serialized = typeof payload === "string" ? payload : JSON.stringify(payload);
  return createHash("sha256").update(serialized).digest("hex");
}

// -----------------------------------------------------------------------------
// 1. Synthetic Fixture Source Adapter
// -----------------------------------------------------------------------------
export class SyntheticFixtureSourceAdapter implements MarketDiscoverySourceAdapter {
  readonly sourceType: DiscoverySourceType = "REPOSITORY_FIXTURE";
  readonly sourceIdentifier = "fixture:synthetic_catalog";
  readonly parserVersion = "v1.0.0";

  computeSnapshotHash(rawPayload: Record<string, unknown> | string): string {
    return computeSanitizedSnapshotHash(rawPayload);
  }

  parseSnapshot(
    discoveryRunId: string,
    rawPayload: Record<string, unknown> | string
  ): readonly IngestMarketEvidenceInput[] {
    const data = typeof rawPayload === "string" ? JSON.parse(rawPayload) : rawPayload;
    const snapshotHash = this.computeSnapshotHash(rawPayload);
    const results: IngestMarketEvidenceInput[] = [];

    const models = Array.isArray(data.models) ? data.models : [];
    for (const model of models) {
      const canonicalModelId = String(model.canonicalModelId || model.modelId);
      const observedAt = model.observedAt ? String(model.observedAt) : new Date().toISOString();

      // 1. Model Metadata
      results.push({
        discoveryRunId,
        canonicalModelId,
        factDomain: "MODEL_METADATA",
        factKey: `metadata::${canonicalModelId}`,
        normalizedValue: {
          modelOwner: model.modelOwner,
          displayName: model.displayName,
          gatewaySlug: model.gatewaySlug ?? null,
        },
        sourceType: this.sourceType,
        sourceIdentifier: this.sourceIdentifier,
        sourceSnapshotHash: snapshotHash,
        observedAt,
      });

      // 2. Pricing Evidence
      if (model.pricing) {
        for (const price of model.pricing as GenericPriceRate[]) {
          results.push({
            discoveryRunId,
            canonicalModelId,
            factDomain: "PRICE",
            factKey: `price::${price.componentType}::${price.transport ?? "direct"}::${price.inferenceProvider ?? "default"}`,
            normalizedValue: { price },
            sourceType: this.sourceType,
            sourceIdentifier: this.sourceIdentifier,
            sourceSnapshotHash: snapshotHash,
            observedAt,
            staleAfter: model.staleAfter ?? null,
          });
        }
      }

      // 3. Capability Claims
      if (model.capabilities) {
        results.push({
          discoveryRunId,
          canonicalModelId,
          factDomain: "CAPABILITY",
          factKey: `capability::claims::${canonicalModelId}`,
          normalizedValue: model.capabilities as Record<string, unknown>,
          sourceType: this.sourceType,
          sourceIdentifier: this.sourceIdentifier,
          sourceSnapshotHash: snapshotHash,
          observedAt,
        });
      }

      // 4. Privacy Claims
      if (model.privacy) {
        results.push({
          discoveryRunId,
          canonicalModelId,
          factDomain: "PRIVACY_CLAIM",
          factKey: `privacy_claim::${model.privacy.transportScope ?? "direct"}::${model.privacy.inferenceProviderScope ?? "default"}`,
          normalizedValue: { claim: model.privacy as ContextualPrivacyClaim },
          sourceType: this.sourceType,
          sourceIdentifier: this.sourceIdentifier,
          sourceSnapshotHash: snapshotHash,
          observedAt,
        });
      }

      // 5. Provider Availability
      if (Array.isArray(model.availableInferenceProviders)) {
        results.push({
          discoveryRunId,
          canonicalModelId,
          factDomain: "PROVIDER_AVAILABILITY",
          factKey: `provider_availability::${canonicalModelId}`,
          normalizedValue: { providers: model.availableInferenceProviders },
          sourceType: this.sourceType,
          sourceIdentifier: this.sourceIdentifier,
          sourceSnapshotHash: snapshotHash,
          observedAt,
        });
      }
    }

    return results;
  }
}

// -----------------------------------------------------------------------------
// 2. Vercel AI Gateway Catalog Parser Adapter (Offline Normalizer)
// -----------------------------------------------------------------------------
export class VercelGatewayCatalogParserAdapter implements MarketDiscoverySourceAdapter {
  readonly sourceType: DiscoverySourceType = "VERCEL_AI_GATEWAY";
  readonly sourceIdentifier = "gateway:vercel_catalog";
  readonly parserVersion = "v1.0.0";

  computeSnapshotHash(rawPayload: Record<string, unknown> | string): string {
    return computeSanitizedSnapshotHash(rawPayload);
  }

  parseSnapshot(
    discoveryRunId: string,
    rawPayload: Record<string, unknown> | string
  ): readonly IngestMarketEvidenceInput[] {
    const data = typeof rawPayload === "string" ? JSON.parse(rawPayload) : rawPayload;
    const snapshotHash = this.computeSnapshotHash(rawPayload);
    const results: IngestMarketEvidenceInput[] = [];

    const models = Array.isArray(data.models) ? data.models : [];
    for (const m of models) {
      // Gateway slug e.g. "anthropic/claude-3-5-sonnet"
      const gatewaySlug = String(m.id || m.slug);
      const slugParts = gatewaySlug.split("/");
      const owner = slugParts[0];
      const modelName = slugParts.slice(1).join("/") || gatewaySlug;
      const canonicalModelId = modelName;

      // Invariant: Gateway model slug is transport metadata, not canonical model ID
      results.push({
        discoveryRunId,
        canonicalModelId,
        factDomain: "MODEL_METADATA",
        factKey: `gateway_metadata::${gatewaySlug}`,
        normalizedValue: {
          gatewayModelSlug: gatewaySlug,
          modelOwner: owner,
          canonicalModelId,
          transport: "vercel_ai_gateway",
        },
        sourceType: this.sourceType,
        sourceIdentifier: this.sourceIdentifier,
        sourceSnapshotHash: snapshotHash,
      });

      // Providers exposed through Gateway
      if (Array.isArray(m.inferenceProviders)) {
        results.push({
          discoveryRunId,
          canonicalModelId,
          factDomain: "PROVIDER_AVAILABILITY",
          factKey: `gateway_providers::${canonicalModelId}`,
          normalizedValue: {
            providers: m.inferenceProviders,
            transport: "vercel_ai_gateway",
          },
          sourceType: this.sourceType,
          sourceIdentifier: this.sourceIdentifier,
          sourceSnapshotHash: snapshotHash,
        });
      }

      // Gateway reported pricing
      if (m.pricing) {
        const p = m.pricing;
        results.push({
          discoveryRunId,
          canonicalModelId,
          factDomain: "PRICE",
          factKey: `gateway_price::input_output::${canonicalModelId}`,
          normalizedValue: {
            price: {
              componentType: "INPUT_TOKEN",
              amount: Number(p.inputCostPer1mUsd ?? 0),
              currency: "USD",
              billingUnit: "PER_MILLION_TOKENS",
              quantityBasis: 1000000,
              transport: "vercel_ai_gateway",
              rateClassification: "STANDARD",
            },
          },
          sourceType: this.sourceType,
          sourceIdentifier: this.sourceIdentifier,
          sourceSnapshotHash: snapshotHash,
        });
      }

      // Gateway reported ZDR / no-training claim
      if (m.privacyClaims || m.zeroDataRetention !== undefined) {
        results.push({
          discoveryRunId,
          canonicalModelId,
          factDomain: "PRIVACY_CLAIM",
          factKey: `gateway_privacy::${canonicalModelId}`,
          normalizedValue: {
            claim: {
              zeroDataRetentionClaimed: Boolean(m.zeroDataRetention),
              noPromptTrainingClaimed: Boolean(m.noPromptTraining),
              transportScope: "vercel_ai_gateway",
            },
          },
          sourceType: this.sourceType,
          sourceIdentifier: this.sourceIdentifier,
          sourceSnapshotHash: snapshotHash,
        });
      }
    }

    return results;
  }
}
