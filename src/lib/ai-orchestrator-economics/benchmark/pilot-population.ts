/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO)
 * Local Candidate Population & Gold Benchmark Pilot Manager
 *
 * Source-certified candidate provenance, capability profiles, immutable price snapshots,
 * and private Hidden Holdout storage upload.
 *
 * STRICT INVARIANTS:
 * - Zero provider inference calls.
 * - Zero provider catalog API calls.
 * - Zero live routing assignments created.
 * - Zero fabricated/self-approved human validations.
 * - Hidden Holdout payload kept out of Git and stored only in private storage boundary.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import { CandidateRepository } from "../registry/candidate-repository";
import { PriceRepository } from "../registry/price-repository";
import type { BenchmarkSuite } from "./types";
import { createBenchmarkCanonicalHash } from "./hashing";
import type { AiProviderKey } from "@/lib/ai-orchestration/types";
import devSuiteData from "./fixtures/dev/pilot-dev-suite.json";
import valSuiteData from "./fixtures/val/pilot-val-suite.json";
import hiddenMetadataData from "./fixtures/pilot-hidden-holdout-metadata.json";

// ---------------------------------------------------------------------------
// 1. Authoritative Source Provenance Definitions
// ---------------------------------------------------------------------------

export interface SourceCertifiedCandidateSpec {
  readonly provider: AiProviderKey;
  readonly providerModelId: string;
  readonly providerRevision: string | null;
  readonly officialModelStatus: "ACTIVE";
  readonly officialSourceUrl: string;
  readonly capabilityEvidenceReference: string;
  readonly pricingEvidenceReference: string;
  readonly sourceObservedAt: string;
  readonly capabilities: {
    readonly textGeneration: "SUPPORTED";
    readonly structuredOutput: "SUPPORTED";
    readonly jsonModeNative: "SUPPORTED";
    readonly systemInstruction: "SUPPORTED";
    readonly toolCalling: "SUPPORTED";
    readonly multimodal: "SUPPORTED";
    readonly reasoningBudget: "SUPPORTED" | "UNKNOWN";
    readonly contextWindowTokens: number;
    readonly maxOutputTokens: number;
    readonly dataRetentionDays: number;
  };
  readonly pricing: {
    readonly costBasisId: string;
    readonly costBasisSource: string;
    readonly costBasisVersion: string;
    readonly effectiveFrom: string;
    readonly inputCostPer1mUsd: number;
    readonly cachedInputCostPer1mUsd: number;
    readonly outputCostPer1mUsd: number;
    readonly reasoningCostPer1mUsd: number | null;
  };
}

