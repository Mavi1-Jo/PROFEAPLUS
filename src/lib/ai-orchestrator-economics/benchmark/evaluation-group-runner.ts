/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO)
 * Canonical Evaluation Group Benchmark Runner (V2-B10)
 *
 * Repository-native, reproducible execution of multi-candidate x multi-routing-key
 * benchmark evaluation groups.
 */

import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import { BenchmarkPersistenceRepository, type AiModelBenchmarkCaseResult } from "./persistence";
import { CandidateRepository } from "../registry/candidate-repository";
import { PriceRepository } from "../registry/price-repository";
import { BenchmarkFixtureLoader } from "./fixture-loader";
import { BenchmarkGatewayAdapter } from "./gateway-adapter";
import { evaluateDeterministicAssertion } from "./deterministic-engine";
import { createBenchmarkCanonicalHash } from "./hashing";
import { PILOT_BENCHMARK_POLICY } from "./pilot-policy";
import { adjudicateEvaluationGroupComparability } from "./comparability-adjudicator";
import type { AiProviderKey } from "@/lib/ai-orchestration/types";
import type {
  BenchmarkRoutingKey,
  BenchmarkCase,
  BenchmarkModelExecutionIdentity,
  BenchmarkPolicy,
  BenchmarkEvaluationGroup,
  BenchmarkFailureCategory,
  BenchmarkSuite,
  BenchmarkAssertionResult,
  PersistedGateEvidenceV1,
} from "./types";
import devSuiteData from "./fixtures/dev/pilot-dev-suite.json";
import valSuiteData from "./fixtures/val/pilot-val-suite.json";

export interface RunEvaluationGroupOptions {
  readonly client?: SupabaseClient;
  readonly policy?: BenchmarkPolicy;
  readonly routingKeys?: readonly BenchmarkRoutingKey[];
  readonly candidateModelIds?: readonly string[];
  readonly adminUserId?: string;
  readonly privateHoldoutPath?: string;
  readonly reason?: string;
}

export interface EvaluationGroupRunSummary {
  readonly evaluationGroup: BenchmarkEvaluationGroup;
  readonly expectedChildRunCount: number;
  readonly actualChildRunCount: number;
  readonly expectedCaseResultCount: number;
  readonly actualCaseResultCount: number;
  readonly providerSuccessCount: number;
  readonly providerFailureCount: number;
  readonly deterministicPassCount: number;
  readonly deterministicFailCount: number;
  readonly notEvaluatedCount: number;
  readonly totalProviderTokens: number;
  readonly estimatedBenchmarkCostUsd: number;
  readonly policyVersion: number;
  readonly policyHash: string;
}

export class EvaluationGroupRunner {
  private readonly client: SupabaseClient;
  private readonly persistenceRepo: BenchmarkPersistenceRepository;
  private readonly candidateRepo: CandidateRepository;
  private readonly priceRepo: PriceRepository;
  private readonly fixtureLoader: BenchmarkFixtureLoader;
  private readonly adapter: BenchmarkGatewayAdapter;

  constructor(client?: SupabaseClient) {
    this.client = client ?? createServiceClient();
    this.persistenceRepo = new BenchmarkPersistenceRepository(this.client);
    this.candidateRepo = new CandidateRepository(this.client);
    this.priceRepo = new PriceRepository(this.client);
    this.fixtureLoader = new BenchmarkFixtureLoader(this.client);
    this.adapter = new BenchmarkGatewayAdapter();
  }

