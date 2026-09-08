/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P2)
 * Pre-Dispatch Candidate & Capability Guard
 *
 * Enforces server-authoritative validation of candidate identity, registry version,
 * and capability hard-gates against P1 registry evidence before benchmark dispatch.
 */

import { CandidateRepository } from "../registry/candidate-repository";
import { PriceRepository } from "../registry/price-repository";
import type {
  AiModelCandidate,
  AiModelCapabilityProfile,
  AiModelRegistryVersion,
  AiModelPriceSnapshot,
} from "../registry/types";
import type { BenchmarkRoutingKey } from "./types";

export interface PreDispatchValidationInput {
  candidateId: string;
  registryVersionId: string;
  routingDecisionKey: BenchmarkRoutingKey;
  requiredCapabilities?: readonly string[];
  evaluationTime?: string;
}

export type EconomicEvaluationStatus =
  | "PRICE_AVAILABLE"
  | "PRICE_UNAVAILABLE";

export interface PreDispatchValidationSuccess {
  readonly valid: true;
  readonly candidate: AiModelCandidate;
  readonly registryVersion: AiModelRegistryVersion;
  readonly capabilityProfile: AiModelCapabilityProfile;
  readonly priceSnapshot: AiModelPriceSnapshot | null;
  readonly economicEvaluationStatus: EconomicEvaluationStatus;
  readonly qualityBenchmarkable: true;
}

export interface PreDispatchValidationFailure {
  readonly valid: false;
  readonly rejectionCode:
    | "UNREGISTERED_CANDIDATE"
    | "UNKNOWN_REGISTRY_VERSION"
    | "CANDIDATE_VERSION_MISMATCH"
    | "MISSING_CAPABILITY_PROFILE"
    | "CAPABILITY_GATE_FAILED";
  readonly rejectionReason: string;
  readonly qualityBenchmarkable: false;
}

export type PreDispatchValidationResult =
  | PreDispatchValidationSuccess
  | PreDispatchValidationFailure;

export class PreDispatchGuard {
  private readonly candidateRepo: CandidateRepository;
  private readonly priceRepo: PriceRepository;

  constructor(candidateRepo?: CandidateRepository, priceRepo?: PriceRepository) {
    this.candidateRepo = candidateRepo ?? new CandidateRepository();
    this.priceRepo = priceRepo ?? new PriceRepository();
  }

  /**
   * Validates a candidate and registry version against P1 ground truth.
   */
  async validateCandidatePreDispatch(
    input: PreDispatchValidationInput
  ): Promise<PreDispatchValidationResult> {
    // 1. Resolve candidate from P1 registry
    const candidate = await this.candidateRepo.getCandidateById(input.candidateId);
    if (!candidate) {
      return {
        valid: false,
        rejectionCode: "UNREGISTERED_CANDIDATE",
        rejectionReason: `Candidate '${input.candidateId}' does not exist in P1 model candidate registry.`,
        qualityBenchmarkable: false,
      };
    }

    // 2. Resolve registry version from P1 registry
    const registryVersion = await this.candidateRepo.getRegistryVersionById(
      input.registryVersionId
    );
    if (!registryVersion) {
      return {
        valid: false,
        rejectionCode: "UNKNOWN_REGISTRY_VERSION",
        rejectionReason: `Registry version '${input.registryVersionId}' does not exist in P1 registry.`,
        qualityBenchmarkable: false,
      };
    }

    // 3. Verify candidate ID binding matches
    if (registryVersion.candidateId !== candidate.candidateId) {
      return {
        valid: false,
        rejectionCode: "CANDIDATE_VERSION_MISMATCH",
        rejectionReason: `Registry version '${input.registryVersionId}' belongs to candidate '${registryVersion.candidateId}', not requested candidate '${candidate.candidateId}'.`,
        qualityBenchmarkable: false,
      };
    }

    // 4. Resolve capability profile
    const capabilityProfile = await this.candidateRepo.getCapabilityProfileById(
      registryVersion.capabilityProfileId
    );
    if (!capabilityProfile) {
      return {
        valid: false,
        rejectionCode: "MISSING_CAPABILITY_PROFILE",
        rejectionReason: `Capability profile '${registryVersion.capabilityProfileId}' bound to registry version was not found.`,
        qualityBenchmarkable: false,
      };
    }

    // 5. Enforce required capability hard-gates (UNKNOWN or UNSUPPORTED fails closed)
    if (input.requiredCapabilities && input.requiredCapabilities.length > 0) {
      for (const capKey of input.requiredCapabilities) {
        const capabilityValue = (capabilityProfile as unknown as Record<string, unknown>)[capKey];
        if (capabilityValue !== "SUPPORTED") {
          return {
            valid: false,
            rejectionCode: "CAPABILITY_GATE_FAILED",
            rejectionReason: `Required capability '${capKey}' is '${capabilityValue ?? "UNKNOWN"}' (must be 'SUPPORTED').`,
            qualityBenchmarkable: false,
          };
        }
      }
    }

    // 6. Resolve price snapshot (if missing, quality benchmark is preserved, but economic evaluation is PRICE_UNAVAILABLE)
    const priceSnapshot = await this.priceRepo.getEffectivePriceSnapshot(
      candidate.candidateId,
      registryVersion.registryVersionId,
      input.evaluationTime
    );

    const economicEvaluationStatus: EconomicEvaluationStatus = priceSnapshot
      ? "PRICE_AVAILABLE"
      : "PRICE_UNAVAILABLE";

    return Object.freeze({
      valid: true,
      candidate,
      registryVersion,
      capabilityProfile,
      priceSnapshot,
      economicEvaluationStatus,
      qualityBenchmarkable: true,
    });
  }
}