export const PILOT_CANDIDATE_SPECS: readonly SourceCertifiedCandidateSpec[] = Object.freeze([
  {
    provider: "google_gemini",
    providerModelId: "gemini-2.5-flash",
    providerRevision: null,
    officialModelStatus: "ACTIVE",
    officialSourceUrl: "https://ai.google.dev/gemini-api/docs/models/gemini",
    capabilityEvidenceReference: "https://ai.google.dev/gemini-api/docs/models/gemini#gemini-2.5-flash",
    pricingEvidenceReference: "https://ai.google.dev/gemini-api/docs/pricing#gemini-2.5-flash",
    sourceObservedAt: "2026-09-06T00:00:00.000Z",
    capabilities: {
      textGeneration: "SUPPORTED",
      structuredOutput: "SUPPORTED",
      jsonModeNative: "SUPPORTED",
      systemInstruction: "SUPPORTED",
      toolCalling: "SUPPORTED",
      multimodal: "SUPPORTED",
      reasoningBudget: "SUPPORTED",
      contextWindowTokens: 1048576,
      maxOutputTokens: 65536,
      dataRetentionDays: 0,
    },
    pricing: {
      costBasisId: "rates:gemini-2.5-flash:standard_paid",
      costBasisSource: "https://ai.google.dev/gemini-api/docs/pricing",
      costBasisVersion: "2026-09-01",
      effectiveFrom: "2026-09-01T00:00:00.000Z",
      inputCostPer1mUsd: 0.30,
      cachedInputCostPer1mUsd: 0.075,
      outputCostPer1mUsd: 2.50,
      reasoningCostPer1mUsd: 2.50,
    },
  },
  {
    provider: "google_gemini",
    providerModelId: "gemini-2.5-flash-lite",
    providerRevision: null,
    officialModelStatus: "ACTIVE",
    officialSourceUrl: "https://ai.google.dev/gemini-api/docs/models/gemini",
    capabilityEvidenceReference: "https://ai.google.dev/gemini-api/docs/models/gemini#gemini-2.5-flash-lite",
    pricingEvidenceReference: "https://ai.google.dev/gemini-api/docs/pricing#gemini-2.5-flash-lite",
    sourceObservedAt: "2026-09-06T00:00:00.000Z",
    capabilities: {
      textGeneration: "SUPPORTED",
      structuredOutput: "SUPPORTED",
      jsonModeNative: "SUPPORTED",
      systemInstruction: "SUPPORTED",
      toolCalling: "SUPPORTED",
      multimodal: "SUPPORTED",
      reasoningBudget: "SUPPORTED",
      contextWindowTokens: 1048576,
      maxOutputTokens: 65536,
      dataRetentionDays: 0,
    },
    pricing: {
      costBasisId: "rates:gemini-2.5-flash-lite:standard_paid",
      costBasisSource: "https://ai.google.dev/gemini-api/docs/pricing",
      costBasisVersion: "2026-09-01",
      effectiveFrom: "2026-09-01T00:00:00.000Z",
      inputCostPer1mUsd: 0.15,
      cachedInputCostPer1mUsd: 0.0375,
      outputCostPer1mUsd: 0.60,
      reasoningCostPer1mUsd: 0.60,
    },
  },
  {
    provider: "google_gemini",
    providerModelId: "gemini-3.6-flash",
    providerRevision: null,
    officialModelStatus: "ACTIVE",
    officialSourceUrl: "https://ai.google.dev/gemini-api/docs/models/gemini",
    capabilityEvidenceReference: "https://ai.google.dev/gemini-api/docs/models/gemini#gemini-3.6-flash",
    pricingEvidenceReference: "https://ai.google.dev/gemini-api/docs/pricing#gemini-3.6-flash",
    sourceObservedAt: "2026-09-06T00:00:00.000Z",
    capabilities: {
      textGeneration: "SUPPORTED",
      structuredOutput: "SUPPORTED",
      jsonModeNative: "SUPPORTED",
      systemInstruction: "SUPPORTED",
      toolCalling: "SUPPORTED",
      multimodal: "SUPPORTED",
      reasoningBudget: "SUPPORTED",
      contextWindowTokens: 1048576,
      maxOutputTokens: 65536,
      dataRetentionDays: 0,
    },
    pricing: {
      costBasisId: "rates:gemini-3.6-flash:standard_paid",
      costBasisSource: "https://ai.google.dev/gemini-api/docs/pricing",
      costBasisVersion: "2026-09-01",
      effectiveFrom: "2026-09-01T00:00:00.000Z",
      inputCostPer1mUsd: 0.75,
      cachedInputCostPer1mUsd: 0.075,
      outputCostPer1mUsd: 3.75,
      reasoningCostPer1mUsd: 3.75,
    },
  },
]);

// ---------------------------------------------------------------------------
// 2. Gold Suites (Dev, Val, and Private Hidden Holdout)
// ---------------------------------------------------------------------------

export const PILOT_DEV_SUITE: BenchmarkSuite = Object.freeze(devSuiteData as unknown as BenchmarkSuite);
export const PILOT_VAL_SUITE: BenchmarkSuite = Object.freeze(valSuiteData as unknown as BenchmarkSuite);

// ---------------------------------------------------------------------------
// 3. Gold Case Contract Hashing & Versioning
// ---------------------------------------------------------------------------

export const GOLD_CASE_CONTRACT_HASH_VERSION = 1;