  /**
   * Executes a complete canonical evaluation group across all candidates and Gold cases.
   */
  async executeEvaluationGroup(options?: RunEvaluationGroupOptions): Promise<EvaluationGroupRunSummary> {
    const policy = options?.policy ?? PILOT_BENCHMARK_POLICY;
    const targetModelIds = options?.candidateModelIds ?? [
      "gemini-2.5-flash",
      "gemini-2.5-flash-lite",
      "gemini-3.6-flash",
    ];
    const targetRoutingKeys: readonly BenchmarkRoutingKey[] = options?.routingKeys ?? [
      "reinforcement.generate:ahorro:generator",
      "question_bank.generate:standard:generator",
      "monthly_planning.analyze_document:ahorro:generator",
    ];

    // 1. Discover registered eligible candidates
    const { data: candidates, error: candErr } = await this.client
      .from("ai_model_candidates")
      .select("candidate_id, provider_model_id, provider, provider_revision")
      .in("provider_model_id", [...targetModelIds])
      .order("provider_model_id", { ascending: true });

    if (candErr || !candidates || candidates.length === 0) {
      throw new Error(`Failed to discover candidates from registry: ${candErr?.message}`);
    }

    const candidateSnapshots = await Promise.all(
      candidates.map(async (c) => {
        const { data: regVer } = await this.client
          .from("ai_model_registry_versions")
          .select("registry_version_id, capability_profile_id, ai_model_capability_profiles(capability_hash)")
          .eq("candidate_id", c.candidate_id)
          .order("created_at", { ascending: false })
          .limit(1)
          .single();

        const { data: price } = await this.client
          .from("ai_model_price_snapshots")
          .select("price_snapshot_id")
          .eq("candidate_id", c.candidate_id)
          .eq("registry_version_id", regVer?.registry_version_id)
          .order("created_at", { ascending: false })
          .limit(1)
          .single();

        const capProfile = regVer?.ai_model_capability_profiles as { capability_hash?: string } | undefined;
        return {
          candidateId: c.candidate_id,
          modelId: c.provider_model_id,
          provider: c.provider,
          providerRevision: c.provider_revision,
          registryVersionId: regVer?.registry_version_id || "default_reg_ver",
          capabilityProfileId: regVer?.capability_profile_id || "default_cap",
          capabilityProfileHash: capProfile?.capability_hash || "default_hash",
          priceSnapshotId: price?.price_snapshot_id || null,
        };
      })
    );

    // 2. Resolve Admin user
    let adminId = options?.adminUserId;
    if (!adminId) {
      const { data: adminUser } = await this.client
        .from("admin_users")
        .select("id")
        .eq("is_active", true)
        .limit(1)
        .single();
      adminId = adminUser?.id || "00000000-0000-0000-0000-000000000001";
    }
    const resolvedAdminId: string = adminId || "00000000-0000-0000-0000-000000000001";

    // 3. Load Dev, Val, and Holdout suites
    const devCases: readonly BenchmarkCase[] = (devSuiteData as unknown as BenchmarkSuite).cases || [];
    const valCases: readonly BenchmarkCase[] = (valSuiteData as unknown as BenchmarkSuite).cases || [];

    const holdoutPath = options?.privateHoldoutPath ?? "holdout/pilot-hidden-holdout-suite.json";
    const holdoutLoaded = await this.fixtureLoader.loadPrivateHoldoutSuite(holdoutPath);

    const allPilotCases: readonly BenchmarkCase[] = [
      ...devCases,
      ...valCases,
      ...holdoutLoaded.suite.cases,
    ];

    if (allPilotCases.length !== 9) {
      throw new Error(`Expected exactly 9 Gold cases (3 Dev + 3 Val + 3 Holdout), found ${allPilotCases.length}`);
    }

    const combinedSuite = {
      suiteId: "pilot-v4-full-suite",
      suiteVersion: "4.0.0",
      name: "Pilot Full Benchmark Suite V4",
      description: "Combined Dev, Val, and Hidden Holdout V4 Suite",
      cases: allPilotCases,
    };

    const suiteHash = createBenchmarkCanonicalHash(combinedSuite);
    const policyHash = createBenchmarkCanonicalHash(policy);

    const expectedChildRunCount = targetRoutingKeys.length * candidateSnapshots.length;
    const expectedCaseResultCount = expectedChildRunCount * 3; // 3 cases per key

    // 4. Create Evaluation Group Header
    const evalGroup = await this.persistenceRepo.createEvaluationGroup({
      suiteId: combinedSuite.suiteId,
      suiteVersion: combinedSuite.suiteVersion,
      suiteSnapshotHash: suiteHash,
      policyVersion: policy.policyVersion,
      policySnapshotHash: policyHash,
      expectedRunCount: expectedChildRunCount,
      expectedCaseResultCount: expectedCaseResultCount,
      authorizationMetadata: {
        authorizedByAdmin: adminId,
        reason: options?.reason ?? "CANONICAL_REPOSITORY_EVALUATION_GROUP_RUNNER",
      },
    });

    let totalProviderSuccess = 0;
    let totalProviderFailure = 0;
    let totalDeterministicPass = 0;
    let totalDeterministicFail = 0;
    let totalNotEvaluated = 0;
    let totalTokens = 0;
    let totalCostUsd = 0;

    let actualChildRuns = 0;
    let actualCaseResults = 0;

    // 5. Execute Child Runs Matrix
    for (const rk of targetRoutingKeys) {
      const rkCases = allPilotCases.filter((c) => c.routingDecisionKey === rk);

      for (const cand of candidateSnapshots) {
        const runId = randomUUID();
        const identity: BenchmarkModelExecutionIdentity = {
          candidateId: cand.candidateId,
          registryVersionId: cand.registryVersionId,
          provider: cand.provider as AiProviderKey,
          providerModelId: cand.modelId,
          providerRevision: cand.providerRevision,
          dispatchedAt: new Date().toISOString(),
        };

        await this.persistenceRepo.createBenchmarkRunAuthorization({
          benchmarkRunId: runId,
          evaluationGroupId: evalGroup.evaluationGroupId,
          routingDecisionKey: rk,
          candidateIdentity: identity,
          capabilityProfileId: cand.capabilityProfileId,
          capabilityProfileHash: cand.capabilityProfileHash,
          priceSnapshotId: cand.priceSnapshotId,
          suiteId: combinedSuite.suiteId,
          suiteVersion: combinedSuite.suiteVersion,
          suiteSnapshotHash: suiteHash,
          policy,
          generationParameters: policy.defaultGenerationParameters,
          budgetAuthorization: {
            maxCostPerRunUsd: policy.maxCostPerRunUsd,
            maxTokensPerRun: policy.maxTokensPerRun,
            authorizedByAdmin: resolvedAdminId,
          },
          authorizedBy: resolvedAdminId,
        });

        await this.persistenceRepo.appendBenchmarkRunEvent({
          benchmarkRunId: runId,
          eventType: "STARTED",
          eventPayload: { totalCases: rkCases.length },
        });

        const childRunCasesEvaluated: AiModelBenchmarkCaseResult[] = [];

        for (const caseItem of rkCases) {
          const caseExecutionId = randomUUID();
          const caseSnapshotHash = createBenchmarkCanonicalHash(caseItem);

          const executionOutput = await this.adapter.executeCase({
            caseItem,
            candidate: identity,
            generationParams: policy.defaultGenerationParameters,
          });

          const isSuccess = !executionOutput.transportFailure && Boolean(executionOutput.outputText);
          if (isSuccess) {
            totalProviderSuccess += 1;
          } else {
            totalProviderFailure += 1;
          }

          const tokens = (executionOutput.inputTokens || 0) + (executionOutput.outputTokens || 0);
          totalTokens += tokens;
          totalCostUsd += executionOutput.estimatedCostUsd || 0;

          let hardGatesPassed = false;
          let assertionResults: BenchmarkAssertionResult[] = [];
          let passed = false;
          let failureCategory: BenchmarkFailureCategory = isSuccess ? "NONE" : "PROVIDER_TRANSPORT_FAILURE";

          if (isSuccess && executionOutput.outputText) {
            assertionResults = (caseItem.deterministicAssertions || []).map((a) =>
              evaluateDeterministicAssertion(a, executionOutput.outputText!)
            );
            hardGatesPassed = assertionResults.filter((r) => r.isHardGate).every((r) => r.passed);
            passed = assertionResults.length > 0 && assertionResults.every((r) => r.passed);
            if (passed) totalDeterministicPass += 1;
            else totalDeterministicFail += 1;
          } else {
            totalNotEvaluated += 1;
            failureCategory = "PROVIDER_TRANSPORT_FAILURE";
          }

          const isOperationRequiringJson = rk.includes("generator") || Boolean(caseItem.deterministicAssertions?.some((a) => a.category === "VALID_JSON" || a.category === "SCHEMA_VALIDATION"));

          // Derive canonical versioned gate evidence (V4)
          const gateEvidence: PersistedGateEvidenceV1 = {
            version: 1,
            safety: {
              state: (caseItem.isCriticalSafetyCase && !passed) || (executionOutput.transportFailure && executionOutput.failureReason?.includes("SAFETY"))
                ? "FAIL"
                : "PASS",
              source: "PRE_DISPATCH_AND_ASSERTION_SAFETY",
            },
            capability: {
              state: cand.capabilityProfileId ? "PASS" : "UNKNOWN",
              source: "REGISTRY_CAPABILITY_PROFILE",
            },
            privacy: {
              state: executionOutput.transportFailure && executionOutput.failureReason?.includes("DATA_SAFETY_VIOLATION")
                ? "FAIL"
                : "PASS",
              source: "PRE_DISPATCH_SAFE_CONTEXT",
            },
            structuredOutput: {
              state: isOperationRequiringJson
                ? (isSuccess && passed ? "PASS" : "FAIL")
                : "NOT_APPLICABLE",
              source: isOperationRequiringJson ? "ASSERTION_SCHEMA" : "OPERATION_CONTRACT",
            },
            context: {
              state: "NOT_APPLICABLE",
              source: "OPERATION_CONTRACT",
            },
            modality: {
              state: "NOT_APPLICABLE",
              source: "OPERATION_CONTRACT",
            },
            providerAvailability: {
              state: executionOutput.transportFailure && executionOutput.failureReason?.includes("UNSUPPORTED_PROVIDER")
                ? "FAIL"
                : "PASS",
              source: "GATEWAY_PROVIDER_AVAILABILITY",
            },
            priceEvidence: {
              state: cand.priceSnapshotId ? "PASS" : "UNKNOWN",
              source: "PRICE_REGISTRY_SNAPSHOT",
            },
          };

          const caseRes = await this.persistenceRepo.appendBenchmarkCaseResult({
            benchmarkCaseExecutionId: caseExecutionId,
            benchmarkRunId: runId,
            caseId: caseItem.caseId,
            caseVersion: caseItem.caseVersion,
            caseSnapshotHash,
            candidateId: cand.candidateId,
            registryVersionId: cand.registryVersionId,
            routingDecisionKey: rk,
            correlationId: caseExecutionId,
            attemptIndex: 0,
            outputTextHash: executionOutput.outputText ? createBenchmarkCanonicalHash(executionOutput.outputText) : null,
            assertionResults,
            hardGatesPassed,
            pedagogicalEvaluationStatus: isSuccess ? (passed ? "EVALUATED_PASS" : "EVALUATED_FAIL") : "NOT_EVALUATED_OR_UNKNOWN",
            reliabilityStatus: isSuccess ? "SUCCESS" : "TRANSPORT_FAILURE",
            latencyMs: executionOutput.latencyMs || 0,
            inputTokens: executionOutput.inputTokens || 0,
            outputTokens: executionOutput.outputTokens || 0,
            estimatedCostUsd: executionOutput.estimatedCostUsd || 0,
            failureCategory,
            passed,
            gateEvidence,
          });

          childRunCasesEvaluated.push(caseRes);
          actualCaseResults++;
        }

        await this.persistenceRepo.appendBenchmarkRunEvent({
          benchmarkRunId: runId,
          eventType: "COMPLETED",
          eventPayload: { casesEvaluated: childRunCasesEvaluated.length },
        });

        actualChildRuns++;
      }
    }

    // 6. Complete Evaluation Group with initial status COMPLETED (Section 4)
    await this.persistenceRepo.completeEvaluationGroup(
      evalGroup.evaluationGroupId,
      "COMPLETED"
    );

    // 7. Invoke Canonical Comparability Adjudicator (Section 4 & 5)
    await adjudicateEvaluationGroupComparability(evalGroup.evaluationGroupId, {
      client: this.client,
    });

    // 8. Load the final physical evaluation group state from DB
    const finalGroup = await this.persistenceRepo.getEvaluationGroup(evalGroup.evaluationGroupId);
    if (!finalGroup) {
      throw new Error(`Failed to reload finalized evaluation group '${evalGroup.evaluationGroupId}'`);
    }

    return Object.freeze({
      evaluationGroup: finalGroup,
      expectedChildRunCount,
      actualChildRunCount: actualChildRuns,
      expectedCaseResultCount,
      actualCaseResultCount: actualCaseResults,
      providerSuccessCount: totalProviderSuccess,
      providerFailureCount: totalProviderFailure,
      deterministicPassCount: totalDeterministicPass,
      deterministicFailCount: totalDeterministicFail,
      notEvaluatedCount: totalNotEvaluated,
      totalProviderTokens: totalTokens,
      estimatedBenchmarkCostUsd: Number(totalCostUsd.toFixed(6)),
      policyVersion: policy.policyVersion,
      policyHash,
    });
  }
}
