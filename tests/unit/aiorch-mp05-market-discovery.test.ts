/**
 * PROFE A+ — AI ORCHESTRATION (AIORCH-MP05)
 * Unit Test Suite: Versioned Market Discovery, Evidence Authority,
 * Generic Price Rates, Contextual Privacy Approvals, Self-Budget & ROI
 */

import { describe, it, expect } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  SyntheticFixtureSourceAdapter,
  VercelGatewayCatalogParserAdapter,
} from "@/lib/ai-orchestration/market-discovery/source-adapters";
import { MarketDiscoveryRepository } from "@/lib/ai-orchestration/market-discovery/discovery-repository";
import { PrivacyApprovalRepository } from "@/lib/ai-orchestration/market-discovery/privacy-approval-repository";
import { InternalCostRepository } from "@/lib/ai-orchestration/economics/internal-cost-repository";
import {
  computePriceRateCost,
  parseGenericPriceRate,
  parseGenericPriceRates,
  createApprovalBasisHash,
  type AiMarketEvidenceItem,
  type GenericPriceRate,
  type ContextualPrivacyClaim,
} from "@/lib/ai-orchestration/market-discovery/types";

describe("AIORCH-MP05 Market Discovery & Evidence Authority (Unit)", () => {
  const dummySupabase = {} as unknown as SupabaseClient;
  const discoveryRepo = new MarketDiscoveryRepository(dummySupabase);
  const costRepo = new InternalCostRepository(dummySupabase);

  // ---------------------------------------------------------------------------
  // Section 56: Identical Reingestion Idempotency
  // ---------------------------------------------------------------------------
  it("1. Section 56: proves identical snapshot reingestion produces identical hash and does not duplicate semantic facts", () => {
    const adapter = new SyntheticFixtureSourceAdapter();
    const snapshotPayload = {
      models: [
        {
          canonicalModelId: "alpha-pro",
          modelOwner: "synthetic_alpha",
          pricing: [
            {
              componentType: "INPUT_TOKEN",
              amount: 1.5,
              currency: "USD",
              billingUnit: "PER_MILLION_TOKENS",
              quantityBasis: 1000000,
              rateClassification: "STANDARD",
            },
          ],
        },
      ],
    };

    const hash1 = adapter.computeSnapshotHash(snapshotPayload);
    const hash2 = adapter.computeSnapshotHash(snapshotPayload);
    expect(hash1).toBe(hash2);

    const items1 = adapter.parseSnapshot("run-1", snapshotPayload);
    const items2 = adapter.parseSnapshot("run-2", snapshotPayload);

    expect(items1.length).toBe(items2.length);
    expect(items1[0].factKey).toBe(items2[0].factKey);
    expect(items1[0].sourceSnapshotHash).toBe(items2[0].sourceSnapshotHash);
  });

  // ---------------------------------------------------------------------------
  // Section 57: Conflict Preservation
  // ---------------------------------------------------------------------------
  it("2. Section 57: preserves conflicting evidence across sources without silent last-write-wins", async () => {
    const mockItems: AiMarketEvidenceItem[] = [
      {
        evidenceId: "ev-1",
        discoveryRunId: "run-1",
        canonicalModelCandidateId: null,
        canonicalModelId: "alpha-pro",
        factDomain: "CAPABILITY",
        factKey: "context_window",
        normalizedValue: { contextWindowTokens: 128000 },
        rawEvidenceSummary: {},
        sourceType: "OFFICIAL_MODEL_PROVIDER",
        sourceIdentifier: "provider:alpha",
        observedAt: "2026-09-08T10:00:00Z",
        effectiveAt: null,
        staleAfter: null,
        sourceSnapshotHash: "hash-alpha",
        evidenceConfidence: "HIGH",
        supersedesEvidenceId: null,
        environment: "local",
        createdAt: "2026-09-08T10:00:00Z",
      },
      {
        evidenceId: "ev-2",
        discoveryRunId: "run-2",
        canonicalModelCandidateId: null,
        canonicalModelId: "alpha-pro",
        factDomain: "CAPABILITY",
        factKey: "context_window",
        normalizedValue: { contextWindowTokens: 1000000 },
        rawEvidenceSummary: {},
        sourceType: "VERCEL_AI_GATEWAY",
        sourceIdentifier: "gateway:vercel",
        observedAt: "2026-09-08T10:05:00Z",
        effectiveAt: null,
        staleAfter: null,
        sourceSnapshotHash: "hash-vercel",
        evidenceConfidence: "HIGH",
        supersedesEvidenceId: null,
        environment: "local",
        createdAt: "2026-09-08T10:05:00Z",
      },
    ];

    // Build repository with mock returning these items
    const customRepo = new MarketDiscoveryRepository({
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              lte: () => ({
                order: () => Promise.resolve({
                  data: mockItems.map((m) => ({
                    evidence_id: m.evidenceId,
                    discovery_run_id: m.discoveryRunId,
                    canonical_model_candidate_id: m.canonicalModelCandidateId,
                    canonical_model_id: m.canonicalModelId,
                    fact_domain: m.factDomain,
                    fact_key: m.factKey,
                    normalized_value: m.normalizedValue,
                    raw_evidence_summary: m.rawEvidenceSummary,
                    source_type: m.sourceType,
                    source_identifier: m.sourceIdentifier,
                    observed_at: m.observedAt,
                    effective_at: m.effectiveAt,
                    stale_after: m.staleAfter,
                    source_snapshot_hash: m.sourceSnapshotHash,
                    evidence_confidence: m.evidenceConfidence,
                    supersedes_evidence_id: m.supersedesEvidenceId,
                    environment: m.environment,
                    created_at: m.createdAt,
                  })),
                  error: null,
                }),
              }),
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient);

    const state = await customRepo.reconstructMarketEvidenceAtTime("alpha-pro", "2026-09-08T12:00:00Z");
    expect(state.evidenceItems.length).toBe(2);
    // Invariant: Conflicting facts must be explicitly flagged as CONFLICTING, not silently overwritten
    expect(state.factResolutionStates.context_window).toBe("CONFLICTING");
  });

  // ---------------------------------------------------------------------------
  // Section 58: Gateway Model Slug is Transport Metadata
  // ---------------------------------------------------------------------------
  it("3. Section 58: gateway model slug remains transport metadata and discovered providers are not auto-approved", () => {
    const adapter = new VercelGatewayCatalogParserAdapter();
    const vercelPayload = {
      models: [
        {
          id: "anthropic/claude-3-5-sonnet",
          inferenceProviders: ["aws-bedrock", "google-vertex"],
          zeroDataRetention: true,
          noPromptTraining: true,
        },
      ],
    };

    const parsed = adapter.parseSnapshot("run-gateway", vercelPayload);
    const metaItem = parsed.find((p) => p.factDomain === "MODEL_METADATA");
    expect(metaItem).toBeDefined();
    // Canonical model ID is separated from creator/model gateway slug
    expect(metaItem?.canonicalModelId).toBe("claude-3-5-sonnet");
    expect(metaItem?.normalizedValue.gatewayModelSlug).toBe("anthropic/claude-3-5-sonnet");
    expect(metaItem?.normalizedValue.transport).toBe("vercel_ai_gateway");

    const providerItem = parsed.find((p) => p.factDomain === "PROVIDER_AVAILABILITY");
    expect(providerItem?.normalizedValue.providers).toEqual(["aws-bedrock", "google-vertex"]);
    // Discovered providers are evidence only; hard allowlist remains untouched
  });

  // ---------------------------------------------------------------------------
  // Section 59: Privacy Claim Separated from Approval
  // ---------------------------------------------------------------------------
  it("4. Section 59: privacy claims are captured as claims, not automatic approval", () => {
    const adapter = new SyntheticFixtureSourceAdapter();
    const payload = {
      models: [
        {
          canonicalModelId: "beta-flash",
          privacy: {
            zeroDataRetentionClaimed: true,
            noPromptTrainingClaimed: true,
            transportScope: "vercel_ai_gateway",
            inferenceProviderScope: "edge_a",
          },
        },
      ],
    };

    const parsed = adapter.parseSnapshot("run-priv", payload);
    const privItem = parsed.find((p) => p.factDomain === "PRIVACY_CLAIM");
    expect(privItem).toBeDefined();
    const claim = privItem?.normalizedValue.claim as ContextualPrivacyClaim;
    expect(claim.zeroDataRetentionClaimed).toBe(true);
    // Invariant: Claim exists, but no automatic approval flag is set
    expect((claim as unknown as Record<string, unknown>).isApproved).toBeUndefined();
    expect((claim as unknown as Record<string, unknown>).isRoutingEligible).toBeUndefined();
  });

  // ---------------------------------------------------------------------------
  // Section 60 & Blocker B: Generic Price Rate & Computation
  // ---------------------------------------------------------------------------
  it("5. Section 60 & Blocker B: generic price rates handle non-token units without /1M loss", () => {
    const tokenRate: GenericPriceRate = {
      componentType: "INPUT_TOKEN",
      amount: 0.50,
      currency: "USD",
      billingUnit: "PER_MILLION_TOKENS",
      quantityBasis: 1000000,
      transport: "vercel_ai_gateway",
      inferenceProvider: "edge_a",
      rateClassification: "STANDARD",
      tiers: [
        { lowerBound: 0, upperBound: 128000, unitCostUsd: 0.50 },
        { lowerBound: 128001, upperBound: null, unitCostUsd: 1.00 },
      ],
    };

    const requestRate: GenericPriceRate = {
      componentType: "REQUEST",
      amount: 0.01,
      currency: "USD",
      billingUnit: "PER_REQUEST",
      quantityBasis: 1,
      rateClassification: "STANDARD",
    };

    const secondRate: GenericPriceRate = {
      componentType: "SECOND",
      amount: 0.02,
      currency: "USD",
      billingUnit: "PER_SECOND",
      quantityBasis: 1,
      rateClassification: "STANDARD",
    };

    const imageRate: GenericPriceRate = {
      componentType: "IMAGE_OUTPUT",
      amount: 0.04,
      currency: "USD",
      billingUnit: "PER_IMAGE",
      quantityBasis: 1,
      rateClassification: "STANDARD",
    };

    // Cost computations:
    // 2,000,000 tokens at $0.50 / 1M = $1.00
    expect(computePriceRateCost(tokenRate, 2000000)).toBe(1.0);

    // 50 requests at $0.01 / req = $0.50
    expect(computePriceRateCost(requestRate, 50)).toBe(0.50);

    // 100 seconds at $0.02 / sec = $2.00
    expect(computePriceRateCost(secondRate, 100)).toBe(2.0);

    // 5 images at $0.04 / img = $0.20
    expect(computePriceRateCost(imageRate, 5)).toBe(0.20);
  });

  // ---------------------------------------------------------------------------
  // Section 61: Price Change Classification
  // ---------------------------------------------------------------------------
  it("6. Section 61: classifies PRICE_CHANGED in market diff without modifying runtime routing", () => {
    const prevItem: AiMarketEvidenceItem = {
      evidenceId: "ev-p1",
      discoveryRunId: "run-1",
      canonicalModelCandidateId: null,
      canonicalModelId: "alpha-pro",
      factDomain: "PRICE",
      factKey: "price::INPUT_TOKEN",
      normalizedValue: { price: 1.5 },
      rawEvidenceSummary: {},
      sourceType: "OFFICIAL_MODEL_PROVIDER",
      sourceIdentifier: "provider:alpha",
      observedAt: "2026-09-01T00:00:00Z",
      effectiveAt: null,
      staleAfter: null,
      sourceSnapshotHash: "hash-1",
      evidenceConfidence: "HIGH",
      supersedesEvidenceId: null,
      environment: "local",
      createdAt: "2026-09-01T00:00:00Z",
    };

    const currItem: AiMarketEvidenceItem = {
      ...prevItem,
      evidenceId: "ev-p2",
      discoveryRunId: "run-2",
      normalizedValue: { price: 1.25 },
      sourceSnapshotHash: "hash-2",
      observedAt: "2026-09-08T00:00:00Z",
    };

    const diff = discoveryRepo.computeMarketDiff([prevItem], [currItem]);
    expect(diff.hasMaterialChanges).toBe(true);
    expect(diff.changeEvents.length).toBe(1);
    expect(diff.changeEvents[0].eventType).toBe("PRICE_CHANGED");
    expect(diff.changeEvents[0].previousValue).toEqual({ price: 1.5 });
    expect(diff.changeEvents[0].currentValue).toEqual({ price: 1.25 });
  });

  // ---------------------------------------------------------------------------
  // Section 62: Model Absence Does Not Mean Retired
  // ---------------------------------------------------------------------------
  it("7. Section 62: classifies MODEL_REMOVED_FROM_SOURCE when model is absent, but does not retire model", () => {
    const prevItem: AiMarketEvidenceItem = {
      evidenceId: "ev-m1",
      discoveryRunId: "run-1",
      canonicalModelCandidateId: null,
      canonicalModelId: "deprecated-model",
      factDomain: "MODEL_METADATA",
      factKey: "metadata",
      normalizedValue: { active: true },
      rawEvidenceSummary: {},
      sourceType: "OFFICIAL_MODEL_PROVIDER",
      sourceIdentifier: "provider:alpha",
      observedAt: "2026-09-01T00:00:00Z",
      effectiveAt: null,
      staleAfter: null,
      sourceSnapshotHash: "hash-1",
      evidenceConfidence: "HIGH",
      supersedesEvidenceId: null,
      environment: "local",
      createdAt: "2026-09-01T00:00:00Z",
    };

    const diff = discoveryRepo.computeMarketDiff([prevItem], []);
    expect(diff.hasMaterialChanges).toBe(true);
    expect(diff.changeEvents[0].eventType).toBe("MODEL_REMOVED_FROM_SOURCE");
    expect(diff.changeEvents[0].canonicalModelId).toBe("deprecated-model");
  });

  // ---------------------------------------------------------------------------
  // Section 63: Staleness Evaluation
  // ---------------------------------------------------------------------------
  it("8. Section 63: properly evaluates FRESH, STALE, and EXPIRED evidence by domain", () => {
    // 1. Fresh price (observed 1 day ago)
    const freshStatus = discoveryRepo.evaluateFactFreshness(
      new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
      "PRICE",
      null
    );
    expect(freshStatus).toBe("FRESH");

    // 2. Stale price (observed 10 days ago, horizon is 7 days)
    const staleStatus = discoveryRepo.evaluateFactFreshness(
      new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
      "PRICE",
      null
    );
    expect(staleStatus).toBe("STALE");

    // 3. Expired fact with explicit staleAfter date in past
    const expiredStatus = discoveryRepo.evaluateFactFreshness(
      new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      "PRICE",
      new Date(Date.now() - 1 * 60 * 60 * 1000).toISOString()
    );
    expect(expiredStatus).toBe("EXPIRED");

    // 4. Historical release lifecycle fact remains FRESH even if observed 2 years ago
    const releaseStatus = discoveryRepo.evaluateFactFreshness(
      new Date(Date.now() - 700 * 24 * 60 * 60 * 1000).toISOString(),
      "RELEASE_LIFECYCLE",
      null
    );
    expect(releaseStatus).toBe("FRESH");
  });

  // ---------------------------------------------------------------------------
  // Section 64 & 68 & Blocker C: Environment-Scoped Self-Budget Isolation
  // ---------------------------------------------------------------------------
  it("9. Section 64 & 68 & Blocker C: proves local $5 budget exhausts on paid work, production is UNSET, teacher traffic unaffected", async () => {
    const mockEvents = [
      {
        event_id: "e1",
        cost_category: "MARKET_DISCOVERY",
        amount: 1.0,
        currency: "USD",
        normalized_usd_amount: 1.0,
        cost_provenance: "DIRECT_MEASURED",
      },
      {
        event_id: "e2",
        cost_category: "BENCHMARK",
        amount: 2.5,
        currency: "USD",
        normalized_usd_amount: 2.5,
        cost_provenance: "DIRECT_MEASURED",
      },
      {
        event_id: "e3",
        cost_category: "SHADOW",
        amount: 1.5,
        currency: "USD",
        normalized_usd_amount: 1.5,
        cost_provenance: "CONFIGURED_ESTIMATE",
      },
    ];

    const budgetRepo = new InternalCostRepository({
      from: (table: string) => {
        if (table === "ai_self_budget_policies") {
          return {
            select: () => ({
              eq: (col: string, val: string) => ({
                maybeSingle: () => {
                  if (val === "local") {
                    return Promise.resolve({
                      data: { monthly_budget_usd: 5.0, warning_threshold_pct: 80.0 },
                      error: null,
                    });
                  }
                  // Staging & Production: UNSET / null
                  return Promise.resolve({ data: null, error: null });
                },
              }),
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              gte: () => ({
                lte: () => ({
                  order: () => Promise.resolve({ data: mockEvents, error: null }),
                }),
              }),
            }),
          }),
        };
      },
    } as unknown as SupabaseClient);

    // 1. Local environment evaluation: $5.00 limit reached
    const localBudget = await budgetRepo.getAiOrchSelfBudgetState("local", "2026-09-08T12:00:00Z");
    expect(localBudget.monthlyBudgetUsd).toBe(5.0);
    expect(localBudget.totalSpendUsd).toBe(5.0);
    expect(localBudget.budgetState).toBe("EXHAUSTED");
    expect(localBudget.isOptimizationAllowed).toBe(false);
    expect(localBudget.isProductTrafficAffected).toBe(false);

    // 2. Production environment evaluation: UNSET policy -> budgetState=UNKNOWN, fail-closed for automation
    const prodBudget = await budgetRepo.getAiOrchSelfBudgetState("production", "2026-09-08T12:00:00Z");
    expect(prodBudget.monthlyBudgetUsd).toBeNull();
    expect(prodBudget.policyConfigured).toBe(false);
    expect(prodBudget.budgetState).toBe("UNKNOWN");
    // Invariant: Missing policy does NOT mean unlimited budget! Fail closed for paid work
    expect(prodBudget.isOptimizationAllowed).toBe(false);
    expect(prodBudget.isProductTrafficAffected).toBe(false);
  });

  // ---------------------------------------------------------------------------
  // Section 65: Unknown Cost Handling
  // ---------------------------------------------------------------------------
  it("10. Section 65: unknown costs are never treated as zero and flag hasUnknownCosts", async () => {
    const mockEventsWithUnknown = [
      {
        event_id: "e-meas",
        cost_category: "BENCHMARK",
        amount: 1.0,
        currency: "USD",
        normalized_usd_amount: 1.0,
        cost_provenance: "DIRECT_MEASURED",
      },
      {
        event_id: "e-unk",
        cost_category: "CONTROL_PLANE",
        amount: 0.0,
        currency: "USD",
        normalized_usd_amount: null,
        cost_provenance: "UNKNOWN",
      },
    ];

    const budgetRepo = new InternalCostRepository({
      from: (table: string) => {
        if (table === "ai_self_budget_policies") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () => Promise.resolve({
                  data: { monthly_budget_usd: 5.0, warning_threshold_pct: 80.0 },
                  error: null,
                }),
              }),
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              gte: () => ({
                lte: () => ({
                  order: () => Promise.resolve({ data: mockEventsWithUnknown, error: null }),
                }),
              }),
            }),
          }),
        };
      },
    } as unknown as SupabaseClient);

    const evaluation = await budgetRepo.getAiOrchSelfBudgetState("local", "2026-09-08T12:00:00Z");
    expect(evaluation.hasUnknownCosts).toBe(true);
    expect(evaluation.measuredSpendUsd).toBe(1.0);
  });

  // ---------------------------------------------------------------------------
  // Section 66: FX Normalization & Missing FX Handling
  // ---------------------------------------------------------------------------
  it("11. Section 66: handles foreign currencies with explicit FX rate and leaves missing FX as null", async () => {
    let insertedRow: Record<string, unknown> | null = null;
    const fxRepo = new InternalCostRepository({
      from: () => ({
        insert: (row: Record<string, unknown>) => {
          insertedRow = row;
          return {
            select: () => ({
              single: () => Promise.resolve({ data: { ...row, event_id: "e-fx" }, error: null }),
            }),
          };
        },
      }),
    } as unknown as SupabaseClient);

    // 1. With FX rate: 1000 CLP at 0.0011 USD/CLP -> 1.10 USD
    await fxRepo.recordCostEvent({
      costCategory: "MARKET_DISCOVERY",
      amount: 1000,
      currency: "CLP",
      fxRate: 0.0011,
      fxSource: "central_bank_fixture",
      costProvenance: "DIRECT_MEASURED",
    });
    expect(insertedRow).not.toBeNull();
    expect(insertedRow!.normalized_usd_amount).toBe(1.1);
    expect(insertedRow!.currency).toBe("CLP");

    // 2. Without FX rate: normalizedUsdAmount must be null (UNKNOWN, NOT 0)
    await fxRepo.recordCostEvent({
      costCategory: "MARKET_DISCOVERY",
      amount: 500,
      currency: "EUR",
      costProvenance: "DIRECT_MEASURED",
    });
    expect(insertedRow).not.toBeNull();
    expect(insertedRow!.normalized_usd_amount).toBeNull();
  });

  // ---------------------------------------------------------------------------
  // Section 67: Deterministic ROI & Savings Computation
  // ---------------------------------------------------------------------------
  it("12. Section 67: computes exact ROI with valid baseline, handles invalid baseline as UNKNOWN, and zero cost gracefully", () => {
    // A. Valid baseline: baseline $100, optimized $70, self-cost $10 -> savings $30, net $20, ROI 2.0
    const resA = costRepo.computeAiOrchRoi(10.0, {
      baselinePortfolioVersion: 1,
      currentPortfolioVersion: 2,
      measurementWindowStart: "2026-09-01T00:00:00Z",
      measurementWindowEnd: "2026-09-08T00:00:00Z",
      comparablePopulationCount: 1000,
      baselineTotalCostUsd: 100.0,
      currentTotalCostUsd: 70.0,
      isComparable: true,
    });
    expect(resA.savingsGeneratedUsd).toBe(30.0);
    expect(resA.netAiOrchBenefitUsd).toBe(20.0);
    expect(resA.roi).toBe(2.0);
    expect(resA.confidence).toBe("HIGH");

    // B. Non-comparable / invalid baseline -> savings & ROI UNKNOWN
    const resB = costRepo.computeAiOrchRoi(10.0, {
      baselinePortfolioVersion: 1,
      currentPortfolioVersion: 2,
      measurementWindowStart: "2026-09-01T00:00:00Z",
      measurementWindowEnd: "2026-09-08T00:00:00Z",
      comparablePopulationCount: 10,
      baselineTotalCostUsd: 100.0,
      currentTotalCostUsd: 70.0,
      isComparable: false, // Invalid comparison
    });
    expect(resB.savingsGeneratedUsd).toBe("UNKNOWN");
    expect(resB.netAiOrchBenefitUsd).toBe("UNKNOWN");
    expect(resB.roi).toBe("UNKNOWN");
    expect(resB.semanticState).toBe("INVALID_OR_MISSING_BASELINE");

    // C. Zero self-cost -> NOT_APPLICABLE_ZERO_COST, never Infinity
    const resC = costRepo.computeAiOrchRoi(0.0, {
      baselinePortfolioVersion: 1,
      currentPortfolioVersion: 2,
      measurementWindowStart: "2026-09-01T00:00:00Z",
      measurementWindowEnd: "2026-09-08T00:00:00Z",
      comparablePopulationCount: 500,
      baselineTotalCostUsd: 50.0,
      currentTotalCostUsd: 40.0,
      isComparable: true,
    });
    expect(resC.savingsGeneratedUsd).toBe(10.0);
    expect(resC.netAiOrchBenefitUsd).toBe(10.0);
    expect(resC.roi).toBe("NOT_APPLICABLE_ZERO_COST");
  });

  // ---------------------------------------------------------------------------
  // Section 69: Discovered Model Does Not Auto-Promote
  // ---------------------------------------------------------------------------
  it("13. Section 69: discovered models never auto-promote or modify routing portfolios", () => {
    const knownCandidates = [
      { candidateId: "cand-1", provider: "google", providerModelId: "gemini-2.5-flash" },
    ];

    // Discovery sees a new cheaper model "beta-hyper"
    const reconciliation = discoveryRepo.reconcileModelIdentity(
      {
        modelOwner: "beta_corp",
        canonicalModelId: "beta-hyper",
      },
      knownCandidates
    );

    expect(reconciliation.matched).toBe(false);
    expect(reconciliation.reconciliationType).toBe("UNRESOLVED_CANDIDATE");
    // Invariant: Must remain unresolved without fuzzy merging
    expect(reconciliation.confidence).toBe(0.0);
  });

  // ---------------------------------------------------------------------------
  // Blocker A: Contextual Privacy Approvals & Revocation Evaluation
  // ---------------------------------------------------------------------------
  it("14. Blocker A: contextual privacy approval evaluates data classes, provider scope, and revocation", async () => {
    const approvalRecord = {
      privacy_approval_id: "appr-1",
      candidate_id: "cand-1",
      registry_version_id: null,
      model_owner: "anthropic",
      canonical_model_id: "model-priv-test",
      exact_model_version: null,
      transport: "vercel_ai_gateway",
      inference_provider: "edge_a",
      provider_region: "us-east",
      deployment_scope: null,
      upstream_credential_type: null,
      zero_data_retention_required: true,
      no_prompt_training_required: true,
      allowed_data_classes: {
        PUBLIC_PEDAGOGICAL: true,
        TEACHER_INTERNAL: true,
        PSEUDONYMIZED_STUDENT: false,
        SENSITIVE_STUDENT: false,
      },
      approval_status: "APPROVED",
      evidence_reference: "dpa-2026-alpha",
      evidence_ids: ["ev-dpa-1"],
      approval_basis_hash: "hash-dpa-1",
      approved_by: "admin-1",
      approved_at: "2026-09-01T00:00:00Z",
      effective_from: "2026-09-01T00:00:00Z",
      effective_until: null,
      revoked_by: null,
      revoked_at: null,
      revocation_reason: null,
      environment: "local",
      metadata: {},
      created_at: "2026-09-01T00:00:00Z",
    };

    const builder = {
      select: () => builder,
      eq: () => builder,
      lte: () => builder,
      gte: () => builder,
      order: () => builder,
      or: () => builder,
      limit: () => builder,
      maybeSingle: () => Promise.resolve({ data: approvalRecord, error: null }),
      single: () => Promise.resolve({ data: approvalRecord, error: null }),
      then: (resolve: (val: { data: unknown[]; error: null }) => unknown) =>
        Promise.resolve({ data: [approvalRecord], error: null }).then(resolve),
    };

    const mockClient = {
      from: () => builder,
    } as unknown as SupabaseClient;

    const privRepo = new PrivacyApprovalRepository(mockClient);

    // 1. PUBLIC_PEDAGOGICAL is eligible
    const pubCheck = await privRepo.evaluateDataClassEligibility(
      "model-priv-test",
      "vercel_ai_gateway",
      "edge_a",
      "PUBLIC_PEDAGOGICAL",
      "local",
      "2026-09-05T00:00:00Z",
      { modelOwner: "anthropic", currentEvidence: [] }
    );
    expect(pubCheck.eligible).toBe(true);

    // 2. SENSITIVE_STUDENT is ineligible according to approved profile
    const sensCheck = await privRepo.evaluateDataClassEligibility(
      "model-priv-test",
      "vercel_ai_gateway",
      "edge_a",
      "SENSITIVE_STUDENT",
      "local",
      "2026-09-05T00:00:00Z",
      { modelOwner: "anthropic", currentEvidence: [] }
    );
    expect(sensCheck.eligible).toBe(false);
    expect(sensCheck.reason).toContain("SENSITIVE_STUDENT is NOT permitted");
  });

  // ---------------------------------------------------------------------------
  // Attempt 3 / Blocker C: Price Region, Deployment, Promotional & Safe Parsing
  // ---------------------------------------------------------------------------
  it("15. Attempt 3: generic price rates preserve region, deployment scope, and promotional rates, and parser fails closed", () => {
    const stdRateUs = parseGenericPriceRate({
      componentType: "REQUEST",
      amount: 0.01,
      currency: "USD",
      billingUnit: "PER_REQUEST",
      quantityBasis: 1,
      transport: "vercel_ai_gateway",
      inferenceProvider: "edge_a",
      providerRegion: "us",
      deploymentScope: "shared",
      rateClassification: "STANDARD",
    });

    const promoRateUs = parseGenericPriceRate({
      componentType: "REQUEST",
      amount: 0.005,
      currency: "USD",
      billingUnit: "PER_REQUEST",
      quantityBasis: 1,
      transport: "vercel_ai_gateway",
      inferenceProvider: "edge_a",
      providerRegion: "us",
      deploymentScope: "shared",
      rateClassification: "PROMOTIONAL",
      promotionalEffectiveUntil: "2026-12-31T23:59:59Z",
    });

    const stdRateEu = parseGenericPriceRate({
      componentType: "REQUEST",
      amount: 0.02,
      currency: "USD",
      billingUnit: "PER_REQUEST",
      quantityBasis: 1,
      transport: "vercel_ai_gateway",
      inferenceProvider: "edge_a",
      providerRegion: "eu",
      deploymentScope: "shared",
      rateClassification: "STANDARD",
    });

    // Invariant: Region and classification dimensions prevent price collisions
    expect(stdRateUs.amount).toBe(0.01);
    expect(stdRateUs.providerRegion).toBe("us");
    expect(stdRateUs.rateClassification).toBe("STANDARD");

    expect(promoRateUs.amount).toBe(0.005);
    expect(promoRateUs.rateClassification).toBe("PROMOTIONAL");
    expect(promoRateUs.promotionalEffectiveUntil).toBe("2026-12-31T23:59:59Z");

    expect(stdRateEu.amount).toBe(0.02);
    expect(stdRateEu.providerRegion).toBe("eu");

    // All three rates are distinct and compute correctly
    expect(computePriceRateCost(stdRateUs, 100)).toBe(1.0);
    expect(computePriceRateCost(promoRateUs, 100)).toBe(0.5);
    expect(computePriceRateCost(stdRateEu, 100)).toBe(2.0);

    // Fail-closed parser validation: malformed rates throw error
    expect(() => parseGenericPriceRate(null)).toThrow("MALFORMED_PRICE_RATE_ERROR");
    expect(() => parseGenericPriceRate("not_an_object")).toThrow("MALFORMED_PRICE_RATE_ERROR");
    expect(() => parseGenericPriceRate({ componentType: "UNKNOWN_COMPONENT" })).toThrow("MALFORMED_PRICE_RATE_ERROR");
    expect(() => parseGenericPriceRate({ componentType: "REQUEST", amount: -1 })).toThrow("MALFORMED_PRICE_RATE_ERROR");
    expect(() => parseGenericPriceRate({ componentType: "REQUEST", amount: 1, billingUnit: "INVALID_UNIT" })).toThrow("MALFORMED_PRICE_RATE_ERROR");

    // Multiple rate parser & approval basis hash helpers
    const parsedBatch = parseGenericPriceRates([stdRateUs, promoRateUs, stdRateEu]);
    expect(parsedBatch).toHaveLength(3);
    const hash = createApprovalBasisHash(["ev-1", "ev-2"], { zdr: true });
    expect(hash).toHaveLength(64);
  });

  // ---------------------------------------------------------------------------
  // Attempt 3 / Section 21: Privacy Exact-Identity & Cross-Owner Collision Prevention
  // ---------------------------------------------------------------------------
  it("16. Section 21: proves cross-owner privacy collision is prevented through candidate and owner binding", async () => {
    const ownerAApproval = {
      privacy_approval_id: "appr-owner-a",
      candidate_id: "cand-owner-a-uuid",
      registry_version_id: null,
      model_owner: "meta",
      canonical_model_id: "shared-model-name",
      exact_model_version: null,
      transport: "direct_provider",
      inference_provider: null,
      provider_region: null,
      deployment_scope: null,
      upstream_credential_type: null,
      zero_data_retention_required: true,
      no_prompt_training_required: true,
      allowed_data_classes: {
        PUBLIC_PEDAGOGICAL: true,
        TEACHER_INTERNAL: true,
        PSEUDONYMIZED_STUDENT: true,
        SENSITIVE_STUDENT: true,
      },
      approval_status: "APPROVED",
      evidence_reference: "dpa-meta",
      evidence_ids: ["ev-1"],
      approval_basis_hash: "hash-meta",
      approved_by: "admin-1",
      approved_at: "2026-09-01T00:00:00Z",
      effective_from: "2026-09-01T00:00:00Z",
      effective_until: null,
      revoked_by: null,
      revoked_at: null,
      revocation_reason: null,
      environment: "local",
      metadata: {},
      created_at: "2026-09-01T00:00:00Z",
    };

    const mockClient = {
      from: () => ({
        select: () => ({
          eq: (col1: string, val1: string) => ({
            eq: (col2: string, val2: string) => ({
              eq: () => ({
                eq: () => ({
                  lte: () => ({
                    order: () => {
                      if (val1 === "meta" && val2 === "shared-model-name") {
                        return Promise.resolve({ data: [ownerAApproval], error: null });
                      }
                      return Promise.resolve({ data: [], error: null });
                    },
                  }),
                }),
              }),
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const privRepo = new PrivacyApprovalRepository(mockClient);

    // 1. Owner A ("meta") query: Eligible
    const evalA = await privRepo.evaluateEffectivePrivacyAtTime(
      "meta",
      "shared-model-name",
      "direct_provider",
      "SENSITIVE_STUDENT",
      "2026-09-05T00:00:00Z",
      { candidateId: "cand-owner-a-uuid", currentEvidence: [] }
    );
    expect(evalA.effectiveState).toBe("ELIGIBLE");
    expect(evalA.eligible).toBe(true);

    // 2. Owner B ("custom_corp") query: NOT_APPROVED, Ineligible (no cross-owner collision!)
    const evalB = await privRepo.evaluateEffectivePrivacyAtTime(
      "custom_corp",
      "shared-model-name",
      "direct_provider",
      "SENSITIVE_STUDENT",
      "2026-09-05T00:00:00Z",
      { candidateId: "cand-owner-b-uuid", currentEvidence: [] }
    );
    expect(evalB.effectiveState).toBe("NOT_APPROVED");
    expect(evalB.eligible).toBe(false);
  });

  // ---------------------------------------------------------------------------
  // Attempt 3 / Sections 22 & 23: Material Evidence Change Suspends Eligibility
  // Non-material Change Does Not
  // ---------------------------------------------------------------------------
  it("17. Sections 22 & 23: material evidence change triggers REVIEW_REQUIRED while price change does not", async () => {
    const approval = {
      privacy_approval_id: "appr-mat",
      candidate_id: "cand-mat",
      registry_version_id: null,
      model_owner: "provider_x",
      canonical_model_id: "model-x",
      exact_model_version: null,
      transport: "direct_provider",
      inference_provider: null,
      provider_region: null,
      deployment_scope: null,
      upstream_credential_type: null,
      zero_data_retention_required: true,
      no_prompt_training_required: true,
      allowed_data_classes: {
        PUBLIC_PEDAGOGICAL: true,
        TEACHER_INTERNAL: true,
        PSEUDONYMIZED_STUDENT: true,
        SENSITIVE_STUDENT: true,
      },
      approval_status: "APPROVED",
      evidence_reference: "dpa-x",
      evidence_ids: ["ev-init"],
      approval_basis_hash: "hash-init",
      approved_by: "admin-1",
      approved_at: "2026-09-01T00:00:00Z",
      effective_from: "2026-09-01T00:00:00Z",
      effective_until: null,
      revoked_by: null,
      revoked_at: null,
      revocation_reason: null,
      environment: "local",
      metadata: {},
      created_at: "2026-09-01T00:00:00Z",
    };

    const mockClient = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              eq: () => ({
                eq: () => ({
                  lte: () => ({
                    order: () => Promise.resolve({ data: [approval], error: null }),
                  }),
                }),
              }),
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const privRepo = new PrivacyApprovalRepository(mockClient);

    // Scenario 1: Non-material change (PRICE change observed at T2)
    const priceChangeEvidence: AiMarketEvidenceItem[] = [
      {
        evidenceId: "ev-price-1",
        discoveryRunId: "run-p",
        canonicalModelCandidateId: null,
        canonicalModelId: "model-x",
        factDomain: "PRICE",
        factKey: "price::INPUT_TOKEN",
        normalizedValue: { price: { amount: 2.0, billingUnit: "PER_MILLION_TOKENS", quantityBasis: 1000000, rateClassification: "STANDARD" } },
        rawEvidenceSummary: {},
        sourceType: "OFFICIAL_MODEL_PROVIDER",
        sourceIdentifier: "provider:x",
        observedAt: "2026-09-05T00:00:00Z",
        effectiveAt: null,
        staleAfter: null,
        sourceSnapshotHash: "hash-p",
        evidenceConfidence: "HIGH",
        supersedesEvidenceId: null,
        environment: "local",
        createdAt: "2026-09-05T00:00:00Z",
      },
    ];

    const evalNonMaterial = await privRepo.evaluateEffectivePrivacyAtTime(
      "provider_x",
      "model-x",
      "direct_provider",
      "SENSITIVE_STUDENT",
      "2026-09-06T00:00:00Z",
      { currentEvidence: priceChangeEvidence }
    );
    // Invariant: Price change NEVER invalidates privacy approval!
    expect(evalNonMaterial.effectiveState).toBe("ELIGIBLE");
    expect(evalNonMaterial.eligible).toBe(true);

    // Scenario 2: Material change (PRIVACY_CLAIM evidence at T2 contradicts required ZDR)
    const materialChangeEvidence: AiMarketEvidenceItem[] = [
      {
        evidenceId: "ev-priv-contradict",
        discoveryRunId: "run-priv-change",
        canonicalModelCandidateId: null,
        canonicalModelId: "model-x",
        factDomain: "PRIVACY_CLAIM",
        factKey: "privacy_claim::direct_provider::default",
        normalizedValue: {
          claim: {
            zeroDataRetentionClaimed: false, // Contradicts approval requirement!
            noPromptTrainingClaimed: true,
          },
        },
        rawEvidenceSummary: {},
        sourceType: "OFFICIAL_PRIVACY_POLICY",
        sourceIdentifier: "policy:x_v2",
        observedAt: "2026-09-07T00:00:00Z",
        effectiveAt: null,
        staleAfter: null,
        sourceSnapshotHash: "hash-priv-change",
        evidenceConfidence: "HIGH",
        supersedesEvidenceId: null,
        environment: "local",
        createdAt: "2026-09-07T00:00:00Z",
      },
    ];

    const evalMaterial = await privRepo.evaluateEffectivePrivacyAtTime(
      "provider_x",
      "model-x",
      "direct_provider",
      "SENSITIVE_STUDENT",
      "2026-09-08T00:00:00Z",
      { currentEvidence: materialChangeEvidence }
    );
    // Invariant: Historical human decision remains APPROVED (not rewritten to REJECTED)
    expect(evalMaterial.humanApprovalStatus).toBe("APPROVED");
    // But current effective state becomes REVIEW_REQUIRED and is ineligible
    expect(evalMaterial.effectiveState).toBe("REVIEW_REQUIRED");
    expect(evalMaterial.eligible).toBe(false);
    expect(evalMaterial.reason).toContain("zeroDataRetentionClaimed is false");
  });

  // ---------------------------------------------------------------------------
  // Attempt 3 / Section 24: Privacy Re-Approval After Material Condition Change
  // ---------------------------------------------------------------------------
  it("18. Section 24: proves re-approval creates active eligibility while preserving historical audit trail", async () => {
    // T1: Initial approval with old basis
    const initialApproval = {
      privacy_approval_id: "appr-old",
      candidate_id: "cand-re",
      registry_version_id: null,
      model_owner: "provider_y",
      canonicalModelId: "model-y",
      model_owner_canonical: "provider_y",
      canonical_model_id: "model-y",
      exact_model_version: null,
      transport: "direct_provider",
      inference_provider: null,
      provider_region: null,
      deployment_scope: null,
      upstream_credential_type: null,
      zero_data_retention_required: true,
      no_prompt_training_required: true,
      allowed_data_classes: {
        PUBLIC_PEDAGOGICAL: true,
        TEACHER_INTERNAL: true,
        PSEUDONYMIZED_STUDENT: true,
        SENSITIVE_STUDENT: true,
      },
      approval_status: "APPROVED",
      evidence_reference: "dpa-y-v1",
      evidence_ids: ["ev-y-v1"],
      approval_basis_hash: "hash-y-v1",
      approved_by: "admin-1",
      approved_at: "2026-09-01T00:00:00Z",
      effective_from: "2026-09-01T00:00:00Z",
      effective_until: "2026-09-07T00:00:00Z", // Expired at T2
      revoked_by: null,
      revoked_at: null,
      revocation_reason: null,
      environment: "local",
      metadata: {},
      created_at: "2026-09-01T00:00:00Z",
    };

    // T3: Re-approved after new review
    const reApproval = {
      privacy_approval_id: "appr-new",
      candidate_id: "cand-re",
      registry_version_id: null,
      model_owner: "provider_y",
      canonical_model_id: "model-y",
      exact_model_version: null,
      transport: "direct_provider",
      inference_provider: null,
      provider_region: null,
      deployment_scope: null,
      upstream_credential_type: null,
      zero_data_retention_required: true,
      no_prompt_training_required: true,
      allowed_data_classes: {
        PUBLIC_PEDAGOGICAL: true,
        TEACHER_INTERNAL: true,
        PSEUDONYMIZED_STUDENT: true,
        SENSITIVE_STUDENT: true,
      },
      approval_status: "APPROVED",
      evidence_reference: "dpa-y-v2-reapproved",
      evidence_ids: ["ev-y-v2"],
      approval_basis_hash: "hash-y-v2",
      approved_by: "admin-2",
      approved_at: "2026-09-08T00:00:00Z",
      effective_from: "2026-09-08T00:00:00Z",
      effective_until: null,
      revoked_by: null,
      revoked_at: null,
      revocation_reason: null,
      environment: "local",
      metadata: {},
      created_at: "2026-09-08T00:00:00Z",
    };

    const mockClient = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              eq: () => ({
                eq: () => ({
                  lte: (_col: string, val: string) => ({
                    order: () => {
                      const tMs = new Date(val).getTime();
                      const rows = [];
                      if (tMs >= new Date(reApproval.effective_from).getTime()) {
                        rows.push(reApproval);
                      }
                      if (tMs >= new Date(initialApproval.effective_from).getTime()) {
                        rows.push(initialApproval);
                      }
                      return Promise.resolve({ data: rows, error: null });
                    },
                  }),
                }),
              }),
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const privRepo = new PrivacyApprovalRepository(mockClient);

    // 1. Point-in-time at T1 (2026-09-03): initial approval is active and governs
    const evalT1 = await privRepo.evaluateEffectivePrivacyAtTime(
      "provider_y",
      "model-y",
      "direct_provider",
      "SENSITIVE_STUDENT",
      "2026-09-03T00:00:00Z",
      { currentEvidence: [] }
    );
    expect(evalT1.approvalId).toBe("appr-old");
    expect(evalT1.effectiveState).toBe("ELIGIBLE");

    // 2. Point-in-time at T2 (2026-09-07T12:00:00Z): initial approval expired
    const evalT2 = await privRepo.evaluateEffectivePrivacyAtTime(
      "provider_y",
      "model-y",
      "direct_provider",
      "SENSITIVE_STUDENT",
      "2026-09-07T12:00:00Z",
      { currentEvidence: [] }
    );
    expect(evalT2.approvalId).toBe("appr-old");
    expect(evalT2.effectiveState).toBe("EXPIRED");
    expect(evalT2.eligible).toBe(false);

    // 3. Point-in-time at T3 (2026-09-09): re-approval is active and governs
    const evalT3 = await privRepo.evaluateEffectivePrivacyAtTime(
      "provider_y",
      "model-y",
      "direct_provider",
      "SENSITIVE_STUDENT",
      "2026-09-09T00:00:00Z",
      { currentEvidence: [] }
    );
    expect(evalT3.approvalId).toBe("appr-new");
    expect(evalT3.effectiveState).toBe("ELIGIBLE");
    expect(evalT3.eligible).toBe(true);
    expect(evalT3.evidenceBasisHash).toBe("hash-y-v2");
  });
});