export interface GoldCaseContractEnvelope {
  readonly contractHashVersion: number;
  readonly caseId: string;
  readonly caseVersion: number;
  readonly datasetSplit: string;
  readonly routingDecisionKey: string;
  readonly inputPayloadHash: string;
  readonly requiredCapabilities: readonly string[];
  readonly deterministicAssertions: readonly unknown[];
  readonly privacyClassification: string;
  readonly difficulty?: string;
  readonly taxonomyTag?: string;
  readonly generationOverride?: unknown;
}

export function createGoldCaseContractHash(
  caseItem: {
    readonly caseId: string;
    readonly caseVersion: number;
    readonly routingDecisionKey: string;
    readonly inputFixture?: unknown;
    readonly fixtureHash?: string;
    readonly requiredCapabilities: readonly string[];
    readonly deterministicAssertions: readonly unknown[];
    readonly privacyClassification: string;
    readonly difficulty?: string;
    readonly taxonomyTag?: string;
    readonly generationOverride?: unknown;
  },
  datasetSplit: string
): string {
  const inputPayloadHash =
    caseItem.fixtureHash ||
    (caseItem.inputFixture ? createBenchmarkCanonicalHash(caseItem.inputFixture) : "");

  const envelope: GoldCaseContractEnvelope = {
    contractHashVersion: GOLD_CASE_CONTRACT_HASH_VERSION,
    caseId: caseItem.caseId,
    caseVersion: caseItem.caseVersion,
    datasetSplit,
    routingDecisionKey: caseItem.routingDecisionKey,
    inputPayloadHash,
    requiredCapabilities: caseItem.requiredCapabilities,
    deterministicAssertions: caseItem.deterministicAssertions,
    privacyClassification: caseItem.privacyClassification,
    difficulty: caseItem.difficulty,
    taxonomyTag: caseItem.taxonomyTag,
    generationOverride: caseItem.generationOverride,
  };

  return createBenchmarkCanonicalHash(envelope);
}

// ---------------------------------------------------------------------------
// 4. Metadata-Only Hidden Holdout Manifest (Zero Prompt Secrets in Repository)
// ---------------------------------------------------------------------------

export type ValidationStatus = "PENDING_HUMAN_APPROVAL" | "APPROVED" | "REJECTED";

export interface HiddenHoldoutCaseManifestEntry {
  readonly caseId: string;
  readonly caseVersion: number;
  readonly routingDecisionKey: string;
  readonly difficulty: string;
  readonly taxonomyTag: string;
  readonly fixtureHash: string;
  readonly goldCaseContractHash?: string;
  readonly goldCaseContractHashVersion?: number;
  readonly validationStatus: ValidationStatus;
  readonly validatorIdentity?: string | null;
}

export interface HiddenHoldoutManifest {
  readonly manifestVersion: string;
  readonly suiteId: string;
  readonly suiteVersion: string;
  readonly suiteHash: string;
  readonly storagePath: string;
  readonly bucket: string;
  readonly cases: readonly HiddenHoldoutCaseManifestEntry[];
}

export function buildHiddenHoldoutManifest(): HiddenHoldoutManifest {
  const manifest = hiddenMetadataData as unknown as HiddenHoldoutManifest;
  return Object.freeze({
    manifestVersion: manifest.manifestVersion || "1.0",
    suiteId: manifest.suiteId,
    suiteVersion: manifest.suiteVersion,
    suiteHash: manifest.suiteHash,
    storagePath: manifest.storagePath,
    bucket: manifest.bucket,
    cases: Object.freeze(manifest.cases),
  });
}

// ---------------------------------------------------------------------------
// 5. Human Gold Validation Recording API (For Genuine Human Actions Only)
// ---------------------------------------------------------------------------

export interface RecordHumanValidationInput {
  readonly caseId: string;
  readonly caseVersion: number;
  readonly fixtureHash: string;
  readonly goldCaseContractHash?: string;
  readonly goldCaseContractHashVersion?: number;
  readonly validatorIdentity: string;
  readonly validationDecision: "APPROVED" | "REJECTED";
  readonly validationScope: string;
  readonly validationMetadata?: Record<string, unknown>;
}

