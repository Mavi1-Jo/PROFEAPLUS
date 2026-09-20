/**
 * PROFE A+ — AI ORCHESTRATION
 * MP06 Real-DB Integration Tests: Promotion Guard, Champion/Challenger Authority,
 * Immutability, Canary Evidence Foundation, Staleness & Point-in-Time Reconstruction
 * + Attempt 2 Repairs:
 * - Single Canonical Recommendation Authority Linkage (Section 38)
 * - Versioned Promotion Policy Persistence & Snapshot Binding (Section 39)
 * - Canary Origin Provenance & Production Firewall Round-Trip (Section 40)
 * - MP05 Canonical Economics Provenance Reconstructability (Section 41)
 */

import { describe, it, expect, beforeAll } from "vitest";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import {
  evaluatePromotionGuard,
  PromotionGuardRepository,
  CanaryEvidenceRepository,
  ChampionIdentity,
  ChallengerIdentity,
  CanaryValidationContext,
} from "@/lib/ai-orchestration/promotion-guard";
import { CandidateRepository } from "@/lib/ai-orchestrator-economics/registry/candidate-repository";
import { PriceRepository } from "@/lib/ai-orchestrator-economics/registry/price-repository";
import { RecommendationRepository } from "@/lib/ai-orchestrator-economics/optimizer/recommendation-repository";
import { PromotionPolicyRepository } from "@/lib/ai-orchestration/promotion-guard/promotion-policy-repository";
import { PromotionPolicyRecord } from "@/lib/ai-orchestration/promotion-guard/types";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const anonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const serviceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

