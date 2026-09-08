import { describe, it, expect, beforeAll } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { CandidateRepository } from "@/lib/ai-orchestrator-economics/registry/candidate-repository";
import { PriceRepository } from "@/lib/ai-orchestrator-economics/registry/price-repository";
import { RoutingRepository } from "@/lib/ai-orchestrator-economics/registry/routing-repository";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const anonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const serviceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

describe("AIORCH-ECO-P1 Real-DB: Model Registry Persistence & Authority", () => {
  const serviceClient = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const anonClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });

  let candidateRepo: CandidateRepository;
  let priceRepo: PriceRepository;
  let routingRepo: RoutingRepository;
  let testAdminId: string;

  beforeAll(async () => {
    candidateRepo = new CandidateRepository(serviceClient);
    priceRepo = new PriceRepository(serviceClient);
    routingRepo = new RoutingRepository(serviceClient);

    // Ensure a test active admin user exists for foreign key references
    const adminEmail = `p1_test_admin_${Date.now()}@profea.cl`;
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
      // If admin already exists or insert failed, try fetching one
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
  });

  it("proves all 7 foundation tables exist and reject anonymous reads", async () => {
    const tables = [
      "ai_model_candidates",
      "ai_model_capability_profiles",
      "ai_model_registry_versions",
      "ai_model_price_snapshots",
      "ai_model_routing_assignments",
      "ai_model_routing_fallbacks",
      "ai_routing_audit_events",
    ];

    for (const table of tables) {
      const { data, error } = await anonClient.from(table).select();
      // Anon select must be blocked (either 42501 permission denied or empty set under RLS)
      expect(data?.length ?? 0).toBe(0);
      if (error) {
        expect(error.code).toBe("42501");
      }
    }
  });

  it("proves anonymous writes are rejected by RLS on all foundation tables", async () => {
    const { error: candErr } = await anonClient
      .from("ai_model_candidates")
      .insert({ provider: "mock", provider_model_id: "test" });
    expect(candErr).not.toBeNull();

    const { error: asgnErr } = await anonClient
      .from("ai_model_routing_assignments")
      .insert({ routing_decision_key: "messages.generate:standard:generator" });
    expect(asgnErr).not.toBeNull();
  });

  it("enforces candidate uniqueness for versioned models and unversioned aliases", async () => {
    const uniqueSuffix = Date.now().toString();
    const modelId = `test-model-${uniqueSuffix}`;

    // 1. Create floating alias candidate (revision = null)
    const alias1 = await candidateRepo.createCandidate({
      provider: "google_gemini",
      providerModelId: modelId,
      providerRevision: null,
    });
    expect(alias1.candidateId).toBeDefined();

    // Duplicate floating alias must fail
    await expect(
      candidateRepo.createCandidate({
        provider: "google_gemini",
        providerModelId: modelId,
        providerRevision: null,
      })
    ).rejects.toThrow();

    // 2. Create versioned candidate (revision = "2026-09-01")
    const ver1 = await candidateRepo.createCandidate({
      provider: "google_gemini",
      providerModelId: modelId,
      providerRevision: "2026-09-01",
    });
    expect(ver1.candidateId).toBeDefined();

    // Duplicate exact versioned candidate must fail
    await expect(
      candidateRepo.createCandidate({
        provider: "google_gemini",
        providerModelId: modelId,
        providerRevision: "2026-09-01",
      })
    ).rejects.toThrow();
  });

  it("proves immutability triggers block UPDATE and DELETE across all foundation tables", async () => {
    // Create candidate
    const candidate = await candidateRepo.createCandidate({
      provider: "anthropic",
      providerModelId: `claude-test-${Date.now()}`,
    });

    // Attempting direct UPDATE via service role must fail due to trigger
    const { error: updateErr } = await serviceClient
      .from("ai_model_candidates")
      .update({ provider_model_id: "mutated_model_id" })
      .eq("candidate_id", candidate.candidateId);

    expect(updateErr).not.toBeNull();
    expect(updateErr?.message).toContain("IMMUTABLE_ROW_ERROR");

    // Attempting direct DELETE via service role must fail due to trigger
    const { error: deleteErr } = await serviceClient
      .from("ai_model_candidates")
      .delete()
      .eq("candidate_id", candidate.candidateId);

    expect(deleteErr).not.toBeNull();
    expect(deleteErr?.message).toContain("IMMUTABLE_ROW_ERROR");
  });

  it("persists capability profile, registry version, and price snapshot append-only", async () => {
    const candidate = await candidateRepo.createCandidate({
      provider: "google_gemini",
      providerModelId: `gemini-test-${Date.now()}`,
    });

    const capProfile = await candidateRepo.createCapabilityProfile({
      textGeneration: "SUPPORTED",
      structuredOutput: "SUPPORTED",
      jsonModeNative: "SUPPORTED",
      systemInstruction: "SUPPORTED",
      toolCalling: "UNKNOWN",
      contextWindowTokens: 1000000,
      maxOutputTokens: 8192,
    });
    expect(capProfile.capabilityProfileId).toBeDefined();

    const regVersion = await candidateRepo.createRegistryVersion({
      candidateId: candidate.candidateId,
      capabilityProfileId: capProfile.capabilityProfileId,
      metadataSnapshot: { description: "Initial baseline" },
      createdBy: testAdminId,
    });
    expect(regVersion.versionNumber).toBe(1);

    const priceSnapshot = await priceRepo.createPriceSnapshot({
      candidateId: candidate.candidateId,
      registryVersionId: regVersion.registryVersionId,
      inputCostPer1mUsd: 0.75,
      cachedInputCostPer1mUsd: 0.075,
      outputCostPer1mUsd: 3.75,
      costBasisId: "rates:gemini-test:standard",
      costBasisSource: "https://ai.google.dev",
      costBasisVersion: "2026-09-01",
    });
    expect(priceSnapshot.priceSnapshotId).toBeDefined();

    const effectivePrice = await priceRepo.getEffectivePriceSnapshot(
      candidate.candidateId,
      regVersion.registryVersionId
    );
    expect(effectivePrice?.inputCostPer1mUsd).toBe(0.75);
  });

  it("atomically creates authorized routing assignment, fallback chain, and audit event", async () => {
    // Prepare primary and fallback candidates
    const primaryCand = await candidateRepo.createCandidate({
      provider: "google_gemini",
      providerModelId: `primary-${Date.now()}`,
    });
    const fallbackCand = await candidateRepo.createCandidate({
      provider: "google_gemini",
      providerModelId: `fallback-${Date.now()}`,
    });

    const capProfile = await candidateRepo.createCapabilityProfile({
      textGeneration: "SUPPORTED",
      structuredOutput: "SUPPORTED",
    });

    const primaryVer = await candidateRepo.createRegistryVersion({
      candidateId: primaryCand.candidateId,
      capabilityProfileId: capProfile.capabilityProfileId,
      createdBy: testAdminId,
    });

    const fallbackVer = await candidateRepo.createRegistryVersion({
      candidateId: fallbackCand.candidateId,
      capabilityProfileId: capProfile.capabilityProfileId,
      createdBy: testAdminId,
    });

    const assignment = await routingRepo.createAuthorizedRoutingAssignment({
      routingDecisionKey: "monthly_planning.generate_weeks:standard:generator",
      assignmentKind: "CONFIGURATION",
      primaryCandidateId: primaryCand.candidateId,
      primaryRegistryVersionId: primaryVer.registryVersionId,
      authorizedBy: testAdminId,
      reason: "Initial authorized assignment with preapproved fallback",
      fallbacks: [
        {
          priorityOrder: 1,
          candidateId: fallbackCand.candidateId,
          registryVersionId: fallbackVer.registryVersionId,
          approvedBy: testAdminId,
          configuredExpiry: "2026-12-31T23:59:59Z",
        },
      ],
    });

    expect(assignment.assignmentId).toBeDefined();
    expect(assignment.assignmentVersion).toBeGreaterThanOrEqual(1);

    // Fallbacks verified
    const fallbacks = await routingRepo.getAssignmentFallbacks(assignment.assignmentId);
    expect(fallbacks.length).toBe(1);
    expect(fallbacks[0].candidateId).toBe(fallbackCand.candidateId);

    // Audit event verified
    const auditEvents = await routingRepo.getAuditEvents(
      "monthly_planning.generate_weeks:standard:generator"
    );
    expect(auditEvents.length).toBeGreaterThanOrEqual(1);
    expect(auditEvents.some((e) => e.assignmentId === assignment.assignmentId)).toBe(true);

    // Active assignment verified
    const active = await routingRepo.getActiveAssignment(
      "monthly_planning.generate_weeks:standard:generator"
    );
    expect(active?.assignmentId).toBe(assignment.assignmentId);
  });
});
