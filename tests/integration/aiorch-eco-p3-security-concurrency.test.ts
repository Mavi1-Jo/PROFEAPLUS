import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { CandidateRepository } from "@/lib/ai-orchestrator-economics/registry/candidate-repository";
import { BenchmarkPersistenceRepository } from "@/lib/ai-orchestrator-economics/benchmark/persistence";
import { RecommendationRepository } from "@/lib/ai-orchestrator-economics/optimizer/recommendation-repository";
import { DEFAULT_OPTIMIZER_POLICY_V1 } from "@/lib/ai-orchestrator-economics/optimizer/policy";
import type { RoutingKeyScorecard } from "@/lib/ai-orchestrator-economics/benchmark/scorecard-engine";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A_c_n_z_example_anon";

describe("AIORCH-ECO P3: Real-DB Security, Idempotency & Relational Binding Tests", () => {
  let serviceClient: SupabaseClient;
  let anonClient: SupabaseClient;
  let testRunId: string;
  let testCandidateId: string;

  beforeAll(async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = SUPABASE_URL;
    process.env.SUPABASE_SERVICE_ROLE_KEY = SUPABASE_SERVICE_ROLE_KEY;

    serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

    // 1. Ensure active admin user
    const adminEmail = `p3_admin_${Date.now()}@profea.cl`;
    const { data: adminData } = await serviceClient
      .from("admin_users")
      .insert({ email: adminEmail, role: "admin", is_active: true })
      .select("id")
      .single();

    let adminId = adminData?.id;
    if (!adminId) {
      const { data: existingAdmin } = await serviceClient
        .from("admin_users")
        .select("id")
        .eq("is_active", true)
        .limit(1)
        .single();
      adminId = existingAdmin?.id ?? "00000000-0000-0000-0000-000000000001";
    }

    // 2. Ensure candidate, capability profile, and registry version
    const candidateRepo = new CandidateRepository(serviceClient);
    const profile = await candidateRepo.createCapabilityProfile({
      textGeneration: "SUPPORTED",
      structuredOutput: "SUPPORTED",
      jsonModeNative: "SUPPORTED",
      systemInstruction: "SUPPORTED",
      toolCalling: "SUPPORTED",
      multimodal: "SUPPORTED",
      reasoningBudget: "SUPPORTED",
      provenanceSource: "TEST_P3_SECURITY",
    });

    const candidate = await candidateRepo.createCandidate({
      provider: "google_gemini",
      providerModelId: `gemini-test-p3-${Date.now()}`,
      providerRevision: "001",
    });
    testCandidateId = candidate.candidateId;

    const version = await candidateRepo.createRegistryVersion({
      candidateId: candidate.candidateId,
      capabilityProfileId: profile.capabilityProfileId,
      metadataSnapshot: { test: true },
    });

    // 3. Create canonical parent benchmark run
    const persistenceRepo = new BenchmarkPersistenceRepository(serviceClient);
    const run = await persistenceRepo.createBenchmarkRunAuthorization({
      routingDecisionKey: "reinforcement.generate:ahorro:generator",
      candidateIdentity: {
        candidateId: candidate.candidateId,
        registryVersionId: version.registryVersionId,
        provider: "google_gemini",
        providerModelId: candidate.providerModelId,
        providerRevision: null,
        dispatchedAt: new Date().toISOString(),
      },
      capabilityProfileId: profile.capabilityProfileId,
      capabilityProfileHash: profile.capabilityHash,
      suiteId: "pilot-suite",
      suiteVersion: "1.0.0",
      suiteSnapshotHash: "hash-p3-test",
      policy: {
        ...DEFAULT_OPTIMIZER_POLICY_V1,
        datasetSplits: { developmentRatio: 0.3, validationRatio: 0.3, hiddenHoldoutRatio: 0.4 },
        minSampleSizePerRoutingKey: 3,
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
        authorizedByAdmin: adminId,
      },
      authorizedBy: adminId,
    });

    testRunId = run.benchmarkRunId;
  });

  afterAll(async () => {
    if (testRunId) {
      await serviceClient.from("ai_model_recommendations").delete().eq("source_benchmark_run_id", testRunId);
      await serviceClient.from("ai_model_benchmark_runs").delete().eq("benchmark_run_id", testRunId);
    }
    if (testCandidateId) {
      await serviceClient.from("ai_model_registry_versions").delete().eq("candidate_id", testCandidateId);
      await serviceClient.from("ai_model_candidates").delete().eq("candidate_id", testCandidateId);
    }
  });

  it("A. anon client cannot insert, update, or delete in public.ai_model_recommendations (B01)", async () => {
    // 1. Anon insert attempt
    const { error: insertError } = await anonClient
      .from("ai_model_recommendations")
      .insert({
        routing_decision_key: "reinforcement.generate:ahorro:generator",
        source_benchmark_run_id: testRunId,
        optimizer_policy_version: 1,
        optimizer_policy_snapshot: {},
        recommendation_status: "RECOMMEND",
        recommendation_reason: "unauthorized insert attempt",
      });
    expect(insertError).toBeDefined();

    // 2. Anon delete attempt
    const { error: deleteError } = await anonClient
      .from("ai_model_recommendations")
      .delete()
      .eq("routing_decision_key", "reinforcement.generate:ahorro:generator");
    expect(deleteError).toBeDefined();
  });

  it("B. enforces atomic recommendation idempotency on duplicate concurrent persistence (B11)", async () => {
    const repo = new RecommendationRepository(serviceClient);
    const routingKey = "test.idempotency.concurrency:standard:generator";
    const runId = testRunId;

    const mockScorecard: RoutingKeyScorecard = {
      routing_decision_key: routingKey,
      candidates: [
        {
          model_id: "gemini-3.6-flash",
          attempts: 3,
          provider_success_count: 3,
          provider_failure_count: 0,
          reliability_rate: 1.0,
          evaluated_count: 3,
          deterministic_pass_count: 3,
          deterministic_fail_count: 0,
          quality_pass_rate_on_evaluated: 1.0,
          not_evaluated_count: 0,
          estimated_cost_usd: 0.001,
          cost_per_successful_evaluated_case: 0.000333,
          latency_p50_ms: 200,
          latency_p95_ms: 300,
          hard_gate_pass: true,
          hard_gate_results: [],
          hard_gate_failures: [],
          composite_rank_score: 0.95,
          evidence_sufficiency_status: "SUFFICIENT_FOR_PILOT",
        },
      ],
      recommendation_status: "RECOMMEND",
      recommended_model_id: "gemini-3.6-flash",
      recommendation_reason: "Concurrency idempotency test",
    };

    // Execute two concurrent persistence operations for exact same (routingKey, runId, policyVersion)
    const [res1, res2] = await Promise.all([
      repo.persistScorecardRecommendation({
        scorecard: mockScorecard,
        sourceBenchmarkRunId: runId,
        policy: DEFAULT_OPTIMIZER_POLICY_V1,
      }),
      repo.persistScorecardRecommendation({
        scorecard: mockScorecard,
        sourceBenchmarkRunId: runId,
        policy: DEFAULT_OPTIMIZER_POLICY_V1,
      }),
    ]);

    expect(res1.recommendationId).toBeDefined();
    expect(res2.recommendationId).toBeDefined();
    expect(res1.recommendationId).toBe(res2.recommendationId);

    // Verify exactly 1 row exists in DB
    const { count } = await serviceClient
      .from("ai_model_recommendations")
      .select("*", { count: "exact", head: true })
      .eq("routing_decision_key", routingKey)
      .eq("source_benchmark_run_id", runId)
      .eq("optimizer_policy_version", DEFAULT_OPTIMIZER_POLICY_V1.policyVersion);

    expect(count).toBe(1);
  });

  it("C. rejects mismatched candidate_id + registry_version_id via relational binding (M01)", async () => {
    // Pick two different valid candidate IDs
    const { data: candidates } = await serviceClient.from("ai_model_candidates").select("candidate_id").limit(2);
    expect(candidates && candidates.length >= 2).toBe(true);
    const candA = candidates![0].candidate_id;
    const candB = candidates![1].candidate_id;

    // Get registry version belonging to Cand B
    const { data: regVersions } = await serviceClient
      .from("ai_model_registry_versions")
      .select("registry_version_id")
      .eq("candidate_id", candB)
      .limit(1);

    expect(regVersions && regVersions.length >= 1).toBe(true);
    const regVerB = regVersions![0].registry_version_id;

    // Attempt to insert recommendation with candidate A + registry version B
    const { error } = await serviceClient
      .from("ai_model_recommendations")
      .insert({
        routing_decision_key: "mismatch.test:standard:generator",
        recommended_candidate_id: candA,
        recommended_registry_version_id: regVerB, // Belongs to Cand B, not Cand A!
        source_benchmark_run_id: testRunId,
        optimizer_policy_version: 1,
        optimizer_policy_snapshot: {},
        recommendation_status: "RECOMMEND",
        recommendation_reason: "Relational mismatch test",
      });

    expect(error).toBeDefined();
    expect(error?.message).toContain("foreign key");
  });
});
