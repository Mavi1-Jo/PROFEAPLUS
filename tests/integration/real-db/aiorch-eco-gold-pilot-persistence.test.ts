/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO)
 * Local Candidate Population & Gold Benchmark Persistence Integration Tests
 *
 * Real Database + Local Supabase Storage Integration Tests.
 */

import { describe, it, expect, beforeAll } from "vitest";
import { existsSync, readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import {
  populatePilotRegistryAndHoldout,
  recordHumanGoldValidation,
  PILOT_DEV_SUITE,
  buildHiddenHoldoutManifest,
} from "@/lib/ai-orchestrator-economics/benchmark/pilot-population";
import { BenchmarkFixtureLoader } from "@/lib/ai-orchestrator-economics/benchmark/fixture-loader";
import { createBenchmarkCanonicalHash } from "@/lib/ai-orchestrator-economics/benchmark/hashing";
import type { BenchmarkSuite } from "@/lib/ai-orchestrator-economics/benchmark/types";

describe("AIORCH-ECO — Real DB Pilot Population & Storage Persistence", () => {
  const serviceClient = createServiceClient();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.dummy";
  const anonClient = createClient(supabaseUrl, anonKey);

  const PILOT_MODEL_IDS = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-3.6-flash"];
  let holdoutSuite: BenchmarkSuite | undefined;

  beforeAll(async () => {
    try {
      const privatePath = process.env.PROFEA_PRIVATE_HOLDOUT_PATH;
      if (privatePath && existsSync(privatePath)) {
        holdoutSuite = JSON.parse(readFileSync(privatePath, "utf8")) as BenchmarkSuite;
      }
    } catch {
      // Ignore if not present
    }

    // Populate candidates, profiles, versions, prices, and upload holdout (zero auto-approved human validations)
    const res = await populatePilotRegistryAndHoldout(serviceClient, holdoutSuite);
    if (holdoutSuite) {
      expect(res.holdoutUploaded).toBe(true);
    }
    expect(res.liveRoutingRowsCreated).toBe(false);
    expect(res.humanValidationsCreated).toBe(0);
  });

  it("populates candidates with null providerRevision and valid metadata", async () => {
    const { data: candidates, error } = await serviceClient
      .from("ai_model_candidates")
      .select("*")
      .in("provider_model_id", PILOT_MODEL_IDS)
      .is("provider_revision", null);

    expect(error).toBeNull();
    expect(candidates).not.toBeNull();
    expect(candidates!.length).toBe(3);

    for (const c of candidates!) {
      expect(c.provider_revision).toBeNull();
      expect(c.provider).toBe("google_gemini");
    }
  });

  it("populates immutable capability profiles and registry versions", async () => {
    const { data: candidates } = await serviceClient
      .from("ai_model_candidates")
      .select("candidate_id")
      .in("provider_model_id", PILOT_MODEL_IDS)
      .is("provider_revision", null);

    const candidateIds = candidates!.map((c) => c.candidate_id);

    const { data: versions, error: verErr } = await serviceClient
      .from("ai_model_registry_versions")
      .select("*")
      .in("candidate_id", candidateIds);

    expect(verErr).toBeNull();
    expect(versions!.length).toBe(3);

    const profileIds = versions!.map((v) => v.capability_profile_id);
    const { data: profiles, error: profErr } = await serviceClient
      .from("ai_model_capability_profiles")
      .select("*")
      .in("capability_profile_id", profileIds);

    expect(profErr).toBeNull();
    expect(profiles!.length).toBe(3);

    for (const p of profiles!) {
      expect(p.text_generation).toBe("SUPPORTED");
      expect(p.structured_output).toBe("SUPPORTED");
      expect(p.json_mode_native).toBe("SUPPORTED");
      expect(p.capability_hash).toBeDefined();
    }
  });

  it("populates immutable price snapshots with official cost basis", async () => {
    const { data: candidates } = await serviceClient
      .from("ai_model_candidates")
      .select("candidate_id")
      .in("provider_model_id", PILOT_MODEL_IDS)
      .is("provider_revision", null);

    const candidateIds = candidates!.map((c) => c.candidate_id);

    const { data: prices, error } = await serviceClient
      .from("ai_model_price_snapshots")
      .select("*")
      .in("candidate_id", candidateIds);

    expect(error).toBeNull();
    expect(prices!.length).toBe(3);

    for (const p of prices!) {
      expect(Number(p.input_cost_per_1m_usd)).toBeGreaterThan(0);
      expect(Number(p.output_cost_per_1m_usd)).toBeGreaterThan(0);
      expect(p.cost_basis_source).toBe("https://ai.google.dev/gemini-api/docs/pricing");
    }
  });

  it("verifies recordHumanGoldValidation binds exact fixture hash and gold_case_contract_hash", async () => {
    const devCase = PILOT_DEV_SUITE.cases[0];
    const fixtureHash = createBenchmarkCanonicalHash(devCase.inputFixture);
    const contractHash = createBenchmarkCanonicalHash({
      contractHashVersion: 1,
      caseId: devCase.caseId,
      caseVersion: devCase.caseVersion,
      datasetSplit: "dev",
      routingDecisionKey: devCase.routingDecisionKey,
      inputPayloadHash: fixtureHash,
      requiredCapabilities: devCase.requiredCapabilities,
      deterministicAssertions: devCase.deterministicAssertions,
      privacyClassification: devCase.privacyClassification,
    });

    const res = await recordHumanGoldValidation(serviceClient, {
      caseId: devCase.caseId,
      caseVersion: devCase.caseVersion,
      fixtureHash,
      goldCaseContractHash: contractHash,
      goldCaseContractHashVersion: 1,
      validatorIdentity: "admin-evaluator-01",
      validationDecision: "APPROVED",
      validationScope: "TECHNICAL_DETERMINISTIC_EVALUATION",
    });

    expect(res.success).toBe(true);
    expect(res.validationId).toBeDefined();

    const { data: savedVal } = await serviceClient
      .from("ai_benchmark_human_validations")
      .select("*")
      .eq("validation_id", res.validationId)
      .single();

    expect(savedVal).not.toBeNull();
    expect(savedVal!.fixture_hash).toBe(fixtureHash);
    expect(savedVal!.gold_case_contract_hash).toBe(contractHash);
    expect(savedVal!.gold_case_contract_hash_version).toBe(1);
    expect(savedVal!.validator_identity).toBe("admin-evaluator-01");
  });

  it("proves approval for contract hash A does NOT authorize contract hash B with same input payload hash", async () => {
    const devCase = PILOT_DEV_SUITE.cases[0];
    const fixtureHash = createBenchmarkCanonicalHash(devCase.inputFixture);

    const contractHashA = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    const contractHashB = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

    // Record approval for contract Hash A
    const resA = await recordHumanGoldValidation(serviceClient, {
      caseId: devCase.caseId,
      caseVersion: devCase.caseVersion,
      fixtureHash,
      goldCaseContractHash: contractHashA,
      goldCaseContractHashVersion: 1,
      validatorIdentity: "admin-evaluator-01",
      validationDecision: "APPROVED",
      validationScope: "CONTRACT_A",
    });
    expect(resA.success).toBe(true);

    // Query validation specifically for contract Hash B
    const { data: valForB } = await serviceClient
      .from("ai_benchmark_human_validations")
      .select("*")
      .eq("case_id", devCase.caseId)
      .eq("case_version", devCase.caseVersion)
      .eq("fixture_hash", fixtureHash)
      .eq("gold_case_contract_hash", contractHashB);

    expect(valForB).toHaveLength(0);

    // Query validation for contract Hash A succeeds
    const { data: valForA } = await serviceClient
      .from("ai_benchmark_human_validations")
      .select("*")
      .eq("case_id", devCase.caseId)
      .eq("case_version", devCase.caseVersion)
      .eq("fixture_hash", fixtureHash)
      .eq("gold_case_contract_hash", contractHashA);

    expect(valForA).toHaveLength(1);
    expect(valForA![0].validation_decision).toBe("APPROVED");
  });

  it("verifies human validation table rejects UPDATE and DELETE (append-only trigger)", async () => {
    const { data: firstVal } = await serviceClient
      .from("ai_benchmark_human_validations")
      .select("*")
      .limit(1)
      .single();

    expect(firstVal).not.toBeNull();

    // Attempt UPDATE -> should fail
    const { error: updateError } = await serviceClient
      .from("ai_benchmark_human_validations")
      .update({ validation_decision: "REJECTED" })
      .eq("validation_id", firstVal!.validation_id);

    expect(updateError).not.toBeNull();
    expect(updateError!.message.toLowerCase()).toContain("immutable");

    // Attempt DELETE -> should fail
    const { error: deleteError } = await serviceClient
      .from("ai_benchmark_human_validations")
      .delete()
      .eq("validation_id", firstVal!.validation_id);

    expect(deleteError).not.toBeNull();
    expect(deleteError!.message.toLowerCase()).toContain("immutable");
  });

  it("loads private hidden holdout suite from secure storage using BenchmarkFixtureLoader", async () => {
    if (!holdoutSuite) return;
    const loader = new BenchmarkFixtureLoader(serviceClient);
    const manifest = buildHiddenHoldoutManifest();

    const loaded = await loader.loadPrivateHoldoutSuite(manifest.storagePath, {
      expectedSuiteHash: manifest.suiteHash,
    });

    expect(loaded.isPrivateHoldout).toBe(true);
    expect(loaded.suite.suiteId).toBe("pilot-hidden-holdout-suite");
    expect(loaded.suite.cases).toHaveLength(3);
    expect(loaded.suiteHash).toBe(manifest.suiteHash);
  });

  it("enforces private storage boundary: anon client cannot download hidden holdout", async () => {
    if (!holdoutSuite) return;
    const loader = new BenchmarkFixtureLoader(anonClient);
    const manifest = buildHiddenHoldoutManifest();

    await expect(
      loader.loadPrivateHoldoutSuite(manifest.storagePath)
    ).rejects.toThrow();
  });

  it("confirms NO live model routing assignments were created for pilot keys", async () => {
    const { data: pilotAssignments, error } = await serviceClient
      .from("ai_model_routing_assignments")
      .select("*")
      .in("routing_decision_key", [
        "reinforcement.generate:ahorro:generator",
        "question_bank.generate:standard:generator",
        "monthly_planning.analyze_document:ahorro:generator",
      ]);

    expect(error).toBeNull();
    expect(pilotAssignments?.length ?? 0).toBe(0);
  });
});
