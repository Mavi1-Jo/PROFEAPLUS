/**
 * PROFE A+ — AI ORCHESTRATION (AIORCH-MP05)
 * Versioned Market Discovery, Evidence & Privacy Authority Types
 *
 * Immutable/versioned market discovery, fact provenance, generic price rates,
 * human-governed contextual privacy approvals, and conflict-preserving evidence reconstruction.
 */

import { createHash } from "node:crypto";

export type DiscoverySourceType =
  | "OFFICIAL_MODEL_PROVIDER"
  | "VERCEL_AI_GATEWAY"
  | "OFFICIAL_CLOUD_INFERENCE_PROVIDER"
  | "OFFICIAL_PRIVACY_POLICY"
  | "OFFICIAL_PRICING_SOURCE"
  | "MANUAL_VERIFIED_EVIDENCE"
  | "REPOSITORY_FIXTURE";

export type FactDomain =
  | "PRICE"
  | "CAPABILITY"
  | "PRIVACY_CLAIM"
  | "PROVIDER_AVAILABILITY"
  | "RELEASE_LIFECYCLE"
  | "MODEL_METADATA";

export type FactFreshnessState =
  | "FRESH"
  | "STALE"
  | "EXPIRED"
  | "UNKNOWN_FRESHNESS";

export type EvidenceResolutionState =
  | "RESOLVED"
  | "CONFLICTING"
  | "UNKNOWN";

export type MarketChangeEventType =
  | "NEW_MODEL"
  | "MODEL_METADATA_CHANGED"
  | "PRICE_CHANGED"
  | "CAPABILITY_CHANGED"
  | "PROVIDER_AVAILABILITY_CHANGED"
  | "PRIVACY_CLAIM_CHANGED"
  | "DEPRECATION_ANNOUNCED"
  | "MODEL_REMOVED_FROM_SOURCE"
  | "NO_MATERIAL_CHANGE";

export type PriceComponentType =
  | "INPUT_TOKEN"
  | "CACHED_INPUT_TOKEN"
  | "OUTPUT_TOKEN"
  | "REASONING_TOKEN"
  | "IMAGE_INPUT"
  | "IMAGE_OUTPUT"
  | "AUDIO_INPUT"
  | "AUDIO_OUTPUT"
  | "SECOND"
  | "REQUEST"
  | "OTHER_TYPED_UNIT";

export type BillingUnit =
  | "PER_MILLION_TOKENS"
  | "PER_REQUEST"
  | "PER_SECOND"
  | "PER_IMAGE"
  | "PER_1K_TOKENS"
  | "OTHER";

export type CandidateDiscoveryLifecycle =
  | "DISCOVERED"
  | "EVIDENCE_INCOMPLETE"
  | "READY_FOR_EVALUATION"
  | "EVALUATED"
  | "REJECTED"
  | "WATCHLIST";

export type EvidenceConfidence = "HIGH" | "MEDIUM" | "LOW" | "UNVERIFIED";

// -----------------------------------------------------------------------------
// Generic Price Rate Model (No Universal /1M Assumption)
// Preserves: Region, Deployment Scope, Rate Classification, Tiers, Units
// -----------------------------------------------------------------------------
export type PriceRateClassification = "STANDARD" | "PROMOTIONAL";

export interface PriceTier {
  readonly lowerBound: number;
  readonly upperBound: number | null;
  readonly unitCostUsd: number;
}

export interface GenericPriceRate {
  readonly componentType: PriceComponentType;
  readonly amount: number;
  readonly currency: string;
  readonly billingUnit: BillingUnit;
  readonly quantityBasis: number; // e.g. 1,000,000 for tokens; 1 for request/second/image
  readonly quantityMultiplier?: number;
  readonly transport?: string;
  readonly inferenceProvider?: string;
  readonly providerRegion?: string;
  readonly deploymentScope?: string;
  readonly rateClassification: PriceRateClassification;
  readonly promotionalEffectiveUntil?: string | null;
  readonly tiers?: readonly PriceTier[];
  readonly sourceEvidenceId?: string;
  readonly observedAt?: string;
  readonly effectiveAt?: string;
}

