/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P1)
 * Model Registry & Routing Authority Type Contracts
 *
 * Server-authoritative, provider-neutral, append-only identity & routing contracts.
 */

import type { AiProviderKey } from "@/lib/ai-orchestration/types";
import type { BenchmarkRoutingKey } from "../benchmark/types";

export type { BenchmarkRoutingKey };

// ---------------------------------------------------------------------------
// Capability Evidence Tri-State
// ---------------------------------------------------------------------------
export type CapabilityStatus = "SUPPORTED" | "UNSUPPORTED" | "UNKNOWN";

export interface AiModelCapabilityProfile {
  readonly capabilityProfileId: string;
  readonly textGeneration: CapabilityStatus;
  readonly structuredOutput: CapabilityStatus;
  readonly jsonModeNative: CapabilityStatus;
  readonly systemInstruction: CapabilityStatus;
  readonly toolCalling: CapabilityStatus;
  readonly multimodal: CapabilityStatus;
  readonly reasoningBudget: CapabilityStatus;
  readonly contextWindowTokens: number | null;
  readonly maxOutputTokens: number | null;
  readonly complianceFlags: Readonly<Record<string, unknown>>;
  readonly dataRetentionDays: number | null;
  readonly provenanceSource: string;
  readonly observedAt: string;
  readonly capabilityHash: string;
  readonly createdAt: string;
}

export interface CreateCapabilityProfileInput {
  readonly textGeneration?: CapabilityStatus;
  readonly structuredOutput?: CapabilityStatus;
  readonly jsonModeNative?: CapabilityStatus;
  readonly systemInstruction?: CapabilityStatus;
  readonly toolCalling?: CapabilityStatus;
  readonly multimodal?: CapabilityStatus;
  readonly reasoningBudget?: CapabilityStatus;
  readonly contextWindowTokens?: number | null;
  readonly maxOutputTokens?: number | null;
  readonly complianceFlags?: Readonly<Record<string, unknown>>;
  readonly dataRetentionDays?: number | null;
  readonly provenanceSource?: string;
  readonly observedAt?: string;
}

// ---------------------------------------------------------------------------
// Model Candidate Identity
// ---------------------------------------------------------------------------
export interface AiModelCandidate {
  readonly candidateId: string;
  readonly provider: AiProviderKey;
  readonly providerModelId: string;
  readonly providerRevision: string | null;
  readonly createdAt: string;
}

export interface CreateCandidateInput {
  readonly provider: AiProviderKey;
  readonly providerModelId: string;
  readonly providerRevision?: string | null;
}

// ---------------------------------------------------------------------------
// Universal Registry Version
// ---------------------------------------------------------------------------
export interface AiModelRegistryVersion {
  readonly registryVersionId: string;
  readonly candidateId: string;
  readonly versionNumber: number;
  readonly capabilityProfileId: string;
  readonly capabilityProfileHash: string;
  readonly metadataSnapshot: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
  readonly createdBy?: string | null;
}

export interface CreateRegistryVersionInput {
  readonly candidateId: string;
  readonly capabilityProfileId: string;
  readonly metadataSnapshot?: Readonly<Record<string, unknown>>;
  readonly createdBy?: string | null;
}

// ---------------------------------------------------------------------------
// Price Snapshot
// ---------------------------------------------------------------------------
export interface AiModelPriceSnapshot {
  readonly priceSnapshotId: string;
  readonly candidateId: string;
  readonly registryVersionId: string;
  readonly inputCostPer1mUsd: number | null;
  readonly cachedInputCostPer1mUsd: number | null;
  readonly outputCostPer1mUsd: number | null;
  readonly reasoningCostPer1mUsd: number | null;
  readonly providerMeterRatesJson: Readonly<Record<string, unknown>>;
  readonly costBasisId: string;
  readonly costBasisSource: string;
  readonly costBasisVersion: string;
  readonly effectiveFrom: string;
  readonly effectiveUntil: string | null;
  readonly createdAt: string;
}

export interface CreatePriceSnapshotInput {
  readonly candidateId: string;
  readonly registryVersionId: string;
  readonly inputCostPer1mUsd?: number | null;
  readonly cachedInputCostPer1mUsd?: number | null;
  readonly outputCostPer1mUsd?: number | null;
  readonly reasoningCostPer1mUsd?: number | null;
  readonly providerMeterRatesJson?: Readonly<Record<string, unknown>>;
  readonly costBasisId: string;
  readonly costBasisSource: string;
  readonly costBasisVersion: string;
  readonly effectiveFrom?: string;
  readonly effectiveUntil?: string | null;
}

