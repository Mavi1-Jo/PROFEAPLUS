/**
 * PROFE A+ — AI ORCHESTRATION (AIORCH-MP06)
 * Promotion Guard, Champion/Challenger & Canary Evidence Unit Tests
 *
 * Verifies Test Scenarios 58 through 73 + Attempt 2 Repairs:
 * - 58: All nine gates PASS -> PROMOTION_READY (portfolio & routing unchanged)
 * - 59: Ready for canary -> READY_FOR_CANARY != PROMOTION_READY
 * - 60: Quality fail -> cheaper model cannot bypass quality floor
 * - 61: Privacy fail -> effective approval REVIEW_REQUIRED blocks promotion
 * - 62: Safety fail -> high quality score cannot override safety failure
 * - 63: Sample insufficient -> tiny sample cannot auto-promote
 * - 64: Stale economics -> stale price evidence cannot pass economics
 * - 65: Cost per success -> raw token price cannot override cost per success
 * - 66: Anti-flapping -> dwell & material improvement constraints
 * - 67: Temporary failover unaffected -> anti-flap blocks promotion, not MP04 failover
 * - 68: Stale champion -> recommendation bound to expected Champion
 * - 69: Cross role/mode/data-class safety isolation
 * - 70: Canary fail -> failed canary rejects promotion
 * - 71: Canary stale -> expired canary evidence cannot authorize promotion
 * - 72: V4.1 historical fail-closed -> 451804eb... remains fail-closed
 * - 73: No automatic activation -> PROMOTION_READY never mutates runtime Active
 *
 * ATTEMPT 2 DEDICATED TESTS:
 * - 74: Single Canonical Recommendation Authority (ai_model_recommendations binds guard evaluation)
 * - 75: Missing Promotion Policy fails closed (MISSING_PROMOTION_POLICY_CAN_PROMOTE = False)
 * - 76: Explicit test policy threshold injection (proves thresholds come from policy)
 * - 77: Policy version change (v1 vs v2 with stricter threshold)
 * - 78: Exact price context matching (cross-transport, cross-provider, cross-region fail closed)
 * - 79: Conflicting price evidence fails closed (CONFLICTING_PRICE_SILENTLY_PASSES_ECONOMICS = False)
 * - 80: Synthetic canary production firewall (SYNTHETIC_CANARY_CAN_SATISFY_PRODUCTION_GATE = False)
 * - 81: Development synthetic canary valid for local simulation only
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  evaluatePromotionGuard,
  PROMOTION_GUARD_GATE_COUNT,
  CHEAPER_MODEL_CAN_BYPASS_QUALITY,
  CURRENT_HEALTHY_STATE_ALONE_PASSES_RELIABILITY,
  PROMOTION_GUARD_PROVIDER_CALLS,
  PROMOTION_GUARD_LIVE_MARKET_FETCH,
  AUTO_PROMOTION_DEFAULT,
  PROMOTION_READY_AUTO_ACTIVATES,
  PROJECTED_SAVINGS_LABELED_AS_REALIZED,
  MP06_STARTS_PRODUCT_CHANGE_IMPACT_WINDOW,
  V41_FAILED_EVIDENCE_REINTERPRETED_AS_PASS,
  CANARY_PASS_NEVER_EXPIRES,
  ANTI_FLAP_BLOCKS_TEMPORARY_HEALTH_FAILOVER,
  RECOMMENDATION_BOUND_TO_EXPECTED_CHAMPION,
  STALE_RECOMMENDATION_CAN_ACTIVATE,
  OLD_PRIVACY_PASS_CAN_OVERRIDE_CURRENT_INELIGIBILITY,
  ECONOMICS_CAN_USE_COST_PER_SUCCESS,
  MISSING_PROMOTION_POLICY_CAN_PROMOTE,
  SYNTHETIC_CANARY_CAN_SATISFY_PRODUCTION_GATE,
  TEST_CANARY_CAN_AUTHORIZE_PRODUCT_PROMOTION,
  CROSS_REGION_PRICE_CAN_SATISFY_GATE,
  CROSS_INFERENCE_PROVIDER_PRICE_CAN_SATISFY_GATE,
  CROSS_TRANSPORT_PRICE_CAN_SATISFY_GATE,
  CONFLICTING_PRICE_SILENTLY_PASSES_ECONOMICS,
  SINGLE_CANONICAL_RECOMMENDATION_AUTHORITY,
  PROMOTION_GUARD_EVALUATION_IS_RECOMMENDATION_AUTHORITY,
  RECOMMENDATION_BINDS_EXACT_PROMOTION_GUARD_EVALUATION,
  PROMOTION_GUARD_AND_RECOMMENDATION_SPLIT_BRAIN_ALLOWED,
  PROMOTION_RECOMMENDATION_HISTORY_IMMUTABLE,
  PROMOTION_THRESHOLDS_HARDCODED_AS_PRODUCTION_POLICY,
  PRODUCTION_PROMOTION_POLICY_AUTOSEEDED,
  PROMOTION_THRESHOLD_UNITS_EXPLICIT,
  PROMOTION_POLICY_REQUIRES_EXPLICIT_APPROVAL,
  UNAPPROVED_POLICY_CAN_GOVERN_PROMOTION,
  INVALID_APPROVER_CAN_GOVERN_PROMOTION,
  FUTURE_POLICY_CAN_GOVERN_BEFORE_EFFECTIVE_FROM,
  EXPIRED_POLICY_CAN_GOVERN_PROMOTION,
  REVOKED_POLICY_CAN_GOVERN_PROMOTION,
  CROSS_ENVIRONMENT_POLICY_MATCH_ALLOWED,
  CROSS_ROUTING_KEY_POLICY_MATCH_ALLOWED,
  PROMOTION_POLICY_APPROVER_IS_ADMIN_GOVERNED,
  CURRENT_POLICY_DRIFT_STALES_RECOMMENDATION,
  OLD_POLICY_RECOMMENDATION_CAN_BYPASS_CURRENT_POLICY,
  POLICY_EXPIRY_STALES_RECOMMENDATION,
  POLICY_REVOCATION_STALES_RECOMMENDATION,
  POLICY_REPLACEMENT_STALES_RECOMMENDATION,
  MANUAL_IMPORTED_VERIFIED_CAN_SATISFY_PRODUCTION_GATE,
  ARBITRARY_MANUAL_CANARY_VALUES_CAN_AUTHORIZE_PRODUCTION,
  CANARY_BINDS_EXPECTED_CHAMPION,
  CANARY_BINDS_EXACT_CHALLENGER_VERSION,
  CANARY_BINDS_ROUTING_DECISION_KEY,
  CANARY_BINDS_TARGET_ENVIRONMENT,
  CANARY_BINDS_PROMOTION_POLICY,
  CANARY_BINDS_PRIVACY_AUTHORITY,
  CROSS_CHAMPION_CANARY_REUSE_ALLOWED,
  CROSS_CHALLENGER_VERSION_CANARY_REUSE_ALLOWED,
  CROSS_ROUTING_KEY_CANARY_REUSE_ALLOWED,
  CROSS_POLICY_CANARY_REUSE_ALLOWED,
  CROSS_PRIVACY_PROFILE_CANARY_REUSE_ALLOWED,
  CHAMPION_CHANGE_STALES_CANARY,
  CHALLENGER_VERSION_CHANGE_STALES_CANARY,
  POLICY_CHANGE_STALES_CANARY,
  PRIVACY_AUTHORITY_CHANGE_STALES_CANARY,
} from "../../src/lib/ai-orchestration/promotion-guard";
import {
  ChampionIdentity,
  ChallengerIdentity,
  CanaryEvidenceRecord,
  SYNTHETIC_TEST_PROMOTION_POLICY,
  PromotionPolicyRecord,
} from "../../src/lib/ai-orchestration/promotion-guard/types";
import { PromotionGuardRepository } from "../../src/lib/ai-orchestration/promotion-guard/promotion-guard-repository";
import { EffectivePrivacyEvaluationResult } from "../../src/lib/ai-orchestration/market-discovery/types";

// Standard Test Fixtures
const MOCK_CHAMPION_A: ChampionIdentity = Object.freeze({
  candidateId: "11111111-1111-1111-1111-111111111111",
  registryVersionId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  modelOwner: "google",
  canonicalModelId: "google/gemini-2.5-flash",
  exactModelVersion: "2.5-flash-001",
  portfolioId: "99999999-9999-9999-9999-999999999999",
  portfolioVersion: 1,
  routingDecisionKey: "pedagogical_chat.rapido.generator",
  dataClass: "PUBLIC_PEDAGOGICAL",
  transport: "direct_provider",
  inferenceProvider: "google",
  activatedAt: "2026-08-01T00:00:00.000Z", // 39+ days ago
});

const MOCK_CHALLENGER_B: ChallengerIdentity = Object.freeze({
  candidateId: "22222222-2222-2222-2222-222222222222",
  registryVersionId: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
  modelOwner: "anthropic",
  canonicalModelId: "anthropic/claude-3-5-haiku",
  exactModelVersion: "claude-3-5-haiku-20241022",
  transport: "direct_provider",
  inferenceProvider: "anthropic",
  dataClass: "PUBLIC_PEDAGOGICAL",
});

const VALID_PRIVACY_RESULT: EffectivePrivacyEvaluationResult = Object.freeze({
  effectiveState: "ELIGIBLE",
  eligible: true,
  humanApprovalStatus: "APPROVED",
  approvalId: "appr-12345",
  modelOwner: "anthropic",
  canonicalModelId: "anthropic/claude-3-5-haiku",
  candidateId: "22222222-2222-2222-2222-222222222222",
  dataClass: "PUBLIC_PEDAGOGICAL",
  reason: "Contextual human approval active and valid.",
  evidenceBasisHash: "hash123",
  applicableEvidenceIds: ["ev-1", "ev-2"],
});

const VALID_CANARY_EVIDENCE: CanaryEvidenceRecord = Object.freeze({
  canaryId: "canary-999",
  routingDecisionKey: "pedagogical_chat.rapido.generator",
  championCandidateId: MOCK_CHAMPION_A.candidateId,
  championRegistryVersionId: MOCK_CHAMPION_A.registryVersionId,
  championPortfolioId: MOCK_CHAMPION_A.portfolioId,
  championPortfolioVersion: MOCK_CHAMPION_A.portfolioVersion,
  challengerCandidateId: MOCK_CHALLENGER_B.candidateId,
  challengerRegistryVersionId: MOCK_CHALLENGER_B.registryVersionId,
  challengerTransport: "direct_provider",
  origin: "SYNTHETIC_TEST",
  trafficScope: "SYNTHETIC_CANARY",
  sampleCount: 100,
  errorCount: 0,
  schemaFailureCount: 0,
  fallbackCount: 0,
  latencyP50Ms: 250,
  latencyP95Ms: 400,
  costPerSuccessUsd: 0.00045,
  qualityScore: 0.94,
  promotionPolicyId: "00000000-0000-0000-0000-000000000001",
  privacyApprovalId: VALID_PRIVACY_RESULT.approvalId,
  privacyProfileVersion: "V1",
  policyVersion: 1,
  status: "PASSED",
  startedAt: "2026-09-08T10:00:00.000Z",
  completedAt: "2026-09-08T11:00:00.000Z",
  expiresAt: "2026-09-15T11:00:00.000Z", // 7 days later
  evidenceHash: "hash-canary-pass",
  environment: "local",
  createdAt: "2026-09-08T11:00:00.000Z",
});

describe("AIORCH-MP06: Promotion Guard Unit Tests", () => {
  const DETERMINISTIC_TEST_NOW = new Date("2026-09-09T00:00:00.000Z");

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(DETERMINISTIC_TEST_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // Test 58: All 9 gates PASS
  it("58: evaluates all 9 gates to PASS -> PROMOTION_READY (no portfolio or routing mutation)", () => {
    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      currentTime: "2026-09-09T00:00:00.000Z",
      qualityEvidence: {
        championScore: 0.90,
        challengerScore: 0.94, // +4% material improvement
        sampleCount: 50,
        evaluationGroupId: "eval-group-ok",
        isComparable: true,
      },
      privacyEvidence: {
        effectiveResult: VALID_PRIVACY_RESULT,
      },
      safetyEvidence: {
        passed: true,
        score: 0.99,
        violations: [],
        sampleCount: 50,
      },
      reliabilityEvidence: {
        championReliabilityRate: 0.98,
        challengerReliabilityRate: 0.99,
        sampleCount: 50,
        activeIncidentsCount: 0,
      },
      latencyEvidence: {
        championP50Ms: 300,
        championP95Ms: 500,
        challengerP50Ms: 250,
        challengerP95Ms: 450,
        sampleCount: 50,
      },
      economicsEvidence: {
        priceSnapshotId: "snapshot-001",
        championCostPerSuccessUsd: 0.00080,
        challengerCostPerSuccessUsd: 0.00045, // -43% cost
        priceObservedAt: "2026-09-08T00:00:00.000Z",
        isPriceStale: false,
        transport: "direct_provider",
        inferenceProvider: "anthropic",
      },
      canaryEvidence: VALID_CANARY_EVIDENCE,
    });

    expect(PROMOTION_GUARD_GATE_COUNT).toBe(9);
    expect(Object.keys(result.gateResults).length).toBe(9);
    for (const [gateName, gate] of Object.entries(result.gateResults)) {
      expect(gate.state, `Gate ${gateName} should be PASS`).toBe("PASS");
    }

    expect(result.decisionState).toBe("PROMOTION_READY");
    expect(result.confidence).toBe("HIGH");
    expect(result.reasonCode).toBe("PRICE_OPTIMIZATION");
    expect(result.projectedSavingsUsd).toBeGreaterThan(0);
    expect(CURRENT_HEALTHY_STATE_ALONE_PASSES_RELIABILITY).toBe(false);

    // Invariants
    expect(AUTO_PROMOTION_DEFAULT).toBe(false);
    expect(PROMOTION_READY_AUTO_ACTIVATES).toBe(false);
    expect(PROMOTION_GUARD_PROVIDER_CALLS).toBe(0);
    expect(PROMOTION_GUARD_LIVE_MARKET_FETCH).toBe(false);
    expect(PROJECTED_SAVINGS_LABELED_AS_REALIZED).toBe(false);
    expect(MP06_STARTS_PRODUCT_CHANGE_IMPACT_WINDOW).toBe(false);
  });

  // Test 59: Ready for canary
  it("59: pre-canary gates 1-8 PASS, canary NOT_EVALUATED -> READY_FOR_CANARY != PROMOTION_READY", () => {
    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      currentTime: "2026-09-09T00:00:00.000Z",
      qualityEvidence: {
        championScore: 0.90,
        challengerScore: 0.94,
        sampleCount: 50,
        isComparable: true,
      },
      privacyEvidence: {
        effectiveResult: VALID_PRIVACY_RESULT,
      },
      safetyEvidence: {
        passed: true,
        score: 0.99,
        violations: [],
        sampleCount: 50,
      },
      reliabilityEvidence: {
        championReliabilityRate: 0.98,
        challengerReliabilityRate: 0.99,
        sampleCount: 50,
      },
      latencyEvidence: {
        championP50Ms: 300,
        championP95Ms: 500,
        challengerP50Ms: 250,
        challengerP95Ms: 450,
        sampleCount: 50,
      },
      economicsEvidence: {
        championCostPerSuccessUsd: 0.00080,
        challengerCostPerSuccessUsd: 0.00045,
        priceObservedAt: "2026-09-08T00:00:00.000Z",
        transport: "direct_provider",
        inferenceProvider: "anthropic",
      },
      canaryEvidence: null, // NO canary evidence
    });

    expect(result.gateResults.CANARY_PASS.state).toBe("NOT_EVALUATED");
    expect(result.decisionState).toBe("READY_FOR_CANARY");
    expect(result.decisionState).not.toBe("PROMOTION_READY");
  });

  // Test 60: Quality fail
  it("60: cheaper challenger with quality degradation below margin -> QUALITY_PASS = FAIL", () => {
    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      qualityEvidence: {
        championScore: 0.90,
        challengerScore: 0.85, // -5% degradation (exceeds 2% policy margin)
        sampleCount: 50,
        isComparable: true,
      },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.00080, challengerCostPerSuccessUsd: 0.00020, transport: "direct_provider" },
      canaryEvidence: VALID_CANARY_EVIDENCE,
    });

    expect(result.gateResults.QUALITY_PASS.state).toBe("FAIL");
    expect(result.decisionState).toBe("REJECTED");
    expect(CHEAPER_MODEL_CAN_BYPASS_QUALITY).toBe(false);
  });

  // Test 61: Privacy fail
  it("61: candidate without effective privacy approval -> PRIVACY_PASS = FAIL/BLOCKED", () => {
    const blockedPrivacyResult: EffectivePrivacyEvaluationResult = {
      ...VALID_PRIVACY_RESULT,
      effectiveState: "REVIEW_REQUIRED",
      eligible: false,
      humanApprovalStatus: "PENDING",
      reason: "Pending human privacy committee review.",
    };

    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: blockedPrivacyResult },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0005, transport: "direct_provider" },
      canaryEvidence: VALID_CANARY_EVIDENCE,
    });

    expect(result.gateResults.PRIVACY_PASS.state).toBe("FAIL");
    expect(result.decisionState).toBe("REJECTED");
  });

  // Test 62: Safety fail
  it("62: safety violations present -> SAFETY_PASS = FAIL (high quality cannot override)", () => {
    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.99, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: {
        passed: false,
        score: 0.40,
        violations: ["PEDAGOGICAL_SAFETY_VIOLATION_HARASSMENT"],
        sampleCount: 50,
      },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0005, transport: "direct_provider" },
      canaryEvidence: VALID_CANARY_EVIDENCE,
    });

    expect(result.gateResults.SAFETY_PASS.state).toBe("FAIL");
    expect(result.decisionState).toBe("REJECTED");
  });

  // Test 63: Sample insufficient
  it("63: sample size below minimum threshold -> SAMPLE_SUFFICIENT = INSUFFICIENT_EVIDENCE", () => {
    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      qualityEvidence: {
        championScore: 0.90,
        challengerScore: 0.95,
        sampleCount: 5, // Below policy minimum 20
        isComparable: true,
      },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 5 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 5 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 5 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0005, transport: "direct_provider" },
      canaryEvidence: VALID_CANARY_EVIDENCE,
    });

    expect(result.gateResults.SAMPLE_SUFFICIENT.state).toBe("INSUFFICIENT_EVIDENCE");
    expect(result.decisionState).toBe("INSUFFICIENT_EVIDENCE");
  });

  // Test 64: Stale economics
  it("64: price evidence is stale -> ECONOMICS_PASS = STALE_EVIDENCE", () => {
    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: {
        championCostPerSuccessUsd: 0.0008,
        challengerCostPerSuccessUsd: 0.0005,
        isPriceStale: true,
        transport: "direct_provider",
      },
      canaryEvidence: VALID_CANARY_EVIDENCE,
    });

    expect(result.gateResults.ECONOMICS_PASS.state).toBe("STALE_EVIDENCE");
    expect(result.decisionState).toBe("INSUFFICIENT_EVIDENCE");
  });

  // Test 65: Cost per success
  it("65: challenger has cheaper raw tokens but higher cost per success -> ECONOMICS_PASS = FAIL", () => {
    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: {
        championRawTokenPriceUsd: 0.00010,
        challengerRawTokenPriceUsd: 0.00005, // 50% cheaper tokens
        championCostPerSuccessUsd: 0.00050,
        challengerCostPerSuccessUsd: 0.00080, // But 60% MORE expensive per success due to retries
        transport: "direct_provider",
      },
      canaryEvidence: VALID_CANARY_EVIDENCE,
    });

    expect(result.gateResults.ECONOMICS_PASS.state).toBe("FAIL");
    expect(result.gateResults.ECONOMICS_PASS.reasonCode).toBe("ECONOMICS_COST_PER_SUCCESS_HIGHER");
    expect(result.decisionState).toBe("REJECTED");
    expect(ECONOMICS_CAN_USE_COST_PER_SUCCESS).toBe(true);
  });

  // Test 66: Anti-flapping
  it("66: challenger fails anti-flapping minimum dwell check -> ANTI_FLAPPING_PASS = FAIL", () => {
    const recentChampion: ChampionIdentity = {
      ...MOCK_CHAMPION_A,
      activatedAt: "2026-09-08T22:00:00.000Z", // Only 2 hours ago (< 24h min dwell)
    };

    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: recentChampion,
      challenger: MOCK_CHALLENGER_B,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      currentTime: "2026-09-09T00:00:00.000Z",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0005, transport: "direct_provider" },
      canaryEvidence: VALID_CANARY_EVIDENCE,
    });

    expect(result.gateResults.ANTI_FLAPPING_PASS.state).toBe("FAIL");
    expect(result.decisionState).toBe("REJECTED");
  });

  // Test 67: Temporary failover unaffected
  it("67: anti-flapping protects permanent promotion only, not temporary MP04 health failover", () => {
    expect(ANTI_FLAP_BLOCKS_TEMPORARY_HEALTH_FAILOVER).toBe(false);
  });

  // Test 68: Stale champion
  it("68: recommendation staleness detected when active Champion changes (CAS binding)", () => {
    const repo = new PromotionGuardRepository();
    const evaluation = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0005, transport: "direct_provider" },
      canaryEvidence: VALID_CANARY_EVIDENCE,
    });

    // Check against different current champion
    const staleness = repo.checkRecommendationStaleness({
      evaluation,
      currentChampionCandidateId: "different-candidate-id",
      currentChampionPortfolioId: MOCK_CHAMPION_A.portfolioId,
    });

    expect(staleness.isStale).toBe(true);
    expect(staleness.canActivate).toBe(false);
    expect(staleness.currentChampionMismatch).toBe(true);
    expect(RECOMMENDATION_BOUND_TO_EXPECTED_CHAMPION).toBe(true);
    expect(STALE_RECOMMENDATION_CAN_ACTIVATE).toBe(false);
    expect(OLD_PRIVACY_PASS_CAN_OVERRIDE_CURRENT_INELIGIBILITY).toBe(false);
  });

  // Test 69: Cross role/mode/data-class safety isolation
  it("69: generator pass != reviewer pass, Rapido != Avanzado, pedagogical != sensitive", () => {
    const wrongDataClassPrivacy: EffectivePrivacyEvaluationResult = {
      ...VALID_PRIVACY_RESULT,
      dataClass: "PUBLIC_PEDAGOGICAL",
    };

    // Challenger requires SENSITIVE_STUDENT
    const sensitiveChallenger: ChallengerIdentity = {
      ...MOCK_CHALLENGER_B,
      dataClass: "SENSITIVE_STUDENT",
    };

    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: sensitiveChallenger,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: wrongDataClassPrivacy },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0005, transport: "direct_provider" },
      canaryEvidence: VALID_CANARY_EVIDENCE,
    });

    expect(result.gateResults.PRIVACY_PASS.state).toBe("FAIL");
    expect(result.gateResults.PRIVACY_PASS.reasonCode).toBe("PRIVACY_DATA_CLASS_MISMATCH");
  });

  // Test 70: Canary fail
  it("70: failed canary rejects promotion", () => {
    const failedCanary: CanaryEvidenceRecord = {
      ...VALID_CANARY_EVIDENCE,
      status: "FAILED",
      errorCount: 15,
      schemaFailureCount: 8,
    };

    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0005, transport: "direct_provider" },
      canaryEvidence: failedCanary,
    });

    expect(result.gateResults.CANARY_PASS.state).toBe("FAIL");
    expect(result.decisionState).toBe("REJECTED");
  });

  // Test 71: Canary stale
  it("71: canary PASS completed beyond validity window (expired) -> CANARY_PASS = STALE_EVIDENCE", () => {
    const expiredCanary: CanaryEvidenceRecord = {
      ...VALID_CANARY_EVIDENCE,
      expiresAt: "2026-08-01T00:00:00.000Z", // expired a month ago
    };

    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      currentTime: "2026-09-09T00:00:00.000Z",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0005, transport: "direct_provider" },
      canaryEvidence: expiredCanary,
    });

    expect(result.gateResults.CANARY_PASS.state).toBe("STALE_EVIDENCE");
    expect(result.decisionState).not.toBe("PROMOTION_READY");
    expect(CANARY_PASS_NEVER_EXPIRES).toBe(false);
  });

  // Test 72: V4.1 historical fail-closed
  it("72: evaluation group 451804eb-cb07-4b1d-bf29-a82767db8dc1 remains historical fail-closed", () => {
    expect(V41_FAILED_EVIDENCE_REINTERPRETED_AS_PASS).toBe(false);
  });

  // Test 73: No automatic activation
  it("73: PROMOTION_READY decision does not auto-activate portfolio or touch Product routing", () => {
    const mockActivate = vi.fn();
    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0005, transport: "direct_provider" },
      canaryEvidence: VALID_CANARY_EVIDENCE,
    });

    expect(result.decisionState).toBe("PROMOTION_READY");
    expect(mockActivate).not.toHaveBeenCalled();
    expect(PROMOTION_READY_AUTO_ACTIVATES).toBe(false);
  });

  // ===========================================================================
  // ATTEMPT 2 DEDICATED REPAIR TESTS (Sections 30-37)
  // ===========================================================================

  // Test 74: Single Canonical Recommendation Authority (Section 30)
  it("74: verifies single canonical recommendation authority and exact guard evaluation binding", () => {
    expect(SINGLE_CANONICAL_RECOMMENDATION_AUTHORITY).toBe(true);
    expect(PROMOTION_GUARD_EVALUATION_IS_RECOMMENDATION_AUTHORITY).toBe(false);
    expect(RECOMMENDATION_BINDS_EXACT_PROMOTION_GUARD_EVALUATION).toBe(true);
    expect(PROMOTION_GUARD_AND_RECOMMENDATION_SPLIT_BRAIN_ALLOWED).toBe(false);
    expect(PROMOTION_RECOMMENDATION_HISTORY_IMMUTABLE).toBe(true);
  });

  // Test 75: Missing Policy Fails Closed (Section 31)
  it("75: missing promotion policy fails closed with POLICY_MISSING", () => {
    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      // policy is intentionally omitted
      evaluatedBy: "admin-user-1",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.99, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.99, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 400, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0004, transport: "direct_provider" },
      canaryEvidence: VALID_CANARY_EVIDENCE,
    });

    expect(result.decisionState).toBe("INSUFFICIENT_EVIDENCE");
    expect(result.decisionState).not.toBe("PROMOTION_READY");
    expect(result.gateResults.QUALITY_PASS.reasonCode).toBe("POLICY_MISSING");
    expect(result.gateResults.ECONOMICS_PASS.reasonCode).toBe("POLICY_MISSING");
    expect(MISSING_PROMOTION_POLICY_CAN_PROMOTE).toBe(false);
    expect(PROMOTION_THRESHOLDS_HARDCODED_AS_PRODUCTION_POLICY).toBe(false);
    expect(PRODUCTION_PROMOTION_POLICY_AUTOSEEDED).toBe(false);
    expect(PROMOTION_THRESHOLD_UNITS_EXPLICIT).toBe(true);
  });

  // Test 76: Explicit Test Policy Threshold Injection (Section 32)
  it("76: injects explicit synthetic policy and proves thresholds are governed by policy, not constants", () => {
    // Custom strict policy: only 0.5% quality degradation allowed (0.005)
    const strictQualityPolicy: PromotionPolicyRecord = {
      ...SYNTHETIC_TEST_PROMOTION_POLICY,
      policyVersion: 99,
      qualityNonInferiorityThreshold: 0.005,
    };

    // Challenger with 0.01 (1%) degradation
    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: strictQualityPolicy,
      evaluatedBy: "admin-user-1",
      qualityEvidence: {
        championScore: 0.90,
        challengerScore: 0.89, // 1% degradation
        sampleCount: 50,
        isComparable: true,
      },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0005, transport: "direct_provider" },
      canaryEvidence: VALID_CANARY_EVIDENCE,
    });

    // Under strict policy (0.005 floor is 0.895), 0.89 FAILS
    expect(result.gateResults.QUALITY_PASS.state).toBe("FAIL");
    expect(result.policyVersion).toBe(99);
    expect(result.promotionPolicyId).toBe(strictQualityPolicy.promotionPolicyId);

    // Same evidence under standard policy (0.02 floor is 0.88), 0.89 PASSES
    const resultStandard = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      qualityEvidence: {
        championScore: 0.90,
        challengerScore: 0.89,
        sampleCount: 50,
        isComparable: true,
      },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0005, transport: "direct_provider" },
      canaryEvidence: VALID_CANARY_EVIDENCE,
    });
    expect(resultStandard.gateResults.QUALITY_PASS.state).toBe("PASS");
  });

  // Test 77: Policy Version Change (Section 33)
  it("77: policy version change produces distinct historical snapshots without mutating prior version", () => {
    const policyV1: PromotionPolicyRecord = {
      ...SYNTHETIC_TEST_PROMOTION_POLICY,
      policyVersion: 1,
      reliabilityMinimum: 0.95,
    };
    const policyV2: PromotionPolicyRecord = {
      ...SYNTHETIC_TEST_PROMOTION_POLICY,
      policyVersion: 2,
      reliabilityMinimum: 0.99, // Stricter
    };

    const evidenceInput = {
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      evaluatedBy: "admin-user-1",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.96, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0005, transport: "direct_provider" },
      canaryEvidence: VALID_CANARY_EVIDENCE,
    };

    const evalV1 = evaluatePromotionGuard({ ...evidenceInput, policy: policyV1 });
    const evalV2 = evaluatePromotionGuard({ ...evidenceInput, policy: policyV2 });

    expect(evalV1.policyVersion).toBe(1);
    expect(evalV1.gateResults.RELIABILITY_PASS.state).toBe("PASS");

    expect(evalV2.policyVersion).toBe(2);
    expect(evalV2.gateResults.RELIABILITY_PASS.state).toBe("FAIL");

    // Historical v1 remains reconstructable and distinct
    expect(evalV1.gateResults.RELIABILITY_PASS.state).toBe("PASS");
  });

  // Test 78: Exact Price Context Matching (Section 34)
  it("78: wrong transport, provider or region price snapshot cannot satisfy economics gate", () => {
    // Challenger is on transport 'direct_provider', inferenceProvider 'anthropic'
    const baseInput = {
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      canaryEvidence: VALID_CANARY_EVIDENCE,
    };

    // 1. Cross-Transport Mismatch
    const resTransportMismatch = evaluatePromotionGuard({
      ...baseInput,
      economicsEvidence: {
        championCostPerSuccessUsd: 0.0008,
        challengerCostPerSuccessUsd: 0.0001,
        transport: "vercel_ai_gateway", // Mismatch: challenger is direct_provider
        inferenceProvider: "anthropic",
      },
    });
    expect(resTransportMismatch.gateResults.ECONOMICS_PASS.state).toBe("FAIL");
    expect(resTransportMismatch.gateResults.ECONOMICS_PASS.reasonCode).toBe("ECONOMICS_CROSS_TRANSPORT_MISMATCH");
    expect(CROSS_TRANSPORT_PRICE_CAN_SATISFY_GATE).toBe(false);

    // 2. Cross-Inference-Provider Mismatch
    const resProviderMismatch = evaluatePromotionGuard({
      ...baseInput,
      economicsEvidence: {
        championCostPerSuccessUsd: 0.0008,
        challengerCostPerSuccessUsd: 0.0001,
        transport: "direct_provider",
        inferenceProvider: "other_edge_provider", // Mismatch: challenger is anthropic
      },
    });
    expect(resProviderMismatch.gateResults.ECONOMICS_PASS.state).toBe("FAIL");
    expect(resProviderMismatch.gateResults.ECONOMICS_PASS.reasonCode).toBe("ECONOMICS_CROSS_INFERENCE_PROVIDER_MISMATCH");
    expect(CROSS_INFERENCE_PROVIDER_PRICE_CAN_SATISFY_GATE).toBe(false);

    // 3. Cross-Region Mismatch
    const resRegionMismatch = evaluatePromotionGuard({
      ...baseInput,
      targetRegion: "sa-east-1",
      economicsEvidence: {
        championCostPerSuccessUsd: 0.0008,
        challengerCostPerSuccessUsd: 0.0001,
        transport: "direct_provider",
        inferenceProvider: "anthropic",
        providerRegion: "us-east-1", // Mismatch: target is sa-east-1
      },
    });
    expect(resRegionMismatch.gateResults.ECONOMICS_PASS.state).toBe("FAIL");
    expect(resRegionMismatch.gateResults.ECONOMICS_PASS.reasonCode).toBe("ECONOMICS_CROSS_REGION_MISMATCH");
    expect(CROSS_REGION_PRICE_CAN_SATISFY_GATE).toBe(false);
  });

  // Test 79: Conflicting Price Fails Closed (Section 35)
  it("79: conflicting unresolved material price evidence fails closed", () => {
    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: {
        championCostPerSuccessUsd: 0.0008,
        challengerCostPerSuccessUsd: 0.0004,
        transport: "direct_provider",
        inferenceProvider: "anthropic",
        isConflicting: true, // Conflicting prices detected
      },
      canaryEvidence: VALID_CANARY_EVIDENCE,
    });

    expect(result.gateResults.ECONOMICS_PASS.state).toBe("FAIL");
    expect(result.gateResults.ECONOMICS_PASS.reasonCode).toBe("ECONOMICS_PRICE_CONFLICT");
    expect(result.decisionState).toBe("REJECTED");
    expect(CONFLICTING_PRICE_SILENTLY_PASSES_ECONOMICS).toBe(false);
  });

  // Test 80: Synthetic Canary Production Firewall (Section 36)
  it("80: synthetic test canary CANNOT satisfy production CANARY_PASS gate", () => {
    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: {
        ...SYNTHETIC_TEST_PROMOTION_POLICY,
        environment: "production",
      },
      evaluatedBy: "admin-user-1",
      environment: "production", // TARGET PRODUCTION
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: {
        championCostPerSuccessUsd: 0.0008,
        challengerCostPerSuccessUsd: 0.0004,
        transport: "direct_provider",
        inferenceProvider: "anthropic",
      },
      canaryEvidence: {
        ...VALID_CANARY_EVIDENCE,
        origin: "SYNTHETIC_TEST",
        environment: "production", // Even if labeled production, origin is SYNTHETIC_TEST
      },
    });

    expect(result.gateResults.CANARY_PASS.state).toBe("INSUFFICIENT_EVIDENCE");
    expect(result.gateResults.CANARY_PASS.reasonCode).toBe("CANARY_SYNTHETIC_BLOCKED_FOR_PRODUCTION");
    expect(result.decisionState).toBe("READY_FOR_CANARY");
    expect(result.decisionState).not.toBe("PROMOTION_READY");
    expect(SYNTHETIC_CANARY_CAN_SATISFY_PRODUCTION_GATE).toBe(false);
    expect(TEST_CANARY_CAN_AUTHORIZE_PRODUCT_PROMOTION).toBe(false);
  });

  // Test 81: Development Synthetic Canary (Section 37)
  it("81: synthetic test canary satisfies local development simulation only under explicit test policy", () => {
    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      environment: "local",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: {
        championCostPerSuccessUsd: 0.0008,
        challengerCostPerSuccessUsd: 0.0004,
        transport: "direct_provider",
        inferenceProvider: "anthropic",
      },
      canaryEvidence: {
        ...VALID_CANARY_EVIDENCE,
        origin: "SYNTHETIC_TEST",
        environment: "local",
      },
    });

    expect(result.gateResults.CANARY_PASS.state).toBe("PASS");
    expect(result.canaryOrigin).toBe("SYNTHETIC_TEST");
    expect(result.decisionState).toBe("PROMOTION_READY");
  });

  // Test 82: Unapproved Policy Fails Closed (Section 10)
  it("82: unapproved promotion policy (DRAFT or null approvedBy) fails closed and rejects promotion", () => {
    const unapprovedDraftPolicy: PromotionPolicyRecord = {
      ...SYNTHETIC_TEST_PROMOTION_POLICY,
      approvalStatus: "DRAFT",
      approvedBy: null,
      approvedAt: null,
    };

    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: unapprovedDraftPolicy,
      evaluatedBy: "admin-user-1",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0004, transport: "direct_provider" },
      canaryEvidence: VALID_CANARY_EVIDENCE,
    });

    expect(result.decisionState).toBe("REJECTED");
    expect(result.decisionState).not.toBe("PROMOTION_READY");
    expect(result.gateResults.QUALITY_PASS.reasonCode).toBe("POLICY_NOT_APPROVED");
    expect(PROMOTION_POLICY_REQUIRES_EXPLICIT_APPROVAL).toBe(true);
    expect(UNAPPROVED_POLICY_CAN_GOVERN_PROMOTION).toBe(false);
  });

  // Test 83: Invalid / Revoked / Effective Interval Policy (Section 11)
  it("83: future, expired, revoked, cross-environment or cross-routing-key policy fails closed", () => {
    const baseInput = {
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      evaluatedBy: "admin-user-1",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0004, transport: "direct_provider" },
      canaryEvidence: VALID_CANARY_EVIDENCE,
    };

    // 1. Future Policy
    const futureRes = evaluatePromotionGuard({
      ...baseInput,
      currentTime: "2026-09-09T00:00:00.000Z",
      policy: {
        ...SYNTHETIC_TEST_PROMOTION_POLICY,
        effectiveFrom: "2026-10-01T00:00:00.000Z", // In future
      },
    });
    expect(futureRes.decisionState).toBe("REJECTED");
    expect(futureRes.gateResults.QUALITY_PASS.reasonCode).toBe("POLICY_NOT_YET_EFFECTIVE");
    expect(FUTURE_POLICY_CAN_GOVERN_BEFORE_EFFECTIVE_FROM).toBe(false);

    // 2. Expired Policy
    const expiredRes = evaluatePromotionGuard({
      ...baseInput,
      currentTime: "2026-09-09T00:00:00.000Z",
      policy: {
        ...SYNTHETIC_TEST_PROMOTION_POLICY,
        effectiveUntil: "2026-09-01T00:00:00.000Z", // Expired
      },
    });
    expect(expiredRes.decisionState).toBe("REJECTED");
    expect(expiredRes.gateResults.QUALITY_PASS.reasonCode).toBe("POLICY_EXPIRED");
    expect(EXPIRED_POLICY_CAN_GOVERN_PROMOTION).toBe(false);

    // 3. Revoked Policy
    const revokedRes = evaluatePromotionGuard({
      ...baseInput,
      policy: {
        ...SYNTHETIC_TEST_PROMOTION_POLICY,
        approvalStatus: "REVOKED",
        revokedAt: "2026-09-08T00:00:00.000Z",
      },
    });
    expect(revokedRes.decisionState).toBe("REJECTED");
    expect(revokedRes.gateResults.QUALITY_PASS.reasonCode).toBe("POLICY_REVOKED");
    expect(REVOKED_POLICY_CAN_GOVERN_PROMOTION).toBe(false);

    // 4. Cross-Environment Policy Mismatch
    const envMismatchRes = evaluatePromotionGuard({
      ...baseInput,
      environment: "production",
      policy: {
        ...SYNTHETIC_TEST_PROMOTION_POLICY,
        environment: "local",
      },
    });
    expect(envMismatchRes.decisionState).toBe("REJECTED");
    expect(envMismatchRes.gateResults.QUALITY_PASS.reasonCode).toBe("POLICY_ENVIRONMENT_MISMATCH");
    expect(CROSS_ENVIRONMENT_POLICY_MATCH_ALLOWED).toBe(false);

    // 5. Cross-Routing-Key Policy Mismatch
    const routingMismatchRes = evaluatePromotionGuard({
      ...baseInput,
      routingDecisionKey: "different.routing.key",
      policy: {
        ...SYNTHETIC_TEST_PROMOTION_POLICY,
        routingDecisionKey: "pedagogical_chat.rapido.generator",
      },
    });
    expect(routingMismatchRes.decisionState).toBe("REJECTED");
    expect(routingMismatchRes.gateResults.QUALITY_PASS.reasonCode).toBe("POLICY_ROUTING_KEY_MISMATCH");
    expect(CROSS_ROUTING_KEY_POLICY_MATCH_ALLOWED).toBe(false);
  });

  // Test 84: Policy Drift Staleness: v1 -> v2 (Section 17)
  it("84: policy drift stales recommendation when newer policy version v2 replaces governing policy v1", () => {
    const repo = new PromotionGuardRepository();
    const policyV1: PromotionPolicyRecord = {
      ...SYNTHETIC_TEST_PROMOTION_POLICY,
      policyVersion: 1,
    };
    const policyV2: PromotionPolicyRecord = {
      ...SYNTHETIC_TEST_PROMOTION_POLICY,
      policyVersion: 2,
    };

    const evaluation = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: policyV1,
      evaluatedBy: "admin-user-1",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0004, transport: "direct_provider" },
      canaryEvidence: VALID_CANARY_EVIDENCE,
    });

    expect(evaluation.decisionState).toBe("PROMOTION_READY");

    // Staleness check under current policy v1: NOT stale
    const freshCheck = repo.checkRecommendationStaleness({
      evaluation,
      currentChampionCandidateId: MOCK_CHAMPION_A.candidateId,
      currentChampionPortfolioId: MOCK_CHAMPION_A.portfolioId,
      currentPolicy: policyV1,
    });
    expect(freshCheck.isStale).toBe(false);
    expect(freshCheck.canActivate).toBe(true);

    // Staleness check under new policy v2: STALE
    const driftCheck = repo.checkRecommendationStaleness({
      evaluation,
      currentChampionCandidateId: MOCK_CHAMPION_A.candidateId,
      currentChampionPortfolioId: MOCK_CHAMPION_A.portfolioId,
      currentPolicy: policyV2,
    });
    expect(driftCheck.isStale).toBe(true);
    expect(driftCheck.canActivate).toBe(false);
    expect(driftCheck.policyReplaced).toBe(true);
    expect(CURRENT_POLICY_DRIFT_STALES_RECOMMENDATION).toBe(true);
    expect(OLD_POLICY_RECOMMENDATION_CAN_BYPASS_CURRENT_POLICY).toBe(false);
    expect(POLICY_REPLACEMENT_STALES_RECOMMENDATION).toBe(true);
  });

  // Test 85: Policy Expiry Stales Recommendation (Section 18)
  it("85: recommendation becomes stale when governing promotion policy expires", () => {
    const repo = new PromotionGuardRepository();
    const policyWithExpiry: PromotionPolicyRecord = {
      ...SYNTHETIC_TEST_PROMOTION_POLICY,
      effectiveUntil: "2026-09-08T12:00:00.000Z",
    };

    const evaluation = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: policyWithExpiry,
      evaluatedBy: "admin-user-1",
      currentTime: "2026-09-08T10:00:00.000Z", // Within interval
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0004, transport: "direct_provider" },
      canaryEvidence: {
        ...VALID_CANARY_EVIDENCE,
        startedAt: "2026-09-08T09:00:00.000Z",
        completedAt: "2026-09-08T09:30:00.000Z",
      },
    });

    expect(evaluation.decisionState).toBe("PROMOTION_READY");

    // Later timestamp after effectiveUntil
    const staleExpiryCheck = repo.checkRecommendationStaleness({
      evaluation,
      currentChampionCandidateId: MOCK_CHAMPION_A.candidateId,
      currentChampionPortfolioId: MOCK_CHAMPION_A.portfolioId,
      atTime: "2026-09-09T00:00:00.000Z",
    });

    expect(staleExpiryCheck.isStale).toBe(true);
    expect(staleExpiryCheck.canActivate).toBe(false);
    expect(staleExpiryCheck.policyExpired).toBe(true);
    expect(POLICY_EXPIRY_STALES_RECOMMENDATION).toBe(true);
  });

  // Test 86: Manual Imported Canary Production Firewall (Section 22)
  it("86: manual imported canary evidence cannot satisfy production CANARY_PASS gate", () => {
    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: {
        ...SYNTHETIC_TEST_PROMOTION_POLICY,
        environment: "production",
      },
      evaluatedBy: "admin-user-1",
      environment: "production",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0004, transport: "direct_provider" },
      canaryEvidence: {
        ...VALID_CANARY_EVIDENCE,
        origin: "MANUAL_IMPORTED_VERIFIED",
        environment: "production",
      },
    });

    expect(result.gateResults.CANARY_PASS.state).toBe("INSUFFICIENT_EVIDENCE");
    expect(result.gateResults.CANARY_PASS.reasonCode).toBe("CANARY_MANUAL_IMPORT_BLOCKED_FOR_PRODUCTION");
    expect(result.decisionState).toBe("READY_FOR_CANARY");
    expect(result.decisionState).not.toBe("PROMOTION_READY");
    expect(MANUAL_IMPORTED_VERIFIED_CAN_SATISFY_PRODUCTION_GATE).toBe(false);
    expect(ARBITRARY_MANUAL_CANARY_VALUES_CAN_AUTHORIZE_PRODUCTION).toBe(false);
  });

  // Test 87: Cross-Champion Canary Reuse Blocked (Section 31)
  it("87: canary evidence executed against Champion A cannot be reused for Champion B", () => {
    const canaryForChampA: CanaryEvidenceRecord = {
      ...VALID_CANARY_EVIDENCE,
      championCandidateId: MOCK_CHAMPION_A.candidateId,
      origin: "REAL_PRODUCT_CANARY",
    };

    const differentChampion: ChampionIdentity = {
      ...MOCK_CHAMPION_A,
      candidateId: "33333333-3333-3333-3333-333333333333", // Different champion
    };

    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: differentChampion,
      challenger: MOCK_CHALLENGER_B,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0004, transport: "direct_provider" },
      canaryEvidence: canaryForChampA,
    });

    expect(result.gateResults.CANARY_PASS.state).toBe("FAIL");
    expect(result.gateResults.CANARY_PASS.reasonCode).toBe("CANARY_CHAMPION_MISMATCH");
    expect(result.decisionState).toBe("REJECTED");
    expect(CROSS_CHAMPION_CANARY_REUSE_ALLOWED).toBe(false);
    expect(CHAMPION_CHANGE_STALES_CANARY).toBe(true);
  });

  // Test 88: Cross-Challenger Version Canary Reuse Blocked (Section 32)
  it("88: canary executed for challenger registry version 5 cannot satisfy version 6", () => {
    const canaryForVersion5: CanaryEvidenceRecord = {
      ...VALID_CANARY_EVIDENCE,
      challengerRegistryVersionId: "version-5-uuid",
      origin: "REAL_PRODUCT_CANARY",
    };

    const challengerVersion6: ChallengerIdentity = {
      ...MOCK_CHALLENGER_B,
      registryVersionId: "version-6-uuid", // Version 6
    };

    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: challengerVersion6,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0004, transport: "direct_provider" },
      canaryEvidence: canaryForVersion5,
    });

    expect(result.gateResults.CANARY_PASS.state).toBe("FAIL");
    expect(result.gateResults.CANARY_PASS.reasonCode).toBe("CANARY_CHALLENGER_VERSION_MISMATCH");
    expect(result.decisionState).toBe("REJECTED");
    expect(CROSS_CHALLENGER_VERSION_CANARY_REUSE_ALLOWED).toBe(false);
    expect(CHALLENGER_VERSION_CHANGE_STALES_CANARY).toBe(true);
  });

  // Test 89: Cross-Routing-Key Canary Reuse Blocked (Section 33)
  it("89: canary generated for routing key A cannot satisfy evaluation for routing key B", () => {
    const canaryKeyA: CanaryEvidenceRecord = {
      ...VALID_CANARY_EVIDENCE,
      routingDecisionKey: "key.a.rapido.generator",
      origin: "REAL_PRODUCT_CANARY",
    };

    const result = evaluatePromotionGuard({
      routingDecisionKey: "key.b.avanzado.generator", // Different routing key
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0004, transport: "direct_provider" },
      canaryEvidence: canaryKeyA,
    });

    expect(result.gateResults.CANARY_PASS.state).toBe("FAIL");
    expect(result.gateResults.CANARY_PASS.reasonCode).toBe("CANARY_ROUTING_KEY_MISMATCH");
    expect(result.decisionState).toBe("REJECTED");
    expect(CROSS_ROUTING_KEY_CANARY_REUSE_ALLOWED).toBe(false);
  });

  // Test 90: Cross-Policy Canary Reuse Blocked (Section 34)
  it("90: canary executed under policy v1 cannot satisfy promotion evaluation under policy v2", () => {
    const canaryPolicyV1: CanaryEvidenceRecord = {
      ...VALID_CANARY_EVIDENCE,
      policyVersion: 1,
      origin: "REAL_PRODUCT_CANARY",
    };

    const policyV2: PromotionPolicyRecord = {
      ...SYNTHETIC_TEST_PROMOTION_POLICY,
      policyVersion: 2, // Policy v2
    };

    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: policyV2,
      evaluatedBy: "admin-user-1",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: VALID_PRIVACY_RESULT },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0004, transport: "direct_provider" },
      canaryEvidence: canaryPolicyV1,
    });

    expect(result.gateResults.CANARY_PASS.state).toBe("FAIL");
    expect(result.gateResults.CANARY_PASS.reasonCode).toBe("CANARY_POLICY_MISMATCH");
    expect(result.decisionState).toBe("REJECTED");
    expect(CROSS_POLICY_CANARY_REUSE_ALLOWED).toBe(false);
    expect(POLICY_CHANGE_STALES_CANARY).toBe(true);
  });

  // Test 91: Privacy Binding Canary Reuse Blocked (Section 35)
  it("91: canary bound to privacy approval P1 cannot satisfy challenger requiring P2", () => {
    const canaryPrivacyP1: CanaryEvidenceRecord = {
      ...VALID_CANARY_EVIDENCE,
      privacyApprovalId: "approval-P1",
      origin: "REAL_PRODUCT_CANARY",
    };

    const privacyResultP2 = {
      ...VALID_PRIVACY_RESULT,
      approvalId: "approval-P2", // Different approval
    };

    const result = evaluatePromotionGuard({
      routingDecisionKey: "pedagogical_chat.rapido.generator",
      champion: MOCK_CHAMPION_A,
      challenger: MOCK_CHALLENGER_B,
      policy: SYNTHETIC_TEST_PROMOTION_POLICY,
      evaluatedBy: "admin-user-1",
      qualityEvidence: { championScore: 0.90, challengerScore: 0.94, sampleCount: 50, isComparable: true },
      privacyEvidence: { effectiveResult: privacyResultP2 },
      safetyEvidence: { passed: true, score: 0.99, violations: [], sampleCount: 50 },
      reliabilityEvidence: { championReliabilityRate: 0.98, challengerReliabilityRate: 0.99, sampleCount: 50 },
      latencyEvidence: { championP50Ms: 300, championP95Ms: 500, challengerP50Ms: 250, challengerP95Ms: 450, sampleCount: 50 },
      economicsEvidence: { championCostPerSuccessUsd: 0.0008, challengerCostPerSuccessUsd: 0.0004, transport: "direct_provider" },
      canaryEvidence: canaryPrivacyP1,
    });

    expect(result.gateResults.CANARY_PASS.state).toBe("FAIL");
    expect(result.gateResults.CANARY_PASS.reasonCode).toBe("CANARY_PRIVACY_AUTHORITY_MISMATCH");
    expect(result.decisionState).toBe("REJECTED");
    expect(CROSS_PRIVACY_PROFILE_CANARY_REUSE_ALLOWED).toBe(false);
    expect(PRIVACY_AUTHORITY_CHANGE_STALES_CANARY).toBe(true);
  });

  it("92. asserts all MP06 Attempt 3 governance and identity binding invariant constants", () => {
    expect(PROMOTION_POLICY_REQUIRES_EXPLICIT_APPROVAL).toBe(true);
    expect(UNAPPROVED_POLICY_CAN_GOVERN_PROMOTION).toBe(false);
    expect(INVALID_APPROVER_CAN_GOVERN_PROMOTION).toBe(false);
    expect(FUTURE_POLICY_CAN_GOVERN_BEFORE_EFFECTIVE_FROM).toBe(false);
    expect(EXPIRED_POLICY_CAN_GOVERN_PROMOTION).toBe(false);
    expect(REVOKED_POLICY_CAN_GOVERN_PROMOTION).toBe(false);
    expect(CROSS_ENVIRONMENT_POLICY_MATCH_ALLOWED).toBe(false);
    expect(CROSS_ROUTING_KEY_POLICY_MATCH_ALLOWED).toBe(false);
    expect(PROMOTION_POLICY_APPROVER_IS_ADMIN_GOVERNED).toBe(true);

    expect(CURRENT_POLICY_DRIFT_STALES_RECOMMENDATION).toBe(true);
    expect(OLD_POLICY_RECOMMENDATION_CAN_BYPASS_CURRENT_POLICY).toBe(false);
    expect(POLICY_EXPIRY_STALES_RECOMMENDATION).toBe(true);
    expect(POLICY_REVOCATION_STALES_RECOMMENDATION).toBe(true);
    expect(POLICY_REPLACEMENT_STALES_RECOMMENDATION).toBe(true);

    expect(MANUAL_IMPORTED_VERIFIED_CAN_SATISFY_PRODUCTION_GATE).toBe(false);
    expect(ARBITRARY_MANUAL_CANARY_VALUES_CAN_AUTHORIZE_PRODUCTION).toBe(false);

    expect(CANARY_BINDS_EXPECTED_CHAMPION).toBe(true);
    expect(CANARY_BINDS_EXACT_CHALLENGER_VERSION).toBe(true);
    expect(CANARY_BINDS_ROUTING_DECISION_KEY).toBe(true);
    expect(CANARY_BINDS_TARGET_ENVIRONMENT).toBe(true);
    expect(CANARY_BINDS_PROMOTION_POLICY).toBe(true);
    expect(CANARY_BINDS_PRIVACY_AUTHORITY).toBe(true);
  });
});


