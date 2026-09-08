import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { CandidateRepository } from "@/lib/ai-orchestrator-economics/registry/candidate-repository";
import {
  BenchmarkPersistenceRepository,
  type CreateBenchmarkRunAuthorizationInput,
  type AppendBenchmarkCaseResultInput,
} from "@/lib/ai-orchestrator-economics/benchmark/persistence";
import { PeriodicModelOptimizer } from "@/lib/ai-orchestrator-economics/optimizer/periodic-optimizer";
import { adjudicateEvaluationGroupComparability } from "@/lib/ai-orchestrator-economics/benchmark/comparability-adjudicator";
import { DEFAULT_OPTIMIZER_POLICY_V3 } from "@/lib/ai-orchestrator-economics/optimizer/policy";
import type { PersistedGateEvidenceV1 } from "@/lib/ai-orchestrator-economics/benchmark/types";
import { randomUUID } from "node:crypto";

import { PriceRepository } from "@/lib/ai-orchestrator-economics/registry/price-repository";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const serviceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

describe("AIORCH-ECO: Real-DB Semantic Closure (27, 28, 29)", () => {
  const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const repo = new BenchmarkPersistenceRepository(supabase);
  const candidateRepo = new CandidateRepository(supabase);
  const priceRepo = new PriceRepository(supabase);
  const optimizer = new PeriodicModelOptimizer(supabase);

  const testEvalGroupId = randomUUID();
  const testRunId = randomUUID();
  const testCaseResId = randomUUID();
  const testRoutingKey = "reinforcement.generate:ahorro:generator";

  let testAdminId: string;
  let testCandidateId: string;
  let testRegistryVersionId: string;
  let testCapabilityProfileId: string;
  let testCapabilityProfileHash: string;
  let testPriceSnapshotId: string;

  const validGateEvidence: PersistedGateEvidenceV1 = {
    version: 1,
    safety: { state: "PASS", source: "PRE_DISPATCH_AND_ASSERTION_SAFETY" },
    capability: { state: "PASS", source: "REGISTRY_CAPABILITY_PROFILE" },
    privacy: { state: "PASS", source: "PRE_DISPATCH_SAFE_CONTEXT" },
    structuredOutput: { state: "PASS", source: "ASSERTION_SCHEMA" },
    context: { state: "NOT_APPLICABLE", source: "OPERATION_CONTRACT" },
    modality: { state: "NOT_APPLICABLE", source: "OPERATION_CONTRACT" },
    providerAvailability: { state: "PASS", source: "GATEWAY_PROVIDER_AVAILABILITY" },
    priceEvidence: { state: "PASS", source: "PRICE_REGISTRY_SNAPSHOT" },
  };

  beforeAll(async () => {
    // 1. Admin user
    const adminEmail = `admin_semantic_${Date.now()}@profea.cl`;
    const { data: newAdmin, error: adminErr } = await supabase
      .from("admin_users")
      .insert({
        email: adminEmail,
        role: "admin",
        is_active: true,
      })
      .select()
      .single();

    if (!adminErr && newAdmin) {
      testAdminId = newAdmin.id;
    } else {
      const { data: existingAdmin } = await supabase
        .from("admin_users")
        .select("id")
        .eq("is_active", true)
        .limit(1)
        .single();
      testAdminId = existingAdmin!.id;
    }

    // 2. Candidate & capability profile
    const profile = await candidateRepo.createCapabilityProfile({
      textGeneration: "SUPPORTED",
      structuredOutput: "SUPPORTED",
      jsonModeNative: "SUPPORTED",
      systemInstruction: "SUPPORTED",
      toolCalling: "SUPPORTED",
      multimodal: "SUPPORTED",
      reasoningBudget: "SUPPORTED",
      provenanceSource: "TEST_SETUP_V4_REAL_DB",
    });
    testCapabilityProfileId = profile.capabilityProfileId;
    testCapabilityProfileHash = profile.capabilityHash;

    const candidate = await candidateRepo.createCandidate({
      provider: "google_gemini",
      providerModelId: `gemini-v4-realdb-${Date.now()}`,
      providerRevision: "001",
    });
    testCandidateId = candidate.candidateId;

    const version = await candidateRepo.createRegistryVersion({
      candidateId: testCandidateId,
      capabilityProfileId: testCapabilityProfileId,
      metadataSnapshot: { test: true },
    });
    testRegistryVersionId = version.registryVersionId;

    const price = await priceRepo.createPriceSnapshot({
      candidateId: testCandidateId,
      registryVersionId: testRegistryVersionId,
      inputCostPer1mUsd: 0.15,
      outputCostPer1mUsd: 0.60,
      costBasisId: "cb-test-semantic",
      costBasisSource: "TEST_PRICING",
      costBasisVersion: "2026-09",
    });
    testPriceSnapshotId = price.priceSnapshotId;
  });

  afterAll(async () => {
    await supabase.from("ai_model_recommendations").delete().eq("source_evaluation_group_id", testEvalGroupId);
    await supabase.from("ai_model_benchmark_case_results").delete().eq("benchmark_case_result_id", testCaseResId);
    await supabase.from("ai_model_benchmark_runs").delete().eq("benchmark_run_id", testRunId);
    await supabase.from("ai_model_benchmark_evaluation_groups").delete().eq("evaluation_group_id", testEvalGroupId);
    if (testCandidateId) {
      await supabase.from("ai_model_price_snapshots").delete().eq("candidate_id", testCandidateId);
      await supabase.from("ai_model_registry_versions").delete().eq("candidate_id", testCandidateId);
      await supabase.from("ai_model_candidates").delete().eq("candidate_id", testCandidateId);
    }
  });

  it("27. gate_evidence actually persists and reads back from real Postgres DB", async () => {
    // Create evaluation group
    await repo.createEvaluationGroup({
      evaluationGroupId: testEvalGroupId,
      suiteId: "pilot-v4-suite",
      suiteVersion: "4.0.0",
      suiteSnapshotHash: "hash-suite-realdb",
      policyVersion: 3,
      policySnapshotHash: "hash-policy-realdb",
      expectedRunCount: 1,
      expectedCaseResultCount: 1,
      authorizationMetadata: { admin: testAdminId },
    });

    // Create child run
    const runInput: CreateBenchmarkRunAuthorizationInput = {
      benchmarkRunId: testRunId,
      evaluationGroupId: testEvalGroupId,
      routingDecisionKey: testRoutingKey,
      candidateIdentity: {
        candidateId: testCandidateId,
        registryVersionId: testRegistryVersionId,
        provider: "google_gemini",
        providerModelId: "gemini-test",
        providerRevision: null,
        dispatchedAt: new Date().toISOString(),
      },
      capabilityProfileId: testCapabilityProfileId,
      capabilityProfileHash: testCapabilityProfileHash,
      priceSnapshotId: testPriceSnapshotId,
      suiteId: "pilot-v4-suite",
      suiteVersion: "4.0.0",
      suiteSnapshotHash: "hash-suite-realdb",
      policy: {
        ...DEFAULT_OPTIMIZER_POLICY_V3,
        datasetSplits: { developmentRatio: 0.3, validationRatio: 0.3, hiddenHoldoutRatio: 0.4 },
        minSampleSizePerRoutingKey: 1,
        maxCostPerRunUsd: 0.5,
        maxTokensPerRun: 200000,
        judgeDisagreementThreshold: 0.2,
        pairwiseReplicationCount: 1,
        comparisonModes: {},
        defaultGenerationParameters: { maxOutputTokens: 2048 },
      },
      generationParameters: { maxOutputTokens: 2048 },
      budgetAuthorization: {
        maxCostPerRunUsd: 0.5,
        maxTokensPerRun: 200000,
        authorizedByAdmin: testAdminId,
      },
      authorizedBy: testAdminId,
    };
    await repo.createBenchmarkRunAuthorization(runInput);

    // Append case result with versioned gate_evidence
    const caseInput: AppendBenchmarkCaseResultInput = {
      benchmarkCaseResultId: testCaseResId,
      benchmarkCaseExecutionId: randomUUID(),
      benchmarkRunId: testRunId,
      caseId: "case-realdb-01",
      caseVersion: 1,
      caseSnapshotHash: "casesnap_hash_realdb",
      candidateId: testCandidateId,
      registryVersionId: testRegistryVersionId,
      correlationId: "corr-realdb-01",
      hardGatesPassed: true,
      pedagogicalEvaluationStatus: "EVALUATED_PASS",
      reliabilityStatus: "SUCCESS",
      failureCategory: "NONE",
      passed: true,
      latencyMs: 350,
      inputTokens: 100,
      outputTokens: 200,
      estimatedCostUsd: 0.0001,
      gateEvidence: validGateEvidence,
    };

    const caseRes = await repo.appendBenchmarkCaseResult(caseInput);
    expect(caseRes.gateEvidence).not.toBeNull();
    expect((caseRes.gateEvidence as PersistedGateEvidenceV1).version).toBe(1);

    // Read back directly from PostgreSQL
    const { data: dbCase, error: caseErr } = await supabase
      .from("ai_model_benchmark_case_results")
      .select("gate_evidence")
      .eq("benchmark_case_result_id", testCaseResId)
      .single();

    expect(caseErr).toBeNull();
    expect(dbCase).not.toBeNull();
    expect(dbCase!.gate_evidence).not.toBeNull();
    expect(dbCase!.gate_evidence.version).toBe(1);
    expect(dbCase!.gate_evidence.safety.state).toBe("PASS");
    expect(dbCase!.gate_evidence.capability.state).toBe("PASS");
  });

  it("28 & 29. COMPLETED group is rejected by optimizer, then COMPARABLE transition allows optimizer execution", async () => {
    // 1. Mark group as COMPLETED
    await repo.completeEvaluationGroup(testEvalGroupId, "COMPLETED");

    // 29. COMPLETED group rejected by optimizer at DB boundary
    await expect(
      optimizer.runOptimizationCycle({ evaluationGroupId: testEvalGroupId })
    ).rejects.toThrowError(/is not in COMPARABLE state/);

    // Also verify selector skips COMPLETED group
    const selectedBeforeAdjudication = await optimizer.findLatestEligibleComparableEvaluationGroup();
    expect(selectedBeforeAdjudication).not.toBe(testEvalGroupId);

    // 2. Adjudicate group to COMPARABLE
    const adjResult = await adjudicateEvaluationGroupComparability(testEvalGroupId, { client: supabase });
    expect(adjResult.valid).toBe(true);
    expect(adjResult.status).toBe("COMPARABLE");

    // 28. COMPARABLE status physically persists in DB
    const { data: dbGroup, error: grpErr } = await supabase
      .from("ai_model_benchmark_evaluation_groups")
      .select("status")
      .eq("evaluation_group_id", testEvalGroupId)
      .single();

    expect(grpErr).toBeNull();
    expect(dbGroup).not.toBeNull();
    expect(dbGroup!.status).toBe("COMPARABLE");

    // 3. Optimizer now accepts the group
    const optResult = await optimizer.runOptimizationCycle({ evaluationGroupId: testEvalGroupId });
    expect(optResult.evaluationGroupId).toBe(testEvalGroupId);
    expect(optResult.scorecards.length).toBeGreaterThan(0);
  });

  describe("State Machine & Immutability Trigger Tests (Section 5)", () => {
    const smGroupId = randomUUID();

    beforeAll(async () => {
      await repo.createEvaluationGroup({
        evaluationGroupId: smGroupId,
        suiteId: "sm-test-suite",
        suiteVersion: "1.0.0",
        suiteSnapshotHash: "sm_suite_hash",
        policyVersion: 3,
        policySnapshotHash: "sm_policy_hash",
        expectedRunCount: 1,
        expectedCaseResultCount: 1,
        authorizationMetadata: { test: true },
      });
    });

    afterAll(async () => {
      await supabase.from("ai_model_benchmark_evaluation_groups").delete().eq("evaluation_group_id", smGroupId);
    });

    it("1. RUNNING -> COMPLETED succeeds", async () => {
      const { error } = await supabase
        .from("ai_model_benchmark_evaluation_groups")
        .update({ status: "COMPLETED" })
        .eq("evaluation_group_id", smGroupId);
      expect(error).toBeNull();
    });

    it("4. COMPLETED -> RUNNING fails", async () => {
      const { error } = await supabase
        .from("ai_model_benchmark_evaluation_groups")
        .update({ status: "RUNNING" })
        .eq("evaluation_group_id", smGroupId);
      expect(error).not.toBeNull();
      expect(error!.message).toMatch(/INVALID_STATE_TRANSITION/);
    });

    it("5. COMPLETED -> PENDING fails", async () => {
      const { error } = await supabase
        .from("ai_model_benchmark_evaluation_groups")
        .update({ status: "PENDING" })
        .eq("evaluation_group_id", smGroupId);
      expect(error).not.toBeNull();
      expect(error!.message).toMatch(/INVALID_STATE_TRANSITION/);
    });

    it("9. Changing immutable evidence fields during COMPLETED -> COMPARABLE fails", async () => {
      const { error } = await supabase
        .from("ai_model_benchmark_evaluation_groups")
        .update({ status: "COMPARABLE", suite_snapshot_hash: "tampered_hash" })
        .eq("evaluation_group_id", smGroupId);
      expect(error).not.toBeNull();
      expect(error!.message).toMatch(/IMMUTABLE_ROW_ERROR/);
    });

    it("10. Changing immutable evidence fields during COMPLETED -> INVALIDATED fails", async () => {
      const { error } = await supabase
        .from("ai_model_benchmark_evaluation_groups")
        .update({ status: "INVALIDATED", expected_run_count: 999 })
        .eq("evaluation_group_id", smGroupId);
      expect(error).not.toBeNull();
      expect(error!.message).toMatch(/IMMUTABLE_ROW_ERROR/);
    });

    it("2. COMPLETED -> COMPARABLE succeeds", async () => {
      const { error } = await supabase
        .from("ai_model_benchmark_evaluation_groups")
        .update({ status: "COMPARABLE", completed_at: new Date().toISOString() })
        .eq("evaluation_group_id", smGroupId);
      expect(error).toBeNull();
    });

    it("6. COMPARABLE -> COMPLETED fails", async () => {
      const { error } = await supabase
        .from("ai_model_benchmark_evaluation_groups")
        .update({ status: "COMPLETED" })
        .eq("evaluation_group_id", smGroupId);
      expect(error).not.toBeNull();
      expect(error!.message).toMatch(/IMMUTABLE_ROW_ERROR/);
    });

    it("7. COMPARABLE -> INVALIDATED fails", async () => {
      const { error } = await supabase
        .from("ai_model_benchmark_evaluation_groups")
        .update({ status: "INVALIDATED" })
        .eq("evaluation_group_id", smGroupId);
      expect(error).not.toBeNull();
      expect(error!.message).toMatch(/IMMUTABLE_ROW_ERROR/);
    });

    it("3 & 8. COMPLETED -> INVALIDATED succeeds on a fresh group, and INVALIDATED -> COMPLETED fails", async () => {
      const invGroupId = randomUUID();
      await repo.createEvaluationGroup({
        evaluationGroupId: invGroupId,
        suiteId: "sm-inv-suite",
        suiteVersion: "1.0.0",
        suiteSnapshotHash: "sm_inv_hash",
        policyVersion: 3,
        policySnapshotHash: "sm_inv_policy",
        expectedRunCount: 1,
        expectedCaseResultCount: 1,
      });

      // RUNNING -> COMPLETED
      await supabase.from("ai_model_benchmark_evaluation_groups").update({ status: "COMPLETED" }).eq("evaluation_group_id", invGroupId);

      // 3. COMPLETED -> INVALIDATED succeeds
      const { error: invErr } = await supabase
        .from("ai_model_benchmark_evaluation_groups")
        .update({ status: "INVALIDATED" })
        .eq("evaluation_group_id", invGroupId);
      expect(invErr).toBeNull();

      // 8. INVALIDATED -> COMPLETED fails
      const { error: failErr } = await supabase
        .from("ai_model_benchmark_evaluation_groups")
        .update({ status: "COMPLETED" })
        .eq("evaluation_group_id", invGroupId);
      expect(failErr).not.toBeNull();
      expect(failErr!.message).toMatch(/IMMUTABLE_ROW_ERROR/);

      await supabase.from("ai_model_benchmark_evaluation_groups").delete().eq("evaluation_group_id", invGroupId);
    });
  });
});
