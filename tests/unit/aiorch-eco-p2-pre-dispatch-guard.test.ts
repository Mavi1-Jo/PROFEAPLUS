/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P2)
 * Pre-Dispatch Guard Unit Tests
 *
 * Provider-Free / Mock-Only.
 */

import { describe, it, expect, vi } from "vitest";
import { PreDispatchGuard } from "@/lib/ai-orchestrator-economics/benchmark/pre-dispatch-guard";
import { CandidateRepository } from "@/lib/ai-orchestrator-economics/registry/candidate-repository";
import { PriceRepository } from "@/lib/ai-orchestrator-economics/registry/price-repository";
import type {
  AiModelCandidate,
  AiModelCapabilityProfile,
  AiModelRegistryVersion,
  AiModelPriceSnapshot,
} from "@/lib/ai-orchestrator-economics/registry/types";

describe("AIORCH-ECO-P2: Pre-Dispatch Guard Unit Tests", () => {
  const mockCandidate: AiModelCandidate = {
    candidateId: "11111111-1111-4111-8111-111111111111",
    provider: "google_gemini",
    providerModelId: "gemini-2.5-pro",
    providerRevision: "001",
    createdAt: new Date().toISOString(),
  };

  const mockProfile: AiModelCapabilityProfile = {
    capabilityProfileId: "33333333-3333-4333-8333-333333333333",
    textGeneration: "SUPPORTED",
    structuredOutput: "SUPPORTED",
    jsonModeNative: "SUPPORTED",
    systemInstruction: "SUPPORTED",
    toolCalling: "SUPPORTED",
    multimodal: "UNKNOWN",
    reasoningBudget: "UNSUPPORTED",
    contextWindowTokens: 1000000,
    maxOutputTokens: 8192,
    complianceFlags: {},
    dataRetentionDays: null,
    provenanceSource: "TEST",
    observedAt: new Date().toISOString(),
    capabilityHash: "hash-333",
    createdAt: new Date().toISOString(),
  };

  const mockVersion: AiModelRegistryVersion = {
    registryVersionId: "22222222-2222-4222-8222-222222222222",
    candidateId: mockCandidate.candidateId,
    versionNumber: 1,
    capabilityProfileId: mockProfile.capabilityProfileId,
    capabilityProfileHash: mockProfile.capabilityHash,
    metadataSnapshot: {},
    createdAt: new Date().toISOString(),
    createdBy: null,
  };

  const mockPriceSnapshot: AiModelPriceSnapshot = {
    priceSnapshotId: "44444444-4444-4444-8444-444444444444",
    candidateId: mockCandidate.candidateId,
    registryVersionId: mockVersion.registryVersionId,
    inputCostPer1mUsd: 1.25,
    cachedInputCostPer1mUsd: 0.30,
    outputCostPer1mUsd: 5.00,
    reasoningCostPer1mUsd: null,
    providerMeterRatesJson: {},
    costBasisId: "cb-01",
    costBasisSource: "OFFICIAL_DOCS",
    costBasisVersion: "2026-09",
    effectiveFrom: new Date().toISOString(),
    effectiveUntil: null,
    createdAt: new Date().toISOString(),
  };

  function createMockRepos(overrides?: {
    candidate?: AiModelCandidate | null;
    version?: AiModelRegistryVersion | null;
    profile?: AiModelCapabilityProfile | null;
    price?: AiModelPriceSnapshot | null;
  }) {
    const candidateRepo = {
      getCandidateById: vi.fn().mockResolvedValue(
        overrides && "candidate" in overrides ? overrides.candidate : mockCandidate
      ),
      getRegistryVersionById: vi.fn().mockResolvedValue(
        overrides && "version" in overrides ? overrides.version : mockVersion
      ),
      getCapabilityProfileById: vi.fn().mockResolvedValue(
        overrides && "profile" in overrides ? overrides.profile : mockProfile
      ),
    } as unknown as CandidateRepository;

    const priceRepo = {
      getEffectivePriceSnapshot: vi.fn().mockResolvedValue(
        overrides && "price" in overrides ? overrides.price : mockPriceSnapshot
      ),
    } as unknown as PriceRepository;

    return { candidateRepo, priceRepo };
  }

  it("1. Passes when candidate, version, and required capabilities are fully verified", async () => {
    const { candidateRepo, priceRepo } = createMockRepos();
    const guard = new PreDispatchGuard(candidateRepo, priceRepo);

    const result = await guard.validateCandidatePreDispatch({
      candidateId: mockCandidate.candidateId,
      registryVersionId: mockVersion.registryVersionId,
      routingDecisionKey: "reinforcement.generate:ahorro:generator",
      requiredCapabilities: ["textGeneration", "structuredOutput"],
    });

    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.candidate.candidateId).toBe(mockCandidate.candidateId);
      expect(result.economicEvaluationStatus).toBe("PRICE_AVAILABLE");
      expect(result.qualityBenchmarkable).toBe(true);
    }
  });

  it("2. Rejects unregistered candidate (UNREGISTERED_CANDIDATE)", async () => {
    const { candidateRepo, priceRepo } = createMockRepos({ candidate: null });
    const guard = new PreDispatchGuard(candidateRepo, priceRepo);

    const result = await guard.validateCandidatePreDispatch({
      candidateId: "non-existent-candidate",
      registryVersionId: mockVersion.registryVersionId,
      routingDecisionKey: "reinforcement.generate:ahorro:generator",
    });

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.rejectionCode).toBe("UNREGISTERED_CANDIDATE");
      expect(result.qualityBenchmarkable).toBe(false);
    }
  });

  it("3. Rejects unknown registry version (UNKNOWN_REGISTRY_VERSION)", async () => {
    const { candidateRepo, priceRepo } = createMockRepos({ version: null });
    const guard = new PreDispatchGuard(candidateRepo, priceRepo);

    const result = await guard.validateCandidatePreDispatch({
      candidateId: mockCandidate.candidateId,
      registryVersionId: "non-existent-version",
      routingDecisionKey: "reinforcement.generate:ahorro:generator",
    });

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.rejectionCode).toBe("UNKNOWN_REGISTRY_VERSION");
    }
  });

  it("4. Rejects registry version referencing a different candidate (CANDIDATE_VERSION_MISMATCH)", async () => {
    const mismatchedVersion: AiModelRegistryVersion = {
      ...mockVersion,
      candidateId: "different-candidate-id",
    };
    const { candidateRepo, priceRepo } = createMockRepos({ version: mismatchedVersion });
    const guard = new PreDispatchGuard(candidateRepo, priceRepo);

    const result = await guard.validateCandidatePreDispatch({
      candidateId: mockCandidate.candidateId,
      registryVersionId: mockVersion.registryVersionId,
      routingDecisionKey: "reinforcement.generate:ahorro:generator",
    });

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.rejectionCode).toBe("CANDIDATE_VERSION_MISMATCH");
    }
  });

  it("5. Rejects when required capability is UNKNOWN (fails closed)", async () => {
    const { candidateRepo, priceRepo } = createMockRepos();
    const guard = new PreDispatchGuard(candidateRepo, priceRepo);

    const result = await guard.validateCandidatePreDispatch({
      candidateId: mockCandidate.candidateId,
      registryVersionId: mockVersion.registryVersionId,
      routingDecisionKey: "reinforcement.generate:ahorro:generator",
      requiredCapabilities: ["multimodal"], // multimodal is UNKNOWN
    });

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.rejectionCode).toBe("CAPABILITY_GATE_FAILED");
      expect(result.rejectionReason).toContain("UNKNOWN");
    }
  });

  it("6. Rejects when required capability is UNSUPPORTED (fails closed)", async () => {
    const { candidateRepo, priceRepo } = createMockRepos();
    const guard = new PreDispatchGuard(candidateRepo, priceRepo);

    const result = await guard.validateCandidatePreDispatch({
      candidateId: mockCandidate.candidateId,
      registryVersionId: mockVersion.registryVersionId,
      routingDecisionKey: "reinforcement.generate:ahorro:generator",
      requiredCapabilities: ["reasoningBudget"], // reasoningBudget is UNSUPPORTED
    });

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.rejectionCode).toBe("CAPABILITY_GATE_FAILED");
      expect(result.rejectionReason).toContain("UNSUPPORTED");
    }
  });

  it("7. Preserves quality benchmarkability when price snapshot is missing (PRICE_UNAVAILABLE)", async () => {
    const { candidateRepo, priceRepo } = createMockRepos({ price: null });
    const guard = new PreDispatchGuard(candidateRepo, priceRepo);

    const result = await guard.validateCandidatePreDispatch({
      candidateId: mockCandidate.candidateId,
      registryVersionId: mockVersion.registryVersionId,
      routingDecisionKey: "reinforcement.generate:ahorro:generator",
      requiredCapabilities: ["textGeneration"],
    });

    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.priceSnapshot).toBeNull();
      expect(result.economicEvaluationStatus).toBe("PRICE_UNAVAILABLE");
      expect(result.qualityBenchmarkable).toBe(true);
    }
  });
});