export async function recordHumanGoldValidation(
  client: SupabaseClient,
  input: RecordHumanValidationInput
): Promise<{ validationId: string; success: boolean }> {
  if (!input.validatorIdentity || !input.validatorIdentity.trim()) {
    throw new Error("Validator identity is required for human validation.");
  }
  if (!input.fixtureHash || !input.fixtureHash.trim()) {
    throw new Error("Fixture hash is required for human validation binding.");
  }

  const { data, error } = await client
    .from("ai_benchmark_human_validations")
    .insert({
      case_id: input.caseId,
      case_version: input.caseVersion,
      fixture_hash: input.fixtureHash.trim(),
      gold_case_contract_hash: input.goldCaseContractHash?.trim() ?? null,
      gold_case_contract_hash_version: input.goldCaseContractHashVersion ?? null,
      validator_identity: input.validatorIdentity.trim(),
      validation_decision: input.validationDecision,
      validation_scope: input.validationScope,
      validation_metadata: input.validationMetadata ?? {},
    })
    .select("validation_id")
    .single();

  if (error || !data) {
    throw new Error(`Failed to record human validation: ${error?.message}`);
  }

  return { validationId: data.validation_id, success: true };
}

// ---------------------------------------------------------------------------
// 5. Local Population
// ---------------------------------------------------------------------------

export interface PopulationResult {
  readonly candidatesCreated: number;
  readonly registryVersionsCreated: number;
  readonly capabilityProfilesCreated: number;
  readonly priceSnapshotsCreated: number;
  readonly humanValidationsCreated: number;
  readonly holdoutUploaded: boolean;
  readonly liveRoutingRowsCreated: boolean;
  readonly populatedCandidates: readonly {
    readonly candidateId: string;
    readonly registryVersionId: string;
    readonly provider: string;
    readonly providerModelId: string;
    readonly providerRevision: string | null;
    readonly capabilityStatus: string;
    readonly economicStatus: string;
    readonly priceSnapshotId: string;
    readonly officialEvidenceRefs: readonly string[];
  }[];
}

