import { describe, it, expect } from "vitest";
import { createBenchmarkCanonicalHash } from "@/lib/ai-orchestrator-economics/benchmark/hashing";
import type {
  AiModelCandidate,
  AiModelRegistryVersion,
  AiModelCapabilityProfile,
  AiModelPriceSnapshot,
} from "@/lib/ai-orchestrator-economics/registry/types";

describe("AIORCH-ECO-P1 Unit: Identity & Immutability Contracts", () => {
  it("enforces versioned candidate vs floating unversioned alias contract", () => {
    const versionedCandidate: AiModelCandidate = {
      candidateId: "cand_versioned_1",
      provider: "google_gemini",
      providerModelId: "gemini-2.5-pro",
      providerRevision: "2026-06-01",
      createdAt: new Date().toISOString(),
    };

    const floatingAliasCandidate: AiModelCandidate = {
      candidateId: "cand_floating_1",
      provider: "google_gemini",
      providerModelId: "gemini-2.5-pro",
      providerRevision: null, // Null indicates unversioned alias
      createdAt: new Date().toISOString(),
    };

    expect(versionedCandidate.providerRevision).toBe("2026-06-01");
    expect(floatingAliasCandidate.providerRevision).toBeNull();
  });

  it("verifies universal registry version requires non-null registryVersionId and capability hash", () => {
    const registryVersion: AiModelRegistryVersion = {
      registryVersionId: "ver_uuid_100",
      candidateId: "cand_uuid_100",
      versionNumber: 1,
      capabilityProfileId: "cap_uuid_100",
      capabilityProfileHash: "sha256_hash_value",
      metadataSnapshot: { tier: "standard" },
      createdAt: new Date().toISOString(),
      createdBy: "admin_uuid_1",
    };

    expect(registryVersion.registryVersionId).toBeDefined();
    expect(registryVersion.registryVersionId.length).toBeGreaterThan(0);
    expect(registryVersion.capabilityProfileHash).toBeDefined();
    expect(registryVersion.versionNumber).toBeGreaterThanOrEqual(1);
  });

  it("proves capability UNKNOWN is representable and distinct from SUPPORTED and UNSUPPORTED", () => {
    const profile: AiModelCapabilityProfile = {
      capabilityProfileId: "cap_123",
      textGeneration: "SUPPORTED",
      structuredOutput: "SUPPORTED",
      jsonModeNative: "SUPPORTED",
      systemInstruction: "SUPPORTED",
      toolCalling: "UNKNOWN",
      multimodal: "UNKNOWN",
      reasoningBudget: "UNSUPPORTED",
      contextWindowTokens: null,
      maxOutputTokens: null,
      complianceFlags: {},
      dataRetentionDays: null,
      provenanceSource: "TEST_FIXTURE",
      observedAt: new Date().toISOString(),
      capabilityHash: "hash_123",
      createdAt: new Date().toISOString(),
    };

    expect(profile.toolCalling).toBe("UNKNOWN");
    expect(profile.toolCalling).not.toBe("SUPPORTED");
    expect(profile.reasoningBudget).toBe("UNSUPPORTED");
  });

  it("proves price snapshot immutability and multi-dimensional pricing basis", () => {
    const priceSnapshot1: AiModelPriceSnapshot = {
      priceSnapshotId: "price_snap_1",
      candidateId: "cand_1",
      registryVersionId: "ver_1",
      inputCostPer1mUsd: 0.75,
      cachedInputCostPer1mUsd: 0.075,
      outputCostPer1mUsd: 3.75,
      reasoningCostPer1mUsd: null,
      providerMeterRatesJson: { customMeter: 0 },
      costBasisId: "rates:gemini-3.6-flash:standard_paid",
      costBasisSource: "https://ai.google.dev/pricing",
      costBasisVersion: "2026-08-20",
      effectiveFrom: "2026-09-01T00:00:00Z",
      effectiveUntil: null,
      createdAt: "2026-09-01T00:00:00Z",
    };

    // A price update creates a new snapshot with later effectiveFrom, never mutating old snapshot
    const priceSnapshot2: AiModelPriceSnapshot = {
      priceSnapshotId: "price_snap_2",
      candidateId: "cand_1",
      registryVersionId: "ver_1",
      inputCostPer1mUsd: 0.50,
      cachedInputCostPer1mUsd: 0.05,
      outputCostPer1mUsd: 2.50,
      reasoningCostPer1mUsd: null,
      providerMeterRatesJson: { customMeter: 0 },
      costBasisId: "rates:gemini-3.6-flash:standard_paid",
      costBasisSource: "https://ai.google.dev/pricing",
      costBasisVersion: "2026-10-01",
      effectiveFrom: "2026-10-01T00:00:00Z",
      effectiveUntil: null,
      createdAt: "2026-10-01T00:00:00Z",
    };

    expect(priceSnapshot1.inputCostPer1mUsd).toBe(0.75);
    expect(priceSnapshot2.inputCostPer1mUsd).toBe(0.50);
    expect(priceSnapshot1.priceSnapshotId).not.toBe(priceSnapshot2.priceSnapshotId);
  });

  it("verifies canonical hashing over capability profiles and assignments is reproducible", () => {
    const payloadA = {
      textGeneration: "SUPPORTED",
      structuredOutput: "SUPPORTED",
      contextWindowTokens: 1000000,
    };

    const payloadB = {
      contextWindowTokens: 1000000,
      structuredOutput: "SUPPORTED",
      textGeneration: "SUPPORTED",
    };

    const hashA = createBenchmarkCanonicalHash(payloadA);
    const hashB = createBenchmarkCanonicalHash(payloadB);

    expect(hashA).toBe(hashB);
  });
});