/**
 * Computes cost deterministically using typed unit semantics:
 * amount * quantity / quantity_basis
 */
export function computePriceRateCost(rate: GenericPriceRate, quantity: number): number {
  const basis = rate.quantityBasis > 0 ? rate.quantityBasis : 1;
  return Number(((rate.amount * quantity) / basis).toFixed(6));
}

/**
 * Validates and safely parses a generic price rate object from untyped / raw JSON.
 * Fails closed: if the input is malformed, invalid, or lacks required dimensions, throws Error.
 */
export function parseGenericPriceRate(raw: unknown): GenericPriceRate {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("MALFORMED_PRICE_RATE_ERROR: Price rate must be a non-null object");
  }

  const obj = raw as Record<string, unknown>;

  const validComponentTypes: Set<PriceComponentType> = new Set([
    "INPUT_TOKEN",
    "CACHED_INPUT_TOKEN",
    "OUTPUT_TOKEN",
    "REASONING_TOKEN",
    "IMAGE_INPUT",
    "IMAGE_OUTPUT",
    "AUDIO_INPUT",
    "AUDIO_OUTPUT",
    "SECOND",
    "REQUEST",
    "OTHER_TYPED_UNIT",
  ]);

  if (!obj.componentType || typeof obj.componentType !== "string" || !validComponentTypes.has(obj.componentType as PriceComponentType)) {
    throw new Error(`MALFORMED_PRICE_RATE_ERROR: Invalid componentType '${String(obj.componentType)}'`);
  }

  if (typeof obj.amount !== "number" || !Number.isFinite(obj.amount) || obj.amount < 0) {
    throw new Error(`MALFORMED_PRICE_RATE_ERROR: Invalid price amount '${String(obj.amount)}'`);
  }

  const validBillingUnits: Set<BillingUnit> = new Set([
    "PER_MILLION_TOKENS",
    "PER_REQUEST",
    "PER_SECOND",
    "PER_IMAGE",
    "PER_1K_TOKENS",
    "OTHER",
  ]);

  if (!obj.billingUnit || typeof obj.billingUnit !== "string" || !validBillingUnits.has(obj.billingUnit as BillingUnit)) {
    throw new Error(`MALFORMED_PRICE_RATE_ERROR: Invalid billingUnit '${String(obj.billingUnit)}'`);
  }

  const quantityBasis = typeof obj.quantityBasis === "number" && obj.quantityBasis > 0 ? obj.quantityBasis : 1;

  let rateClassification: PriceRateClassification = "STANDARD";
  if (obj.rateClassification) {
    if (obj.rateClassification !== "STANDARD" && obj.rateClassification !== "PROMOTIONAL") {
      throw new Error(`MALFORMED_PRICE_RATE_ERROR: Invalid rateClassification '${String(obj.rateClassification)}'`);
    }
    rateClassification = obj.rateClassification;
  } else if (obj.promotionalOrStandard) {
    if (obj.promotionalOrStandard === "PROMOTIONAL") {
      rateClassification = "PROMOTIONAL";
    }
  }

  let tiers: PriceTier[] | undefined;
  if (Array.isArray(obj.tiers)) {
    tiers = obj.tiers.map((t: unknown) => {
      if (!t || typeof t !== "object") {
        throw new Error("MALFORMED_PRICE_RATE_ERROR: Tier must be an object");
      }
      const tierObj = t as Record<string, unknown>;
      return {
        lowerBound: Number(tierObj.lowerBound ?? 0),
        upperBound: tierObj.upperBound !== null && tierObj.upperBound !== undefined ? Number(tierObj.upperBound) : null,
        unitCostUsd: Number(tierObj.unitCostUsd ?? 0),
      };
    });
  }

  return {
    componentType: obj.componentType as PriceComponentType,
    amount: obj.amount,
    currency: typeof obj.currency === "string" ? obj.currency : "USD",
    billingUnit: obj.billingUnit as BillingUnit,
    quantityBasis,
    quantityMultiplier: typeof obj.quantityMultiplier === "number" ? obj.quantityMultiplier : undefined,
    transport: typeof obj.transport === "string" ? obj.transport : undefined,
    inferenceProvider: typeof obj.inferenceProvider === "string" ? obj.inferenceProvider : undefined,
    providerRegion: typeof obj.providerRegion === "string" ? obj.providerRegion : (typeof obj.region === "string" ? obj.region : undefined),
    deploymentScope: typeof obj.deploymentScope === "string" ? obj.deploymentScope : undefined,
    rateClassification,
    promotionalEffectiveUntil: typeof obj.promotionalEffectiveUntil === "string" ? obj.promotionalEffectiveUntil : null,
    tiers,
    sourceEvidenceId: typeof obj.sourceEvidenceId === "string" ? obj.sourceEvidenceId : undefined,
    observedAt: typeof obj.observedAt === "string" ? obj.observedAt : undefined,
    effectiveAt: typeof obj.effectiveAt === "string" ? obj.effectiveAt : undefined,
  };
}

