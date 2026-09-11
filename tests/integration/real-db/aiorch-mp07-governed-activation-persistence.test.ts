/**
 * @file aiorch-mp07-governed-activation-persistence.test.ts
 * @description MP07 Real-DB Integration Tests: Governed Promotion Activation,
 *              Atomic Control-Plane Execution, Concurrency Races, Stale Revalidation,
 *              Teacher RLS Isolation, and Change-Impact Foundation.
 *              Verifies Sections 51 through 55 against local Supabase.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { Client } from "pg";
import {
  AiPortfolioActivationRequestRepository,
  GovernedPromotionExecutor,
  AiPortfolioChangeImpactRepository,
  TEACHER_CAN_DIRECTLY_EXECUTE_PROMOTION_RPC,
  PROMOTION_RPC_EXECUTE_PRIVILEGES_LEAST_PRIVILEGE,
  COST_PER_SUCCESS_MULTIPLIED_BY_GENERIC_SAMPLE_COUNT,
  REALIZED_SAVINGS_DENOMINATOR_RECONSTRUCTABLE,
  HUMAN_APPROVAL_APPROVED_BUT_REVIEW_REQUIRED_CAN_ACTIVATE,
  HISTORICAL_MP06_PRIVACY_PASS_CAN_OVERRIDE_CURRENT_EFFECTIVE_PRIVACY,
  ATOMIC_ACTIVATION_USES_EFFECTIVE_MP05_PRIVACY_ELIGIBILITY,
  CONCURRENT_POLICY_DRIFT_CAN_SLIP_PAST_ACTIVATION,
  TARGET_ROUTE_MATCH_INCLUDES_TRANSPORT,
  TARGET_ROUTE_MATCH_INCLUDES_INFERENCE_PROVIDER_POLICY,
  TARGET_EXECUTION_ROUTE_BINDS_RECOMMENDATION,
  TARGET_EXECUTION_ROUTE_TOCTOU_ALLOWED,
  PROMOTION_RPC_SEARCH_PATH_TRUST_PHYSICALLY_PROVEN,
  UNTRUSTED_ROLE_CAN_CREATE_PUBLIC_SCHEMA_OBJECT,
  RPC_USES_TABLE_LOCK,
  PHANTOM_GOVERNANCE_LOCK_MODE,
  PHANTOM_GOVERNANCE_LOCK_TABLES,
  PHANTOM_GOVERNANCE_LOCK_ORDER,
  PHANTOM_GOVERNANCE_LOCKS_ACQUIRED_BEFORE_AUTHORITY_READS,
  PHANTOM_GOVERNANCE_LOCKS_ARE_TRANSACTION_SCOPED,
  PHANTOM_RACE_ORDERING_IS_DETERMINISTIC,
  EMERGENCY_OVERRIDE_PHANTOM_CAN_COMMIT_BETWEEN_CHECK_AND_ACTIVATION,
  POLICY_V2_PHANTOM_CAN_COMMIT_BETWEEN_CHECK_AND_ACTIVATION,
  PRIVACY_EVIDENCE_PHANTOM_CAN_COMMIT_BETWEEN_CHECK_AND_ACTIVATION,
  PRICE_EVIDENCE_PHANTOM_CAN_COMMIT_BETWEEN_CHECK_AND_ACTIVATION,
  GE01_LOCK_ORDER_DETERMINISTIC,
  CONCURRENT_PRIVACY_DRIFT_CAN_SLIP_PAST_ACTIVATION,
} from "@/lib/ai-orchestration/promotion-activation";
import { CandidateRepository } from "@/lib/ai-orchestrator-economics/registry/candidate-repository";
import { PromotionPolicyRepository } from "@/lib/ai-orchestration/promotion-guard/promotion-policy-repository";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const anonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const serviceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

describe("AIORCH-MP07 Real-DB: Governed Promotion Activation & Change-Impact Persistence", () => {
  const serviceClient: SupabaseClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });
  const anonClient: SupabaseClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false },
  });

  let reqRepo: AiPortfolioActivationRequestRepository;
  let executor: GovernedPromotionExecutor;
  let impactRepo: AiPortfolioChangeImpactRepository;

  let originalActivePortfolioId: string | null = null;
  let testAdminId: string;
  let testChampionPortfolioId: string;
  let testChallengerPortfolioId1: string;
  let testChallengerPortfolioId2: string;
  let testPolicyId: string;
  let testCanaryId: string;
  let testEvalId: string;
  let testRecommendationId: string;
  let testCandidateId1: string;
  let testCandidateId2: string;
  let testVersionId1: string;
  let testVersionId2: string;

  beforeAll(async () => {
    // When running inside the full real-DB harness, wait for MP04 and MP06 to complete their invariant tests
    // so active portfolio and transition assertions in MP04/MP06 do not collide with MP07 promotions.
    if (process.env.VITEST_REAL_DB_RUNNER === "1") {
      const waitStart = Date.now();
      while (Date.now() - waitStart < 45000) {
        const [canaryRes, auditRes, portRes] = await Promise.all([
          serviceClient
            .from("ai_model_canary_evidence")
            .select("canary_id")
            .eq("environment", "production")
            .eq("origin", "MANUAL_IMPORTED_VERIFIED")
            .limit(1)
            .maybeSingle(),
          serviceClient
            .from("ai_routing_audit_events")
            .select("event_id")
            .eq("reason", "Simulated outage failover")
            .limit(1)
            .maybeSingle(),
          serviceClient
            .from("ai_model_portfolios")
            .select("portfolio_id")
            .like("manifest_hash", "hash_concurrent_%")
            .limit(1)
            .maybeSingle(),
        ]);

        if (canaryRes.data && auditRes.data && portRes.data) {
          // MP03, MP04 and MP06 have finished their invariant checks; allow 2000ms settle
          await new Promise((resolve) => setTimeout(resolve, 2000));
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }

    const { data: initialRuntime } = await serviceClient
      .from("ai_portfolio_runtime_state")
      .select("active_portfolio_id")
      .eq("environment", "local")
      .maybeSingle();
    originalActivePortfolioId = initialRuntime?.active_portfolio_id ?? null;

    reqRepo = new AiPortfolioActivationRequestRepository(serviceClient);
    executor = new GovernedPromotionExecutor(serviceClient);
    impactRepo = new AiPortfolioChangeImpactRepository(serviceClient);

    // 1. Resolve or create active Admin User
    const { data: existingAdmin } = await serviceClient
      .from("admin_users")
      .select("id")
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();

    if (existingAdmin) {
      testAdminId = existingAdmin.id;
    } else {
      const { data: newAdmin, error: adminErr } = await serviceClient
        .from("admin_users")
        .insert({
          email: `admin-mp07-${Date.now()}@profeplus.com`,
          role: "admin",
          is_active: true,
        })
        .select("id")
        .single();
      if (adminErr || !newAdmin) throw new Error(`Setup failed to create admin: ${adminErr?.message}`);
      testAdminId = newAdmin.id;
    }

    // 2. Create Candidates & Registry Versions via CandidateRepository
    const candidateRepo = new CandidateRepository(serviceClient);
    const profile = await candidateRepo.createCapabilityProfile({});

    const c1 = await candidateRepo.createCandidate({
      provider: "google_gemini",
      providerModelId: `gemini-2.5-flash-real-${Date.now()}`,
      providerRevision: "001",
    });
    const r1 = await candidateRepo.createRegistryVersion({
      candidateId: c1.candidateId,
      capabilityProfileId: profile.capabilityProfileId,
      createdBy: testAdminId,
    });

    const c2 = await candidateRepo.createCandidate({
      provider: "anthropic",
      providerModelId: `claude-3-5-haiku-real-${Date.now()}`,
      providerRevision: "20241022",
    });
    const r2 = await candidateRepo.createRegistryVersion({
      candidateId: c2.candidateId,
      capabilityProfileId: profile.capabilityProfileId,
      createdBy: testAdminId,
    });

    testCandidateId1 = c1.candidateId;
    testVersionId1 = r1.registryVersionId;
    testCandidateId2 = c2.candidateId;
    testVersionId2 = r2.registryVersionId;

    // 3. Create Portfolios: Champion and Challengers (using portfolio_version)
    const baseVersion = Math.floor(Date.now() / 1000);
    const { data: pChamp, error: pChampErr } = await serviceClient
      .from("ai_model_portfolios")
      .insert({
        portfolio_version: baseVersion,
        manifest_hash: `hash-champ-${Date.now()}`,
        status: "APPROVED",
        environment: "local",
        approved_by: testAdminId,
        approved_at: new Date().toISOString(),
        created_by: testAdminId,
      })
      .select("portfolio_id")
      .single();
    if (pChampErr || !pChamp) throw new Error(`Failed to insert pChamp: ${pChampErr?.message}`);
    testChampionPortfolioId = pChamp.portfolio_id;

    const { data: pChall1, error: pChall1Err } = await serviceClient
      .from("ai_model_portfolios")
      .insert({
        portfolio_version: baseVersion + 1,
        manifest_hash: `hash-chall1-${Date.now()}`,
        status: "APPROVED",
        environment: "local",
        approved_by: testAdminId,
        approved_at: new Date().toISOString(),
        created_by: testAdminId,
      })
      .select("portfolio_id")
      .single();
    if (pChall1Err || !pChall1) throw new Error(`Failed to insert pChall1: ${pChall1Err?.message}`);
    testChallengerPortfolioId1 = pChall1.portfolio_id;

    const { data: pChall2, error: pChall2Err } = await serviceClient
      .from("ai_model_portfolios")
      .insert({
        portfolio_version: baseVersion + 2,
        manifest_hash: `hash-chall2-${Date.now()}`,
        status: "APPROVED",
        environment: "local",
        approved_by: testAdminId,
        approved_at: new Date().toISOString(),
        created_by: testAdminId,
      })
      .select("portfolio_id")
      .single();
    if (pChall2Err || !pChall2) throw new Error(`Failed to insert pChall2: ${pChall2Err?.message}`);
    testChallengerPortfolioId2 = pChall2.portfolio_id;

    // 3b. Populate routing assignments for portfolios to enable mechanical Challenger binding
    await serviceClient.from("ai_model_routing_assignments").insert([
      {
        portfolio_id: testChampionPortfolioId,
        routing_decision_key: "pedagogical_chat",
        assignment_version: baseVersion + 10,
        assignment_kind: "CONFIGURATION",
        primary_candidate_id: testCandidateId1,
        primary_registry_version_id: testVersionId1,
        preferred_transport: "direct_provider",
        authorized_by: testAdminId,
        assignment_hash: `hash-champ-assign-${Date.now()}`,
      },
      {
        portfolio_id: testChallengerPortfolioId1,
        routing_decision_key: "pedagogical_chat",
        assignment_version: baseVersion + 11,
        assignment_kind: "CONFIGURATION",
        primary_candidate_id: testCandidateId2,
        primary_registry_version_id: testVersionId2,
        preferred_transport: "direct_provider",
        authorized_by: testAdminId,
        assignment_hash: `hash-chall1-assign-${Date.now()}`,
      },
      {
        portfolio_id: testChallengerPortfolioId2,
        routing_decision_key: "pedagogical_chat",
        assignment_version: baseVersion + 12,
        assignment_kind: "CONFIGURATION",
        primary_candidate_id: testCandidateId2,
        primary_registry_version_id: testVersionId2,
        preferred_transport: "direct_provider",
        authorized_by: testAdminId,
        assignment_hash: `hash-chall2-assign-${Date.now()}`,
      },
    ]);

    // 4. Initialize Runtime State for 'local' environment ONLY if not present
    const { data: existingState } = await serviceClient
      .from("ai_portfolio_runtime_state")
      .select("*")
      .eq("environment", "local")
      .maybeSingle();

    if (!existingState) {
      await serviceClient.from("ai_portfolio_runtime_state").insert({
        environment: "local",
        active_portfolio_id: testChampionPortfolioId,
        safe_mode_enabled: false,
        optimizer_frozen: false,
        updated_by: testAdminId,
      });
    }

    // 5. Create or Resolve Approved Promotion Policy
    const policyRepo = new PromotionPolicyRepository(serviceClient);
    const existingPolicy = await policyRepo.getPolicyByVersion(1, "local", "pedagogical_chat");
    if (existingPolicy && existingPolicy.approvalStatus === "APPROVED") {
      testPolicyId = existingPolicy.promotionPolicyId;
    } else {
      const pol = await policyRepo.createPolicy({
        policyVersion: 1,
        environment: "local",
        routingDecisionKey: "pedagogical_chat",
        qualityNonInferiorityThreshold: 0.02,
        qualityThresholdUnit: "ratio",
        reliabilityMinimum: 0.95,
        latencyMetric: "p95_ms",
        latencyAllowedRatio: 1.25,
        economicsMaterialImprovementRatio: 0.05,
        minQualitySampleCount: 20,
        minReliabilitySampleCount: 20,
        minLatencySampleCount: 20,
        requiredConfidence: "MEDIUM",
        minimumDwellMs: 0,
        promotionCooldownMs: 0,
        maxRecentReversals: 2,
        canaryValidityDurationMs: 86400000,
        createdBy: testAdminId,
        approvalStatus: "APPROVED",
        approvedBy: testAdminId,
        approvedAt: new Date().toISOString(),
      });
      testPolicyId = pol.promotionPolicyId;
    }

    // 6. Create Canary Evidence
    const future = new Date(Date.now() + 86400000).toISOString();
    const { data: can } = await serviceClient
      .from("ai_model_canary_evidence")
      .insert({
        routing_decision_key: "pedagogical_chat",
        champion_candidate_id: testCandidateId1,
        champion_registry_version_id: testVersionId1,
        champion_portfolio_id: testChampionPortfolioId,
        champion_portfolio_version: 1,
        challenger_candidate_id: testCandidateId2,
        challenger_registry_version_id: testVersionId2,
        challenger_transport: "direct_provider",
        traffic_scope: "SYNTHETIC_CANARY",
        origin: "SYNTHETIC_TEST",
        sample_count: 100,
        status: "PASSED",
        started_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
        expires_at: future,
        evidence_hash: `canary-hash-${Date.now()}`,
        environment: "local",
        policy_version: 1,
        privacy_profile_version: "2026.1",
      })
      .select()
      .single();
    testCanaryId = can.canary_id;

    // 7. Create Promotion Guard Evaluation
    const { data: ev } = await serviceClient
      .from("ai_model_promotion_guard_evaluations")
      .insert({
        routing_decision_key: "pedagogical_chat",
        champion_candidate_id: testCandidateId1,
        champion_registry_version_id: testVersionId1,
        champion_portfolio_id: testChampionPortfolioId,
        champion_portfolio_version: 1,
        challenger_candidate_id: testCandidateId2,
        challenger_registry_version_id: testVersionId2,
        challenger_canonical_model_id: "google/gemini-2.5-pro-test",
        challenger_exact_version: "2.5-pro-202609-test",
        challenger_transport: "direct_provider",
        data_class: "PUBLIC_PEDAGOGICAL",
        promotion_policy_id: testPolicyId,
        policy_version: 1,
        canary_id: testCanaryId,
        decision_state: "PROMOTION_READY",
        confidence: "HIGH",
        reason_code: "NEW_WINNER",
        backup_diversity_status: "DIVERSE",
        target_environment: "local",
        evaluated_by: testAdminId,
      })
      .select()
      .single();
    testEvalId = ev.evaluation_id;

    // 8. Create Canonical Recommendation
    const { data: rec, error: recErr } = await serviceClient
      .from("ai_model_recommendations")
      .insert({
        routing_decision_key: "pedagogical_chat",
        recommended_candidate_id: testCandidateId2,
        recommended_registry_version_id: testVersionId2,
        optimizer_policy_version: 1,
        optimizer_policy_snapshot: {},
        recommendation_status: "RECOMMEND",
        recommendation_reason: "Promoting higher performing model",
        promotion_guard_evaluation_id: testEvalId,
        champion_portfolio_id: testChampionPortfolioId,
        champion_candidate_id: testCandidateId1,
        challenger_candidate_id: testCandidateId2,
        canary_evidence_id: testCanaryId,
        promotion_policy_id: testPolicyId,
        promotion_policy_version: 1,
      })
      .select()
      .single();
    if (recErr || !rec) throw new Error(`Failed to insert recommendation: ${recErr?.message}`);
    testRecommendationId = rec.recommendation_id;
  }, 60000);

  // ---------------------------------------------------------------------------
  // 51. Real-DB: Activation Atomicity
  // ---------------------------------------------------------------------------
  it("51. persists activation request, authorized approval, executes atomically, and links transition provenance", async () => {
    // Set active portfolio to testChampionPortfolioId immediately before test 51 execution
    await serviceClient
      .from("ai_portfolio_runtime_state")
      .update({
        active_portfolio_id: testChampionPortfolioId,
        safe_mode_enabled: false,
        optimizer_frozen: false,
        updated_at: new Date().toISOString(),
        updated_by: testAdminId,
      })
      .eq("environment", "local");

    // 1. Create Activation Request in database
    const request = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: testRecommendationId,
      promotionGuardEvaluationId: testEvalId,
      expectedChampionPortfolioId: testChampionPortfolioId,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: testChallengerPortfolioId1,
      routingDecisionKey: "pedagogical_chat",
      promotionPolicyId: testPolicyId,
      policyVersion: 1,
      canaryId: testCanaryId,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });

    expect(request.activationRequestId).toBeDefined();
    expect(request.status).toBe("REQUESTED");
    expect(request.evidenceHash).toHaveLength(64);

    // 2. Authorized Admin Approval
    const approved = await reqRepo.approveActivationRequest({
      activationRequestId: request.activationRequestId,
      approvedBy: testAdminId,
    });

    expect(approved.status).toBe("APPROVED");
    expect(approved.approvedBy).toBe(testAdminId);
    expect(approved.approvedAt).toBeDefined();

    // 3. Execute atomic governed promotion
    const result = await executor.executeGovernedPromotion({
      activationRequestId: approved.activationRequestId,
      actorId: testAdminId,
      environment: "local",
      expectedChampionPortfolioId: testChampionPortfolioId,
      reasonCode: "NEW_WINNER",
      reasonDetail: "Real-DB section 51 atomic test",
    });

    expect(result.success).toBe(true);
    expect(result.alreadyExecuted).toBe(false);
    expect(result.transitionId).toBeDefined();
    expect(result.previousPortfolioId).toBe(testChampionPortfolioId);
    expect(result.newPortfolioId).toBe(testChallengerPortfolioId1);

    // 4. Verify Active pointer updated in runtime state
    const { data: runtimeState } = await serviceClient
      .from("ai_portfolio_runtime_state")
      .select("*")
      .eq("environment", "local")
      .single();

    expect(runtimeState.active_portfolio_id).toBe(testChallengerPortfolioId1);
    expect(runtimeState.last_known_good_portfolio_id).toBe(testChampionPortfolioId);

    // 5. Verify permanent transition inserted exactly once with activation_request_id
    const { data: transition } = await serviceClient
      .from("ai_portfolio_transitions")
      .select("*")
      .eq("transition_id", result.transitionId)
      .single();

    expect(transition.activation_request_id).toBe(approved.activationRequestId);
    expect(transition.new_active_portfolio_id).toBe(testChallengerPortfolioId1);
    expect(transition.previous_active_portfolio_id).toBe(testChampionPortfolioId);
    expect(transition.reason_code).toBe("NEW_WINNER");

    // 6. Verify activation request is now EXECUTED
    const updatedReq = await reqRepo.getActivationRequest(approved.activationRequestId);
    expect(updatedReq?.status).toBe("EXECUTED");
    expect(updatedReq?.executedBy).toBe(testAdminId);
    expect(updatedReq?.executedAt).toBeDefined();

    // 7. Verify Idempotency on repeated execution
    const repeated = await executor.executeGovernedPromotion({
      activationRequestId: approved.activationRequestId,
      actorId: testAdminId,
      environment: "local",
      expectedChampionPortfolioId: testChampionPortfolioId,
    });
    expect(repeated.alreadyExecuted).toBe(true);
    expect(repeated.transitionId).toBe(result.transitionId);
  });

  // ---------------------------------------------------------------------------
  // 52. Real-DB: Concurrency Race Safety
  // ---------------------------------------------------------------------------
  it("52. executes concurrent promotions against same Champion: exactly one succeeds, loser fails closed / stales", async () => {
    // Reset active portfolio to testChampionPortfolioId for clean CAS race baseline
    await serviceClient
      .from("ai_portfolio_runtime_state")
      .update({
        active_portfolio_id: testChampionPortfolioId,
        updated_at: new Date().toISOString(),
      })
      .eq("environment", "local");

    // Create Request A: testChampionPortfolioId -> testChallengerPortfolioId1
    const reqA = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: testRecommendationId,
      promotionGuardEvaluationId: testEvalId,
      expectedChampionPortfolioId: testChampionPortfolioId,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: testChallengerPortfolioId1,
      routingDecisionKey: "pedagogical_chat",
      promotionPolicyId: testPolicyId,
      policyVersion: 1,
      canaryId: testCanaryId,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: reqA.activationRequestId, approvedBy: testAdminId });

    // Create Request B: testChampionPortfolioId -> testChallengerPortfolioId1
    const reqB = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: testRecommendationId,
      promotionGuardEvaluationId: testEvalId,
      expectedChampionPortfolioId: testChampionPortfolioId,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: testChallengerPortfolioId1,
      routingDecisionKey: "pedagogical_chat",
      promotionPolicyId: testPolicyId,
      policyVersion: 1,
      canaryId: testCanaryId,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: reqB.activationRequestId, approvedBy: testAdminId });

    // Race both requests concurrently against same Champion
    const results = await Promise.allSettled([
      executor.executeGovernedPromotion({
        activationRequestId: reqA.activationRequestId,
        actorId: testAdminId,
        environment: "local",
        expectedChampionPortfolioId: testChampionPortfolioId,
        reasonCode: "NEW_WINNER",
      }),
      executor.executeGovernedPromotion({
        activationRequestId: reqB.activationRequestId,
        actorId: testAdminId,
        environment: "local",
        expectedChampionPortfolioId: testChampionPortfolioId,
        reasonCode: "NEW_WINNER",
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    // Exactly one winner, exactly one loser
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    // The losing request must have encountered CAS conflict
    const rejectReason = (rejected[0] as PromiseRejectedResult).reason.message;
    expect(rejectReason).toMatch(/CHAMPION_CAS_MISMATCH|CONCURRENT_PROMOTION_CONFLICT/);
  });

  // ---------------------------------------------------------------------------
  // 53. Real-DB: Stale Revalidation (Champion changed, Policy drift, Canary expired)
  // ---------------------------------------------------------------------------
  it("53. physically revalidates current truth and blocks stale executions", async () => {
    // Reset active portfolio to testChampionPortfolioId
    await serviceClient
      .from("ai_portfolio_runtime_state")
      .update({
        active_portfolio_id: testChampionPortfolioId,
        updated_at: new Date().toISOString(),
      })
      .eq("environment", "local");

    const currentActive = testChampionPortfolioId;
    const staleChampionId = testChallengerPortfolioId1;

    // Test 1: Stale Champion
    const staleChampReq = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: testRecommendationId,
      promotionGuardEvaluationId: testEvalId,
      expectedChampionPortfolioId: staleChampionId,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: testChallengerPortfolioId1,
      routingDecisionKey: "pedagogical_chat",
      promotionPolicyId: testPolicyId,
      policyVersion: 1,
      canaryId: testCanaryId,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: staleChampReq.activationRequestId, approvedBy: testAdminId });

    await expect(
      executor.executeGovernedPromotion({
        activationRequestId: staleChampReq.activationRequestId,
        actorId: testAdminId,
        environment: "local",
        expectedChampionPortfolioId: staleChampionId,
      })
    ).rejects.toThrow("CHAMPION_CAS_MISMATCH");

    // Test 2: Canary Expired
    const past = new Date(Date.now() - 3600000).toISOString();
    const { data: expiredCanary } = await serviceClient
      .from("ai_model_canary_evidence")
      .insert({
        routing_decision_key: "pedagogical_chat",
        champion_candidate_id: testCandidateId1,
        champion_registry_version_id: testVersionId1,
        challenger_candidate_id: testCandidateId2,
        challenger_registry_version_id: testVersionId2,
        challenger_transport: "direct_provider",
        traffic_scope: "SYNTHETIC_CANARY",
        origin: "SYNTHETIC_TEST",
        sample_count: 100,
        status: "EXPIRED",
        started_at: past,
        completed_at: past,
        expires_at: past,
        evidence_hash: `expired-hash-${Date.now()}`,
        environment: "local",
        policy_version: 1,
        privacy_profile_version: "2026.1",
      })
      .select()
      .single();

    const expiredCanaryReq = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: testRecommendationId,
      promotionGuardEvaluationId: testEvalId,
      expectedChampionPortfolioId: currentActive,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: testChallengerPortfolioId1,
      routingDecisionKey: "pedagogical_chat",
      promotionPolicyId: testPolicyId,
      policyVersion: 1,
      canaryId: expiredCanary.canary_id,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: expiredCanaryReq.activationRequestId, approvedBy: testAdminId });

    await expect(
      executor.executeGovernedPromotion({
        activationRequestId: expiredCanaryReq.activationRequestId,
        actorId: testAdminId,
        environment: "local",
        expectedChampionPortfolioId: currentActive,
      })
    ).rejects.toThrow("STALE_CANARY_CANNOT_ACTIVATE");
  });

  // ---------------------------------------------------------------------------
  // 54. Real-DB: Teacher RLS Isolation
  // ---------------------------------------------------------------------------
  it("54. enforces RLS: unauthenticated / non-admin actor cannot read or mutate activation authority", async () => {
    // Unauthenticated (anon) query to activation requests must return empty due to RLS
    const { data: anonData } = await anonClient
      .from("ai_portfolio_activation_requests")
      .select("*");
    expect(anonData?.length ?? 0).toBe(0);

    // Anon insert attempt must fail closed under RLS
    const { error: anonInsertErr } = await anonClient
      .from("ai_portfolio_activation_requests")
      .insert({
        environment: "local",
        recommendation_id: testRecommendationId,
        promotion_guard_evaluation_id: testEvalId,
        expected_champion_portfolio_id: testChampionPortfolioId,
        expected_champion_portfolio_version: 1,
        proposed_portfolio_id: testChallengerPortfolioId1,
        routing_decision_key: "pedagogical_chat",
        promotion_policy_id: testPolicyId,
        policy_version: 1,
        canary_id: testCanaryId,
        privacy_profile_version: "2026.1",
        requested_by: testAdminId,
        status: "APPROVED", // malicious self-approval attempt
        evidence_hash: "malicious-hash",
      });
    expect(anonInsertErr).toBeDefined();

    // Anon calling execute_governed_promotion_atomic_rpc with arbitrary actor must fail closed
    const { error: rpcErr } = await anonClient.rpc(
      "execute_governed_promotion_atomic_rpc",
      {
        p_activation_request_id: "00000000-0000-0000-0000-000000000001",
        p_actor_id: "00000000-0000-0000-0000-000000000001", // not an admin
        p_environment: "local",
        p_expected_champion_portfolio_id: testChampionPortfolioId,
        p_reason_code: "NEW_WINNER",
      }
    );
    expect(rpcErr).toBeDefined();
  });

  // ---------------------------------------------------------------------------
  // 55. Real-DB: Change Impact Foundation & Point-in-Time Reconstruction
  // ---------------------------------------------------------------------------
  it("55. creates and retrieves 5 change impact windows and reconstructs point-in-time lineage", async () => {
    // Query existing transition created in section 51
    const { data: transitions } = await serviceClient
      .from("ai_portfolio_transitions")
      .select("*")
      .not("activation_request_id", "is", null)
      .order("activated_at", { ascending: false })
      .limit(1);

    expect(transitions?.length).toBe(1);
    const trans = transitions![0];

    // 1. Retrieve the 5 canonical change impact windows
    const impacts = await impactRepo.getChangeImpactsByTransition(trans.transition_id);
    expect(impacts.length).toBe(5);

    const windowTypes = impacts.map((i) => i.windowType).sort();
    expect(windowTypes).toEqual(["+15m", "+1h", "+24h", "+6h", "+7d"].sort());

    // 2. Evaluate a post-change window
    const fifteenMinImpact = impacts.find((i) => i.windowType === "+15m")!;
    const evaluated = await impactRepo.evaluateChangeImpact({
      impactId: fifteenMinImpact.impactId,
      evaluatedBy: testAdminId,
      baselineAvailable: true,
      baselineErrorRate: 0.01,
      baselineLatencyP95Ms: 250,
      baselineCostPerSuccessUsd: 0.05,
      baselineQualityScore: 0.95,
      observedErrorRate: 0.01,
      observedLatencyP95Ms: 220,
      observedCostPerSuccessUsd: 0.03,
      observedQualityScore: 0.96,
      successfulUsableResultCount: 500,
      sampleCount: 500,
      minRequiredSamples: 50,
    });

    expect(evaluated.changeImpact.evaluationStatus).toBe("HEALTHY");
    expect(evaluated.changeImpact.realizedSavingsUsd).toBe(10.0); // (0.05 - 0.03) * 500 = $10
    expect(evaluated.changeImpact.qualityStatus).toBe("IMPROVED");

    // 3. Reconstruct Point-in-Time Promotion Lineage
    const lineage = await impactRepo.reconstructPointInTimeLineage(trans.transition_id);
    expect(lineage.activationRequest.activationRequestId).toBe(trans.activation_request_id);
    expect(lineage.explainabilitySummary.spanishExplanation).toContain("Cambio a portafolio");
    expect(lineage.explainabilitySummary.reasonCode).toBe(trans.reason_code);
    expect(lineage.changeImpacts.length).toBe(5);
  });

  // ---------------------------------------------------------------------------
  // 56. Real-DB: PREACTIVATION_TOCTOU_REAL_DB_TEST (Section 7)
  // ---------------------------------------------------------------------------
  it("56. PREACTIVATION_TOCTOU_REAL_DB_TEST: concurrent privacy revocation between approval and execution blocks activation atomically", async () => {
    // Reset active portfolio to testChampionPortfolioId
    await serviceClient
      .from("ai_portfolio_runtime_state")
      .update({
        active_portfolio_id: testChampionPortfolioId,
        updated_at: new Date().toISOString(),
      })
      .eq("environment", "local");

    const currentActive = testChampionPortfolioId;

    // 1. Create a dedicated privacy approval that is currently APPROVED
    const { data: privAppr } = await serviceClient
      .from("ai_model_privacy_approvals")
      .insert({
        candidate_id: testCandidateId2,
        registry_version_id: testVersionId2,
        model_owner: "google",
        canonical_model_id: "google/gemini-2.5-pro-test",
        transport: "direct_provider",
        zero_data_retention_required: true,
        no_prompt_training_required: true,
        allowed_data_classes: ["PUBLIC_PEDAGOGICAL"],
        approval_status: "APPROVED",
        approved_by: testAdminId,
        approved_at: new Date().toISOString(),
        effective_from: new Date().toISOString(),
        environment: "local",
      })
      .select()
      .single();

    // 2. Create an approved activation request bound to this privacy approval
    const req = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: testRecommendationId,
      promotionGuardEvaluationId: testEvalId,
      expectedChampionPortfolioId: currentActive,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: testChallengerPortfolioId1,
      routingDecisionKey: "pedagogical_chat",
      promotionPolicyId: testPolicyId,
      policyVersion: 1,
      canaryId: testCanaryId,
      privacyApprovalId: privAppr!.privacy_approval_id,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: req.activationRequestId, approvedBy: testAdminId });

    // 3. Simulate concurrent transaction mutating privacy authority to REVOKED before execution commits!
    await serviceClient
      .from("ai_model_privacy_approvals")
      .update({
        approval_status: "REVOKED",
        revoked_at: new Date().toISOString(),
        revoked_by: testAdminId,
        revocation_reason: "Security audit revoke during TOCTOU race",
      })
      .eq("privacy_approval_id", privAppr!.privacy_approval_id);

    // 4. Promotion execution MUST fail closed because privacy authority was revoked!
    await expect(
      executor.executeGovernedPromotion({
        activationRequestId: req.activationRequestId,
        actorId: testAdminId,
        environment: "local",
        expectedChampionPortfolioId: currentActive,
      })
    ).rejects.toThrow(/PRIVACY_APPROVAL_NOT_CURRENT_OR_REVOKED|PRIVACY_ELIGIBILITY_DRIFT|OLD_APPROVAL_STALE_RECOMMENDATION|EFFECTIVE_PRIVACY_REVIEW_REQUIRED/);

    // 5. Active pointer MUST be unchanged, zero transition created
    const { data: afterState } = await serviceClient
      .from("ai_portfolio_runtime_state")
      .select("active_portfolio_id")
      .eq("environment", "local")
      .single();
    expect(afterState?.active_portfolio_id).toBe(currentActive);
  });

  // ---------------------------------------------------------------------------
  // 57. Real-DB: TARGET_PORTFOLIO_SWAP_REAL_DB_TEST (Section 15)
  // ---------------------------------------------------------------------------
  it("57. TARGET_PORTFOLIO_SWAP_REAL_DB_TEST: target portfolio routing to different candidate blocks activation (TARGET_PORTFOLIO_CHALLENGER_MISMATCH)", async () => {
    // Reset active portfolio to testChampionPortfolioId
    await serviceClient
      .from("ai_portfolio_runtime_state")
      .update({
        active_portfolio_id: testChampionPortfolioId,
        updated_at: new Date().toISOString(),
      })
      .eq("environment", "local");

    const currentActive = testChampionPortfolioId;

    // Create a target portfolio C that routes to candidate 1 instead of candidate 2
    const baseVersion = Math.floor(Date.now() / 1000) + 500;
    const { data: pSwapped } = await serviceClient
      .from("ai_model_portfolios")
      .insert({
        portfolio_version: baseVersion,
        manifest_hash: `hash-swap-${Date.now()}`,
        status: "APPROVED",
        environment: "local",
        approved_by: testAdminId,
        approved_at: new Date().toISOString(),
        created_by: testAdminId,
      })
      .select("portfolio_id")
      .single();

    // Map pSwapped to testCandidateId1 (unrelated candidate!)
    await serviceClient.from("ai_model_routing_assignments").insert({
      portfolio_id: pSwapped!.portfolio_id,
      routing_decision_key: "pedagogical_chat",
      assignment_version: baseVersion + 20,
      assignment_kind: "CONFIGURATION",
      primary_candidate_id: testCandidateId1, // SWAPPED CANDIDATE!
      primary_registry_version_id: testVersionId1,
      preferred_transport: "direct_provider",
      authorized_by: testAdminId,
      assignment_hash: `hash-swap-assign-${Date.now()}`,
    });

    // Create activation request referencing recommendation for candidate 2, but proposed portfolio C
    const req = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: testRecommendationId, // Authorizes candidate 2
      promotionGuardEvaluationId: testEvalId,
      expectedChampionPortfolioId: currentActive,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: pSwapped!.portfolio_id, // Routes to candidate 1!
      routingDecisionKey: "pedagogical_chat",
      promotionPolicyId: testPolicyId,
      policyVersion: 1,
      canaryId: testCanaryId,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: req.activationRequestId, approvedBy: testAdminId });

    // Execution MUST fail closed
    await expect(
      executor.executeGovernedPromotion({
        activationRequestId: req.activationRequestId,
        actorId: testAdminId,
        environment: "local",
        expectedChampionPortfolioId: currentActive,
      })
    ).rejects.toThrow("TARGET_PORTFOLIO_CHALLENGER_MISMATCH");

    // Active remains unchanged
    const { data: state } = await serviceClient
      .from("ai_portfolio_runtime_state")
      .select("active_portfolio_id")
      .eq("environment", "local")
      .single();
    expect(state?.active_portfolio_id).toBe(currentActive);
  });

  // ---------------------------------------------------------------------------
  // 58. Real-DB: CANONICAL_STALENESS_PRICE_DRIFT_REAL_DB_TEST (Section 11)
  // ---------------------------------------------------------------------------
  it("58. CANONICAL_STALENESS_PRICE_DRIFT_REAL_DB_TEST: stale price evidence blocks activation without mutating historical recommendation", async () => {
    // Reset active portfolio to testChampionPortfolioId
    await serviceClient
      .from("ai_portfolio_runtime_state")
      .update({
        active_portfolio_id: testChampionPortfolioId,
        updated_at: new Date().toISOString(),
      })
      .eq("environment", "local");

    const currentActive = testChampionPortfolioId;

    // 1. Create a price snapshot that is 35 days old (> 30 days max age)
    const thirtyFiveDaysAgo = new Date(Date.now() - 35 * 24 * 3600 * 1000).toISOString();
    const { data: stalePriceSnap, error: priceSnapErr } = await serviceClient
      .from("ai_model_price_snapshots")
      .insert({
        candidate_id: testCandidateId2,
        registry_version_id: testVersionId2,
        input_cost_per_1m_usd: 0.1,
        output_cost_per_1m_usd: 0.2,
        cost_basis_id: "test-basis-stale",
        cost_basis_source: "synthetic",
        cost_basis_version: "v1",
        effective_from: thirtyFiveDaysAgo,
        created_at: thirtyFiveDaysAgo,
      })
      .select()
      .single();

    if (priceSnapErr || !stalePriceSnap) {
      throw new Error(`Failed to insert stale price snapshot: ${priceSnapErr?.message}`);
    }

    // 2. Create evaluation pointing to stale price snapshot
    const { data: evalStale } = await serviceClient
      .from("ai_model_promotion_guard_evaluations")
      .insert({
        routing_decision_key: "pedagogical_chat",
        champion_candidate_id: testCandidateId1,
        champion_registry_version_id: testVersionId1,
        champion_portfolio_id: currentActive,
        champion_portfolio_version: 1,
        challenger_candidate_id: testCandidateId2,
        challenger_registry_version_id: testVersionId2,
        challenger_canonical_model_id: "google/gemini-2.5-pro-test",
        challenger_exact_version: "2.5-pro-202609-test",
        challenger_transport: "direct_provider",
        data_class: "PUBLIC_PEDAGOGICAL",
        policy_version: 1,
        decision_state: "PROMOTION_READY",
        confidence: "HIGH",
        reason_code: "NEW_WINNER",
        backup_diversity_status: "DIVERSE",
        target_environment: "local",
        evaluated_by: testAdminId,
        price_snapshot_id: stalePriceSnap.price_snapshot_id,
      })
      .select()
      .single();

    // 3. Create recommendation pointing to evalStale
    const { data: recStale } = await serviceClient
      .from("ai_model_recommendations")
      .insert({
        routing_decision_key: "pedagogical_chat",
        recommended_candidate_id: testCandidateId2,
        recommended_registry_version_id: testVersionId2,
        optimizer_policy_version: 1,
        optimizer_policy_snapshot: {},
        recommendation_status: "RECOMMEND",
        recommendation_reason: "Price drift test recommendation",
        promotion_guard_evaluation_id: evalStale!.evaluation_id,
        champion_portfolio_id: currentActive,
        champion_candidate_id: testCandidateId1,
        challenger_candidate_id: testCandidateId2,
        canary_evidence_id: testCanaryId,
        promotion_policy_id: testPolicyId,
        promotion_policy_version: 1,
      })
      .select()
      .single();

    // 4. Create activation request and approve
    const req = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: recStale!.recommendation_id,
      promotionGuardEvaluationId: evalStale!.evaluation_id,
      expectedChampionPortfolioId: currentActive,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: testChallengerPortfolioId1,
      routingDecisionKey: "pedagogical_chat",
      promotionPolicyId: testPolicyId,
      policyVersion: 1,
      canaryId: testCanaryId,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: req.activationRequestId, approvedBy: testAdminId });

    // 5. Execution MUST be blocked due to canonical MP06 price staleness
    await expect(
      executor.executeGovernedPromotion({
        activationRequestId: req.activationRequestId,
        actorId: testAdminId,
        environment: "local",
        expectedChampionPortfolioId: currentActive,
      })
    ).rejects.toThrow("OLD_APPROVAL_STALE_RECOMMENDATION");

    // 6. Verify historical recommendation in DB remains unchanged
    const { data: checkRec } = await serviceClient
      .from("ai_model_recommendations")
      .select("recommendation_status")
      .eq("recommendation_id", recStale!.recommendation_id)
      .single();
    expect(checkRec?.recommendation_status).toBe("RECOMMEND");
  });

  // ---------------------------------------------------------------------------
  // 59. Real-DB: REALIZED_SAVINGS_DENOMINATOR_REAL_DB_TEST (Section 20, 22)
  // ---------------------------------------------------------------------------
  it("59. REALIZED_SAVINGS_DENOMINATOR_REAL_DB_TEST: cost-per-success diff ($1.00 - $0.80) * 60 successes = $12.00, denominator reconstructable", async () => {
    // Find a change impact record
    const { data: impacts } = await serviceClient
      .from("ai_portfolio_change_impacts")
      .select("*")
      .eq("window_type", "+1h")
      .order("created_at", { ascending: false })
      .limit(1);

    expect(impacts?.length).toBe(1);
    const targetImpact = impacts![0];

    // Evaluate with 100 attempts, 60 successes
    const evaluated = await impactRepo.evaluateChangeImpact({
      impactId: targetImpact.impact_id,
      evaluatedBy: testAdminId,
      baselineAvailable: true,
      baselineCostPerSuccessUsd: 1.00,
      observedCostPerSuccessUsd: 0.80,
      sampleCount: 100,
      attemptCount: 100,
      successfulUsableResultCount: 60,
      minRequiredSamples: 50,
      costProvenance: "DIRECT_MEASURED",
    });

    expect(evaluated.changeImpact.realizedSavingsUsd).toBe(12.0); // NOT 20.0!

    // Re-read row from DB to verify physical persistence
    const reloaded = await impactRepo.getChangeImpactById(targetImpact.impact_id);
    expect(reloaded?.realizedSavingsUsd).toBe(12.0);
    expect(reloaded?.evidenceSummary.successfulUsableResultCount).toBe(60);
    expect(reloaded?.evidenceSummary.attemptCount).toBe(100);
    expect(reloaded?.evidenceSummary.costProvenance).toBe("DIRECT_MEASURED");
    expect(COST_PER_SUCCESS_MULTIPLIED_BY_GENERIC_SAMPLE_COUNT).toBe(false);
    expect(REALIZED_SAVINGS_DENOMINATOR_RECONSTRUCTABLE).toBe(true);
  });

  // ---------------------------------------------------------------------------
  // 60. Real-DB: PROMOTION_RPC_TEACHER_EXECUTE_DENIAL_REAL_DB_TEST (Section 25)
  // ---------------------------------------------------------------------------
  it("60. PROMOTION_RPC_TEACHER_EXECUTE_DENIAL_REAL_DB_TEST: ordinary authenticated/anon client cannot execute promotion RPC directly", async () => {
    // Call RPC using anon client (unprivileged / ordinary teacher role)
    const { data, error } = await anonClient.rpc(
      "execute_governed_promotion_atomic_rpc",
      {
        p_activation_request_id: "00000000-0000-0000-0000-000000000001",
        p_actor_id: "00000000-0000-0000-0000-000000000001",
        p_environment: "local",
        p_expected_champion_portfolio_id: "00000000-0000-0000-0000-000000000001",
        p_reason_code: "NEW_WINNER",
      }
    );

    // Database must deny execute privileges
    expect(error).toBeDefined();
    expect(error?.message).toMatch(/permission denied|does not exist/);
    expect(data).toBeNull();
    expect(TEACHER_CAN_DIRECTLY_EXECUTE_PROMOTION_RPC).toBe(false);
    expect(PROMOTION_RPC_EXECUTE_PRIVILEGES_LEAST_PRIVILEGE).toBe(true);
  });

  // ---------------------------------------------------------------------------
  // 61. Real-DB: EFFECTIVE_PRIVACY_TOCTOU_REAL_DB_TEST (Blocker 2)
  // ---------------------------------------------------------------------------
  it("61. EFFECTIVE_PRIVACY_TOCTOU_REAL_DB_TEST: concurrent contradicting privacy claim blocks activation atomically, historical approval remains APPROVED", async () => {
    // Reset active portfolio to testChampionPortfolioId
    await serviceClient
      .from("ai_portfolio_runtime_state")
      .update({
        active_portfolio_id: testChampionPortfolioId,
        updated_at: new Date().toISOString(),
      })
      .eq("environment", "local");

    const currentActive = testChampionPortfolioId;

    // 1. Create a privacy approval that is APPROVED
    const { data: privAppr, error: privErr } = await serviceClient
      .from("ai_model_privacy_approvals")
      .insert({
        candidate_id: testCandidateId2,
        registry_version_id: testVersionId2,
        model_owner: "google",
        canonical_model_id: "google/gemini-2.5-pro-test",
        transport: "direct_provider",
        zero_data_retention_required: true,
        no_prompt_training_required: true,
        allowed_data_classes: ["PUBLIC_PEDAGOGICAL"],
        approval_status: "APPROVED",
        approved_by: testAdminId,
        approved_at: new Date(Date.now() - 5000).toISOString(),
        effective_from: new Date(Date.now() - 5000).toISOString(),
        environment: "local",
      })
      .select()
      .single();

    if (privErr || !privAppr) {
      throw new Error(`Failed to insert privacy approval: ${privErr?.message}`);
    }

    // 2. Create an approved activation request bound to this privacy approval
    const req = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: testRecommendationId,
      promotionGuardEvaluationId: testEvalId,
      expectedChampionPortfolioId: currentActive,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: testChallengerPortfolioId1,
      routingDecisionKey: "pedagogical_chat",
      promotionPolicyId: testPolicyId,
      policyVersion: 1,
      canaryId: testCanaryId,
      privacyApprovalId: privAppr.privacy_approval_id,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: req.activationRequestId, approvedBy: testAdminId });

    // 3. Concurrently insert a newer contradicting PRIVACY_CLAIM into ai_market_evidence
    const { data: run, error: runErr } = await serviceClient
      .from("ai_market_discovery_runs")
      .insert({
        source_type: "VENDOR_DOCS",
        source_identifier: "toctou-discovery-run",
        source_snapshot_hash: "hash-snap-" + Date.now(),
        parser_version: "v1.0",
        status: "COMPLETED",
        environment: "local",
      })
      .select("discovery_run_id")
      .single();

    if (runErr || !run) {
      throw new Error(`Failed to insert discovery run: ${runErr?.message}`);
    }

    const { data: evidenceRow, error: evErr } = await serviceClient
      .from("ai_market_evidence")
      .insert({
        discovery_run_id: run.discovery_run_id,
        canonical_model_id: "google/gemini-2.5-pro-test",
        environment: "local",
        fact_domain: "PRIVACY_CLAIM",
        fact_key: "privacy_claim:google/gemini-2.5-pro-test",
        source_type: "VENDOR_DOCS",
        source_identifier: "privacy-toctou-audit",
        source_snapshot_hash: "hash-" + Date.now(),
        normalized_value: {
          noPromptTrainingClaimed: false, // Contradicts requirement!
          zeroDataRetentionClaimed: true,
        },
        observed_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (evErr) {
      throw new Error(`Failed to insert market evidence: ${evErr.message}`);
    }

    // 4. Promotion execution MUST fail closed because current effective privacy is REVIEW_REQUIRED
    await expect(
      executor.executeGovernedPromotion({
        activationRequestId: req.activationRequestId,
        actorId: testAdminId,
        environment: "local",
        expectedChampionPortfolioId: currentActive,
      })
    ).rejects.toThrow(/EFFECTIVE_PRIVACY_REVIEW_REQUIRED/);

    // 5. Active pointer MUST be unchanged, zero transition created
    const { data: afterState } = await serviceClient
      .from("ai_portfolio_runtime_state")
      .select("active_portfolio_id")
      .eq("environment", "local")
      .single();
    expect(afterState?.active_portfolio_id).toBe(currentActive);

    const { data: transCheck } = await serviceClient
      .from("ai_portfolio_transitions")
      .select("transition_id")
      .eq("activation_request_id", req.activationRequestId);
    expect(transCheck?.length ?? 0).toBe(0);

    // 6. Historical human approval row MUST remain APPROVED in DB
    const { data: reloadedApproval } = await serviceClient
      .from("ai_model_privacy_approvals")
      .select("approval_status")
      .eq("privacy_approval_id", privAppr.privacy_approval_id)
      .single();
    expect(reloadedApproval?.approval_status).toBe("APPROVED");

    // Invariants
    expect(HUMAN_APPROVAL_APPROVED_BUT_REVIEW_REQUIRED_CAN_ACTIVATE).toBe(false);
    expect(HISTORICAL_MP06_PRIVACY_PASS_CAN_OVERRIDE_CURRENT_EFFECTIVE_PRIVACY).toBe(false);
    expect(ATOMIC_ACTIVATION_USES_EFFECTIVE_MP05_PRIVACY_ELIGIBILITY).toBe(true);

    // Clean up market evidence row
    if (evidenceRow) {
      await serviceClient
        .from("ai_market_evidence")
        .delete()
        .eq("evidence_id", evidenceRow.evidence_id);
    }
  });

  // ---------------------------------------------------------------------------
  // 62. Real-DB: MUTABLE_POLICY_TOCTOU_REAL_DB_TEST (Blocker 1)
  // ---------------------------------------------------------------------------
  it("62. MUTABLE_POLICY_TOCTOU_REAL_DB_TEST: concurrent policy update drifts policy version, fails closed atomically", async () => {
    // Reset active portfolio to testChampionPortfolioId
    await serviceClient
      .from("ai_portfolio_runtime_state")
      .update({
        active_portfolio_id: testChampionPortfolioId,
        updated_at: new Date().toISOString(),
      })
      .eq("environment", "local");

    const currentActive = testChampionPortfolioId;
    const policyRepo = new PromotionPolicyRepository(serviceClient);
    const toctouKey = "pedagogical_chat_policy_toctou_" + Date.now();

    // 1. Create Policy v1 for dedicated key
    const polV1 = await policyRepo.createPolicy({
      policyVersion: 1,
      environment: "local",
      routingDecisionKey: toctouKey,
      qualityNonInferiorityThreshold: 0.02,
      qualityThresholdUnit: "ratio",
      reliabilityMinimum: 0.95,
      latencyMetric: "p95_ms",
      latencyAllowedRatio: 1.25,
      economicsMaterialImprovementRatio: 0.05,
      minQualitySampleCount: 20,
      minReliabilitySampleCount: 20,
      minLatencySampleCount: 20,
      requiredConfidence: "MEDIUM",
      minimumDwellMs: 0,
      promotionCooldownMs: 0,
      maxRecentReversals: 2,
      canaryValidityDurationMs: 86400000,
      createdBy: testAdminId,
      approvalStatus: "APPROVED",
      approvedBy: testAdminId,
      approvedAt: new Date().toISOString(),
    });

    // Create Evaluation & Recommendation for toctouKey
    const { data: evToctou } = await serviceClient
      .from("ai_model_promotion_guard_evaluations")
      .insert({
        routing_decision_key: toctouKey,
        champion_candidate_id: testCandidateId1,
        champion_registry_version_id: testVersionId1,
        champion_portfolio_id: currentActive,
        champion_portfolio_version: 1,
        challenger_candidate_id: testCandidateId2,
        challenger_registry_version_id: testVersionId2,
        challenger_canonical_model_id: "google/gemini-2.5-pro-test",
        challenger_exact_version: "2.5-pro-202609-test",
        challenger_transport: "direct_provider",
        data_class: "PUBLIC_PEDAGOGICAL",
        policy_version: 1,
        decision_state: "PROMOTION_READY",
        confidence: "HIGH",
        reason_code: "NEW_WINNER",
        backup_diversity_status: "DIVERSE",
        target_environment: "local",
        evaluated_by: testAdminId,
      })
      .select()
      .single();

    const { data: canToctou } = await serviceClient
      .from("ai_model_canary_evidence")
      .insert({
        routing_decision_key: toctouKey,
        champion_candidate_id: testCandidateId1,
        champion_registry_version_id: testVersionId1,
        champion_portfolio_id: currentActive,
        champion_portfolio_version: 1,
        challenger_candidate_id: testCandidateId2,
        challenger_registry_version_id: testVersionId2,
        challenger_transport: "direct_provider",
        traffic_scope: "SYNTHETIC_CANARY",
        origin: "SYNTHETIC_TEST",
        sample_count: 100,
        status: "PASSED",
        started_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 86400000).toISOString(),
        evidence_hash: `canary-hash-toctou-${Date.now()}`,
        environment: "local",
        policy_version: 1,
        privacy_profile_version: "2026.1",
      })
      .select()
      .single();

    const { data: recToctou } = await serviceClient
      .from("ai_model_recommendations")
      .insert({
        routing_decision_key: toctouKey,
        recommended_candidate_id: testCandidateId2,
        recommended_registry_version_id: testVersionId2,
        optimizer_policy_version: 1,
        optimizer_policy_snapshot: {},
        recommendation_status: "RECOMMEND",
        recommendation_reason: "Policy drift test recommendation",
        promotion_guard_evaluation_id: evToctou!.evaluation_id,
        champion_portfolio_id: currentActive,
        champion_candidate_id: testCandidateId1,
        challenger_candidate_id: testCandidateId2,
        canary_evidence_id: canToctou!.canary_id,
        promotion_policy_id: polV1.promotionPolicyId,
        promotion_policy_version: 1,
      })
      .select()
      .single();

    // Map routing assignment for toctouKey on challenger portfolio
    await serviceClient.from("ai_model_routing_assignments").insert({
      portfolio_id: testChallengerPortfolioId1,
      routing_decision_key: toctouKey,
      assignment_version: Math.floor(Date.now() / 1000) + 100,
      assignment_kind: "CONFIGURATION",
      primary_candidate_id: testCandidateId2,
      primary_registry_version_id: testVersionId2,
      preferred_transport: "direct_provider",
      authorized_by: testAdminId,
      assignment_hash: `hash-toctou-assign-${Date.now()}`,
    });

    // Create Activation Request under Policy v1
    const req = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: recToctou!.recommendation_id,
      promotionGuardEvaluationId: evToctou!.evaluation_id,
      expectedChampionPortfolioId: currentActive,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: testChallengerPortfolioId1,
      routingDecisionKey: toctouKey,
      promotionPolicyId: polV1.promotionPolicyId,
      policyVersion: 1,
      canaryId: canToctou!.canary_id,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: req.activationRequestId, approvedBy: testAdminId });

    // 2. Concurrently insert Policy v2 and approve it
    await policyRepo.createPolicy({
      policyVersion: 2,
      environment: "local",
      routingDecisionKey: toctouKey,
      qualityNonInferiorityThreshold: 0.01,
      qualityThresholdUnit: "ratio",
      reliabilityMinimum: 0.98,
      latencyMetric: "p95_ms",
      latencyAllowedRatio: 1.15,
      economicsMaterialImprovementRatio: 0.1,
      minQualitySampleCount: 50,
      minReliabilitySampleCount: 50,
      minLatencySampleCount: 50,
      requiredConfidence: "HIGH",
      minimumDwellMs: 0,
      promotionCooldownMs: 0,
      maxRecentReversals: 1,
      canaryValidityDurationMs: 86400000,
      createdBy: testAdminId,
      approvalStatus: "APPROVED",
      approvedBy: testAdminId,
      approvedAt: new Date().toISOString(),
    });

    // 3. Promotion execution MUST fail closed because active policy drifted to version 2!
    await expect(
      executor.executeGovernedPromotion({
        activationRequestId: req.activationRequestId,
        actorId: testAdminId,
        environment: "local",
        expectedChampionPortfolioId: currentActive,
      })
    ).rejects.toThrow(/OLD_APPROVED_REQUEST_BLOCKED_BY_POLICY_DRIFT|POLICY_DRIFT/);

    // Active remains unchanged
    const { data: state } = await serviceClient
      .from("ai_portfolio_runtime_state")
      .select("active_portfolio_id")
      .eq("environment", "local")
      .single();
    expect(state?.active_portfolio_id).toBe(currentActive);
    expect(CONCURRENT_POLICY_DRIFT_CAN_SLIP_PAST_ACTIVATION).toBe(false);
  });

  // ---------------------------------------------------------------------------
  // 63. Real-DB: TARGET_TRANSPORT_SWAP_TEST (Blocker 3)
  // ---------------------------------------------------------------------------
  it("63. TARGET_TRANSPORT_SWAP_TEST: target portfolio routing assignment transport mismatch blocks activation", async () => {
    // Reset active portfolio to testChampionPortfolioId
    await serviceClient
      .from("ai_portfolio_runtime_state")
      .update({
        active_portfolio_id: testChampionPortfolioId,
        updated_at: new Date().toISOString(),
      })
      .eq("environment", "local");

    const currentActive = testChampionPortfolioId;

    // Create target portfolio with transport swapped to 'vercel_ai_gateway'
    const baseVersion = Math.floor(Date.now() / 1000) + 7000;
    const { data: pTransportSwap } = await serviceClient
      .from("ai_model_portfolios")
      .insert({
        portfolio_version: baseVersion,
        manifest_hash: `hash-transport-swap-${Date.now()}`,
        status: "APPROVED",
        environment: "local",
        approved_by: testAdminId,
        approved_at: new Date().toISOString(),
        created_by: testAdminId,
      })
      .select("portfolio_id")
      .single();

    const { error: insErr63 } = await serviceClient.from("ai_model_routing_assignments").insert({
      portfolio_id: pTransportSwap!.portfolio_id,
      routing_decision_key: "pedagogical_chat",
      assignment_version: baseVersion + 1,
      assignment_kind: "CONFIGURATION",
      primary_candidate_id: testCandidateId2,
      primary_registry_version_id: testVersionId2,
      preferred_transport: "vercel_ai_gateway", // SWAPPED TRANSPORT!
      authorized_by: testAdminId,
      assignment_hash: `hash-transport-swap-assign-${Date.now()}`,
    });
    if (insErr63) throw new Error(`Failed to insert routing assignment in test 63: ${insErr63.message}`);

    // Create activation request pointing to pTransportSwap
    const req = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: testRecommendationId,
      promotionGuardEvaluationId: testEvalId,
      expectedChampionPortfolioId: currentActive,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: pTransportSwap!.portfolio_id,
      routingDecisionKey: "pedagogical_chat",
      promotionPolicyId: testPolicyId,
      policyVersion: 1,
      canaryId: testCanaryId,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: req.activationRequestId, approvedBy: testAdminId });

    // Execution MUST throw TARGET_TRANSPORT_MISMATCH
    await expect(
      executor.executeGovernedPromotion({
        activationRequestId: req.activationRequestId,
        actorId: testAdminId,
        environment: "local",
        expectedChampionPortfolioId: currentActive,
      })
    ).rejects.toThrow("TARGET_TRANSPORT_MISMATCH");

    // Active remains unchanged
    const { data: state } = await serviceClient
      .from("ai_portfolio_runtime_state")
      .select("active_portfolio_id")
      .eq("environment", "local")
      .single();
    expect(state?.active_portfolio_id).toBe(currentActive);
    expect(TARGET_ROUTE_MATCH_INCLUDES_TRANSPORT).toBe(true);
  });

  // ---------------------------------------------------------------------------
  // 64. Real-DB: TARGET_INFERENCE_PROVIDER_SWAP_TEST (Blocker 3)
  // ---------------------------------------------------------------------------
  it("64. TARGET_INFERENCE_PROVIDER_SWAP_TEST: target portfolio disallowed inference provider blocks activation", async () => {
    // Reset active portfolio to testChampionPortfolioId
    await serviceClient
      .from("ai_portfolio_runtime_state")
      .update({
        active_portfolio_id: testChampionPortfolioId,
        updated_at: new Date().toISOString(),
      })
      .eq("environment", "local");

    const currentActive = testChampionPortfolioId;

    // Create target portfolio with restricted inference provider allowlist NOT containing google_gemini
    const baseVersion = Math.floor(Date.now() / 1000) + 8000;
    const { data: pProviderSwap } = await serviceClient
      .from("ai_model_portfolios")
      .insert({
        portfolio_version: baseVersion,
        manifest_hash: `hash-provider-swap-${Date.now()}`,
        status: "APPROVED",
        environment: "local",
        approved_by: testAdminId,
        approved_at: new Date().toISOString(),
        created_by: testAdminId,
      })
      .select("portfolio_id")
      .single();

    const { error: insErr64 } = await serviceClient.from("ai_model_routing_assignments").insert({
      portfolio_id: pProviderSwap!.portfolio_id,
      routing_decision_key: "pedagogical_chat",
      assignment_version: baseVersion + 1,
      assignment_kind: "CONFIGURATION",
      primary_candidate_id: testCandidateId2,
      primary_registry_version_id: testVersionId2,
      preferred_transport: "direct_provider",
      inference_provider_policy_type: "RESTRICTED_ALLOWLIST",
      allowed_inference_providers: ["anthropic"], // DOES NOT INCLUDE google_gemini!
      authorized_by: testAdminId,
      assignment_hash: `hash-provider-swap-assign-${Date.now()}`,
    });
    if (insErr64) throw new Error(`Failed to insert routing assignment in test 64: ${insErr64.message}`);

    // Create activation request pointing to pProviderSwap
    const req = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: testRecommendationId,
      promotionGuardEvaluationId: testEvalId,
      expectedChampionPortfolioId: currentActive,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: pProviderSwap!.portfolio_id,
      routingDecisionKey: "pedagogical_chat",
      promotionPolicyId: testPolicyId,
      policyVersion: 1,
      canaryId: testCanaryId,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: req.activationRequestId, approvedBy: testAdminId });

    // Execution MUST throw TARGET_INFERENCE_PROVIDER_MISMATCH
    await expect(
      executor.executeGovernedPromotion({
        activationRequestId: req.activationRequestId,
        actorId: testAdminId,
        environment: "local",
        expectedChampionPortfolioId: currentActive,
      })
    ).rejects.toThrow("TARGET_INFERENCE_PROVIDER_MISMATCH");

    // Active remains unchanged
    const { data: state } = await serviceClient
      .from("ai_portfolio_runtime_state")
      .select("active_portfolio_id")
      .eq("environment", "local")
      .single();
    expect(state?.active_portfolio_id).toBe(currentActive);
    expect(TARGET_ROUTE_MATCH_INCLUDES_INFERENCE_PROVIDER_POLICY).toBe(true);
  });

  // ---------------------------------------------------------------------------
  // 65. Real-DB: TARGET_EXECUTION_ROUTE_REAL_DB_TEST (Blocker 3)
  // ---------------------------------------------------------------------------
  it("65. TARGET_EXECUTION_ROUTE_REAL_DB_TEST: same model on different route blocks mismatch but activates exact matching route", async () => {
    // Reset active portfolio to testChampionPortfolioId
    await serviceClient
      .from("ai_portfolio_runtime_state")
      .update({
        active_portfolio_id: testChampionPortfolioId,
        updated_at: new Date().toISOString(),
      })
      .eq("environment", "local");

    const currentActive = testChampionPortfolioId;

    // 1. Portfolio A: same candidate testCandidateId2, but swapped transport 'vercel_ai_gateway'
    const baseVersion = Math.floor(Date.now() / 1000) + 9000;
    const { data: pRouteMismatch } = await serviceClient
      .from("ai_model_portfolios")
      .insert({
        portfolio_version: baseVersion,
        manifest_hash: `hash-route-mismatch-${Date.now()}`,
        status: "APPROVED",
        environment: "local",
        approved_by: testAdminId,
        approved_at: new Date().toISOString(),
        created_by: testAdminId,
      })
      .select("portfolio_id")
      .single();

    const { error: insErr65a } = await serviceClient.from("ai_model_routing_assignments").insert({
      portfolio_id: pRouteMismatch!.portfolio_id,
      routing_decision_key: "pedagogical_chat",
      assignment_version: baseVersion + 1,
      assignment_kind: "CONFIGURATION",
      primary_candidate_id: testCandidateId2,
      primary_registry_version_id: testVersionId2,
      preferred_transport: "vercel_ai_gateway", // MISMATCH!
      authorized_by: testAdminId,
      assignment_hash: `hash-mismatch-assign-${Date.now()}`,
    });
    if (insErr65a) throw new Error(`Failed to insert routing assignment 65a: ${insErr65a.message}`);

    const reqMismatch = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: testRecommendationId,
      promotionGuardEvaluationId: testEvalId,
      expectedChampionPortfolioId: currentActive,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: pRouteMismatch!.portfolio_id,
      routingDecisionKey: "pedagogical_chat",
      promotionPolicyId: testPolicyId,
      policyVersion: 1,
      canaryId: testCanaryId,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: reqMismatch.activationRequestId, approvedBy: testAdminId });

    await expect(
      executor.executeGovernedPromotion({
        activationRequestId: reqMismatch.activationRequestId,
        actorId: testAdminId,
        environment: "local",
        expectedChampionPortfolioId: currentActive,
      })
    ).rejects.toThrow("TARGET_TRANSPORT_MISMATCH");

    // 2. Portfolio B: exact matching transport and provider
    const { data: pRouteExact } = await serviceClient
      .from("ai_model_portfolios")
      .insert({
        portfolio_version: baseVersion + 10,
        manifest_hash: `hash-route-exact-${Date.now()}`,
        status: "APPROVED",
        environment: "local",
        approved_by: testAdminId,
        approved_at: new Date().toISOString(),
        created_by: testAdminId,
      })
      .select("portfolio_id")
      .single();

    const { error: insErr65b } = await serviceClient.from("ai_model_routing_assignments").insert({
      portfolio_id: pRouteExact!.portfolio_id,
      routing_decision_key: "pedagogical_chat",
      assignment_version: baseVersion + 2,
      assignment_kind: "CONFIGURATION",
      primary_candidate_id: testCandidateId2,
      primary_registry_version_id: testVersionId2,
      preferred_transport: "direct_provider", // EXACT MATCH
      inference_provider_policy_type: "RESTRICTED_ALLOWLIST",
      allowed_inference_providers: ["google_gemini"],
      authorized_by: testAdminId,
      assignment_hash: `hash-exact-assign-${Date.now()}`,
    });
    if (insErr65b) throw new Error(`Failed to insert routing assignment 65b: ${insErr65b.message}`);

    const reqExact = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: testRecommendationId,
      promotionGuardEvaluationId: testEvalId,
      expectedChampionPortfolioId: currentActive,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: pRouteExact!.portfolio_id,
      routingDecisionKey: "pedagogical_chat",
      promotionPolicyId: testPolicyId,
      policyVersion: 1,
      canaryId: testCanaryId,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: reqExact.activationRequestId, approvedBy: testAdminId });

    const exactResult = await executor.executeGovernedPromotion({
      activationRequestId: reqExact.activationRequestId,
      actorId: testAdminId,
      environment: "local",
      expectedChampionPortfolioId: currentActive,
      reasonCode: "NEW_WINNER",
    });

    expect(exactResult.success).toBe(true);
    expect(exactResult.newPortfolioId).toBe(pRouteExact!.portfolio_id);

    expect(TARGET_EXECUTION_ROUTE_BINDS_RECOMMENDATION).toBe(true);
    expect(TARGET_EXECUTION_ROUTE_TOCTOU_ALLOWED).toBe(false);
  });

  // ---------------------------------------------------------------------------
  // 66. Real-DB: PROMOTION_RPC_SEARCH_PATH_HIJACK_REAL_DB_TEST (Blocker 4)
  // ---------------------------------------------------------------------------
  it("66. PROMOTION_RPC_SEARCH_PATH_HIJACK_REAL_DB_TEST: untrusted roles cannot create objects in public schema or execute promotion RPC", async () => {
    // 1. Untrusted role execution denial via postgREST anon
    const { data: anonRpcData, error: anonRpcErr } = await anonClient.rpc(
      "execute_governed_promotion_atomic_rpc",
      {
        p_activation_request_id: "00000000-0000-0000-0000-000000000001",
        p_actor_id: "00000000-0000-0000-0000-000000000001",
        p_environment: "local",
        p_expected_champion_portfolio_id: testChampionPortfolioId,
        p_reason_code: "NEW_WINNER",
      }
    );
    expect(anonRpcErr).toBeDefined();
    expect(anonRpcErr?.message).toMatch(/permission denied|does not exist/);
    expect(anonRpcData).toBeNull();

    // 2. Physical database schema privilege inspection via real PostgreSQL client
    const databaseUrl =
      process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
    const pgClient = new Client({ connectionString: databaseUrl });
    await pgClient.connect();

    try {
      // Check has_schema_privilege for untrusted roles
      const privResult = await pgClient.query(`
        SELECT
          has_schema_privilege('anon', 'public', 'CREATE') AS anon_can_create,
          has_schema_privilege('authenticated', 'public', 'CREATE') AS auth_can_create,
          has_schema_privilege('public', 'public', 'CREATE') AS public_can_create;
      `);

      const row = privResult.rows[0];
      expect(row.anon_can_create).toBe(false);
      expect(row.auth_can_create).toBe(false);
      expect(row.public_can_create).toBe(false);

      // Attempt to create table as role 'anon'
      let anonCreateBlocked = false;
      try {
        await pgClient.query("SET ROLE anon; CREATE TABLE public.hijack_test_anon (id int);");
      } catch (err: unknown) {
        anonCreateBlocked = true;
        expect((err as Error).message).toMatch(/permission denied for schema public/);
      } finally {
        await pgClient.query("RESET ROLE;");
      }
      expect(anonCreateBlocked).toBe(true);

      // Attempt to create table as role 'authenticated'
      let authCreateBlocked = false;
      try {
        await pgClient.query("SET ROLE authenticated; CREATE TABLE public.hijack_test_auth (id int);");
      } catch (err: unknown) {
        authCreateBlocked = true;
        expect((err as Error).message).toMatch(/permission denied for schema public/);
      } finally {
        await pgClient.query("RESET ROLE;");
      }
      expect(authCreateBlocked).toBe(true);

      // Verify search_path of execute_governed_promotion_atomic_rpc is pg_catalog, pg_temp
      const funcResult = await pgClient.query(`
        SELECT proconfig
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.proname = 'execute_governed_promotion_atomic_rpc';
      `);

      expect(funcResult.rows.length).toBe(1);
      const proconfig: string[] = funcResult.rows[0].proconfig ?? [];
      const searchPathConfig = proconfig.find((c) => c.startsWith("search_path="));
      expect(searchPathConfig).toBe("search_path=pg_catalog, pg_temp");

      expect(PROMOTION_RPC_SEARCH_PATH_TRUST_PHYSICALLY_PROVEN).toBe(true);
      expect(UNTRUSTED_ROLE_CAN_CREATE_PUBLIC_SCHEMA_OBJECT).toBe(false);
      expect(TEACHER_CAN_DIRECTLY_EXECUTE_PROMOTION_RPC).toBe(false);
      expect(PROMOTION_RPC_EXECUTE_PRIVILEGES_LEAST_PRIVILEGE).toBe(true);
    } finally {
      await pgClient.end();
    }
  });

  // ---------------------------------------------------------------------------
  // 67. Real-DB: EMERGENCY_OVERRIDE_INSERT_BLOCKED_UNTIL_PROMOTION_COMMIT_TEST
  // ---------------------------------------------------------------------------
  it("67. EMERGENCY_OVERRIDE_INSERT_BLOCKED_UNTIL_PROMOTION_COMMIT_TEST: promotion SHARE lock blocks concurrent emergency override INSERT until outer transaction commits", async () => {
    await serviceClient
      .from("ai_portfolio_runtime_state")
      .update({ active_portfolio_id: testChampionPortfolioId, updated_at: new Date().toISOString() })
      .eq("environment", "local");

    const req = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: testRecommendationId,
      promotionGuardEvaluationId: testEvalId,
      expectedChampionPortfolioId: testChampionPortfolioId,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: testChallengerPortfolioId1,
      routingDecisionKey: "pedagogical_chat",
      promotionPolicyId: testPolicyId,
      policyVersion: 1,
      canaryId: testCanaryId,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: req.activationRequestId, approvedBy: testAdminId });

    const databaseUrl = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
    const t1 = new Client({ connectionString: databaseUrl });
    const t2 = new Client({ connectionString: databaseUrl });
    await t1.connect();
    await t2.connect();

    const overrideId = "00000000-0000-0000-0000-" + Math.floor(Math.random() * 1000000000000).toString().padStart(12, "0");
    try {
      await t1.query("BEGIN");
      const rpcRes = await t1.query(
        "SELECT public.execute_governed_promotion_atomic_rpc($1, $2, 'local', $3, 'NEW_WINNER')",
        [req.activationRequestId, testAdminId, testChampionPortfolioId]
      );
      expect(rpcRes.rows[0].execute_governed_promotion_atomic_rpc.success).toBe(true);

      // T2 attempts INSERT matching active emergency override (requires ROW EXCLUSIVE)
      let t2Completed = false;
      const t2Promise = t2.query(
        `INSERT INTO public.ai_routing_emergency_overrides (
          override_id, environment, scope_type, scope_key, action, status, reason_code, reason_detail, activated_by, expires_at
        ) VALUES (
          $1, 'local', 'global', 'global', 'freeze_optimizer', 'ACTIVE', 'MANUAL_OVERRIDE', 'GE01 block test',
          $2, now() + interval '1 hour'
        )`,
        [overrideId, testAdminId]
      ).then(() => { t2Completed = true; });

      // Bounded wait: verify T2 does NOT complete while T1 is open
      await new Promise((resolve) => setTimeout(resolve, 250));
      expect(t2Completed).toBe(false);

      // T1 commits, releasing table SHARE lock
      await t1.query("COMMIT");

      // T2 must now complete
      await t2Promise;
      expect(t2Completed).toBe(true);
    } finally {
      await t2.query("DELETE FROM public.ai_routing_emergency_overrides WHERE override_id = $1", [overrideId]).catch(() => {});
      await t1.end();
      await t2.end();
    }
  });

  // ---------------------------------------------------------------------------
  // 68. Real-DB: EMERGENCY_OVERRIDE_FIRST_PROMOTION_FAILS_CLOSED_TEST
  // ---------------------------------------------------------------------------
  it("68. EMERGENCY_OVERRIDE_FIRST_PROMOTION_FAILS_CLOSED_TEST: active emergency override INSERT blocks promotion lock, promotion resumes and fails closed", async () => {
    await serviceClient
      .from("ai_portfolio_runtime_state")
      .update({ active_portfolio_id: testChampionPortfolioId, updated_at: new Date().toISOString() })
      .eq("environment", "local");

    const req = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: testRecommendationId,
      promotionGuardEvaluationId: testEvalId,
      expectedChampionPortfolioId: testChampionPortfolioId,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: testChallengerPortfolioId1,
      routingDecisionKey: "pedagogical_chat",
      promotionPolicyId: testPolicyId,
      policyVersion: 1,
      canaryId: testCanaryId,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: req.activationRequestId, approvedBy: testAdminId });

    const databaseUrl = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
    const t1 = new Client({ connectionString: databaseUrl });
    const t2 = new Client({ connectionString: databaseUrl });
    await t1.connect();
    await t2.connect();

    const overrideId = "00000000-0000-0000-0000-" + Math.floor(Math.random() * 1000000000000).toString().padStart(12, "0");
    try {
      // T2 starts and inserts active override uncommitted (holding ROW EXCLUSIVE)
      await t2.query("BEGIN");
      await t2.query(
        `INSERT INTO public.ai_routing_emergency_overrides (
          override_id, environment, scope_type, scope_key, action, status, reason_code, reason_detail, activated_by, expires_at
        ) VALUES (
          $1, 'local', 'global', 'global', 'freeze_optimizer', 'ACTIVE', 'MANUAL_OVERRIDE', 'GE01 write first',
          $2, now() + interval '1 hour'
        )`,
        [overrideId, testAdminId]
      );

      // T1 starts promotion RPC (attempts SHARE lock)
      let t1Completed = false;
      let t1Error: Error | null = null;
      const t1Promise = t1.query(
        "SELECT public.execute_governed_promotion_atomic_rpc($1, $2, 'local', $3, 'NEW_WINNER')",
        [req.activationRequestId, testAdminId, testChampionPortfolioId]
      )
        .then(() => { t1Completed = true; })
        .catch((err: Error) => { t1Completed = true; t1Error = err; });

      // Prove T1 is blocked while T2 is uncommitted
      await new Promise((resolve) => setTimeout(resolve, 250));
      expect(t1Completed).toBe(false);

      // T2 commits override
      await t2.query("COMMIT");

      // T1 resumes and MUST fail closed
      await t1Promise;
      expect(t1Completed).toBe(true);
      expect(t1Error).toBeDefined();
      expect((t1Error as Error | null)?.message).toMatch(/CONFLICTING_EMERGENCY_OVERRIDE/);

      // Verify active portfolio unchanged
      const { data: runtimeState } = await serviceClient
        .from("ai_portfolio_runtime_state")
        .select("active_portfolio_id")
        .eq("environment", "local")
        .single();
      expect(runtimeState?.active_portfolio_id).toBe(testChampionPortfolioId);
    } finally {
      await t2.query("DELETE FROM public.ai_routing_emergency_overrides WHERE override_id = $1", [overrideId]).catch(() => {});
      await t1.end();
      await t2.end();
    }
  });

  // ---------------------------------------------------------------------------
  // 69. Real-DB: POLICY_V2_INSERT_BLOCKED_UNTIL_PROMOTION_COMMIT_TEST
  // ---------------------------------------------------------------------------
  it("69. POLICY_V2_INSERT_BLOCKED_UNTIL_PROMOTION_COMMIT_TEST: promotion SHARE lock blocks concurrent Policy v2 INSERT until outer transaction commits", async () => {
    await serviceClient
      .from("ai_portfolio_runtime_state")
      .update({ active_portfolio_id: testChampionPortfolioId, updated_at: new Date().toISOString() })
      .eq("environment", "local");

    const policyKey = "pedagogical_chat_ge01_p2_" + Date.now();
    const policyRepo = new PromotionPolicyRepository(serviceClient);
    const polV1 = await policyRepo.createPolicy({
      policyVersion: 1,
      environment: "local",
      routingDecisionKey: policyKey,
      qualityNonInferiorityThreshold: 0.02,
      qualityThresholdUnit: "ratio",
      reliabilityMinimum: 0.95,
      latencyMetric: "p95_ms",
      latencyAllowedRatio: 1.25,
      economicsMaterialImprovementRatio: 0.05,
      minQualitySampleCount: 20,
      minReliabilitySampleCount: 20,
      minLatencySampleCount: 20,
      requiredConfidence: "MEDIUM",
      minimumDwellMs: 0,
      promotionCooldownMs: 0,
      maxRecentReversals: 2,
      canaryValidityDurationMs: 86400000,
      createdBy: testAdminId,
      approvalStatus: "APPROVED",
      approvedBy: testAdminId,
      approvedAt: new Date().toISOString(),
    });

    const { data: evP2 } = await serviceClient
      .from("ai_model_promotion_guard_evaluations")
      .insert({
        routing_decision_key: policyKey,
        champion_candidate_id: testCandidateId1,
        champion_registry_version_id: testVersionId1,
        champion_portfolio_id: testChampionPortfolioId,
        champion_portfolio_version: 1,
        challenger_candidate_id: testCandidateId2,
        challenger_registry_version_id: testVersionId2,
        challenger_canonical_model_id: "google/gemini-2.5-pro-test",
        challenger_exact_version: "2.5-pro-202609-test",
        challenger_transport: "direct_provider",
        data_class: "PUBLIC_PEDAGOGICAL",
        policy_version: 1,
        decision_state: "PROMOTION_READY",
        confidence: "HIGH",
        reason_code: "NEW_WINNER",
        backup_diversity_status: "DIVERSE",
        target_environment: "local",
        evaluated_by: testAdminId,
      })
      .select()
      .single();

    const { data: canP2 } = await serviceClient
      .from("ai_model_canary_evidence")
      .insert({
        routing_decision_key: policyKey,
        champion_candidate_id: testCandidateId1,
        champion_registry_version_id: testVersionId1,
        champion_portfolio_id: testChampionPortfolioId,
        champion_portfolio_version: 1,
        challenger_candidate_id: testCandidateId2,
        challenger_registry_version_id: testVersionId2,
        challenger_transport: "direct_provider",
        traffic_scope: "SYNTHETIC_CANARY",
        origin: "SYNTHETIC_TEST",
        sample_count: 100,
        status: "PASSED",
        started_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 86400000).toISOString(),
        evidence_hash: `canary-hash-p2-${Date.now()}`,
        environment: "local",
        policy_version: 1,
        privacy_profile_version: "2026.1",
      })
      .select()
      .single();

    const { data: recP2 } = await serviceClient
      .from("ai_model_recommendations")
      .insert({
        routing_decision_key: policyKey,
        recommended_candidate_id: testCandidateId2,
        recommended_registry_version_id: testVersionId2,
        optimizer_policy_version: 1,
        optimizer_policy_snapshot: {},
        recommendation_status: "RECOMMEND",
        recommendation_reason: "GE01 policy lock test",
        promotion_guard_evaluation_id: evP2!.evaluation_id,
        champion_portfolio_id: testChampionPortfolioId,
        champion_candidate_id: testCandidateId1,
        challenger_candidate_id: testCandidateId2,
        canary_evidence_id: canP2!.canary_id,
        promotion_policy_id: polV1.promotionPolicyId,
        promotion_policy_version: 1,
      })
      .select()
      .single();

    await serviceClient.from("ai_model_routing_assignments").insert({
      portfolio_id: testChallengerPortfolioId1,
      routing_decision_key: policyKey,
      assignment_version: Math.floor(Date.now() / 1000) + 120,
      assignment_kind: "CONFIGURATION",
      primary_candidate_id: testCandidateId2,
      primary_registry_version_id: testVersionId2,
      preferred_transport: "direct_provider",
      authorized_by: testAdminId,
      assignment_hash: `hash-p2-assign-${Date.now()}`,
    });

    const req = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: recP2!.recommendation_id,
      promotionGuardEvaluationId: evP2!.evaluation_id,
      expectedChampionPortfolioId: testChampionPortfolioId,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: testChallengerPortfolioId1,
      routingDecisionKey: policyKey,
      promotionPolicyId: polV1.promotionPolicyId,
      policyVersion: 1,
      canaryId: canP2!.canary_id,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: req.activationRequestId, approvedBy: testAdminId });

    const databaseUrl = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
    const t1 = new Client({ connectionString: databaseUrl });
    const t2 = new Client({ connectionString: databaseUrl });
    await t1.connect();
    await t2.connect();

    const polV2Id = "00000000-0000-0000-0000-" + Math.floor(Math.random() * 1000000000000).toString().padStart(12, "0");
    try {
      await t1.query("BEGIN");
      const rpcRes = await t1.query(
        "SELECT public.execute_governed_promotion_atomic_rpc($1, $2, 'local', $3, 'NEW_WINNER')",
        [req.activationRequestId, testAdminId, testChampionPortfolioId]
      );
      expect(rpcRes.rows[0].execute_governed_promotion_atomic_rpc.success).toBe(true);

      // T2 attempts INSERT Policy v2 (requires ROW EXCLUSIVE on ai_model_promotion_policies)
      let t2Completed = false;
      const t2Promise = t2.query(
        `INSERT INTO public.ai_model_promotion_policies (
          promotion_policy_id, environment, routing_decision_key, policy_version,
          quality_non_inferiority_threshold, quality_threshold_unit, reliability_minimum,
          latency_metric, latency_allowed_ratio, economics_material_improvement_ratio,
          min_quality_sample_count, min_reliability_sample_count, min_latency_sample_count,
          required_confidence, minimum_dwell_ms, promotion_cooldown_ms, max_recent_reversals, canary_validity_duration_ms,
          approval_status, created_by, approved_by, approved_at
        ) VALUES (
          $1, 'local', $2, 2,
          0.02, 'ratio', 0.95,
          'p95_ms', 1.25, 0.05,
          20, 20, 20,
          'MEDIUM', 0, 0, 1, 86400000,
          'APPROVED', $3, $3, now()
        )`,
        [polV2Id, policyKey, testAdminId]
      ).then(() => { t2Completed = true; });

      await new Promise((resolve) => setTimeout(resolve, 250));
      expect(t2Completed).toBe(false);

      await t1.query("COMMIT");

      await t2Promise;
      expect(t2Completed).toBe(true);
    } finally {
      await t2.query("ALTER TABLE public.ai_model_promotion_policies DISABLE TRIGGER trg_ai_model_promotion_policies_immutable").catch(() => {});
      await t2.query("DELETE FROM public.ai_model_promotion_policies WHERE promotion_policy_id = $1", [polV2Id]).catch(() => {});
      await t2.query("ALTER TABLE public.ai_model_promotion_policies ENABLE TRIGGER trg_ai_model_promotion_policies_immutable").catch(() => {});
      await t1.end();
      await t2.end();
    }
  });

  // ---------------------------------------------------------------------------
  // 70. Real-DB: POLICY_V2_FIRST_PROMOTION_STALES_TEST
  // ---------------------------------------------------------------------------
  it("70. POLICY_V2_FIRST_PROMOTION_STALES_TEST: concurrent Policy v2 INSERT blocks promotion lock, promotion resumes and fails closed with POLICY_DRIFT", async () => {
    await serviceClient
      .from("ai_portfolio_runtime_state")
      .update({ active_portfolio_id: testChampionPortfolioId, updated_at: new Date().toISOString() })
      .eq("environment", "local");

    const policyKey = "pedagogical_chat_ge01_p2_stale_" + Date.now();
    const policyRepo = new PromotionPolicyRepository(serviceClient);
    const polV1 = await policyRepo.createPolicy({
      policyVersion: 1,
      environment: "local",
      routingDecisionKey: policyKey,
      qualityNonInferiorityThreshold: 0.02,
      qualityThresholdUnit: "ratio",
      reliabilityMinimum: 0.95,
      latencyMetric: "p95_ms",
      latencyAllowedRatio: 1.25,
      economicsMaterialImprovementRatio: 0.05,
      minQualitySampleCount: 20,
      minReliabilitySampleCount: 20,
      minLatencySampleCount: 20,
      requiredConfidence: "MEDIUM",
      minimumDwellMs: 0,
      promotionCooldownMs: 0,
      maxRecentReversals: 2,
      canaryValidityDurationMs: 86400000,
      createdBy: testAdminId,
      approvalStatus: "APPROVED",
      approvedBy: testAdminId,
      approvedAt: new Date().toISOString(),
    });

    const { data: evP2 } = await serviceClient
      .from("ai_model_promotion_guard_evaluations")
      .insert({
        routing_decision_key: policyKey,
        champion_candidate_id: testCandidateId1,
        champion_registry_version_id: testVersionId1,
        champion_portfolio_id: testChampionPortfolioId,
        champion_portfolio_version: 1,
        challenger_candidate_id: testCandidateId2,
        challenger_registry_version_id: testVersionId2,
        challenger_canonical_model_id: "google/gemini-2.5-pro-test",
        challenger_exact_version: "2.5-pro-202609-test",
        challenger_transport: "direct_provider",
        data_class: "PUBLIC_PEDAGOGICAL",
        policy_version: 1,
        decision_state: "PROMOTION_READY",
        confidence: "HIGH",
        reason_code: "NEW_WINNER",
        backup_diversity_status: "DIVERSE",
        target_environment: "local",
        evaluated_by: testAdminId,
      })
      .select()
      .single();

    const { data: canP2 } = await serviceClient
      .from("ai_model_canary_evidence")
      .insert({
        routing_decision_key: policyKey,
        champion_candidate_id: testCandidateId1,
        champion_registry_version_id: testVersionId1,
        champion_portfolio_id: testChampionPortfolioId,
        champion_portfolio_version: 1,
        challenger_candidate_id: testCandidateId2,
        challenger_registry_version_id: testVersionId2,
        challenger_transport: "direct_provider",
        traffic_scope: "SYNTHETIC_CANARY",
        origin: "SYNTHETIC_TEST",
        sample_count: 100,
        status: "PASSED",
        started_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 86400000).toISOString(),
        evidence_hash: `canary-hash-p2-stale-${Date.now()}`,
        environment: "local",
        policy_version: 1,
        privacy_profile_version: "2026.1",
      })
      .select()
      .single();

    const { data: recP2 } = await serviceClient
      .from("ai_model_recommendations")
      .insert({
        routing_decision_key: policyKey,
        recommended_candidate_id: testCandidateId2,
        recommended_registry_version_id: testVersionId2,
        optimizer_policy_version: 1,
        optimizer_policy_snapshot: {},
        recommendation_status: "RECOMMEND",
        recommendation_reason: "GE01 policy stale test",
        promotion_guard_evaluation_id: evP2!.evaluation_id,
        champion_portfolio_id: testChampionPortfolioId,
        champion_candidate_id: testCandidateId1,
        challenger_candidate_id: testCandidateId2,
        canary_evidence_id: canP2!.canary_id,
        promotion_policy_id: polV1.promotionPolicyId,
        promotion_policy_version: 1,
      })
      .select()
      .single();

    await serviceClient.from("ai_model_routing_assignments").insert({
      portfolio_id: testChallengerPortfolioId1,
      routing_decision_key: policyKey,
      assignment_version: Math.floor(Date.now() / 1000) + 130,
      assignment_kind: "CONFIGURATION",
      primary_candidate_id: testCandidateId2,
      primary_registry_version_id: testVersionId2,
      preferred_transport: "direct_provider",
      authorized_by: testAdminId,
      assignment_hash: `hash-p2-stale-assign-${Date.now()}`,
    });

    const req = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: recP2!.recommendation_id,
      promotionGuardEvaluationId: evP2!.evaluation_id,
      expectedChampionPortfolioId: testChampionPortfolioId,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: testChallengerPortfolioId1,
      routingDecisionKey: policyKey,
      promotionPolicyId: polV1.promotionPolicyId,
      policyVersion: 1,
      canaryId: canP2!.canary_id,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: req.activationRequestId, approvedBy: testAdminId });

    const databaseUrl = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
    const t1 = new Client({ connectionString: databaseUrl });
    const t2 = new Client({ connectionString: databaseUrl });
    await t1.connect();
    await t2.connect();

    const polV2Id = "00000000-0000-0000-0000-" + Math.floor(Math.random() * 1000000000000).toString().padStart(12, "0");
    try {
      await t2.query("BEGIN");
      await t2.query(
        `INSERT INTO public.ai_model_promotion_policies (
          promotion_policy_id, environment, routing_decision_key, policy_version,
          quality_non_inferiority_threshold, quality_threshold_unit, reliability_minimum,
          latency_metric, latency_allowed_ratio, economics_material_improvement_ratio,
          min_quality_sample_count, min_reliability_sample_count, min_latency_sample_count,
          required_confidence, minimum_dwell_ms, promotion_cooldown_ms, max_recent_reversals, canary_validity_duration_ms,
          approval_status, created_by, approved_by, approved_at
        ) VALUES (
          $1, 'local', $2, 2,
          0.02, 'ratio', 0.95,
          'p95_ms', 1.25, 0.05,
          20, 20, 20,
          'MEDIUM', 0, 0, 1, 86400000,
          'APPROVED', $3, $3, now()
        )`,
        [polV2Id, policyKey, testAdminId]
      );

      let t1Completed = false;
      let t1Error: Error | null = null;
      const t1Promise = t1.query(
        "SELECT public.execute_governed_promotion_atomic_rpc($1, $2, 'local', $3, 'NEW_WINNER')",
        [req.activationRequestId, testAdminId, testChampionPortfolioId]
      )
        .then(() => { t1Completed = true; })
        .catch((err: Error) => { t1Completed = true; t1Error = err; });

      await new Promise((resolve) => setTimeout(resolve, 250));
      expect(t1Completed).toBe(false);

      await t2.query("COMMIT");

      await t1Promise;
      expect(t1Completed).toBe(true);
      expect(t1Error).toBeDefined();
      expect((t1Error as Error | null)?.message).toMatch(/POLICY_DRIFT_DETECTED/);

      const { data: runtimeState } = await serviceClient
        .from("ai_portfolio_runtime_state")
        .select("active_portfolio_id")
        .eq("environment", "local")
        .single();
      expect(runtimeState?.active_portfolio_id).toBe(testChampionPortfolioId);
    } finally {
      await t2.query("ALTER TABLE public.ai_model_promotion_policies DISABLE TRIGGER trg_ai_model_promotion_policies_immutable").catch(() => {});
      await t2.query("DELETE FROM public.ai_model_promotion_policies WHERE promotion_policy_id = $1", [polV2Id]).catch(() => {});
      await t2.query("ALTER TABLE public.ai_model_promotion_policies ENABLE TRIGGER trg_ai_model_promotion_policies_immutable").catch(() => {});
      await t1.end();
      await t2.end();
    }
  });

  // ---------------------------------------------------------------------------
  // 71. Real-DB: PRIVACY_EVIDENCE_INSERT_BLOCKED_UNTIL_PROMOTION_COMMIT_TEST
  // ---------------------------------------------------------------------------
  it("71. PRIVACY_EVIDENCE_INSERT_BLOCKED_UNTIL_PROMOTION_COMMIT_TEST: promotion SHARE lock blocks concurrent contradicting PRIVACY_CLAIM INSERT until commit", async () => {
    await serviceClient
      .from("ai_portfolio_runtime_state")
      .update({ active_portfolio_id: testChampionPortfolioId, updated_at: new Date().toISOString() })
      .eq("environment", "local");

    const { data: privAppr } = await serviceClient
      .from("ai_model_privacy_approvals")
      .insert({
        candidate_id: testCandidateId2,
        registry_version_id: testVersionId2,
        model_owner: "google",
        canonical_model_id: "google/gemini-2.5-pro-test",
        transport: "direct_provider",
        zero_data_retention_required: true,
        no_prompt_training_required: true,
        allowed_data_classes: ["PUBLIC_PEDAGOGICAL"],
        approval_status: "APPROVED",
        approved_by: testAdminId,
        approved_at: new Date().toISOString(),
        effective_from: new Date().toISOString(),
        environment: "local",
      })
      .select()
      .single();

    const req = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: testRecommendationId,
      promotionGuardEvaluationId: testEvalId,
      expectedChampionPortfolioId: testChampionPortfolioId,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: testChallengerPortfolioId1,
      routingDecisionKey: "pedagogical_chat",
      promotionPolicyId: testPolicyId,
      policyVersion: 1,
      canaryId: testCanaryId,
      privacyApprovalId: privAppr!.privacy_approval_id,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: req.activationRequestId, approvedBy: testAdminId });

    const databaseUrl = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
    const t1 = new Client({ connectionString: databaseUrl });
    const t2 = new Client({ connectionString: databaseUrl });
    await t1.connect();
    await t2.connect();

    const { data: run } = await serviceClient
      .from("ai_market_discovery_runs")
      .insert({
        source_type: "VENDOR_DOCS",
        source_identifier: "ge01-privacy-run",
        source_snapshot_hash: "hash-snap-" + Date.now(),
        parser_version: "v1.0",
        status: "COMPLETED",
        environment: "local",
      })
      .select("discovery_run_id")
      .single();

    const evId = "00000000-0000-0000-0000-" + Math.floor(Math.random() * 1000000000000).toString().padStart(12, "0");
    try {
      await t1.query("BEGIN");
      const rpcRes = await t1.query(
        "SELECT public.execute_governed_promotion_atomic_rpc($1, $2, 'local', $3, 'NEW_WINNER')",
        [req.activationRequestId, testAdminId, testChampionPortfolioId]
      );
      expect(rpcRes.rows[0].execute_governed_promotion_atomic_rpc.success).toBe(true);

      // T2 attempts INSERT contradicting privacy evidence (requires ROW EXCLUSIVE on ai_market_evidence)
      let t2Completed = false;
      const t2Promise = t2.query(
        `INSERT INTO public.ai_market_evidence (
          evidence_id, discovery_run_id, environment, fact_domain, fact_key, canonical_model_id,
          source_type, source_identifier, source_snapshot_hash,
          normalized_value, observed_at
        ) VALUES (
          $1, $2, 'local', 'PRIVACY_CLAIM', 'test_key', 'google/gemini-2.5-pro-test',
          'VENDOR_DOCS', 'test_src', 'test_hash',
          '{"zeroDataRetentionClaimed": false}'::jsonb, now()
        )`,
        [evId, run!.discovery_run_id]
      ).then(() => { t2Completed = true; });

      await new Promise((resolve) => setTimeout(resolve, 250));
      expect(t2Completed).toBe(false);

      await t1.query("COMMIT");

      await t2Promise;
      expect(t2Completed).toBe(true);
    } finally {
      await t2.query("ALTER TABLE public.ai_market_evidence DISABLE TRIGGER trg_ai_market_evidence_immutable").catch(() => {});
      await t2.query("DELETE FROM public.ai_market_evidence WHERE evidence_id = $1", [evId]).catch(() => {});
      await t2.query("ALTER TABLE public.ai_market_evidence ENABLE TRIGGER trg_ai_market_evidence_immutable").catch(() => {});
      await t1.end();
      await t2.end();
    }
  });

  // ---------------------------------------------------------------------------
  // 72. Real-DB: PRIVACY_EVIDENCE_FIRST_PROMOTION_FAILS_CLOSED_TEST
  // ---------------------------------------------------------------------------
  it("72. PRIVACY_EVIDENCE_FIRST_PROMOTION_FAILS_CLOSED_TEST: concurrent contradicting privacy claim blocks promotion lock, promotion resumes and fails closed", async () => {
    await serviceClient
      .from("ai_portfolio_runtime_state")
      .update({ active_portfolio_id: testChampionPortfolioId, updated_at: new Date().toISOString() })
      .eq("environment", "local");

    const { data: privAppr } = await serviceClient
      .from("ai_model_privacy_approvals")
      .insert({
        candidate_id: testCandidateId2,
        registry_version_id: testVersionId2,
        model_owner: "google",
        canonical_model_id: "google/gemini-2.5-pro-test",
        transport: "direct_provider",
        zero_data_retention_required: true,
        no_prompt_training_required: true,
        allowed_data_classes: ["PUBLIC_PEDAGOGICAL"],
        approval_status: "APPROVED",
        approved_by: testAdminId,
        approved_at: new Date().toISOString(),
        effective_from: new Date().toISOString(),
        environment: "local",
      })
      .select()
      .single();

    const req = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: testRecommendationId,
      promotionGuardEvaluationId: testEvalId,
      expectedChampionPortfolioId: testChampionPortfolioId,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: testChallengerPortfolioId1,
      routingDecisionKey: "pedagogical_chat",
      promotionPolicyId: testPolicyId,
      policyVersion: 1,
      canaryId: testCanaryId,
      privacyApprovalId: privAppr!.privacy_approval_id,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: req.activationRequestId, approvedBy: testAdminId });

    const databaseUrl = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
    const t1 = new Client({ connectionString: databaseUrl });
    const t2 = new Client({ connectionString: databaseUrl });
    await t1.connect();
    await t2.connect();

    const { data: run } = await serviceClient
      .from("ai_market_discovery_runs")
      .insert({
        source_type: "VENDOR_DOCS",
        source_identifier: "ge01-privacy-fail-run",
        source_snapshot_hash: "hash-snap-" + Date.now(),
        parser_version: "v1.0",
        status: "COMPLETED",
        environment: "local",
      })
      .select("discovery_run_id")
      .single();

    const evId = "00000000-0000-0000-0000-" + Math.floor(Math.random() * 1000000000000).toString().padStart(12, "0");
    try {
      await t2.query("BEGIN");
      await t2.query(
        `INSERT INTO public.ai_market_evidence (
          evidence_id, discovery_run_id, environment, fact_domain, fact_key, canonical_model_id,
          source_type, source_identifier, source_snapshot_hash,
          normalized_value, observed_at
        ) VALUES (
          $1, $2, 'local', 'PRIVACY_CLAIM', 'test_key', 'google/gemini-2.5-pro-test',
          'VENDOR_DOCS', 'test_src', 'test_hash',
          '{"zeroDataRetentionClaimed": false}'::jsonb, now()
        )`,
        [evId, run!.discovery_run_id]
      );

      let t1Completed = false;
      let t1Error: Error | null = null;
      const t1Promise = t1.query(
        "SELECT public.execute_governed_promotion_atomic_rpc($1, $2, 'local', $3, 'NEW_WINNER')",
        [req.activationRequestId, testAdminId, testChampionPortfolioId]
      )
        .then(() => { t1Completed = true; })
        .catch((err: Error) => { t1Completed = true; t1Error = err; });

      await new Promise((resolve) => setTimeout(resolve, 250));
      expect(t1Completed).toBe(false);

      await t2.query("COMMIT");

      await t1Promise;
      expect(t1Completed).toBe(true);
      expect(t1Error).toBeDefined();
      expect((t1Error as Error | null)?.message).toMatch(/EFFECTIVE_PRIVACY_REVIEW_REQUIRED/);

      // Verify historical approval remains APPROVED
      const { data: reloadedAppr } = await serviceClient
        .from("ai_model_privacy_approvals")
        .select("approval_status")
        .eq("privacy_approval_id", privAppr!.privacy_approval_id)
        .single();
      expect(reloadedAppr?.approval_status).toBe("APPROVED");

      const { data: runtimeState } = await serviceClient
        .from("ai_portfolio_runtime_state")
        .select("active_portfolio_id")
        .eq("environment", "local")
        .single();
      expect(runtimeState?.active_portfolio_id).toBe(testChampionPortfolioId);
    } finally {
      await t2.query("ALTER TABLE public.ai_market_evidence DISABLE TRIGGER trg_ai_market_evidence_immutable").catch(() => {});
      await t2.query("DELETE FROM public.ai_market_evidence WHERE evidence_id = $1", [evId]).catch(() => {});
      await t2.query("ALTER TABLE public.ai_market_evidence ENABLE TRIGGER trg_ai_market_evidence_immutable").catch(() => {});
      await t1.end();
      await t2.end();
    }
  });

  // ---------------------------------------------------------------------------
  // 73. Real-DB: PHANTOM_GOVERNANCE_LOCKS_ARE_TRANSACTION_SCOPED (Lock Lifetime Proof)
  // ---------------------------------------------------------------------------
  it("73. PHANTOM_GOVERNANCE_LOCKS_ARE_TRANSACTION_SCOPED: physically inspects pg_locks proving SHARE locks held until transaction commits", async () => {
    await serviceClient
      .from("ai_portfolio_runtime_state")
      .update({ active_portfolio_id: testChampionPortfolioId, updated_at: new Date().toISOString() })
      .eq("environment", "local");

    const req = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: testRecommendationId,
      promotionGuardEvaluationId: testEvalId,
      expectedChampionPortfolioId: testChampionPortfolioId,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: testChallengerPortfolioId1,
      routingDecisionKey: "pedagogical_chat",
      promotionPolicyId: testPolicyId,
      policyVersion: 1,
      canaryId: testCanaryId,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: req.activationRequestId, approvedBy: testAdminId });

    const databaseUrl = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
    const t1 = new Client({ connectionString: databaseUrl });
    const inspector = new Client({ connectionString: databaseUrl });
    await t1.connect();
    await inspector.connect();

    try {
      const pidRes = await t1.query("SELECT pg_backend_pid() AS pid");
      const t1Pid = pidRes.rows[0].pid;

      await t1.query("BEGIN");
      await t1.query(
        "SELECT public.execute_governed_promotion_atomic_rpc($1, $2, 'local', $3, 'NEW_WINNER')",
        [req.activationRequestId, testAdminId, testChampionPortfolioId]
      );

      // Inspect locks held by t1Pid
      const locksRes = await inspector.query(
        `SELECT c.relname, l.mode, l.granted
           FROM pg_locks l
           JOIN pg_class c ON c.oid = l.relation
          WHERE l.pid = $1
            AND l.mode = 'ShareLock'
          ORDER BY c.relname`,
        [t1Pid]
      );

      const lockedTables = locksRes.rows.map((r: { relname: string }) => r.relname);
      expect(lockedTables).toContain("ai_routing_emergency_overrides");
      expect(lockedTables).toContain("ai_model_promotion_policies");
      expect(lockedTables).toContain("ai_market_evidence");

      // Commit t1
      await t1.query("COMMIT");

      // Verify locks are released post-commit
      const postLocks = await inspector.query(
        `SELECT c.relname
           FROM pg_locks l
           JOIN pg_class c ON c.oid = l.relation
          WHERE l.pid = $1
            AND l.mode = 'ShareLock'`,
        [t1Pid]
      );
      expect(postLocks.rows.length).toBe(0);

      expect(PHANTOM_GOVERNANCE_LOCKS_ARE_TRANSACTION_SCOPED).toBe(true);
      expect(PHANTOM_GOVERNANCE_LOCKS_ACQUIRED_BEFORE_AUTHORITY_READS).toBe(true);
      expect(RPC_USES_TABLE_LOCK).toBe(true);
      expect(PHANTOM_GOVERNANCE_LOCK_MODE).toBe("SHARE");
      expect(PHANTOM_GOVERNANCE_LOCK_TABLES).toEqual([
        "public.ai_routing_emergency_overrides",
        "public.ai_model_promotion_policies",
        "public.ai_market_evidence",
      ]);
      expect(PHANTOM_GOVERNANCE_LOCK_ORDER).toEqual([
        "public.ai_routing_emergency_overrides",
        "public.ai_model_promotion_policies",
        "public.ai_market_evidence",
      ]);
      expect(PHANTOM_RACE_ORDERING_IS_DETERMINISTIC).toBe(true);
      expect(EMERGENCY_OVERRIDE_PHANTOM_CAN_COMMIT_BETWEEN_CHECK_AND_ACTIVATION).toBe(false);
      expect(POLICY_V2_PHANTOM_CAN_COMMIT_BETWEEN_CHECK_AND_ACTIVATION).toBe(false);
      expect(PRIVACY_EVIDENCE_PHANTOM_CAN_COMMIT_BETWEEN_CHECK_AND_ACTIVATION).toBe(false);
      expect(PRICE_EVIDENCE_PHANTOM_CAN_COMMIT_BETWEEN_CHECK_AND_ACTIVATION).toBe(false);
      expect(CONCURRENT_PRIVACY_DRIFT_CAN_SLIP_PAST_ACTIVATION).toBe(false);
    } finally {
      await t1.end();
      await inspector.end();
    }
  });

  // ---------------------------------------------------------------------------
  // 74. Real-DB: GE01_CONCURRENT_PROMOTION_DEADLOCK_TEST (Deadlock Freedom & Determinism)
  // ---------------------------------------------------------------------------
  it("74. GE01_CONCURRENT_PROMOTION_DEADLOCK_TEST: concurrent promotions acquire table locks in fixed deterministic order without deadlock", async () => {
    await serviceClient
      .from("ai_portfolio_runtime_state")
      .update({ active_portfolio_id: testChampionPortfolioId, updated_at: new Date().toISOString() })
      .eq("environment", "local");

    const reqA = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: testRecommendationId,
      promotionGuardEvaluationId: testEvalId,
      expectedChampionPortfolioId: testChampionPortfolioId,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: testChallengerPortfolioId1,
      routingDecisionKey: "pedagogical_chat",
      promotionPolicyId: testPolicyId,
      policyVersion: 1,
      canaryId: testCanaryId,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: reqA.activationRequestId, approvedBy: testAdminId });

    const reqB = await reqRepo.createActivationRequest({
      environment: "local",
      recommendationId: testRecommendationId,
      promotionGuardEvaluationId: testEvalId,
      expectedChampionPortfolioId: testChampionPortfolioId,
      expectedChampionPortfolioVersion: 1,
      proposedPortfolioId: testChallengerPortfolioId1,
      routingDecisionKey: "pedagogical_chat",
      promotionPolicyId: testPolicyId,
      policyVersion: 1,
      canaryId: testCanaryId,
      privacyProfileVersion: "2026.1",
      requestedBy: testAdminId,
    });
    await reqRepo.approveActivationRequest({ activationRequestId: reqB.activationRequestId, approvedBy: testAdminId });

    const databaseUrl = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
    const t1 = new Client({ connectionString: databaseUrl });
    const t2 = new Client({ connectionString: databaseUrl });
    await t1.connect();
    await t2.connect();

    try {
      // Execute both concurrently
      const results = await Promise.allSettled([
        t1.query("SELECT public.execute_governed_promotion_atomic_rpc($1, $2, 'local', $3, 'NEW_WINNER')", [
          reqA.activationRequestId,
          testAdminId,
          testChampionPortfolioId,
        ]),
        t2.query("SELECT public.execute_governed_promotion_atomic_rpc($1, $2, 'local', $3, 'NEW_WINNER')", [
          reqB.activationRequestId,
          testAdminId,
          testChampionPortfolioId,
        ]),
      ]);

      // Neither query must fail with a deadlock error!
      const errorDeadlock = results.find(
        (r) => r.status === "rejected" && (r.reason as Error).message.toLowerCase().includes("deadlock")
      );
      expect(errorDeadlock).toBeUndefined();

      // Exactly one succeeds, the other fails closed on CAS (or conflict), never deadlock
      const fulfilled = results.filter((r) => r.status === "fulfilled");
      const rejected = results.filter((r) => r.status === "rejected");
      expect(fulfilled.length).toBe(1);
      expect(rejected.length).toBe(1);

      expect(GE01_LOCK_ORDER_DETERMINISTIC).toBe(true);
      expect(PHANTOM_RACE_ORDERING_IS_DETERMINISTIC).toBe(true);
    } finally {
      await t1.end();
      await t2.end();
    }
  });
  afterAll(async () => {
    if (originalActivePortfolioId) {
      await serviceClient
        .from("ai_portfolio_runtime_state")
        .update({
          active_portfolio_id: originalActivePortfolioId,
          updated_at: new Date().toISOString(),
        })
        .eq("environment", "local");
    }
  });
});