export async function populatePilotRegistryAndHoldout(
  client?: SupabaseClient,
  holdoutSuite?: BenchmarkSuite
): Promise<PopulationResult> {
  const supabase = client ?? createServiceClient();
  const candidateRepo = new CandidateRepository(supabase);
  const priceRepo = new PriceRepository(supabase);

  const populatedCandidates: {
    candidateId: string;
    registryVersionId: string;
    provider: string;
    providerModelId: string;
    providerRevision: string | null;
    capabilityStatus: string;
    economicStatus: string;
    priceSnapshotId: string;
    officialEvidenceRefs: string[];
  }[] = [];

  let candidatesCount = 0;
  let capabilityProfilesCount = 0;
  let registryVersionsCount = 0;
  let priceSnapshotsCount = 0;

  // 1. Populate Candidates, Profiles, Versions, and Prices
  for (const spec of PILOT_CANDIDATE_SPECS) {
    // Check or create candidate
    let candidate = await candidateRepo.findCandidate(
      spec.provider,
      spec.providerModelId,
      spec.providerRevision
    );
    if (!candidate) {
      candidate = await candidateRepo.createCandidate({
        provider: spec.provider,
        providerModelId: spec.providerModelId,
        providerRevision: spec.providerRevision,
      });
      candidatesCount++;
    }

    // Create capability profile
    const profile = await candidateRepo.createCapabilityProfile({
      textGeneration: spec.capabilities.textGeneration,
      structuredOutput: spec.capabilities.structuredOutput,
      jsonModeNative: spec.capabilities.jsonModeNative,
      systemInstruction: spec.capabilities.systemInstruction,
      toolCalling: spec.capabilities.toolCalling,
      multimodal: spec.capabilities.multimodal,
      reasoningBudget: spec.capabilities.reasoningBudget,
      contextWindowTokens: spec.capabilities.contextWindowTokens,
      maxOutputTokens: spec.capabilities.maxOutputTokens,
      dataRetentionDays: spec.capabilities.dataRetentionDays,
      provenanceSource: spec.officialSourceUrl,
      observedAt: spec.sourceObservedAt,
    });
    capabilityProfilesCount++;

    // Create registry version
    const registryVersion = await candidateRepo.createRegistryVersion({
      candidateId: candidate.candidateId,
      capabilityProfileId: profile.capabilityProfileId,
      metadataSnapshot: {
        officialModelStatus: spec.officialModelStatus,
        officialSourceUrl: spec.officialSourceUrl,
        capabilityEvidenceReference: spec.capabilityEvidenceReference,
        pricingEvidenceReference: spec.pricingEvidenceReference,
        sourceObservedAt: spec.sourceObservedAt,
      },
      createdBy: null,
    });
    registryVersionsCount++;

    // Create price snapshot
    const priceSnapshot = await priceRepo.createPriceSnapshot({
      candidateId: candidate.candidateId,
      registryVersionId: registryVersion.registryVersionId,
      costBasisId: spec.pricing.costBasisId,
      costBasisSource: spec.pricing.costBasisSource,
      costBasisVersion: spec.pricing.costBasisVersion,
      effectiveFrom: spec.pricing.effectiveFrom,
      inputCostPer1mUsd: spec.pricing.inputCostPer1mUsd,
      cachedInputCostPer1mUsd: spec.pricing.cachedInputCostPer1mUsd,
      outputCostPer1mUsd: spec.pricing.outputCostPer1mUsd,
      reasoningCostPer1mUsd: spec.pricing.reasoningCostPer1mUsd,
    });
    priceSnapshotsCount++;

    populatedCandidates.push({
      candidateId: candidate.candidateId,
      registryVersionId: registryVersion.registryVersionId,
      provider: candidate.provider,
      providerModelId: candidate.providerModelId,
      providerRevision: candidate.providerRevision,
      capabilityStatus: "SOURCE_CERTIFIED_SUPPORTED",
      economicStatus: "PRICE_AVAILABLE_STANDARD",
      priceSnapshotId: priceSnapshot.priceSnapshotId,
      officialEvidenceRefs: [
        spec.officialSourceUrl,
        spec.capabilityEvidenceReference,
        spec.pricingEvidenceReference,
      ],
    });
  }

  // 2. Upload Hidden Holdout Suite to Private Storage if provided
  let holdoutUploaded = false;
  const { data: buckets } = await supabase.storage.listBuckets();
  const bucketExists = buckets?.some((b) => b.name === "private-benchmark-fixtures");
  if (!bucketExists) {
    await supabase.storage.createBucket("private-benchmark-fixtures", {
      public: false,
    });
  }

  if (holdoutSuite) {
    const holdoutPayload = JSON.stringify(holdoutSuite, null, 2);
    const holdoutBlob = new Blob([holdoutPayload], { type: "application/json" });

    const { error: uploadError } = await supabase.storage
      .from("private-benchmark-fixtures")
      .upload("holdout/pilot-hidden-holdout-suite.json", holdoutBlob, {
        contentType: "application/json",
        upsert: true,
      });

    if (uploadError) {
      throw new Error(`Failed to upload hidden holdout to private storage: ${uploadError.message}`);
    }
    holdoutUploaded = true;
  } else {
    const { data: files } = await supabase.storage
      .from("private-benchmark-fixtures")
      .list("holdout");
    holdoutUploaded = files?.some((f) => f.name === "pilot-hidden-holdout-suite.json") ?? false;
  }

  return {
    candidatesCreated: candidatesCount,
    registryVersionsCreated: registryVersionsCount,
    capabilityProfilesCreated: capabilityProfilesCount,
    priceSnapshotsCreated: priceSnapshotsCount,
    humanValidationsCreated: 0,
    holdoutUploaded,
    liveRoutingRowsCreated: false,
    populatedCandidates: Object.freeze(populatedCandidates),
  };
}
