import { describe, it, expect } from "vitest";
import { validateFallbackEligibility } from "@/lib/ai-orchestrator-economics/registry/fallback-guard";
import type {
  AiModelRoutingAssignment,
  AiModelRoutingFallback,
  AiModelCandidate,
  AiModelRegistryVersion,
  AiModelCapabilityProfile,
} from "@/lib/ai-orchestrator-economics/registry/types";

describe("AIORCH-ECO-P1 Unit: Fallback Fail-Closed Guard", () => {
  const dummyAssignment: AiModelRoutingAssignment = {
    assignmentId: "asgn_100",
    routingDecisionKey: "monthly_planning.generate_weeks:standard:generator",
    assignmentVersion: 1,
    assignmentKind: "CONFIGURATION",
    primaryCandidateId: "cand_primary",
    primaryRegistryVersionId: "ver_primary",
    effectiveFrom: "2026-09-01T00:00:00Z",
    authorizedBy: "admin_1",
    authorizedAt: "2026-09-01T00:00:00Z",
    supersedesAssignmentId: null,
    reason: "Initial baseline",
    assignmentHash: "hash_asgn",
    createdAt: "2026-09-01T00:00:00Z",
  };

  const dummyFallbackEntry: AiModelRoutingFallback = {
    fallbackId: "fb_100",
    assignmentId: "asgn_100",
    priorityOrder: 1,
    candidateId: "cand_fallback",
    registryVersionId: "ver_fallback",
    approvedBy: "admin_1",
    approvedAt: "2026-09-01T00:00:00Z",
    supportingScorecardId: "sc_1",
    approvalPolicyVersion: "1.0",
    configuredExpiry: "2026-12-31T23:59:59Z",
    createdAt: "2026-09-01T00:00:00Z",
  };

  const dummyCandidate: AiModelCandidate = {
    candidateId: "cand_fallback",
    provider: "google_gemini",
    providerModelId: "gemini-2.5-flash",
    providerRevision: null,
    createdAt: "2026-09-01T00:00:00Z",
  };

  const dummyRegistryVersion: AiModelRegistryVersion = {
    registryVersionId: "ver_fallback",
    candidateId: "cand_fallback",
    versionNumber: 1,
    capabilityProfileId: "cap_fallback",
    capabilityProfileHash: "cap_hash",
    metadataSnapshot: {},
    createdAt: "2026-09-01T00:00:00Z",
  };

  const dummyCapabilityProfile: AiModelCapabilityProfile = {
    capabilityProfileId: "cap_fallback",
    textGeneration: "SUPPORTED",
    structuredOutput: "SUPPORTED",
    jsonModeNative: "SUPPORTED",
    systemInstruction: "SUPPORTED",
    toolCalling: "UNKNOWN",
    multimodal: "UNKNOWN",
    reasoningBudget: "UNKNOWN",
    contextWindowTokens: 1000000,
    maxOutputTokens: 8192,
    complianceFlags: {},
    dataRetentionDays: 0,
    provenanceSource: "CONFIGURED",
    observedAt: "2026-09-01T00:00:00Z",
    capabilityHash: "cap_hash",
    createdAt: "2026-09-01T00:00:00Z",
  };

  it("passes eligibility when all gates, candidate identities, and approvals match", () => {
    const result = validateFallbackEligibility({
      routingDecisionKey: "monthly_planning.generate_weeks:standard:generator",
      activeAssignment: dummyAssignment,
      fallbackEntry: dummyFallbackEntry,
      fallbackCandidate: dummyCandidate,
      fallbackRegistryVersion: dummyRegistryVersion,
      fallbackCapabilityProfile: dummyCapabilityProfile,
      requiredCapabilities: [{ capability: "structuredOutput" }],
      evaluationTime: "2026-09-05T12:00:00Z",
    });

    expect(result.eligible).toBe(true);
    expect(result.rejectionReason).toBeUndefined();
  });

  it("fails closed when routing decision key does not match active assignment", () => {
    const result = validateFallbackEligibility({
      routingDecisionKey: "messages.generate:standard:generator",
      activeAssignment: dummyAssignment,
      fallbackEntry: dummyFallbackEntry,
      fallbackCandidate: dummyCandidate,
      fallbackRegistryVersion: dummyRegistryVersion,
      fallbackCapabilityProfile: dummyCapabilityProfile,
    });

    expect(result.eligible).toBe(false);
    expect(result.rejectionReason).toContain("Routing key mismatch");
  });

  it("fails closed when active assignment is a REVOCATION snapshot", () => {
    const revocationAssignment: AiModelRoutingAssignment = {
      ...dummyAssignment,
      assignmentKind: "REVOCATION",
      primaryCandidateId: null,
      primaryRegistryVersionId: null,
    };

    const result = validateFallbackEligibility({
      routingDecisionKey: "monthly_planning.generate_weeks:standard:generator",
      activeAssignment: revocationAssignment,
      fallbackEntry: dummyFallbackEntry,
      fallbackCandidate: dummyCandidate,
      fallbackRegistryVersion: dummyRegistryVersion,
      fallbackCapabilityProfile: dummyCapabilityProfile,
    });

    expect(result.eligible).toBe(false);
    expect(result.rejectionReason).toContain("REVOCATION snapshot");
  });

  it("fails closed on candidate or registry version ID mismatch", () => {
    const mismatchedCandidate = { ...dummyCandidate, candidateId: "other_candidate" };

    const result = validateFallbackEligibility({
      routingDecisionKey: "monthly_planning.generate_weeks:standard:generator",
      activeAssignment: dummyAssignment,
      fallbackEntry: dummyFallbackEntry,
      fallbackCandidate: mismatchedCandidate,
      fallbackRegistryVersion: dummyRegistryVersion,
      fallbackCapabilityProfile: dummyCapabilityProfile,
    });

    expect(result.eligible).toBe(false);
    expect(result.rejectionReason).toContain("Candidate ID mismatch");
  });

  it("fails closed when fallback preapproval has expired", () => {
    const result = validateFallbackEligibility({
      routingDecisionKey: "monthly_planning.generate_weeks:standard:generator",
      activeAssignment: dummyAssignment,
      fallbackEntry: dummyFallbackEntry,
      fallbackCandidate: dummyCandidate,
      fallbackRegistryVersion: dummyRegistryVersion,
      fallbackCapabilityProfile: dummyCapabilityProfile,
      evaluationTime: "2027-01-01T00:00:00Z", // After 2026-12-31 expiry
    });

    expect(result.eligible).toBe(false);
    expect(result.rejectionReason).toContain("expired");
  });

  it("fails closed when a required capability is UNKNOWN", () => {
    const result = validateFallbackEligibility({
      routingDecisionKey: "monthly_planning.generate_weeks:standard:generator",
      activeAssignment: dummyAssignment,
      fallbackEntry: dummyFallbackEntry,
      fallbackCandidate: dummyCandidate,
      fallbackRegistryVersion: dummyRegistryVersion,
      fallbackCapabilityProfile: dummyCapabilityProfile,
      requiredCapabilities: [{ capability: "toolCalling" }], // toolCalling is UNKNOWN
      evaluationTime: "2026-09-05T12:00:00Z", // PROFEA-964: antes del vencimiento del ejemplo
    });

    expect(result.eligible).toBe(false);
    expect(result.rejectionReason).toContain("Required capability gate 'toolCalling' is 'UNKNOWN'");
  });

  it("fails closed when a required capability is UNSUPPORTED", () => {
    const unsupportedProfile: AiModelCapabilityProfile = {
      ...dummyCapabilityProfile,
      structuredOutput: "UNSUPPORTED",
    };

    const result = validateFallbackEligibility({
      routingDecisionKey: "monthly_planning.generate_weeks:standard:generator",
      activeAssignment: dummyAssignment,
      fallbackEntry: dummyFallbackEntry,
      fallbackCandidate: dummyCandidate,
      fallbackRegistryVersion: dummyRegistryVersion,
      fallbackCapabilityProfile: unsupportedProfile,
      requiredCapabilities: [{ capability: "structuredOutput" }],
      evaluationTime: "2026-09-05T12:00:00Z", // PROFEA-964: antes del vencimiento del ejemplo
    });

    expect(result.eligible).toBe(false);
    expect(result.rejectionReason).toContain("is 'UNSUPPORTED'");
  });

  it("fails closed when common-cause safety check fails", () => {
    const result = validateFallbackEligibility({
      routingDecisionKey: "monthly_planning.generate_weeks:standard:generator",
      activeAssignment: dummyAssignment,
      fallbackEntry: dummyFallbackEntry,
      fallbackCandidate: dummyCandidate,
      fallbackRegistryVersion: dummyRegistryVersion,
      fallbackCapabilityProfile: dummyCapabilityProfile,
      commonCauseEvidencePresent: false,
      evaluationTime: "2026-09-05T12:00:00Z", // PROFEA-964: antes del vencimiento del ejemplo
    });

    expect(result.eligible).toBe(false);
    expect(result.rejectionReason).toContain("Common-cause failure safety evidence is absent");
  });
});
