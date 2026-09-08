/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P2)
 * Real-DB Benchmark Persistence, Immutability & Traffic Isolation Integration Test
 *
 * LOCAL-DB ONLY.
 */

import { describe, it, expect, beforeAll } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { CandidateRepository } from "@/lib/ai-orchestrator-economics/registry/candidate-repository";
import { PriceRepository } from "@/lib/ai-orchestrator-economics/registry/price-repository";
import { BenchmarkPersistenceRepository } from "@/lib/ai-orchestrator-economics/benchmark/persistence";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const anonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const serviceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

describe("AIORCH-ECO-P2 Real-DB: Benchmark Persistence, Immutability & Traffic Isolation", () => {
  const serviceClient = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const anonClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });

  let candidateRepo: CandidateRepository;
  let priceRepo: PriceRepository;
  let persistenceRepo: BenchmarkPersistenceRepository;

  let testAdminId: string;
  let testCandidateId: string;
  let testRegistryVersionId: string;
  let testCapabilityProfileId: string;
  let testCapabilityProfileHash: string;
  let testPriceSnapshotId: string;

  beforeAll(async () => {
    candidateRepo = new CandidateRepository(serviceClient);
    priceRepo = new PriceRepository(serviceClient);
    persistenceRepo = new BenchmarkPersistenceRepository(serviceClient);

    // 1. Ensure test admin user
    const adminEmail = `p2_test_admin_${Date.now()}@profea.cl`;
    const { data: adminData, error: adminErr } = await serviceClient
      .from("admin_users")
      .insert({
        email: adminEmail,
        role: "admin",
        is_active: true,
      })
      .select()
      .single();

    if (adminErr || !adminData) {
      const { data: existingAdmin } = await serviceClient
        .from("admin_users")
        .select("id")
        .eq("is_active", true)
        .limit(1)
        .single();
      testAdminId = existingAdmin?.id ?? "00000000-0000-0000-0000-000000000001";
    } else {
      testAdminId = adminData.id;
    }

    // 2. Create prerequisite candidate, capability profile, and registry version
    const profile = await candidateRepo.createCapabilityProfile({
      textGeneration: "SUPPORTED",
      structuredOutput: "SUPPORTED",
      jsonModeNative: "SUPPORTED",
      systemInstruction: "SUPPORTED",
      toolCalling: "SUPPORTED",
      multimodal: "SUPPORTED",
      reasoningBudget: "SUPPORTED",
      provenanceSource: "TEST_SETUP",
    });
    testCapabilityProfileId = profile.capabilityProfileId;
    testCapabilityProfileHash = profile.capabilityHash;

    const candidate = await candidateRepo.createCandidate({
      provider: "google_gemini",
      providerModelId: `gemini-test-p2-${Date.now()}`,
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
      costBasisId: "cb-test-p2",
      costBasisSource: "TEST_PRICING",
      costBasisVersion: "2026-09",
    });
    testPriceSnapshotId = price.priceSnapshotId;
  });

  it("1. Proves all 3 benchmark tables exist and reject anonymous reads/writes", async () => {
    const tables = [
      "ai_model_benchmark_runs",
      "ai_model_benchmark_run_events",
      "ai_model_benchmark_case_results",
    ];

    for (const table of tables) {
      const { data, error } = await anonClient.from(table).select();
      expect(data?.length ?? 0).toBe(0);
      if (error) {
        expect(error.code).toBe("42501");
      }

      const { error: insertErr } = await anonClient
        .from(table)
        .insert({ test_dummy: true });
      expect(insertErr).not.toBeNull();
    }
  });

  it("2. Persists immutable benchmark run authorization before execution", async () => {
    const run = await persistenceRepo.createBenchmarkRunAuthorization({
      routingDecisionKey: "reinforcement.generate:ahorro:generator",
      candidateIdentity: {
        candidateId: testCandidateId,
        registryVersionId: testRegistryVersionId,
        provider: "google_gemini",
        providerModelId: "gemini-test-p2",
        providerRevision: "001",
        dispatchedAt: new Date().toISOString(),
      },
      capabilityProfileId: testCapabilityProfileId,
      capabilityProfileHash: testCapabilityProfileHash,
      priceSnapshotId: testPriceSnapshotId,
      suiteId: "suite-math-01",
      suiteVersion: "1.0",
      suiteSnapshotHash: "suite-hash-111",
      policy: {
        policyVersion: 1,
        effectiveFrom: new Date().toISOString(),
        datasetSplits: { developmentRatio: 0.2, validationRatio: 0.3, hiddenHoldoutRatio: 0.5 },
        minSampleSizePerRoutingKey: 10,
        maxCostPerRunUsd: 5.0,
        maxTokensPerRun: 100000,
        judgeDisagreementThreshold: 0.2,
        pairwiseReplicationCount: 3,
        comparisonModes: {},
        defaultGenerationParameters: { maxOutputTokens: 2048 },
      },
      generationParameters: { maxOutputTokens: 2048, temperature: 0.2 },
      budgetAuthorization: {
        maxCostPerRunUsd: 5.0,
        maxTokensPerRun: 100000,
        authorizedByAdmin: testAdminId,
      },
      authorizedBy: testAdminId,
    });

    expect(run.benchmarkRunId).toBeDefined();
    expect(run.routingDecisionKey).toBe("reinforcement.generate:ahorro:generator");
    expect(run.candidateId).toBe(testCandidateId);
    expect(run.authorizedBy).toBe(testAdminId);

    // Fetch by ID
    const fetched = await persistenceRepo.getBenchmarkRunById(run.benchmarkRunId);
    expect(fetched).not.toBeNull();
    expect(fetched?.benchmarkRunId).toBe(run.benchmarkRunId);
  });

  it("3. Appends benchmark run events and per-case results", async () => {
    const run = await persistenceRepo.createBenchmarkRunAuthorization({
      routingDecisionKey: "messages.generate:standard:generator",
      candidateIdentity: {
        candidateId: testCandidateId,
        registryVersionId: testRegistryVersionId,
        provider: "google_gemini",
        providerModelId: "gemini-test-p2",
        providerRevision: "001",
        dispatchedAt: new Date().toISOString(),
      },
      capabilityProfileId: testCapabilityProfileId,
      capabilityProfileHash: testCapabilityProfileHash,
      suiteId: "suite-msg-01",
      suiteVersion: "1.0",
      suiteSnapshotHash: "suite-hash-222",
      policy: {
        policyVersion: 1,
        effectiveFrom: new Date().toISOString(),
        datasetSplits: { developmentRatio: 0.2, validationRatio: 0.3, hiddenHoldoutRatio: 0.5 },
        minSampleSizePerRoutingKey: 10,
        maxCostPerRunUsd: 5.0,
        maxTokensPerRun: 100000,
        judgeDisagreementThreshold: 0.2,
        pairwiseReplicationCount: 3,
        comparisonModes: {},
        defaultGenerationParameters: { maxOutputTokens: 1024 },
      },
      generationParameters: { maxOutputTokens: 1024 },
      budgetAuthorization: {
        maxCostPerRunUsd: 5.0,
        maxTokensPerRun: 100000,
        authorizedByAdmin: testAdminId,
      },
      authorizedBy: testAdminId,
    });

    // 1. Append STARTED event
    const startEvent = await persistenceRepo.appendBenchmarkRunEvent({
      benchmarkRunId: run.benchmarkRunId,
      eventType: "STARTED",
      eventPayload: { casesTotal: 1 },
    });
    expect(startEvent.eventType).toBe("STARTED");

    // 2. Append Case Result
    const caseExecutionId = randomUUID();
    const caseResult = await persistenceRepo.appendBenchmarkCaseResult({
      benchmarkCaseExecutionId: caseExecutionId,
      benchmarkRunId: run.benchmarkRunId,
      caseId: "case-01",
      caseVersion: 1,
      caseSnapshotHash: "case-hash-01",
      candidateId: testCandidateId,
      registryVersionId: testRegistryVersionId,
      correlationId: caseExecutionId,
      attemptIndex: 0,
      outputTextHash: "out-hash-01",
      assertionResults: [
        {
          assertionId: "assert-01",
          category: "VALID_JSON",
          isHardGate: true,
          passed: true,
        },
      ],
      hardGatesPassed: true,
      pedagogicalEvaluationStatus: "EVALUATED_PASS",
      pedagogicalScore: 1.0,
      reliabilityStatus: "SUCCESS",
      latencyMs: 150,
      inputTokens: 40,
      outputTokens: 25,
      estimatedCostUsd: 0.00005,
      failureCategory: "NONE",
      passed: true,
    });
    expect(caseResult.benchmarkCaseExecutionId).toBe(caseExecutionId);
    expect(caseResult.passed).toBe(true);

    // 3. Append COMPLETED event
    const compEvent = await persistenceRepo.appendBenchmarkRunEvent({
      benchmarkRunId: run.benchmarkRunId,
      eventType: "COMPLETED",
      eventPayload: { casesEvaluated: 1, casesPassed: 1 },
    });
    expect(compEvent.eventType).toBe("COMPLETED");

    // Read all events and results
    const events = await persistenceRepo.getBenchmarkRunEvents(run.benchmarkRunId);
    expect(events.length).toBe(2);

    const results = await persistenceRepo.getBenchmarkCaseResults(run.benchmarkRunId);
    expect(results.length).toBe(1);
    expect(results[0].caseId).toBe("case-01");
  });

  it("4. Blocks UPDATE and DELETE on historical benchmark tables via immutability trigger", async () => {
    const run = await persistenceRepo.createBenchmarkRunAuthorization({
      routingDecisionKey: "reports.generate:completo:generator",
      candidateIdentity: {
        candidateId: testCandidateId,
        registryVersionId: testRegistryVersionId,
        provider: "google_gemini",
        providerModelId: "gemini-test-p2",
        providerRevision: "001",
        dispatchedAt: new Date().toISOString(),
      },
      capabilityProfileId: testCapabilityProfileId,
      capabilityProfileHash: testCapabilityProfileHash,
      suiteId: "suite-rpt-01",
      suiteVersion: "1.0",
      suiteSnapshotHash: "suite-hash-333",
      policy: {
        policyVersion: 1,
        effectiveFrom: new Date().toISOString(),
        datasetSplits: { developmentRatio: 0.2, validationRatio: 0.3, hiddenHoldoutRatio: 0.5 },
        minSampleSizePerRoutingKey: 10,
        maxCostPerRunUsd: 5.0,
        maxTokensPerRun: 100000,
        judgeDisagreementThreshold: 0.2,
        pairwiseReplicationCount: 3,
        comparisonModes: {},
        defaultGenerationParameters: { maxOutputTokens: 2048 },
      },
      generationParameters: { maxOutputTokens: 2048 },
      budgetAuthorization: {
        maxCostPerRunUsd: 5.0,
        maxTokensPerRun: 100000,
        authorizedByAdmin: testAdminId,
      },
      authorizedBy: testAdminId,
    });

    // 1. Attempt UPDATE on ai_model_benchmark_runs
    const { error: updateRunErr } = await serviceClient
      .from("ai_model_benchmark_runs")
      .update({ routing_decision_key: "MUTATED_KEY" })
      .eq("benchmark_run_id", run.benchmarkRunId);

    expect(updateRunErr).not.toBeNull();

    // 2. Attempt DELETE on ai_model_benchmark_runs
    const { error: deleteRunErr } = await serviceClient
      .from("ai_model_benchmark_runs")
      .delete()
      .eq("benchmark_run_id", run.benchmarkRunId);

    expect(deleteRunErr).not.toBeNull();
  });

  it("5. Enforces unique constraint on benchmark_case_execution_id", async () => {
    const run = await persistenceRepo.createBenchmarkRunAuthorization({
      routingDecisionKey: "quality_checks.run:standard:reviewer",
      candidateIdentity: {
        candidateId: testCandidateId,
        registryVersionId: testRegistryVersionId,
        provider: "google_gemini",
        providerModelId: "gemini-test-p2",
        providerRevision: "001",
        dispatchedAt: new Date().toISOString(),
      },
      capabilityProfileId: testCapabilityProfileId,
      capabilityProfileHash: testCapabilityProfileHash,
      suiteId: "suite-qc-01",
      suiteVersion: "1.0",
      suiteSnapshotHash: "suite-hash-444",
      policy: {
        policyVersion: 1,
        effectiveFrom: new Date().toISOString(),
        datasetSplits: { developmentRatio: 0.2, validationRatio: 0.3, hiddenHoldoutRatio: 0.5 },
        minSampleSizePerRoutingKey: 10,
        maxCostPerRunUsd: 5.0,
        maxTokensPerRun: 100000,
        judgeDisagreementThreshold: 0.2,
        pairwiseReplicationCount: 3,
        comparisonModes: {},
        defaultGenerationParameters: { maxOutputTokens: 1024 },
      },
      generationParameters: { maxOutputTokens: 1024 },
      budgetAuthorization: {
        maxCostPerRunUsd: 5.0,
        maxTokensPerRun: 100000,
        authorizedByAdmin: testAdminId,
      },
      authorizedBy: testAdminId,
    });

    const duplicateExecutionId = randomUUID();

    // First insert
    await persistenceRepo.appendBenchmarkCaseResult({
      benchmarkCaseExecutionId: duplicateExecutionId,
      benchmarkRunId: run.benchmarkRunId,
      caseId: "case-qc-01",
      caseVersion: 1,
      caseSnapshotHash: "hash-qc-01",
      candidateId: testCandidateId,
      registryVersionId: testRegistryVersionId,
      correlationId: duplicateExecutionId,
      hardGatesPassed: true,
      pedagogicalEvaluationStatus: "EVALUATED_PASS",
      reliabilityStatus: "SUCCESS",
      failureCategory: "NONE",
      passed: true,
    });

    // Duplicate execution ID must fail
    await expect(
      persistenceRepo.appendBenchmarkCaseResult({
        benchmarkCaseExecutionId: duplicateExecutionId,
        benchmarkRunId: run.benchmarkRunId,
        caseId: "case-qc-01",
        caseVersion: 1,
        caseSnapshotHash: "hash-qc-01",
        candidateId: testCandidateId,
        registryVersionId: testRegistryVersionId,
        correlationId: duplicateExecutionId,
        hardGatesPassed: true,
        pedagogicalEvaluationStatus: "EVALUATED_PASS",
        reliabilityStatus: "SUCCESS",
        failureCategory: "NONE",
        passed: true,
      })
    ).rejects.toThrow();
  });

  it("6. Telemetry traffic_class column correctly isolates BENCHMARK from PRODUCT queries", async () => {
    const testUserId = randomUUID();

    // 1. Insert a PRODUCT telemetry metric
    const { data: prodData, error: prodErr } = await serviceClient
      .from("ai_gateway_metrics")
      .insert({
        user_id: testUserId,
        operation: "reinforcement_generate",
        provider: "gemini",
        model: "gemini-2.5-flash",
        estimated_input_tokens: 100,
        estimated_output_tokens: 50,
        estimated_total_tokens: 150,
        estimated_cost_usd: 0.0001,
        latency_ms: 200,
        safe_context_applied: true,
        data_safety_check_applied: true,
        teacher_review_required: false,
        success: true,
        traffic_class: "PRODUCT",
      })
      .select()
      .single();

    expect(prodErr).toBeNull();
    expect(prodData?.traffic_class).toBe("PRODUCT");

    // 2. Insert a BENCHMARK telemetry metric
    const { data: benchData, error: benchErr } = await serviceClient
      .from("ai_gateway_metrics")
      .insert({
        user_id: testUserId,
        operation: "reinforcement_generate",
        provider: "gemini",
        model: "gemini-2.5-pro",
        estimated_input_tokens: 500,
        estimated_output_tokens: 300,
        estimated_total_tokens: 800,
        estimated_cost_usd: 0.001,
        latency_ms: 450,
        safe_context_applied: true,
        data_safety_check_applied: true,
        teacher_review_required: false,
        success: true,
        traffic_class: "BENCHMARK",
      })
      .select()
      .single();

    expect(benchErr).toBeNull();
    expect(benchData?.traffic_class).toBe("BENCHMARK");

    // 3. Query PRODUCT traffic only
    const { data: productOnlyMetrics } = await serviceClient
      .from("ai_gateway_metrics")
      .select("id, traffic_class")
      .eq("user_id", testUserId)
      .eq("traffic_class", "PRODUCT");

    expect(productOnlyMetrics?.length).toBe(1);
    expect(productOnlyMetrics?.[0].traffic_class).toBe("PRODUCT");
    expect(productOnlyMetrics?.[0].id).toBe(prodData?.id);
  });
});