// ---------------------------------------------------------------------------
// Routing Assignments & Fallback Chains
// ---------------------------------------------------------------------------
export type AssignmentKind = "CONFIGURATION" | "REVOCATION";

export interface AiModelRoutingAssignment {
  readonly assignmentId: string;
  readonly routingDecisionKey: BenchmarkRoutingKey;
  readonly assignmentVersion: number;
  readonly assignmentKind: AssignmentKind;
  readonly primaryCandidateId: string | null;
  readonly primaryRegistryVersionId: string | null;
  readonly effectiveFrom: string;
  readonly authorizedBy: string;
  readonly authorizedAt: string;
  readonly supersedesAssignmentId: string | null;
  readonly reason: string | null;
  readonly assignmentHash: string;
  readonly createdAt: string;
}

export interface AiModelRoutingFallback {
  readonly fallbackId: string;
  readonly assignmentId: string;
  readonly priorityOrder: number;
  readonly candidateId: string;
  readonly registryVersionId: string;
  readonly approvedBy: string;
  readonly approvedAt: string;
  readonly supportingScorecardId?: string | null;
  readonly approvalPolicyVersion?: string | null;
  readonly configuredExpiry?: string | null;
  readonly createdAt: string;
}

export interface CreateRoutingFallbackInput {
  readonly priorityOrder: number;
  readonly candidateId: string;
  readonly registryVersionId: string;
  readonly approvedBy?: string;
  readonly approvedAt?: string;
  readonly supportingScorecardId?: string | null;
  readonly approvalPolicyVersion?: string | null;
  readonly configuredExpiry?: string | null;
}

export interface CreateRoutingAssignmentInput {
  readonly routingDecisionKey: BenchmarkRoutingKey;
  readonly assignmentKind: AssignmentKind;
  readonly primaryCandidateId?: string | null;
  readonly primaryRegistryVersionId?: string | null;
  readonly effectiveFrom?: string;
  readonly authorizedBy: string;
  readonly authorizedAt?: string;
  readonly supersedesAssignmentId?: string | null;
  readonly reason?: string | null;
  readonly fallbacks?: readonly CreateRoutingFallbackInput[];
}

// ---------------------------------------------------------------------------
// Audit Events
// ---------------------------------------------------------------------------
export type RoutingEventType =
  | "ASSIGNMENT_CREATED"
  | "ASSIGNMENT_REVOKED"
  | "FALLBACK_CHAIN_REPLACED";

export interface AiRoutingAuditEvent {
  readonly eventId: string;
  readonly routingDecisionKey: string;
  readonly assignmentId: string | null;
  readonly actorId: string;
  readonly eventType: RoutingEventType;
  readonly reason: string | null;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly eventHash: string;
  readonly createdAt: string;
}

// ---------------------------------------------------------------------------
// Fallback Guard Validation
// ---------------------------------------------------------------------------
export interface RequiredCapabilityGate {
  readonly capability: keyof Pick<
    AiModelCapabilityProfile,
    | "textGeneration"
    | "structuredOutput"
    | "jsonModeNative"
    | "systemInstruction"
    | "toolCalling"
    | "multimodal"
    | "reasoningBudget"
  >;
  readonly minContextTokens?: number;
  readonly minOutputTokens?: number;
}

export interface FallbackEligibilityInput {
  readonly routingDecisionKey: BenchmarkRoutingKey;
  readonly activeAssignment: AiModelRoutingAssignment;
  readonly fallbackEntry: AiModelRoutingFallback;
  readonly fallbackCandidate: AiModelCandidate;
  readonly fallbackRegistryVersion: AiModelRegistryVersion;
  readonly fallbackCapabilityProfile: AiModelCapabilityProfile;
  readonly requiredCapabilities?: readonly RequiredCapabilityGate[];
  readonly commonCauseEvidencePresent?: boolean;
  readonly evaluationTime?: string;
}

export interface FallbackEligibilityResult {
  readonly eligible: boolean;
  readonly rejectionReason?: string;
}