/**
 * Safely parses an array of generic price rates, failing closed if any element is malformed.
 */
export function parseGenericPriceRates(raw: unknown): GenericPriceRate[] {
  if (!raw) return [];
  if (!Array.isArray(raw)) {
    throw new Error("MALFORMED_PRICE_RATES_ERROR: Expected array of generic price rates");
  }
  return raw.map((item) => parseGenericPriceRate(item));
}

// -----------------------------------------------------------------------------
// Contextual Privacy Claim (Market Evidence)
// -----------------------------------------------------------------------------
export interface ContextualPrivacyClaim {
  readonly zeroDataRetentionClaimed: boolean;
  readonly noPromptTrainingClaimed: boolean;
  readonly retentionDurationDays?: number | null;
  readonly transportScope?: string;
  readonly inferenceProviderScope?: string;
  readonly regionScope?: string;
  readonly requiresEnterpriseContract?: boolean;
  readonly requiresByok?: boolean;
  readonly policyUrl?: string;
}

// -----------------------------------------------------------------------------
// Human-Governed Contextual Privacy Approval Authority & Current Effective State
// -----------------------------------------------------------------------------
export type HumanApprovalStatus = "PENDING" | "APPROVED" | "REJECTED" | "REVOKED";
export type PrivacyApprovalStatus = HumanApprovalStatus; // Backwards-compatible alias

export type EffectivePrivacyState =
  | "ELIGIBLE"
  | "REVIEW_REQUIRED"
  | "EXPIRED"
  | "REVOKED"
  | "NOT_APPROVED"
  | "EVIDENCE_INSUFFICIENT"
  | "CONDITION_MISMATCH";

export type DataClassKey =
  | "PUBLIC_PEDAGOGICAL"
  | "TEACHER_INTERNAL"
  | "PSEUDONYMIZED_STUDENT"
  | "SENSITIVE_STUDENT";

export interface AiModelPrivacyApprovalRecord {
  readonly privacyApprovalId: string;
  readonly candidateId: string | null;
  readonly registryVersionId: string | null;
  readonly modelOwner: string;
  readonly canonicalModelId: string;
  readonly exactModelVersion: string | null;
  readonly transport: string;
  readonly inferenceProvider: string | null;
  readonly providerRegion: string | null;
  readonly deploymentScope: string | null;
  readonly upstreamCredentialType: string | null;
  readonly zeroDataRetentionRequired: boolean;
  readonly noPromptTrainingRequired: boolean;
  readonly allowedDataClasses: Readonly<Record<DataClassKey, boolean>>;
  readonly approvalStatus: HumanApprovalStatus;
  readonly evidenceReference: string | null;
  readonly evidenceIds: readonly string[];
  readonly approvalBasisHash: string | null;
  readonly approvedBy: string | null;
  readonly approvedAt: string | null;
  readonly effectiveFrom: string;
  readonly effectiveUntil: string | null;
  readonly revokedBy: string | null;
  readonly revokedAt: string | null;
  readonly revocationReason: string | null;
  readonly environment: string;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
}