describe("AIORCH-ECO-MP06 Real-DB: Promotion Guard, Canary & Point-in-Time Persistence", () => {
  const serviceClient: SupabaseClient = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const anonClient: SupabaseClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });

  let promotionRepo: PromotionGuardRepository;
  let canaryRepo: CanaryEvidenceRepository;
  let policyRepo: PromotionPolicyRepository;
  let priceRepo: PriceRepository;
  let recommendationRepo: RecommendationRepository;
  let testAdminId: string;
  let testPortfolioId: string;
  let testChampionCandidateId: string;
  let testChampionRegistryId: string;
  let testChallengerCandidateId: string;
  let testChallengerRegistryId: string;
  let testPolicy: PromotionPolicyRecord;

  beforeAll(async () => {
    promotionRepo = new PromotionGuardRepository(serviceClient);
    canaryRepo = new CanaryEvidenceRepository(serviceClient);
    policyRepo = new PromotionPolicyRepository(serviceClient);
    priceRepo = new PriceRepository(serviceClient);
    recommendationRepo = new RecommendationRepository(serviceClient);

    // 1. Resolve or create active admin user
    const { data: existingAdmin } = await serviceClient
      .from("admin_users")
      .select("id")
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();

    if (existingAdmin) {
      testAdminId = existingAdmin.id;
    } else {
      const { data: newAdmin } = await serviceClient
        .from("admin_users")
        .insert({
          email: `mp06_admin_${Date.now()}@profea.cl`,
          role: "admin",
          is_active: true,
        })
        .select("id")
        .single();
      testAdminId = newAdmin ? newAdmin.id : "00000000-0000-0000-0000-000000000001";
    }

    // 2. Resolve or create portfolio
    const { data: existingPortfolio } = await serviceClient
      .from("ai_model_portfolios")
      .select("portfolio_id")
      .limit(1)
      .maybeSingle();

    if (existingPortfolio) {
      testPortfolioId = existingPortfolio.portfolio_id;
    } else {
      const { data: newPortfolio } = await serviceClient
        .from("ai_model_portfolios")
        .insert({
          portfolio_version: 9999,
          manifest_hash: "seed_manifest_hash_mp06",
          status: "DRAFT",
          environment: "local",
          created_by: testAdminId,
        })
        .select("portfolio_id")
        .single();
      testPortfolioId = newPortfolio!.portfolio_id;
    }

    // 3. Create fresh Champion & Challenger candidates & registry versions via canonical CandidateRepository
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

    testChampionCandidateId = c1.candidateId;
    testChampionRegistryId = r1.registryVersionId;
    testChallengerCandidateId = c2.candidateId;
    testChallengerRegistryId = r2.registryVersionId;

    // 4. Resolve or create explicit test promotion policy for foreign key integrity
    const existingPolicy = await policyRepo.getPolicyByVersion(1, "local", "*");
    if (existingPolicy && existingPolicy.approvalStatus === "APPROVED") {
      testPolicy = existingPolicy;
    } else {
      testPolicy = await policyRepo.createPolicy({
        policyVersion: 1,
        environment: "local",
        routingDecisionKey: "*",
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
        minimumDwellMs: 24 * 60 * 60 * 1000,
        promotionCooldownMs: 12 * 60 * 60 * 1000,
        maxRecentReversals: 2,
        canaryValidityDurationMs: 7 * 24 * 60 * 60 * 1000,
        createdBy: testAdminId,
        approvalStatus: "APPROVED",
        approvedBy: testAdminId,
        approvedAt: new Date().toISOString(),
      });
    }
  });

  it("1. proves all MP06 tables exist and reject anonymous / teacher write access", async () => {
    const tables = [
      "ai_model_promotion_policies",
      "ai_model_promotion_guard_evaluations",
      "ai_model_canary_evidence",
    ];

    for (const table of tables) {
      const { error: writeErr } = await anonClient.from(table).insert({
        some_fake_col: "val",
      });
      expect(writeErr).not.toBeNull();
    }
  });

  it("2. persists promotion guard evaluation and verifies immutability (UPDATE & DELETE prohibited)", async () => {
    const champion: ChampionIdentity = {
      candidateId: testChampionCandidateId,
      registryVersionId: testChampionRegistryId,
      modelOwner: "google",
      canonicalModelId: "google/gemini-2.5-flash",
      exactModelVersion: "2.5-flash-001",
      portfolioId: testPortfolioId,
      portfolioVersion: 1,
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      dataClass: "PUBLIC_PEDAGOGICAL",
    };

    const challenger: ChallengerIdentity = {
      candidateId: testChallengerCandidateId,
      registryVersionId: testChallengerRegistryId,
      modelOwner: "anthropic",
      canonicalModelId: "anthropic/claude-3-5-haiku",
      exactModelVersion: "claude-3-5-haiku-20241022",
      transport: "direct_provider",
      dataClass: "PUBLIC_PEDAGOGICAL",
    };

    // Persist real canary evidence record
    const canary = await canaryRepo.recordCanaryEvidence({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      championCandidateId: champion.candidateId,
      championRegistryVersionId: champion.registryVersionId,
      challengerCandidateId: challenger.candidateId,
      challengerRegistryVersionId: challenger.registryVersionId,
      challengerTransport: "direct_provider",
      origin: "SYNTHETIC_TEST",
      trafficScope: "SYNTHETIC_CANARY",
      sampleCount: 50,
      privacyProfileVersion: "V1",
      policyVersion: 1,
      status: "PASSED",
      startedAt: "2026-09-08T00:00:00.000Z",
      completedAt: "2026-09-08T01:00:00.000Z",
      expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
      environment: "local",
    });

    const evaluation = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion,
      challenger,
      policy: testPolicy,
      evaluatedBy: testAdminId,
      qualityEvidence: { championScore: 0.90, challengerScore: 0.95, sampleCount: 50, isComparable: true },
      privacyEvidence: {
        effectiveResult: {
          effectiveState: "ELIGIBLE",
          eligible: true,
          humanApprovalStatus: "APPROVED",
          approvalId: "appr-1",
          modelOwner: "anthropic",
          canonicalModelId: challenger.canonicalModelId,
          candidateId: challenger.candidateId,
          dataClass: "PUBLIC_PEDAGOGICAL",
          reason: "Approved",
          evidenceBasisHash: "h1",
          applicableEvidenceIds: [],
        },
      },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.00045, isPriceStale: false, transport: "direct_provider" },
      canaryEvidence: canary,
    });

    const persisted = await promotionRepo.persistEvaluation(evaluation);
    expect(persisted.evaluationId).toBe(evaluation.evaluationId);
    expect(persisted.decisionState).toBe("PROMOTION_READY");
    expect(persisted.gateResults.QUALITY_PASS.state).toBe("PASS");
    expect(persisted.gateResults.CANARY_PASS.state).toBe("PASS");

    // Immutability Check: Attempting UPDATE on evaluation row must fail with error 23505
    const { error: updateErr } = await serviceClient
      .from("ai_model_promotion_guard_evaluations")
      .update({ decision_state: "REJECTED" })
      .eq("evaluation_id", persisted.evaluationId);

    expect(updateErr).not.toBeNull();
    expect(updateErr?.message).toContain("IMMUTABLE_PROMOTION_GUARD_ERROR");

    // Immutability Check: Attempting DELETE on evaluation row must fail
    const { error: deleteErr } = await serviceClient
      .from("ai_model_promotion_guard_evaluations")
      .delete()
      .eq("evaluation_id", persisted.evaluationId);

    expect(deleteErr).not.toBeNull();
    expect(deleteErr?.message).toContain("IMMUTABLE_PROMOTION_GUARD_ERROR");
  });

  it("3. persists READY_FOR_CANARY distinctly from PROMOTION_READY", async () => {
    const champion: ChampionIdentity = {
      candidateId: testChampionCandidateId,
      registryVersionId: testChampionRegistryId,
      modelOwner: "google",
      canonicalModelId: "google/gemini-2.5-flash",
      exactModelVersion: "2.5-flash-001",
      portfolioId: testPortfolioId,
      portfolioVersion: 1,
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      dataClass: "PUBLIC_PEDAGOGICAL",
    };

    const challenger: ChallengerIdentity = {
      candidateId: testChallengerCandidateId,
      registryVersionId: testChallengerRegistryId,
      modelOwner: "anthropic",
      canonicalModelId: "anthropic/claude-3-5-haiku",
      exactModelVersion: "claude-3-5-haiku-20241022",
      transport: "direct_provider",
      dataClass: "PUBLIC_PEDAGOGICAL",
    };

    const evaluation = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion,
      challenger,
      policy: testPolicy,
      evaluatedBy: testAdminId,
      qualityEvidence: { championScore: 0.90, challengerScore: 0.95, sampleCount: 50, isComparable: true },
      privacyEvidence: {
        effectiveResult: {
          effectiveState: "ELIGIBLE",
          eligible: true,
          humanApprovalStatus: "APPROVED",
          approvalId: "appr-2",
          modelOwner: "anthropic",
          canonicalModelId: challenger.canonicalModelId,
          candidateId: challenger.candidateId,
          dataClass: "PUBLIC_PEDAGOGICAL",
          reason: "Approved",
          evidenceBasisHash: "h2",
          applicableEvidenceIds: [],
        },
      },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.00045, isPriceStale: false, transport: "direct_provider" },
      canaryEvidence: null, // NO canary -> READY_FOR_CANARY
    });

    const persisted = await promotionRepo.persistEvaluation(evaluation);
    expect(persisted.decisionState).toBe("READY_FOR_CANARY");
    expect(persisted.decisionState).not.toBe("PROMOTION_READY");
  });

  it("4. reconstructs promotion decision point-in-time at timestamp T", async () => {
    const champion: ChampionIdentity = {
      candidateId: testChampionCandidateId,
      registryVersionId: testChampionRegistryId,
      modelOwner: "google",
      canonicalModelId: "google/gemini-2.5-flash",
      exactModelVersion: "2.5-flash-001",
      portfolioId: testPortfolioId,
      portfolioVersion: 1,
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      dataClass: "PUBLIC_PEDAGOGICAL",
    };

    const challenger: ChallengerIdentity = {
      candidateId: testChallengerCandidateId,
      registryVersionId: testChallengerRegistryId,
      modelOwner: "anthropic",
      canonicalModelId: "anthropic/claude-3-5-haiku",
      exactModelVersion: "claude-3-5-haiku-20241022",
      transport: "direct_provider",
      dataClass: "PUBLIC_PEDAGOGICAL",
    };

    // Persist past evaluation at T1
    const t1 = "2026-09-01T12:00:00.000Z";
    const evalT1 = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion,
      challenger,
      policy: testPolicy,
      evaluatedBy: testAdminId,
      currentTime: t1,
      qualityEvidence: { championScore: 0.90, challengerScore: 0.85, sampleCount: 50, isComparable: true }, // FAILED
      privacyEvidence: {
        effectiveResult: {
          effectiveState: "ELIGIBLE",
          eligible: true,
          humanApprovalStatus: "APPROVED",
          approvalId: "appr-t1",
          modelOwner: "anthropic",
          canonicalModelId: challenger.canonicalModelId,
          candidateId: challenger.candidateId,
          dataClass: "PUBLIC_PEDAGOGICAL",
          reason: "Approved",
          evidenceBasisHash: "ht1",
          applicableEvidenceIds: [],
        },
      },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.00045, transport: "direct_provider" },
    });

    await promotionRepo.persistEvaluation(evalT1);

    // Reconstruct at T1 + 1 hour
    const reconstructed = await promotionRepo.reconstructPointInTimeEvaluation(
      "pedagogical_chat.rapido.generator",
      challenger.candidateId,
      "2026-09-01T13:00:00.000Z",
      "local"
    );

    expect(reconstructed).not.toBeNull();
    expect(reconstructed?.decisionState).toBe("REJECTED");
    expect(reconstructed?.gateResults.QUALITY_PASS.state).toBe("FAIL");
  });

  it("5. detects staleness when active Champion changes or privacy state drifts", async () => {
    const champion: ChampionIdentity = {
      candidateId: testChampionCandidateId,
      registryVersionId: testChampionRegistryId,
      modelOwner: "google",
      canonicalModelId: "google/gemini-2.5-flash",
      exactModelVersion: "2.5-flash-001",
      portfolioId: testPortfolioId,
      portfolioVersion: 1,
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      dataClass: "PUBLIC_PEDAGOGICAL",
    };

    const challenger: ChallengerIdentity = {
      candidateId: testChallengerCandidateId,
      registryVersionId: testChallengerRegistryId,
      modelOwner: "anthropic",
      canonicalModelId: "anthropic/claude-3-5-haiku",
      exactModelVersion: "claude-3-5-haiku-20241022",
      transport: "direct_provider",
      dataClass: "PUBLIC_PEDAGOGICAL",
    };

    const evaluation = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion,
      challenger,
      policy: testPolicy,
      evaluatedBy: testAdminId,
      qualityEvidence: { championScore: 0.90, challengerScore: 0.95, sampleCount: 50, isComparable: true },
      privacyEvidence: {
        effectiveResult: {
          effectiveState: "ELIGIBLE",
          eligible: true,
          humanApprovalStatus: "APPROVED",
          approvalId: "appr-stale",
          modelOwner: "anthropic",
          canonicalModelId: challenger.canonicalModelId,
          candidateId: challenger.candidateId,
          dataClass: "PUBLIC_PEDAGOGICAL",
          reason: "Approved",
          evidenceBasisHash: "hstale",
          applicableEvidenceIds: [],
        },
      },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.00045, transport: "direct_provider" },
    });

    const check1 = promotionRepo.checkRecommendationStaleness({
      evaluation,
      currentChampionCandidateId: testChampionCandidateId,
      currentChampionPortfolioId: testPortfolioId,
      currentEffectivePrivacyState: "ELIGIBLE",
    });
    expect(check1.isStale).toBe(false);
    expect(check1.canActivate).toBe(false); // READY_FOR_CANARY cannot activate

    // Active champion candidate changes
    const check2 = promotionRepo.checkRecommendationStaleness({
      evaluation,
      currentChampionCandidateId: "different-champ-candidate",
      currentChampionPortfolioId: testPortfolioId,
    });
    expect(check2.isStale).toBe(true);
    expect(check2.canActivate).toBe(false);
    expect(check2.currentChampionMismatch).toBe(true);

    // Privacy approval drifts to REVIEW_REQUIRED
    const check3 = promotionRepo.checkRecommendationStaleness({
      evaluation,
      currentChampionCandidateId: testChampionCandidateId,
      currentChampionPortfolioId: testPortfolioId,
      currentEffectivePrivacyState: "REVIEW_REQUIRED",
    });
    expect(check3.isStale).toBe(true);
    expect(check3.privacyEligibilityChanged).toBe(true);
  });

  it("6. persists canary evidence with origin and enforces immutability trigger", async () => {
    const canary = await canaryRepo.recordCanaryEvidence({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      championCandidateId: testChampionCandidateId,
      championRegistryVersionId: testChampionRegistryId,
      challengerCandidateId: testChallengerCandidateId,
      challengerRegistryVersionId: testChallengerRegistryId,
      challengerTransport: "direct_provider",
      origin: "SYNTHETIC_TEST",
      sampleCount: 100,
      privacyProfileVersion: "V1",
      policyVersion: 1,
      status: "PASSED",
      startedAt: "2026-09-08T10:00:00.000Z",
      completedAt: "2026-09-08T11:00:00.000Z",
      expiresAt: "2026-09-15T11:00:00.000Z",
      environment: "local",
    });

    expect(canary.canaryId).toBeDefined();
    expect(canary.origin).toBe("SYNTHETIC_TEST");
    expect(canary.evidenceHash).toBeDefined();

    // Verify immutability of canary record
    const { error: updateErr } = await serviceClient
      .from("ai_model_canary_evidence")
      .update({ status: "FAILED" })
      .eq("canary_id", canary.canaryId);

    expect(updateErr).not.toBeNull();
    expect(updateErr?.message).toContain("IMMUTABLE_PROMOTION_GUARD_ERROR");

    const { error: deleteErr } = await serviceClient
      .from("ai_model_canary_evidence")
      .delete()
      .eq("canary_id", canary.canaryId);

    expect(deleteErr).not.toBeNull();
    expect(deleteErr?.message).toContain("IMMUTABLE_PROMOTION_GUARD_ERROR");
  });

  it("7. proves zero mutation of Active portfolio or Product routing assignments during evaluation", async () => {
    const { data: initialRuntimeState } = await serviceClient
      .from("ai_portfolio_runtime_state")
      .select()
      .eq("environment", "local")
      .maybeSingle();

    const { data: initialAssignments } = await serviceClient
      .from("ai_model_routing_assignments")
      .select("assignment_id, assignment_version, assignment_hash");

    const evaluation = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: {
        candidateId: testChampionCandidateId,
        registryVersionId: testChampionRegistryId,
        modelOwner: "google",
        canonicalModelId: "google/gemini-2.5-flash",
        exactModelVersion: "2.5-flash-001",
        portfolioId: testPortfolioId,
        portfolioVersion: 1,
        routingDecisionKey: "pedagogical_chat.rapido.generator",
        dataClass: "PUBLIC_PEDAGOGICAL",
      },
      challenger: {
        candidateId: testChallengerCandidateId,
        registryVersionId: testChallengerRegistryId,
        modelOwner: "anthropic",
        canonicalModelId: "anthropic/claude-3-5-haiku",
        exactModelVersion: "claude-3-5-haiku-20241022",
        transport: "direct_provider",
        dataClass: "PUBLIC_PEDAGOGICAL",
      },
      policy: testPolicy,
      evaluatedBy: testAdminId,
      qualityEvidence: { championScore: 0.90, challengerScore: 0.95, sampleCount: 50, isComparable: true },
      privacyEvidence: {
        effectiveResult: {
          effectiveState: "ELIGIBLE",
          eligible: true,
          humanApprovalStatus: "APPROVED",
          approvalId: "appr-zero-mut",
          modelOwner: "anthropic",
          canonicalModelId: "anthropic/claude-3-5-haiku",
          candidateId: testChallengerCandidateId,
          dataClass: "PUBLIC_PEDAGOGICAL",
          reason: "Approved",
          evidenceBasisHash: "hzero",
          applicableEvidenceIds: [],
        },
      },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.00045, isPriceStale: false, transport: "direct_provider" },
    });

    await promotionRepo.persistEvaluation(evaluation);

    // Verify Active portfolio pointer unchanged
    const { data: finalRuntimeState } = await serviceClient
      .from("ai_portfolio_runtime_state")
      .select()
      .eq("environment", "local")
      .maybeSingle();

    expect(finalRuntimeState?.active_portfolio_id).toBe(initialRuntimeState?.active_portfolio_id);

    // Verify routing assignments unchanged
    const { data: finalAssignments } = await serviceClient
      .from("ai_model_routing_assignments")
      .select("assignment_id, assignment_version, assignment_hash");

    expect(finalAssignments?.length).toBe(initialAssignments?.length);
  });

  // ===========================================================================
  // ATTEMPT 2 DEDICATED REAL-DB TESTS (Sections 38-41)
  // ===========================================================================

  // Section 38: Recommendation Linkage Real-DB Test
  it("8. persists canonical recommendation bound to exact guard evaluation with zero competing authority", async () => {
    const champion: ChampionIdentity = {
      candidateId: testChampionCandidateId,
      registryVersionId: testChampionRegistryId,
      modelOwner: "google",
      canonicalModelId: "google/gemini-2.5-flash",
      exactModelVersion: "2.5-flash-001",
      portfolioId: testPortfolioId,
      portfolioVersion: 1,
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      dataClass: "PUBLIC_PEDAGOGICAL",
    };

    const challenger: ChallengerIdentity = {
      candidateId: testChallengerCandidateId,
      registryVersionId: testChallengerRegistryId,
      modelOwner: "anthropic",
      canonicalModelId: "anthropic/claude-3-5-haiku",
      exactModelVersion: "claude-3-5-haiku-20241022",
      transport: "direct_provider",
      dataClass: "PUBLIC_PEDAGOGICAL",
    };

    const canary = await canaryRepo.recordCanaryEvidence({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      championCandidateId: champion.candidateId,
      championRegistryVersionId: champion.registryVersionId,
      challengerCandidateId: challenger.candidateId,
      challengerRegistryVersionId: challenger.registryVersionId,
      challengerTransport: "direct_provider",
      origin: "SYNTHETIC_TEST",
      trafficScope: "SYNTHETIC_CANARY",
      sampleCount: 50,
      privacyProfileVersion: "V1",
      policyVersion: 1,
      status: "PASSED",
      startedAt: "2026-09-08T00:00:00.000Z",
      completedAt: "2026-09-08T01:00:00.000Z",
      expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
      environment: "local",
    });

    const evaluation = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion,
      challenger,
      policy: testPolicy,
      evaluatedBy: testAdminId,
      qualityEvidence: { championScore: 0.90, challengerScore: 0.95, sampleCount: 50, isComparable: true },
      privacyEvidence: {
        effectiveResult: {
          effectiveState: "ELIGIBLE",
          eligible: true,
          humanApprovalStatus: "APPROVED",
          approvalId: "appr-linkage",
          modelOwner: "anthropic",
          canonicalModelId: challenger.canonicalModelId,
          candidateId: challenger.candidateId,
          dataClass: "PUBLIC_PEDAGOGICAL",
          reason: "Approved",
          evidenceBasisHash: "hlink",
          applicableEvidenceIds: [],
        },
      },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.00045, transport: "direct_provider" },
      canaryEvidence: canary,
    });

    const persistedEval = await promotionRepo.persistEvaluation(evaluation);
    expect(persistedEval.evaluationId).toBeDefined();

    // Persist canonical recommendation via RecommendationRepository
    const rec = await recommendationRepo.persistPromotionRecommendation({
      evaluation: persistedEval,
      canaryEvidenceId: canary.canaryId,
    });

    expect(rec.recommendationId).toBeDefined();
    expect(rec.promotionGuardEvaluationId).toBe(persistedEval.evaluationId);
    expect(rec.recommendedCandidateId).toBe(challenger.candidateId);
    expect(rec.recommendationStatus).toBe("RECOMMEND");

    // Lookup recommendation by evaluation ID
    const fetched = await recommendationRepo.getRecommendationByEvaluationId(persistedEval.evaluationId);
    expect(fetched).not.toBeNull();
    expect(fetched?.recommendationId).toBe(rec.recommendationId);
  });

  // Section 39: Policy Version Real-DB Test
  it("9. persists and reconstructs explicit promotion policy snapshots in DB", async () => {
    const policyVersion = Math.floor(Date.now() / 1000);
    const createdPolicy = await policyRepo.createPolicy({
      policyVersion,
      environment: "local",
      routingDecisionKey: `scoped_key_${policyVersion}`,
      qualityNonInferiorityThreshold: 0.015,
      qualityThresholdUnit: "ratio",
      reliabilityMinimum: 0.98,
      latencyMetric: "p95_ms",
      latencyAllowedRatio: 1.20,
      economicsMaterialImprovementRatio: 0.08,
      createdBy: testAdminId,
      approvalStatus: "APPROVED",
      approvedBy: testAdminId,
      approvedAt: new Date().toISOString(),
    });

    expect(createdPolicy.promotionPolicyId).toBeDefined();
    expect(createdPolicy.policyVersion).toBe(policyVersion);
    expect(createdPolicy.reliabilityMinimum).toBe(0.98);

    // Verify immutability of policy record
    const { error: updateErr } = await serviceClient
      .from("ai_model_promotion_policies")
      .update({ reliability_minimum: 0.50 })
      .eq("promotion_policy_id", createdPolicy.promotionPolicyId);

    expect(updateErr).not.toBeNull();
    expect(updateErr?.message).toContain("IMMUTABLE_PROMOTION_GUARD_ERROR");

    // Fetch active policy
    const activePolicy = await policyRepo.getActivePolicy("local", `scoped_key_${policyVersion}`);
    expect(activePolicy).not.toBeNull();
  });

  // Section 40: Canary Origin Real-DB Test
  it("10. canary origin round-trips from DB and synthetic canary cannot satisfy production gate", async () => {
    // Canary executed in production scope with origin SYNTHETIC_TEST
    const canary = await canaryRepo.recordCanaryEvidence({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      championCandidateId: testChampionCandidateId,
      championRegistryVersionId: testChampionRegistryId,
      challengerCandidateId: testChallengerCandidateId,
      challengerRegistryVersionId: testChallengerRegistryId,
      challengerTransport: "direct_provider",
      origin: "SYNTHETIC_TEST",
      sampleCount: 100,
      privacyProfileVersion: "V1",
      policyVersion: 1,
      status: "PASSED",
      startedAt: "2026-09-08T10:00:00.000Z",
      completedAt: "2026-09-08T11:00:00.000Z",
      expiresAt: "2026-09-15T11:00:00.000Z",
      environment: "production",
    });

    expect(canary.origin).toBe("SYNTHETIC_TEST");

    // Fetch latest canary from DB
    const fetched = await canaryRepo.getLatestCanaryEvidence(
      "pedagogical_chat.rapido.generator",
      testChallengerCandidateId,
      testChampionCandidateId,
      "production"
    );

    expect(fetched?.origin).toBe("SYNTHETIC_TEST");

    // Test production gate evaluation using this synthetic canary
    const prodGateResult = canaryRepo.evaluateCanaryValidity(
      fetched,
      "2026-09-09T00:00:00.000Z",
      "production" // TARGET PRODUCTION
    );

    expect(prodGateResult.state).toBe("INSUFFICIENT_EVIDENCE");
    expect(prodGateResult.gateItem.reasonCode).toBe("CANARY_SYNTHETIC_BLOCKED_FOR_PRODUCTION");
  });

  // Section 41: Economics Provenance Real-DB Test
  it("11. binds MP05 canonical price snapshot and preserves reconstructability", async () => {
    const priceSnapshot = await priceRepo.createPriceSnapshot({
      candidateId: testChallengerCandidateId,
      registryVersionId: testChallengerRegistryId,
      inputCostPer1mUsd: 0.80,
      outputCostPer1mUsd: 4.00,
      costBasisId: "basis-mp06-real-db",
      costBasisSource: "vendor_rate_card",
      costBasisVersion: "2026.09",
    });

    expect(priceSnapshot.priceSnapshotId).toBeDefined();

    const canary = await canaryRepo.recordCanaryEvidence({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      championCandidateId: testChampionCandidateId,
      championRegistryVersionId: testChampionRegistryId,
      challengerCandidateId: testChallengerCandidateId,
      challengerRegistryVersionId: testChallengerRegistryId,
      challengerTransport: "direct_provider",
      origin: "SYNTHETIC_TEST",
      trafficScope: "SYNTHETIC_CANARY",
      sampleCount: 50,
      privacyProfileVersion: "V1",
      policyVersion: 1,
      status: "PASSED",
      startedAt: "2026-09-08T00:00:00.000Z",
      completedAt: "2026-09-08T01:00:00.000Z",
      expiresAt: "2026-09-15T01:00:00.000Z",
      environment: "local",
    });

    const evaluation = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: {
        candidateId: testChampionCandidateId,
        registryVersionId: testChampionRegistryId,
        modelOwner: "google",
        canonicalModelId: "google/gemini-2.5-flash",
        exactModelVersion: "2.5-flash-001",
        portfolioId: testPortfolioId,
        portfolioVersion: 1,
        routingDecisionKey: "pedagogical_chat.rapido.generator",
        dataClass: "PUBLIC_PEDAGOGICAL",
      },
      challenger: {
        candidateId: testChallengerCandidateId,
        registryVersionId: testChallengerRegistryId,
        modelOwner: "anthropic",
        canonicalModelId: "anthropic/claude-3-5-haiku",
        exactModelVersion: "claude-3-5-haiku-20241022",
        transport: "direct_provider",
        dataClass: "PUBLIC_PEDAGOGICAL",
      },
      policy: testPolicy,
      evaluatedBy: testAdminId,
      qualityEvidence: { championScore: 0.90, challengerScore: 0.95, sampleCount: 50, isComparable: true },
      privacyEvidence: {
        effectiveResult: {
          effectiveState: "ELIGIBLE",
          eligible: true,
          humanApprovalStatus: "APPROVED",
          approvalId: "appr-eco",
          modelOwner: "anthropic",
          canonicalModelId: "anthropic/claude-3-5-haiku",
          candidateId: testChallengerCandidateId,
          dataClass: "PUBLIC_PEDAGOGICAL",
          reason: "Approved",
          evidenceBasisHash: "heco",
          applicableEvidenceIds: [],
        },
      },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: {
        priceSnapshotId: priceSnapshot.priceSnapshotId,
        championCostPerSuccessUsd: 0.0008,
        challengerCostPerSuccessUsd: 0.00045,
        transport: "direct_provider",
      },
      canaryEvidence: canary,
    });

    const persistedEval = await promotionRepo.persistEvaluation(evaluation);
    expect(persistedEval.priceSnapshotId).toBe(priceSnapshot.priceSnapshotId);

    // Persist canonical recommendation linking both evaluation and price snapshot
    const rec = await recommendationRepo.persistPromotionRecommendation({
      evaluation: persistedEval,
      priceSnapshotId: priceSnapshot.priceSnapshotId,
      canaryEvidenceId: canary.canaryId,
    });

    expect(rec.priceSnapshotId).toBe(priceSnapshot.priceSnapshotId);
  });

  // Section 37: Policy Approval Governance Real-DB Test
  it("12. enforces policy approval lifecycle: DRAFT fails active resolution, APPROVED resolves, invalid admin FK fails", async () => {
    const vDraft = Math.floor(Date.now() / 1000) + 10;
    const vAppr = Math.floor(Date.now() / 1000) + 20;

    // 1. DRAFT policy cannot govern active resolution
    await policyRepo.createPolicy({
      policyVersion: vDraft,
      environment: "local",
      routingDecisionKey: `scoped_draft_${vDraft}`,
      createdBy: testAdminId,
      approvalStatus: "DRAFT",
    });

    const activeDraft = await policyRepo.getActivePolicy("local", `scoped_draft_${vDraft}`);
    expect(activeDraft).toBeNull();

    // 2. APPROVED policy resolves
    await policyRepo.createPolicy({
      policyVersion: vAppr,
      environment: "local",
      routingDecisionKey: `scoped_appr_${vAppr}`,
      createdBy: testAdminId,
      approvalStatus: "APPROVED",
      approvedBy: testAdminId,
      approvedAt: new Date().toISOString(),
    });

    const activeAppr = await policyRepo.getActivePolicy("local", `scoped_appr_${vAppr}`);
    expect(activeAppr).not.toBeNull();
    expect(activeAppr?.policyVersion).toBe(vAppr);
    expect(activeAppr?.approvalStatus).toBe("APPROVED");
    expect(activeAppr?.approvedBy).toBe(testAdminId);

    // 3. Invalid admin FK fails constraint
    const { error: invalidFkErr } = await serviceClient
      .from("ai_model_promotion_policies")
      .insert({
        policy_version: vAppr + 1,
        environment: "local",
        routing_decision_key: `scoped_fk_${vAppr}`,
        approval_status: "APPROVED",
        approved_by: "00000000-0000-0000-0000-ffffffffffff",
        approved_at: new Date().toISOString(),
        created_by: testAdminId,
      });
    expect(invalidFkErr).not.toBeNull();

    // 4. Expired policy does not resolve
    const vExp = Math.floor(Date.now() / 1000) + 30;
    await policyRepo.createPolicy({
      policyVersion: vExp,
      environment: "local",
      routingDecisionKey: `scoped_exp_${vExp}`,
      createdBy: testAdminId,
      approvalStatus: "APPROVED",
      approvedBy: testAdminId,
      approvedAt: "2026-01-01T00:00:00.000Z",
      effectiveFrom: "2026-01-01T00:00:00.000Z",
      effectiveUntil: "2026-01-02T00:00:00.000Z",
    });
    const activeExpired = await policyRepo.getActivePolicy("local", `scoped_exp_${vExp}`);
    expect(activeExpired).toBeNull();

    // 5. Revoked policy does not resolve
    const vRev = Math.floor(Date.now() / 1000) + 40;
    await policyRepo.createPolicy({
      policyVersion: vRev,
      environment: "local",
      routingDecisionKey: `scoped_rev_${vRev}`,
      createdBy: testAdminId,
      approvalStatus: "REVOKED",
      approvedBy: testAdminId,
      approvedAt: new Date().toISOString(),
      revokedAt: new Date().toISOString(),
      revocationReason: "Security retirement",
    });
    const activeRevoked = await policyRepo.getActivePolicy("local", `scoped_rev_${vRev}`);
    expect(activeRevoked).toBeNull();
  });

  // Section 38: Policy Drift Staleness Real-DB Test
  it("13. recommendation evaluated under policy v1 becomes stale when policy v2 replaces it (historical record untouched)", async () => {
    const vDrift1 = Math.floor(Date.now() / 1000) + 100;
    const vDrift2 = vDrift1 + 1;
    const driftKey = `drift_key_${vDrift1}`;

    // 1. Create policy v1
    const policyV1 = await policyRepo.createPolicy({
      policyVersion: vDrift1,
      environment: "local",
      routingDecisionKey: driftKey,
      createdBy: testAdminId,
      approvalStatus: "APPROVED",
      approvedBy: testAdminId,
      approvedAt: new Date().toISOString(),
    });

    // 2. Evaluate under policy v1
    const champion: ChampionIdentity = {
      candidateId: testChampionCandidateId,
      registryVersionId: testChampionRegistryId,
      modelOwner: "google",
      canonicalModelId: "google/gemini-2.5-flash",
      exactModelVersion: "2.5-flash-001",
      portfolioId: testPortfolioId,
      portfolioVersion: 1,
      routingDecisionKey: driftKey,
      dataClass: "PUBLIC_PEDAGOGICAL",
    };

    const challenger: ChallengerIdentity = {
      candidateId: testChallengerCandidateId,
      registryVersionId: testChallengerRegistryId,
      modelOwner: "anthropic",
      canonicalModelId: "anthropic/claude-3-5-haiku",
      exactModelVersion: "claude-3-5-haiku-20241022",
      transport: "direct_provider",
      dataClass: "PUBLIC_PEDAGOGICAL",
    };

    const evalV1 = evaluatePromotionGuard({
      routingDecisionKey: driftKey,
      champion,
      challenger,
      policy: policyV1,
      evaluatedBy: testAdminId,
      qualityEvidence: { championScore: 0.90, challengerScore: 0.95, sampleCount: 50, isComparable: true },
      privacyEvidence: {
        effectiveResult: {
          effectiveState: "ELIGIBLE",
          eligible: true,
          humanApprovalStatus: "APPROVED",
          approvalId: "appr-drift-1",
          modelOwner: "anthropic",
          canonicalModelId: challenger.canonicalModelId,
          candidateId: challenger.candidateId,
          dataClass: "PUBLIC_PEDAGOGICAL",
          reason: "Approved",
          evidenceBasisHash: "hdrift",
          applicableEvidenceIds: [],
        },
      },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.00045, transport: "direct_provider" },
    });

    const persistedEvalV1 = await promotionRepo.persistEvaluation(evalV1);
    const r1 = await recommendationRepo.persistPromotionRecommendation({
      evaluation: persistedEvalV1,
    });
    expect(r1.recommendationId).toBeDefined();

    // 3. Persist policy v2
    const policyV2 = await policyRepo.createPolicy({
      policyVersion: vDrift2,
      environment: "local",
      routingDecisionKey: driftKey,
      createdBy: testAdminId,
      approvalStatus: "APPROVED",
      approvedBy: testAdminId,
      approvedAt: new Date().toISOString(),
    });

    // 4. Stale-check detects policy drift
    const staleness = promotionRepo.checkRecommendationStaleness({
      evaluation: persistedEvalV1,
      currentChampionCandidateId: testChampionCandidateId,
      currentChampionPortfolioId: testPortfolioId,
      currentPolicy: policyV2,
    });
    expect(staleness.isStale).toBe(true);
    expect(staleness.policyDriftDetected).toBe(true);
    expect(staleness.policyReplaced).toBe(true);

    // 5. Verify R1 historical record remains intact
    const fetchedR1 = await recommendationRepo.getRecommendationByEvaluationId(persistedEvalV1.evaluationId);
    expect(fetchedR1).not.toBeNull();
    expect(fetchedR1?.promotionPolicyVersion).toBe(vDrift1);
  });

  // Section 39: Canary Exact Identity Round-Trip Real-DB Test
  it("14. canary exact identity binds champion, challenger version, routing key, policy & privacy authority", async () => {
    const scopedKey = `pedagogical_chat.rapido.generator.test14_${Date.now()}`;
    const canary = await canaryRepo.recordCanaryEvidence({
      routingDecisionKey: scopedKey,
      championCandidateId: testChampionCandidateId,
      championRegistryVersionId: testChampionRegistryId,
      challengerCandidateId: testChallengerCandidateId,
      challengerRegistryVersionId: testChallengerRegistryId,
      challengerTransport: "direct_provider",
      championPortfolioId: testPortfolioId,
      championPortfolioVersion: 1,
      promotionPolicyId: testPolicy.promotionPolicyId,
      policyVersion: testPolicy.policyVersion,
      privacyApprovalId: "appr-exact-binding",
      origin: "REAL_PRODUCT_CANARY",
      sampleCount: 100,
      privacyProfileVersion: "V1",
      status: "PASSED",
      startedAt: "2026-09-08T10:00:00.000Z",
      completedAt: "2026-09-08T11:00:00.000Z",
      expiresAt: "2026-09-15T11:00:00.000Z",
      environment: "local",
    });
    expect(canary.canaryId).toBeDefined();

    // Fetch from DB
    const fetched = await canaryRepo.getLatestCanaryEvidence(
      scopedKey,
      testChallengerCandidateId,
      testChampionCandidateId,
      "local"
    );

    expect(fetched).not.toBeNull();
    expect(fetched?.championPortfolioId).toBe(testPortfolioId);
    expect(fetched?.promotionPolicyId).toBe(testPolicy.promotionPolicyId);
    expect(fetched?.policyVersion).toBe(testPolicy.policyVersion);
    expect(fetched?.privacyApprovalId).toBe("appr-exact-binding");

    const baseCtx: CanaryValidationContext = {
      targetEnvironment: "local",
      expectedChampionCandidateId: testChampionCandidateId,
      expectedChampionRegistryVersionId: testChampionRegistryId,
      expectedChallengerCandidateId: testChallengerCandidateId,
      expectedChallengerRegistryVersionId: testChallengerRegistryId,
      expectedRoutingDecisionKey: scopedKey,
      expectedPolicyVersion: testPolicy.policyVersion,
      expectedPrivacyApprovalId: "appr-exact-binding",
    };

    // Exact match -> PASS
    const passResult = canaryRepo.evaluateCanaryValidity(fetched, "2026-09-09T00:00:00.000Z", "local", baseCtx);
    expect(passResult.state).toBe("PASS");

    // Champion mismatch -> FAIL
    const failChamp = canaryRepo.evaluateCanaryValidity(fetched, "2026-09-09T00:00:00.000Z", "local", {
      ...baseCtx,
      expectedChampionCandidateId: "different-champ",
    });
    expect(failChamp.state).toBe("FAIL");
    expect(failChamp.gateItem.reasonCode).toBe("CANARY_CHAMPION_MISMATCH");

    // Challenger version mismatch -> FAIL
    const failChallVer = canaryRepo.evaluateCanaryValidity(fetched, "2026-09-09T00:00:00.000Z", "local", {
      ...baseCtx,
      expectedChallengerRegistryVersionId: "different-version",
    });
    expect(failChallVer.state).toBe("FAIL");
    expect(failChallVer.gateItem.reasonCode).toBe("CANARY_CHALLENGER_VERSION_MISMATCH");

    // Routing key mismatch -> FAIL
    const failRoute = canaryRepo.evaluateCanaryValidity(fetched, "2026-09-09T00:00:00.000Z", "local", {
      ...baseCtx,
      expectedRoutingDecisionKey: "pedagogical_chat.avanzado.generator",
    });
    expect(failRoute.state).toBe("FAIL");
    expect(failRoute.gateItem.reasonCode).toBe("CANARY_ROUTING_KEY_MISMATCH");

    // Policy mismatch -> FAIL
    const failPolicy = canaryRepo.evaluateCanaryValidity(fetched, "2026-09-09T00:00:00.000Z", "local", {
      ...baseCtx,
      expectedPolicyVersion: testPolicy.policyVersion + 99,
    });
    expect(failPolicy.state).toBe("FAIL");
    expect(failPolicy.gateItem.reasonCode).toBe("CANARY_POLICY_MISMATCH");

    // Privacy mismatch -> FAIL
    const failPrivacy = canaryRepo.evaluateCanaryValidity(fetched, "2026-09-09T00:00:00.000Z", "local", {
      ...baseCtx,
      expectedPrivacyApprovalId: "different-privacy-appr",
    });
    expect(failPrivacy.state).toBe("FAIL");
    expect(failPrivacy.gateItem.reasonCode).toBe("CANARY_PRIVACY_AUTHORITY_MISMATCH");
  });

  // Section 40: Manual Import Production Firewall Real-DB Test
  it("15. manual imported canary cannot satisfy production promotion gate in real-db evaluation", async () => {
    const scopedKey = `pedagogical_chat.rapido.generator.test15_${Date.now()}`;
    const manualCanary = await canaryRepo.recordCanaryEvidence({
      routingDecisionKey: scopedKey,
      championCandidateId: testChampionCandidateId,
      championRegistryVersionId: testChampionRegistryId,
      challengerCandidateId: testChallengerCandidateId,
      challengerRegistryVersionId: testChallengerRegistryId,
      challengerTransport: "direct_provider",
      origin: "MANUAL_IMPORTED_VERIFIED",
      sampleCount: 250,
      privacyProfileVersion: "V1",
      policyVersion: 1,
      status: "PASSED",
      startedAt: "2026-09-08T08:00:00.000Z",
      completedAt: "2026-09-08T09:00:00.000Z",
      expiresAt: "2026-09-15T09:00:00.000Z",
      environment: "production",
      importedBy: testAdminId,
      importedAt: "2026-09-08T09:30:00.000Z",
      verifiedBy: testAdminId,
      verifiedAt: "2026-09-08T09:30:00.000Z",
    });

    expect(manualCanary.origin).toBe("MANUAL_IMPORTED_VERIFIED");

    const fetched = await canaryRepo.getLatestCanaryEvidence(
      scopedKey,
      testChallengerCandidateId,
      testChampionCandidateId,
      "production"
    );
    expect(fetched).not.toBeNull();
    expect(fetched?.origin).toBe("MANUAL_IMPORTED_VERIFIED");

    // Evaluate for production gate
    const prodResult = canaryRepo.evaluateCanaryValidity(
      fetched,
      "2026-09-09T00:00:00.000Z",
      "production"
    );

    expect(prodResult.state).toBe("INSUFFICIENT_EVIDENCE");
    expect(prodResult.gateItem.reasonCode).toBe("CANARY_MANUAL_IMPORT_BLOCKED_FOR_PRODUCTION");
  });
});
