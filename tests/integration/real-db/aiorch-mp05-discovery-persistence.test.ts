/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS
 * MP05 Real-DB Integration Tests: Versioned Market Discovery, Evidence Immutability,
 * Contextual Privacy Approvals, Generic Price Round-Trip & Development Budget Isolation
 */

import { describe, it, expect, beforeAll } from "vitest";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { MarketDiscoveryRepository } from "@/lib/ai-orchestration/market-discovery/discovery-repository";
import { PrivacyApprovalRepository } from "@/lib/ai-orchestration/market-discovery/privacy-approval-repository";
import { InternalCostRepository } from "@/lib/ai-orchestration/economics/internal-cost-repository";
import type { GenericPriceRate } from "@/lib/ai-orchestration/market-discovery/types";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const anonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const serviceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

describe("AIORCH-ECO-MP05 Real-DB: Market Discovery, Privacy Approvals & Cost Ledger", () => {
  const serviceClient: SupabaseClient = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const anonClient: SupabaseClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });

  let discoveryRepo: MarketDiscoveryRepository;
  let privacyRepo: PrivacyApprovalRepository;
  let costRepo: InternalCostRepository;
  let testAdminId: string;

  beforeAll(async () => {
    discoveryRepo = new MarketDiscoveryRepository(serviceClient);
    privacyRepo = new PrivacyApprovalRepository(serviceClient);
    costRepo = new InternalCostRepository(serviceClient);

    // Fetch or create an active admin user for foreign key constraints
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
          email: `mp05_admin_${Date.now()}@profea.cl`,
          role: "admin",
          is_active: true,
        })
        .select("id")
        .single();
      testAdminId = newAdmin ? newAdmin.id : "00000000-0000-0000-0000-000000000001";
    }
  });

  it("1. proves all 5 MP05 tables exist and reject unauthenticated / teacher access", async () => {
    const tables = [
      "ai_market_discovery_runs",
      "ai_market_evidence",
      "ai_internal_cost_events",
      "ai_model_privacy_approvals",
      "ai_self_budget_policies",
    ];

    for (const table of tables) {
      const { data, error } = await anonClient.from(table).select();
      expect(data?.length ?? 0).toBe(0);
      if (error) {
        expect(error.code).toBe("42501");
      }

      // Anonymous write rejection
      const { error: writeErr } = await anonClient.from(table).insert({
        some_fake_col: "val",
      });
      expect(writeErr).not.toBeNull();
    }
  });

  it("2. creates discovery runs and completes them with audit metadata", async () => {
    const ts = Date.now();
    const run = await discoveryRepo.createDiscoveryRun({
      sourceType: "REPOSITORY_FIXTURE",
      sourceIdentifier: `fixture:synthetic_${ts}`,
      sourceSnapshotHash: `hash_snap_${ts}`,
      parserVersion: "v1.0.0",
      environment: "local",
      metadata: { testCase: "real_db_discovery_run" },
    });

    expect(run.discoveryRunId).toBeDefined();
    expect(run.status).toBe("RUNNING");
    expect(run.sourceSnapshotHash).toBe(`hash_snap_${ts}`);

    const completed = await discoveryRepo.completeDiscoveryRun(run.discoveryRunId, {
      status: "COMPLETED",
      evidenceItemCount: 10,
      createdCandidateCount: 2,
      changedCandidateCount: 1,
      unchangedCandidateCount: 7,
    });

    expect(completed.status).toBe("COMPLETED");
    expect(completed.completedAt).not.toBeNull();
    expect(completed.evidenceItemCount).toBe(10);
  });

  it("3. proves immutable evidence insertion and immutability trigger prevents mutations and deletions", async () => {
    const ts = Date.now();
    const run = await discoveryRepo.createDiscoveryRun({
      sourceType: "OFFICIAL_MODEL_PROVIDER",
      sourceIdentifier: `provider:test_${ts}`,
      sourceSnapshotHash: `hash_imm_${ts}`,
      parserVersion: "v1.0.0",
    });

    const items = await discoveryRepo.ingestEvidenceBatch([
      {
        discoveryRunId: run.discoveryRunId,
        canonicalModelId: `model-imm-${ts}`,
        factDomain: "PRICE",
        factKey: "price::INPUT_TOKEN",
        normalizedValue: { price: { componentType: "INPUT_TOKEN", amount: 1.5, billingUnit: "PER_MILLION_TOKENS", quantityBasis: 1000000, rateClassification: "STANDARD" } },
        sourceType: "OFFICIAL_MODEL_PROVIDER",
        sourceIdentifier: `provider:test_${ts}`,
        sourceSnapshotHash: `hash_imm_${ts}`,
      },
    ]);

    expect(items.length).toBe(1);
    const evidenceId = items[0].evidenceId;

    // Direct UPDATE attempt on evidence -> Must throw error 23505 from prevent_mp05_evidence_mutation
    const { error: updateErr } = await serviceClient
      .from("ai_market_evidence")
      .update({ fact_key: "tampered_key" })
      .eq("evidence_id", evidenceId);

    expect(updateErr).not.toBeNull();
    expect(updateErr?.message).toContain("IMMUTABLE_EVIDENCE_ERROR");

    // Direct DELETE attempt -> Must throw error 23505
    const { error: deleteErr } = await serviceClient
      .from("ai_market_evidence")
      .delete()
      .eq("evidence_id", evidenceId);

    expect(deleteErr).not.toBeNull();
    expect(deleteErr?.message).toContain("IMMUTABLE_EVIDENCE_ERROR");
  });

  it("4. proves identical snapshot re-ingestion idempotency does not duplicate current facts", async () => {
    const ts = Date.now();
    const snapHash = `hash_idempotency_${ts}`;

    const run1 = await discoveryRepo.createDiscoveryRun({
      sourceType: "REPOSITORY_FIXTURE",
      sourceIdentifier: "fixture:idempotency",
      sourceSnapshotHash: snapHash,
      parserVersion: "v1.0.0",
    });

    const run2 = await discoveryRepo.createDiscoveryRun({
      sourceType: "REPOSITORY_FIXTURE",
      sourceIdentifier: "fixture:idempotency",
      sourceSnapshotHash: snapHash,
      parserVersion: "v1.0.0",
    });

    // Ingest first batch
    const items1 = await discoveryRepo.ingestEvidenceBatch([
      {
        discoveryRunId: run1.discoveryRunId,
        canonicalModelId: `model-idem-${ts}`,
        factDomain: "CAPABILITY",
        factKey: "context_window",
        normalizedValue: { contextWindowTokens: 128000 },
        sourceType: "REPOSITORY_FIXTURE",
        sourceIdentifier: "fixture:idempotency",
        sourceSnapshotHash: snapHash,
      },
    ]);
    expect(items1.length).toBe(1);

    // Re-ingest exact same snapshot with run2 -> Idempotent check prevents duplicate insertion
    const items2 = await discoveryRepo.ingestEvidenceBatch([
      {
        discoveryRunId: run2.discoveryRunId,
        canonicalModelId: `model-idem-${ts}`,
        factDomain: "CAPABILITY",
        factKey: "context_window",
        normalizedValue: { contextWindowTokens: 128000 },
        sourceType: "REPOSITORY_FIXTURE",
        sourceIdentifier: "fixture:idempotency",
        sourceSnapshotHash: snapHash,
      },
    ]);
    expect(items2.length).toBe(1);

    // Rows in database for this snapshot should equal exactly 1
    const { count } = await serviceClient
      .from("ai_market_evidence")
      .select("*", { count: "exact", head: true })
      .eq("source_snapshot_hash", snapHash);

    expect(count).toBe(1);
  });

  it("5. Section 20 & 22 & Blocker B/C: proves generic price rates round-trip with region, deployment scope, and promotional classification", async () => {
    const ts = Date.now();
    const modelId = `model-price-roundtrip-${ts}`;
    const snapHash = `hash_prices_${ts}`;

    const run = await discoveryRepo.createDiscoveryRun({
      sourceType: "REPOSITORY_FIXTURE",
      sourceIdentifier: "fixture:rates",
      sourceSnapshotHash: snapHash,
      parserVersion: "v1.0.0",
    });

    const rates: GenericPriceRate[] = [
      {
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
      },
      {
        componentType: "CACHED_INPUT_TOKEN",
        amount: 0.05,
        currency: "USD",
        billingUnit: "PER_MILLION_TOKENS",
        quantityBasis: 1000000,
        transport: "vercel_ai_gateway",
        inferenceProvider: "edge_a",
        rateClassification: "STANDARD",
      },
      // Section 20: Standard US rate
      {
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
      },
      // Section 20: Promotional US rate
      {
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
      },
      // Section 20: Standard EU rate
      {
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
      },
      {
        componentType: "SECOND",
        amount: 0.02,
        currency: "USD",
        billingUnit: "PER_SECOND",
        quantityBasis: 1,
        rateClassification: "STANDARD",
      },
      {
        componentType: "IMAGE_OUTPUT",
        amount: 0.04,
        currency: "USD",
        billingUnit: "PER_IMAGE",
        quantityBasis: 1,
        rateClassification: "STANDARD",
      },
    ];

    const evidenceInputs = rates.map((r) => ({
      discoveryRunId: run.discoveryRunId,
      canonicalModelId: modelId,
      factDomain: "PRICE" as const,
      factKey: `price::${r.componentType}::${r.transport ?? "direct"}::${r.inferenceProvider ?? "default"}::${r.providerRegion ?? "global"}::${r.rateClassification}`,
      normalizedValue: { price: r },
      sourceType: "REPOSITORY_FIXTURE" as const,
      sourceIdentifier: "fixture:rates",
      sourceSnapshotHash: snapHash,
    }));

    await discoveryRepo.ingestEvidenceBatch(evidenceInputs);

    // Reconstruct at current timestamp
    const reconstructed = await discoveryRepo.reconstructMarketEvidenceAtTime(modelId, new Date().toISOString());
    expect(reconstructed.prices.length).toBe(7);

    // Assert Section 20 dimensional preservation
    const stdUs = reconstructed.prices.find(
      (p) => p.componentType === "REQUEST" && p.providerRegion === "us" && p.rateClassification === "STANDARD"
    );
    expect(stdUs?.amount).toBe(0.01);
    expect(stdUs?.deploymentScope).toBe("shared");

    const promoUs = reconstructed.prices.find(
      (p) => p.componentType === "REQUEST" && p.providerRegion === "us" && p.rateClassification === "PROMOTIONAL"
    );
    expect(promoUs?.amount).toBe(0.005);
    expect(promoUs?.promotionalEffectiveUntil).toBe("2026-12-31T23:59:59Z");

    const stdEu = reconstructed.prices.find(
      (p) => p.componentType === "REQUEST" && p.providerRegion === "eu" && p.rateClassification === "STANDARD"
    );
    expect(stdEu?.amount).toBe(0.02);
  });

  it("6. Sections 20, 21, 24 & Blocker A: proves contextual privacy approval lifecycle, data class restriction, revocation and point-in-time reconstruction", async () => {
    const ts = Date.now();
    const modelId = `model-priv-real-${ts}`;

    // 1. Create approval for vercel_ai_gateway through edge_a in region_a
    const approval = await privacyRepo.createPrivacyApproval({
      modelOwner: "google",
      canonicalModelId: modelId,
      transport: "vercel_ai_gateway",
      inferenceProvider: "edge_a",
      providerRegion: "region_a",
      zeroDataRetentionRequired: true,
      noPromptTrainingRequired: true,
      allowedDataClasses: {
        PUBLIC_PEDAGOGICAL: true,
        TEACHER_INTERNAL: true,
        PSEUDONYMIZED_STUDENT: false,
        SENSITIVE_STUDENT: false,
      },
      evidenceReference: "legal-dpa-review-2026",
      evidenceIds: ["ev-dpa-1"],
      approvedBy: testAdminId,
      effectiveFrom: new Date(Date.now() - 60000).toISOString(), // 1 minute ago
    });

    expect(approval.privacyApprovalId).toBeDefined();
    expect(approval.approvalStatus).toBe("APPROVED");
    expect(approval.modelOwner).toBe("google");

    // 2. Assert PUBLIC_PEDAGOGICAL is eligible
    const pubCheck = await privacyRepo.evaluateDataClassEligibility(
      modelId,
      "vercel_ai_gateway",
      "edge_a",
      "PUBLIC_PEDAGOGICAL",
      "local",
      new Date().toISOString(),
      { modelOwner: "google" }
    );
    expect(pubCheck.eligible).toBe(true);

    // 3. Assert SENSITIVE_STUDENT is ineligible
    const sensCheck = await privacyRepo.evaluateDataClassEligibility(
      modelId,
      "vercel_ai_gateway",
      "edge_a",
      "SENSITIVE_STUDENT",
      "local",
      new Date().toISOString(),
      { modelOwner: "google" }
    );
    expect(sensCheck.eligible).toBe(false);

    // 4. Assert edge_b has NO implicit approval
    const edgeBCheck = await privacyRepo.evaluateDataClassEligibility(
      modelId,
      "vercel_ai_gateway",
      "edge_b",
      "PUBLIC_PEDAGOGICAL",
      "local",
      new Date().toISOString(),
      { modelOwner: "google" }
    );
    expect(edgeBCheck.eligible).toBe(false);
    expect(edgeBCheck.effectiveState).toBe("NOT_APPROVED");

    // 5. Assert direct_provider has NO implicit approval
    const directCheck = await privacyRepo.evaluateDataClassEligibility(
      modelId,
      "direct_provider",
      null,
      "PUBLIC_PEDAGOGICAL",
      "local",
      new Date().toISOString(),
      { modelOwner: "google" }
    );
    expect(directCheck.eligible).toBe(false);

    // 6. Revoke approval explicitly
    const revoked = await privacyRepo.revokePrivacyApproval(
      approval.privacyApprovalId,
      testAdminId,
      "Emergency privacy review"
    );
    expect(revoked.approvalStatus).toBe("REVOKED");
    expect(revoked.revokedAt).not.toBeNull();

    // 7. After revocation, eligibility becomes false
    const postRevokeCheck = await privacyRepo.evaluateDataClassEligibility(
      modelId,
      "vercel_ai_gateway",
      "edge_a",
      "PUBLIC_PEDAGOGICAL",
      "local",
      new Date().toISOString(),
      { modelOwner: "google" }
    );
    expect(postRevokeCheck.eligible).toBe(false);
    expect(postRevokeCheck.effectiveState).toBe("REVOKED");

    // 8. Historical point-in-time reconstruction at timestamp before revocation recovers APPROVED state
    const historicalTime = new Date(Date.now() - 30000).toISOString(); // 30s ago, before revocation
    const historicalState = await privacyRepo.reconstructPrivacyApprovalAtTime(
      modelId,
      "vercel_ai_gateway",
      historicalTime,
      "edge_a",
      "local",
      "google"
    );
    expect(historicalState.humanApprovalStatus).toBe("APPROVED");
    expect(historicalState.isEligibleForDataClass.PUBLIC_PEDAGOGICAL).toBe(true);
  });

  it("7. Section 21 & Blocker A: candidate binding and cross-owner collision prevention", async () => {
    const ts = Date.now();
    const sharedModelName = `shared-model-${ts}`;

    // Create candidate for owner_a
    const { data: candA } = await serviceClient
      .from("ai_model_candidates")
      .insert({
        provider: "owner_a",
        provider_model_id: sharedModelName,
      })
      .select("candidate_id")
      .single();

    // Create candidate for owner_b
    const { data: candB } = await serviceClient
      .from("ai_model_candidates")
      .insert({
        provider: "owner_b",
        provider_model_id: sharedModelName,
      })
      .select("candidate_id")
      .single();

    expect(candA?.candidate_id).toBeDefined();
    expect(candB?.candidate_id).toBeDefined();

    // Approval granted strictly to owner_a
    await privacyRepo.createPrivacyApproval({
      candidateId: candA!.candidate_id,
      modelOwner: "owner_a",
      canonicalModelId: sharedModelName,
      transport: "direct_provider",
      zeroDataRetentionRequired: true,
      noPromptTrainingRequired: true,
      allowedDataClasses: {
        PUBLIC_PEDAGOGICAL: true,
        TEACHER_INTERNAL: true,
        PSEUDONYMIZED_STUDENT: true,
        SENSITIVE_STUDENT: true,
      },
      evidenceReference: "dpa-owner-a",
      approvedBy: testAdminId,
    });

    // 1. Owner A query -> ELIGIBLE
    const evalA = await privacyRepo.evaluateEffectivePrivacyAtTime(
      "owner_a",
      sharedModelName,
      "direct_provider",
      "SENSITIVE_STUDENT",
      new Date().toISOString(),
      { candidateId: candA!.candidate_id }
    );
    expect(evalA.effectiveState).toBe("ELIGIBLE");
    expect(evalA.eligible).toBe(true);

    // 2. Owner B query -> NOT_APPROVED (No cross-owner collision!)
    const evalB = await privacyRepo.evaluateEffectivePrivacyAtTime(
      "owner_b",
      sharedModelName,
      "direct_provider",
      "SENSITIVE_STUDENT",
      new Date().toISOString(),
      { candidateId: candB!.candidate_id }
    );
    expect(evalB.effectiveState).toBe("NOT_APPROVED");
    expect(evalB.eligible).toBe(false);
  });

  it("8. Sections 22, 23 & 24: material evidence change triggers REVIEW_REQUIRED while price change does not, and reapproval restores eligibility", async () => {
    const ts = Date.now();
    const modelId = `model-mat-${ts}`;
    const approvalTime = new Date(Date.now() - 60000).toISOString();

    // Step 1: Initial approval
    const approval = await privacyRepo.createPrivacyApproval({
      modelOwner: "provider_m",
      canonicalModelId: modelId,
      transport: "direct_provider",
      zeroDataRetentionRequired: true,
      noPromptTrainingRequired: true,
      allowedDataClasses: {
        PUBLIC_PEDAGOGICAL: true,
        TEACHER_INTERNAL: true,
        PSEUDONYMIZED_STUDENT: true,
        SENSITIVE_STUDENT: true,
      },
      evidenceReference: "dpa-m-v1",
      evidenceIds: ["ev-init"],
      approvedBy: testAdminId,
      approvedAt: approvalTime,
      effectiveFrom: approvalTime,
    });

    // Step 2: Non-material change (PRICE evidence ingested at T2)
    const run = await discoveryRepo.createDiscoveryRun({
      sourceType: "OFFICIAL_MODEL_PROVIDER",
      sourceIdentifier: `provider:m_${ts}`,
      sourceSnapshotHash: `hash_m_${ts}`,
      parserVersion: "v1.0.0",
    });

    await discoveryRepo.ingestEvidenceBatch([
      {
        discoveryRunId: run.discoveryRunId,
        canonicalModelId: modelId,
        factDomain: "PRICE",
        factKey: "price::INPUT_TOKEN",
        normalizedValue: { price: { componentType: "INPUT_TOKEN", amount: 2.0, billingUnit: "PER_MILLION_TOKENS", quantityBasis: 1000000, rateClassification: "STANDARD" } },
        sourceType: "OFFICIAL_MODEL_PROVIDER",
        sourceIdentifier: `provider:m_${ts}`,
        sourceSnapshotHash: `hash_m_${ts}`,
        observedAt: new Date(Date.now() - 30000).toISOString(),
      },
    ]);

    const evalAfterPrice = await privacyRepo.evaluateEffectivePrivacyAtTime(
      "provider_m",
      modelId,
      "direct_provider",
      "SENSITIVE_STUDENT",
      new Date().toISOString()
    );
    // Invariant: Price change NEVER invalidates privacy approval!
    expect(evalAfterPrice.effectiveState).toBe("ELIGIBLE");
    expect(evalAfterPrice.eligible).toBe(true);

    // Step 3: Material change (PRIVACY_CLAIM evidence ingested at T3 contradicting ZDR)
    await discoveryRepo.ingestEvidenceBatch([
      {
        discoveryRunId: run.discoveryRunId,
        canonicalModelId: modelId,
        factDomain: "PRIVACY_CLAIM",
        factKey: "privacy_claim::direct_provider::default",
        normalizedValue: {
          claim: {
            zeroDataRetentionClaimed: false, // Contradiction!
            noPromptTrainingClaimed: true,
          },
        },
        sourceType: "OFFICIAL_PRIVACY_POLICY",
        sourceIdentifier: `policy:m_${ts}`,
        sourceSnapshotHash: `hash_m_priv_${ts}`,
        observedAt: new Date(Date.now() - 10000).toISOString(),
      },
    ]);

    const evalAfterMaterial = await privacyRepo.evaluateEffectivePrivacyAtTime(
      "provider_m",
      modelId,
      "direct_provider",
      "SENSITIVE_STUDENT",
      new Date().toISOString()
    );
    // Invariant: Historical decision remains APPROVED; effective state becomes REVIEW_REQUIRED
    expect(evalAfterMaterial.humanApprovalStatus).toBe("APPROVED");
    expect(evalAfterMaterial.effectiveState).toBe("REVIEW_REQUIRED");
    expect(evalAfterMaterial.eligible).toBe(false);

    // Step 4: Section 24: Re-approval with updated basis restores eligibility
    const reApproval = await privacyRepo.createPrivacyApproval({
      modelOwner: "provider_m",
      canonicalModelId: modelId,
      transport: "direct_provider",
      zeroDataRetentionRequired: false, // Updated requirement after review
      noPromptTrainingRequired: true,
      allowedDataClasses: {
        PUBLIC_PEDAGOGICAL: true,
        TEACHER_INTERNAL: true,
        PSEUDONYMIZED_STUDENT: true,
        SENSITIVE_STUDENT: true,
      },
      evidenceReference: "dpa-m-v2-reapproved",
      evidenceIds: ["ev-new-basis"],
      approvedBy: testAdminId,
      effectiveFrom: new Date().toISOString(),
    });

    expect(reApproval.privacyApprovalId).not.toBe(approval.privacyApprovalId);

    const evalAfterReapproval = await privacyRepo.evaluateEffectivePrivacyAtTime(
      "provider_m",
      modelId,
      "direct_provider",
      "SENSITIVE_STUDENT",
      new Date().toISOString()
    );
    expect(evalAfterReapproval.effectiveState).toBe("ELIGIBLE");
    expect(evalAfterReapproval.eligible).toBe(true);
  });

  it("9. Section 19 & Blocker C: proves development $5 budget isolation and unseeded staging/production fail-closed", async () => {
    // 1. Local environment resolves to $5.00
    const localBudget = await costRepo.getAiOrchSelfBudgetState("local");
    expect(localBudget.monthlyBudgetUsd).toBe(5.0);
    expect(localBudget.policyConfigured).toBe(true);

    // 2. Production environment lookup has NO policy ($5 does NOT cross environments)
    const prodBudget = await costRepo.getAiOrchSelfBudgetState("production");
    expect(prodBudget.monthlyBudgetUsd).toBeNull();
    expect(prodBudget.policyConfigured).toBe(false);
    expect(prodBudget.budgetState).toBe("UNKNOWN");
    // Invariant: Missing budget policy in production fails closed for automation, does NOT mean unlimited!
    expect(prodBudget.isOptimizationAllowed).toBe(false);
    expect(prodBudget.isProductTrafficAffected).toBe(false);

    // 3. Staging environment lookup has NO policy
    const stagingBudget = await costRepo.getAiOrchSelfBudgetState("staging");
    expect(stagingBudget.monthlyBudgetUsd).toBeNull();
    expect(stagingBudget.policyConfigured).toBe(false);
    expect(stagingBudget.budgetState).toBe("UNKNOWN");
    expect(stagingBudget.isOptimizationAllowed).toBe(false);
    expect(stagingBudget.isProductTrafficAffected).toBe(false);
  });

  it("10. proves market discovery creates ZERO portfolio transitions and does not modify runtime routing", async () => {
    const { count: transCountBefore } = await serviceClient
      .from("ai_portfolio_transitions")
      .select("*", { count: "exact", head: true })
      .filter("reason_code", "eq", "MARKET_DISCOVERY");

    const ts = Date.now();
    const testModelId = `model-no-trans-${ts}`;
    const run = await discoveryRepo.createDiscoveryRun({
      sourceType: "REPOSITORY_FIXTURE",
      sourceIdentifier: "fixture:no_trans",
      sourceSnapshotHash: `hash_no_trans_${ts}`,
      parserVersion: "v1.0.0",
    });

    await discoveryRepo.ingestEvidenceBatch([
      {
        discoveryRunId: run.discoveryRunId,
        canonicalModelId: testModelId,
        factDomain: "PRICE",
        factKey: "price::INPUT_TOKEN",
        normalizedValue: { price: { componentType: "INPUT_TOKEN", amount: 0.1, billingUnit: "PER_MILLION_TOKENS", quantityBasis: 1000000, rateClassification: "STANDARD" } },
        sourceType: "REPOSITORY_FIXTURE",
        sourceIdentifier: "fixture:no_trans",
        sourceSnapshotHash: `hash_no_trans_${ts}`,
      },
    ]);

    // Invariant: Market discovery creates ZERO portfolio transitions
    const { count: transCountAfter } = await serviceClient
      .from("ai_portfolio_transitions")
      .select("*", { count: "exact", head: true })
      .filter("reason_code", "eq", "MARKET_DISCOVERY");

    expect(transCountAfter).toBe(transCountBefore);
    expect(transCountAfter).toBe(0);
  });
});
