import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { CandidateRepository } from "@/lib/ai-orchestrator-economics/registry/candidate-repository";
import {
  BenchmarkPersistenceRepository,
  type CreateBenchmarkRunAuthorizationInput,
  type AppendBenchmarkCaseResultInput,
} from "@/lib/ai-orchestrator-economics/benchmark/persistence";
import { DEFAULT_OPTIMIZER_POLICY_V1 } from "@/lib/ai-orchestrator-economics/optimizer/policy";

import { randomUUID } from "node:crypto";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const serviceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

describe("AIORCH-ECO: Real-DB Persistence Proof (B02, B06)", () => {
  const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const repo = new BenchmarkPersistenceRepository(supabase);
  const candidateRepo = new CandidateRepository(supabase);

  const testEvalGroupId = randomUUID();
  const testRunId = randomUUID();
  const testCaseExecId = randomUUID();
  const testCaseResId = randomUUID();
  const testRoutingKey = "reinforcement.generate:ahorro:generator";

  let testAdminId: string;
  let testCandidateId: string;
  let testRegistryVersionId: string;
  let testCapabilityProfileId: string;
  let testCapabilityProfileHash: string;

  beforeAll(async () => {
    await supabase.from("ai_model_benchmark_evaluation_groups").delete().eq("evaluation_group_id", "b0200000-0000-4000-8000-000000000001");

    // 1. Ensure active admin user
    const adminEmail = `b02_test_admin_${Date.now()}@profea.cl`;
    const { data: adminData, error: adminErr } = await supabase
      .from("admin_users")
      .insert({
        email: adminEmail,
        role: "admin",
        is_active: true,
      })
      .select()
      .single();

    if (adminErr || !adminData) {
      const { data: existingAdmin } = await supabase
        .from("admin_users")
        .select("id")
        .eq("is_active", true)
        .limit(1)
        .single();
      testAdminId = existingAdmin?.id ?? "00000000-0000-0000-0000-000000000001";
    } else {
      testAdminId = adminData.id;
    }

    const profile = await candidateRepo.createCapabilityProfile({
      textGeneration: "SUPPORTED",
      structuredOutput: "SUPPORTED",
      jsonModeNative: "SUPPORTED",
      systemInstruction: "SUPPORTED",
      toolCalling: "SUPPORTED",
      multimodal: "SUPPORTED",
      reasoningBudget: "SUPPORTED",
      provenanceSource: "TEST_SETUP_B02_B06",
    });
    testCapabilityProfileId = profile.capabilityProfileId;
    testCapabilityProfileHash = profile.capabilityHash;

    const candidate = await candidateRepo.createCandidate({
      provider: "google_gemini",
      providerModelId: `gemini-test-b02-${Date.now()}`,
      providerRevision: "001",
    });
    testCandidateId = candidate.candidateId;

    const version = await candidateRepo.createRegistryVersion({
      candidateId: testCandidateId,
      capabilityProfileId: testCapabilityProfileId,
      metadataSnapshot: { test: true },
    });
    testRegistryVersionId = version.registryVersionId;
  });

  afterAll(async () => {
    // Teardown test rows in reverse foreign-key order
    await supabase.from("ai_model_benchmark_case_results").delete().eq("benchmark_case_result_id", testCaseResId);
    await supabase.from("ai_model_benchmark_runs").delete().eq("benchmark_run_id", testRunId);
    await supabase.from("ai_model_benchmark_evaluation_groups").delete().eq("evaluation_group_id", testEvalGroupId);
    if (testCandidateId) {
      await supabase.from("ai_model_registry_versions").delete().eq("candidate_id", testCandidateId);
      await supabase.from("ai_model_candidates").delete().eq("candidate_id", testCandidateId);
    }
  });

  it("proves B02 (evaluation group + child run link) and B06 (exact case routing key) in local DB", async () => {
    const candidateId = testCandidateId;
    const registryVersionId = testRegistryVersionId;

    // 1. Create canonical evaluation group
    const group = await repo.createEvaluationGroup({
      evaluationGroupId: testEvalGroupId,
      suiteId: "pilot-v4-suite",
      suiteVersion: "4.0.0",
      suiteSnapshotHash: "suitehash_b02_test",
      policyVersion: 1,
      policySnapshotHash: "policyhash_b02_test",
      expectedRunCount: 1,
      expectedCaseResultCount: 1,
      authorizationMetadata: { testReason: "B02_B06_REAL_DB_PROOF" },
    });

    expect(group.evaluationGroupId).toBe(testEvalGroupId);
    expect(group.status).toBe("RUNNING");

    // Verify evaluation group row physically exists in DB
    const { data: dbGroup, error: groupErr } = await supabase
      .from("ai_model_benchmark_evaluation_groups")
      .select("*")
      .eq("evaluation_group_id", testEvalGroupId)
      .single();

    expect(groupErr).toBeNull();
    expect(dbGroup.evaluation_group_id).toBe(testEvalGroupId);
    expect(dbGroup.status).toBe("RUNNING");

    // 2. Create child benchmark run linked to evaluation group
    const runInput: CreateBenchmarkRunAuthorizationInput = {
      benchmarkRunId: testRunId,
      evaluationGroupId: testEvalGroupId,
      routingDecisionKey: testRoutingKey,
      candidateIdentity: {
        candidateId,
        registryVersionId,
        provider: "google_gemini",
        providerModelId: "gemini-test-b02",
        providerRevision: null,
        dispatchedAt: new Date().toISOString(),
      },
      capabilityProfileId: testCapabilityProfileId,
      capabilityProfileHash: testCapabilityProfileHash,
      suiteId: "pilot-v4-suite",
      suiteVersion: "4.0.0",
      suiteSnapshotHash: "suitehash_b02_test",
      policy: {
        ...DEFAULT_OPTIMIZER_POLICY_V1,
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

    const run = await repo.createBenchmarkRunAuthorization(runInput);
    expect(run.benchmarkRunId).toBe(testRunId);
    expect(run.evaluationGroupId).toBe(testEvalGroupId);
    expect(run.routingDecisionKey).toBe(testRoutingKey);
    expect(run.candidateId).toBe(candidateId);

    // Verify child run physically persisted evaluation_group_id and singular keys in DB
    const { data: dbRun, error: runErr } = await supabase
      .from("ai_model_benchmark_runs")
      .select("*")
      .eq("benchmark_run_id", testRunId)
      .single();

    expect(runErr).toBeNull();
    expect(dbRun.evaluation_group_id).toBe(testEvalGroupId);
    expect(dbRun.routing_decision_key).toBe(testRoutingKey);
    expect(dbRun.candidate_id).toBe(candidateId);
    expect(dbRun.registry_version_id).toBe(registryVersionId);

    // 3. Append benchmark case result with misleading case_id
    const misleadingCaseId = "monthly-plan-looking-name-but-not-authority";
    const caseInput: AppendBenchmarkCaseResultInput = {
      benchmarkCaseResultId: testCaseResId,
      benchmarkCaseExecutionId: testCaseExecId,
      benchmarkRunId: testRunId,
      caseId: misleadingCaseId,
      caseVersion: 1,
      caseSnapshotHash: "casesnap_hash_test",
      candidateId,
      registryVersionId,
      correlationId: "corr-b06-test",
      hardGatesPassed: true,
      pedagogicalEvaluationStatus: "EVALUATED_PASS",
      reliabilityStatus: "SUCCESS",
      failureCategory: "NONE",
      passed: true,
      latencyMs: 350,
      inputTokens: 100,
      outputTokens: 200,
      estimatedCostUsd: 0.0001,
    };

    const caseRes = await repo.appendBenchmarkCaseResult(caseInput);
    expect(caseRes.benchmarkCaseResultId).toBe(testCaseResId);
    expect(caseRes.routingDecisionKey).toBe(testRoutingKey);
    expect(caseRes.caseId).toBe(misleadingCaseId);

    // Verify case result physically persisted in DB with exact routing_decision_key
    const { data: dbCase, error: caseErr } = await supabase
      .from("ai_model_benchmark_case_results")
      .select("*")
      .eq("benchmark_case_result_id", testCaseResId)
      .single();

    expect(caseErr).toBeNull();
    expect(dbCase.routing_decision_key).toBe(testRoutingKey);
    expect(dbCase.routing_decision_key).toBe(dbRun.routing_decision_key);
    expect(dbCase.case_id).toBe(misleadingCaseId);
    expect(dbCase.candidate_id).toBe(candidateId);

    // 4. Prove mismatched routing_decision_key is rejected fail-closed
    const mismatchedCaseInput: AppendBenchmarkCaseResultInput = {
      benchmarkCaseExecutionId: "b0600000-0000-4000-8000-000000000009",
      benchmarkRunId: testRunId,
      caseId: "case-test-mismatch",
      caseVersion: 1,
      caseSnapshotHash: "casesnap_hash_test",
      candidateId,
      registryVersionId,
      routingDecisionKey: "question_bank.generate:standard:generator", // MISMATCH with run!
      correlationId: "corr-b06-test-mismatch",
      hardGatesPassed: true,
      pedagogicalEvaluationStatus: "EVALUATED_PASS",
      reliabilityStatus: "SUCCESS",
      failureCategory: "NONE",
      passed: true,
    };

    await expect(repo.appendBenchmarkCaseResult(mismatchedCaseInput)).rejects.toThrowError(
      /MISMATCHED_CASE_ROUTING_KEY/
    );
  });
});