export interface CreatePrivacyApprovalInput {
  readonly candidateId?: string | null;
  readonly registryVersionId?: string | null;
  readonly modelOwner: string;
  readonly canonicalModelId: string;
  readonly exactModelVersion?: string | null;
  readonly transport: string;
  readonly inferenceProvider?: string | null;
  readonly providerRegion?: string | null;
  readonly deploymentScope?: string | null;
  readonly upstreamCredentialType?: string | null;
  readonly zeroDataRetentionRequired?: boolean;
  readonly noPromptTrainingRequired?: boolean;
  readonly allowedDataClasses: Readonly<Record<DataClassKey, boolean>>;
  readonly approvalStatus?: HumanApprovalStatus;
  readonly evidenceReference?: string | null;
  readonly evidenceIds?: readonly string[];
  readonly approvalBasisHash?: string | null;
  readonly approvedBy?: string | null;
  readonly approvedAt?: string | null;
  readonly effectiveFrom?: string;
  readonly effectiveUntil?: string | null;
  readonly environment?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface EffectivePrivacyEvaluationResult {
  readonly effectiveState: EffectivePrivacyState;
  readonly eligible: boolean;
  readonly humanApprovalStatus: HumanApprovalStatus;
  readonly approvalId: string | null;
  readonly modelOwner: string;
  readonly canonicalModelId: string;
  readonly candidateId: string | null;
  readonly dataClass: DataClassKey;
  readonly reason: string;
  readonly evidenceBasisHash: string | null;
  readonly applicableEvidenceIds: readonly string[];
}

/**
 * Computes deterministic approval basis hash from sorted evidence IDs and conditions.
 * Never includes raw prompts, webpages, or secrets.
 */
export function createApprovalBasisHash(
  evidenceIds: readonly string[],
  conditions: Readonly<Record<string, unknown>>
): string {
  const sortedIds = [...evidenceIds].sort();
  const normalizedPayload = JSON.stringify({ evidenceIds: sortedIds, conditions });
  return createHash("sha256").update(normalizedPayload).digest("hex");
}

export interface PointInTimePrivacyApprovalState {
  readonly modelOwner: string;
  readonly canonicalModelId: string;
  readonly candidateId: string | null;
  readonly transport: string;
  readonly inferenceProvider?: string | null;
  readonly timestamp: string;
  readonly activeApproval: AiModelPrivacyApprovalRecord | null;
  readonly isEligibleForDataClass: Readonly<Record<DataClassKey, boolean>>;
  readonly humanApprovalStatus: HumanApprovalStatus | "INELIGIBLE_NO_APPROVAL";
  readonly effectivePrivacyState: EffectivePrivacyState;
}

// -----------------------------------------------------------------------------
// Discovery Run Model
// -----------------------------------------------------------------------------
export interface AiMarketDiscoveryRun {
  readonly discoveryRunId: string;
  readonly sourceType: DiscoverySourceType;
  readonly sourceIdentifier: string;
  readonly startedAt: string;
  readonly completedAt: string | null;
  readonly status: "RUNNING" | "COMPLETED" | "FAILED";
  readonly evidenceItemCount: number;
  readonly createdCandidateCount: number;
  readonly changedCandidateCount: number;
  readonly unchangedCandidateCount: number;
  readonly sourceSnapshotHash: string;
  readonly parserVersion: string;
  readonly failureCode: string | null;
  readonly environment: string;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
}

export interface CreateDiscoveryRunInput {
  readonly sourceType: DiscoverySourceType;
  readonly sourceIdentifier: string;
  readonly sourceSnapshotHash: string;
  readonly parserVersion: string;
  readonly environment?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

// -----------------------------------------------------------------------------
// Market Evidence Model
// -----------------------------------------------------------------------------
export interface AiMarketEvidenceItem {
  readonly evidenceId: string;
  readonly discoveryRunId: string;
  readonly canonicalModelCandidateId: string | null;
  readonly canonicalModelId: string;
  readonly factDomain: FactDomain;
  readonly factKey: string;
  readonly normalizedValue: Readonly<Record<string, unknown>>;
  readonly rawEvidenceSummary: Readonly<Record<string, unknown>>;
  readonly sourceType: DiscoverySourceType;
  readonly sourceIdentifier: string;
  readonly observedAt: string;
  readonly effectiveAt: string | null;
  readonly staleAfter: string | null;
  readonly sourceSnapshotHash: string;
  readonly evidenceConfidence: EvidenceConfidence;
  readonly supersedesEvidenceId: string | null;
  readonly environment: string;
  readonly createdAt: string;
}

export interface IngestMarketEvidenceInput {
  readonly discoveryRunId: string;
  readonly canonicalModelCandidateId?: string | null;
  readonly canonicalModelId: string;
  readonly factDomain: FactDomain;
  readonly factKey: string;
  readonly normalizedValue: Readonly<Record<string, unknown>>;
  readonly rawEvidenceSummary?: Readonly<Record<string, unknown>>;
  readonly sourceType: DiscoverySourceType;
  readonly sourceIdentifier: string;
  readonly observedAt?: string;
  readonly effectiveAt?: string | null;
  readonly staleAfter?: string | null;
  readonly sourceSnapshotHash: string;
  readonly evidenceConfidence?: EvidenceConfidence;
  readonly supersedesEvidenceId?: string | null;
  readonly environment?: string;
}

// -----------------------------------------------------------------------------
// Canonical Model Identity Reconciliation
// -----------------------------------------------------------------------------
export interface ModelIdentityDescriptor {
  readonly modelOwner: string;
  readonly canonicalModelId: string;
  readonly exactModelVersion?: string | null;
  readonly gatewayModelSlug?: string | null;
  readonly inferenceProvider?: string | null;
  readonly transport?: string | null;
}

export interface ModelReconciliationResult {
  readonly matched: boolean;
  readonly reconciliationType: "EXACT_KNOWN_MATCH" | "ALIAS_MATCH" | "UNRESOLVED_CANDIDATE";
  readonly canonicalModelId: string;
  readonly candidateId?: string | null;
  readonly confidence: number;
}

// -----------------------------------------------------------------------------
// Freshness Horizon Policy
// -----------------------------------------------------------------------------
export interface FactFreshnessPolicy {
  readonly domainFreshnessHorizonHours: Readonly<Record<FactDomain, number>>;
}

export const DEFAULT_FACT_FRESHNESS_POLICY: FactFreshnessPolicy = Object.freeze({
  domainFreshnessHorizonHours: Object.freeze({
    PRICE: 24 * 7, // 7 days
    PROVIDER_AVAILABILITY: 24 * 3, // 3 days
    CAPABILITY: 24 * 30, // 30 days
    PRIVACY_CLAIM: 24 * 30, // 30 days
    RELEASE_LIFECYCLE: 24 * 365 * 10, // effectively permanent historical facts
    MODEL_METADATA: 24 * 30, // 30 days
  }),
});

// -----------------------------------------------------------------------------
// Point-In-Time Market Evidence Reconstruction
// -----------------------------------------------------------------------------
export interface PointInTimeMarketState {
  readonly canonicalModelId: string;
  readonly timestamp: string;
  readonly evidenceItems: readonly AiMarketEvidenceItem[];
  readonly prices: readonly GenericPriceRate[];
  readonly capabilities: Readonly<Record<string, unknown>>;
  readonly privacyClaims: readonly ContextualPrivacyClaim[];
  readonly availableInferenceProviders: readonly string[];
  readonly factResolutionStates: Readonly<Record<string, EvidenceResolutionState>>;
  readonly overallFreshness: FactFreshnessState;
}

// -----------------------------------------------------------------------------
// Market Diff & Change Events
// -----------------------------------------------------------------------------
export interface MarketChangeEvent {
  readonly eventType: MarketChangeEventType;
  readonly canonicalModelId: string;
  readonly factDomain?: FactDomain;
  readonly factKey?: string;
  readonly previousValue?: unknown;
  readonly currentValue?: unknown;
  readonly detail: string;
}

export interface MarketDiffResult {
  readonly previousSnapshotHash: string;
  readonly currentSnapshotHash: string;
  readonly changeEvents: readonly MarketChangeEvent[];
  readonly hasMaterialChanges: boolean;
}
