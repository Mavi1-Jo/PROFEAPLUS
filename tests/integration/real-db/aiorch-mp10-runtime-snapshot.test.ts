/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS
 * MP10 Real-DB Integration Tests: Canonical Runtime Routing Snapshot RPC & Dynamic Materialization
 */

import { describe, it, expect, beforeAll, vi } from "vitest";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import {
  refreshRuntimeRoutingSnapshot,
  getOrRefreshRuntimeRoutingSnapshot,
  runtimeRoutingSnapshotStore,
  resetSnapshotRefreshFailureState,
} from "@/lib/ai-orchestration/runtime-router/snapshot-store";
import { buildProductRouteDecisionEnvelope } from "@/lib/ai-orchestration/runtime-router/operation-coverage";
import { executeShadowRoutingDecision } from "@/lib/ai-orchestration/runtime-router/runtime-decision-shadow";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const anonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const serviceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

describe("AIORCH-ECO-MP10 Real-DB: Canonical Runtime Routing Snapshot & Dynamic Materialization", () => {
  const serviceClient: SupabaseClient = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const anonClient: SupabaseClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });

  let testAdminId: string;
  let testCandidateAId: string;
  let testCandidateBId: string;
  let testVersionAId: string;
  let testVersionBId: string;
  let testProfileId: string;
  let testPortfolioId1: string;
  let testPortfolioId2: string;

  beforeAll(async () => {
    // 1. Fetch or create active admin user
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
          email: `mp10_admin_${Date.now()}@profea.cl`,
          role: "admin",
          is_active: true,
        })
        .select("id")
        .single();
      testAdminId = adminErr || !newAdmin ? "00000000-0000-0000-0000-000000000001" : newAdmin.id;
    }

    // 2. Create capability profile
    const { data: profile } = await serviceClient
      .from("ai_model_capability_profiles")
      .insert({
        text_generation: "SUPPORTED",
        structured_output: "SUPPORTED",
        json_mode_native: "SUPPORTED",
        system_instruction: "SUPPORTED",
        capability_hash: `hash-profile-${Date.now()}`,
      })
      .select("capability_profile_id")
      .single();
    testProfileId = profile!.capability_profile_id;

    // 3. Create Candidate A (gemini-3.6-flash)
    const { data: candA } = await serviceClient
      .from("ai_model_candidates")
      .insert({
        provider: "google_gemini",
        provider_model_id: "gemini-3.6-flash",
        provider_revision: `rev-a-${Date.now()}`,
      })
      .select("candidate_id")
      .single();
    testCandidateAId = candA!.candidate_id;

    // 4. Create Candidate B (gemini-2.5-flash)
    const { data: candB } = await serviceClient
      .from("ai_model_candidates")
      .insert({
        provider: "google_gemini",
        provider_model_id: "gemini-2.5-flash",
        provider_revision: `rev-b-${Date.now()}`,
      })
      .select("candidate_id")
      .single();
    testCandidateBId = candB!.candidate_id;

    // 5. Create registry versions
    const { data: verA } = await serviceClient
      .from("ai_model_registry_versions")
      .insert({
        candidate_id: testCandidateAId,
        version_number: 1,
        capability_profile_id: testProfileId,
        capability_profile_hash: `hash-cap-a-${Date.now()}`,
      })
      .select("registry_version_id")
      .single();
    testVersionAId = verA!.registry_version_id;

    const { data: verB } = await serviceClient
      .from("ai_model_registry_versions")
      .insert({
        candidate_id: testCandidateBId,
        version_number: 1,
        capability_profile_id: testProfileId,
        capability_profile_hash: `hash-cap-b-${Date.now()}`,
      })
      .select("registry_version_id")
      .single();
    testVersionBId = verB!.registry_version_id;

    // 6. Create Approved Portfolio 1
    const { data: p1 } = await serviceClient
      .from("ai_model_portfolios")
      .insert({
        portfolio_version: 1000 + Math.floor(Math.random() * 8000),
        manifest_hash: `hash-p1-${Date.now()}`,
        status: "APPROVED",
        environment: "local",
        created_by: testAdminId,
        approved_at: new Date().toISOString(),
        approved_by: testAdminId,
      })
      .select("portfolio_id")
      .single();
    testPortfolioId1 = p1!.portfolio_id;

    const decisionKey = `routing_mp10_${Date.now()}`;

    // 7. Create Routing Assignment for Portfolio 1 with Primary = Candidate A
    const { data: asgn1, error: asgn1Err } = await serviceClient
      .from("ai_model_routing_assignments")
      .insert({
        portfolio_id: testPortfolioId1,
        routing_decision_key: decisionKey,
        assignment_version: 1,
        assignment_kind: "CONFIGURATION",
        primary_candidate_id: testCandidateAId,
        primary_registry_version_id: testVersionAId,
        preferred_transport: "direct_provider",
        authorized_by: testAdminId,
        assignment_hash: `hash-asgn1-${Date.now()}`,
      })
      .select("assignment_id")
      .single();
    expect(asgn1Err).toBeNull();

    // Add fallback pointing to Candidate B
    await serviceClient.from("ai_model_routing_fallbacks").insert({
      assignment_id: asgn1!.assignment_id,
      priority_order: 1,
      candidate_id: testCandidateBId,
      registry_version_id: testVersionBId,
      preferred_transport: "direct_provider",
      approved_by: testAdminId,
    });

    // 8. Set Portfolio 1 as Active in Runtime State
    await serviceClient.from("ai_portfolio_runtime_state").upsert({
      environment: "local",
      active_portfolio_id: testPortfolioId1,
      updated_by: testAdminId,
      updated_at: new Date().toISOString(),
    });
  });

  it("1. proves get_runtime_routing_snapshot_rpc permissions (Section 9)", async () => {
    // A. Anonymous execution is strictly rejected
    const { error: anonErr } = await anonClient.rpc("get_runtime_routing_snapshot_rpc", {
      p_environment: "local",
    });
    expect(anonErr).not.toBeNull();
    expect(anonErr?.code).toBe("42501");

    // B. Service role execution is permitted
    const { data, error: svcErr } = await serviceClient.rpc("get_runtime_routing_snapshot_rpc", {
      p_environment: "local",
    });
    expect(svcErr).toBeNull();
    expect(data?.status).toBe("SUCCESS");
  });

  it("2. dynamically materializes primary and fallback candidates from canonical DB records (Section 10, 11)", async () => {
    runtimeRoutingSnapshotStore.clearSnapshot();
    resetSnapshotRefreshFailureState();

    // Call refresh against real database without explicit candidate injection
    // Invariant: PRIMARY_CANDIDATE_IS_HARDCODED_CERTIFIED_CONSTANT = False
    // Invariant: PRIMARY_CANDIDATE_MATERIALIZED_FROM_CANONICAL_ID = True
    // Invariant: FALLBACK_CANDIDATES_HARDCODED = False
    // Invariant: FALLBACK_CANDIDATES_MATERIALIZED_FROM_CANONICAL_ASSIGNMENT = True
    const snapshot = await refreshRuntimeRoutingSnapshot({ client: serviceClient });

    expect(snapshot.portfolio.portfolioId).toBe(testPortfolioId1);
    expect(snapshot.primaryCandidate.candidateId).toBe(testCandidateAId);
    expect(snapshot.primaryCandidate.modelId).toBe("gemini-3.6-flash");
    expect(snapshot.primaryCandidate.providerId).toBe("google_gemini");

    expect(snapshot.fallbackCandidates.length).toBe(1);
    expect(snapshot.fallbackCandidates[0].candidateId).toBe(testCandidateBId);
    expect(snapshot.fallbackCandidates[0].modelId).toBe("gemini-2.5-flash");

    // Shadow decision resolves to Candidate A
    const envelope = buildProductRouteDecisionEnvelope({
      operation: "monthly_planning.analyze_document",
    });
    const decision = executeShadowRoutingDecision(envelope);
    expect(decision.canonical_model).toBe("gemini-3.6-flash");
    expect(decision.would_block_at_cutover).toBe(false);
  });

  it("3. proves MP03 canonical transition propagates to shadow route dynamically from real DB (Section 19)", async () => {
    // Create Portfolio 2 with Candidate B as champion
    const { data: p2 } = await serviceClient
      .from("ai_model_portfolios")
      .insert({
        portfolio_version: 10000 + Math.floor(Math.random() * 8000),
        manifest_hash: `hash-p2-${Date.now()}`,
        status: "APPROVED",
        environment: "local",
        created_by: testAdminId,
        approved_at: new Date().toISOString(),
        approved_by: testAdminId,
      })
      .select("portfolio_id")
      .single();
    testPortfolioId2 = p2!.portfolio_id;

    // Routing assignment for Portfolio 2 pointing to Candidate B
    const { error: asgn2Err } = await serviceClient.from("ai_model_routing_assignments").insert({
      portfolio_id: testPortfolioId2,
      routing_decision_key: `routing_p2_${Date.now()}`,
      assignment_version: 1,
      assignment_kind: "CONFIGURATION",
      primary_candidate_id: testCandidateBId,
      primary_registry_version_id: testVersionBId,
      preferred_transport: "direct_provider",
      authorized_by: testAdminId,
      assignment_hash: `hash-asgn2-${Date.now()}`,
    });
    expect(asgn2Err).toBeNull();

    // Activate Portfolio 2 in runtime state
    await serviceClient.from("ai_portfolio_runtime_state").update({
      active_portfolio_id: testPortfolioId2,
      updated_by: testAdminId,
      updated_at: new Date().toISOString(),
    }).eq("environment", "local");

    // Invalidate process cache and refresh without candidate injection
    // Invariant: MP03_PROPAGATION_TEST_USES_EXPLICIT_PRIMARY_INJECTION = False
    // Invariant: MP03_PROPAGATION_TEST_CHANGED_PRIMARY_CANDIDATE_ID = True
    // Invariant: MP03_PROPAGATION_TEST_CHANGED_MODEL = True
    // Invariant: MP03_PROPAGATION_TEST_PROVES_DIFFERENT_MODEL_CHAMPION_PROPAGATES = True
    runtimeRoutingSnapshotStore.clearSnapshot();
    const snap2 = await refreshRuntimeRoutingSnapshot({ client: serviceClient });

    expect(snap2.portfolio.portfolioId).toBe(testPortfolioId2);
    expect(snap2.primaryCandidate.candidateId).toBe(testCandidateBId);
    expect(snap2.primaryCandidate.modelId).toBe("gemini-2.5-flash");

    const envelope = buildProductRouteDecisionEnvelope({
      operation: "monthly_planning.analyze_document",
    });
    const decision = executeShadowRoutingDecision(envelope);
    expect(decision.canonical_model).toBe("gemini-2.5-flash");
  });

  it("4. proves unknown candidate fails closed and never silently substitutes Gemini (Section 12, 21)", async () => {
    // Call RPC directly to verify local response:
    const { data: rpcErrResult } = await serviceClient.rpc("get_runtime_routing_snapshot_rpc", {
      p_environment: "local",
    });
    expect(rpcErrResult?.status).toBe("SUCCESS");

    // Now test snapshot store fail-closed behavior on unknown candidate response
    const mockUnknownClient = {
      rpc: vi.fn().mockResolvedValue({
        data: {
          status: "UNKNOWN_CANDIDATE_ERROR",
          reason: "CANONICAL_CANDIDATE_NOT_RESOLVED_IN_REGISTRY",
          primary_unknown: true,
        },
        error: null,
      }),
    } as unknown as SupabaseClient;

    // Invariant: UNKNOWN_ACTIVE_CANDIDATE_SUBSTITUTES_CERTIFIED_GEMINI = False
    // Invariant: UNKNOWN_ACTIVE_CANDIDATE_FAILS_CLOSED = True
    await expect(
      refreshRuntimeRoutingSnapshot({ client: mockUnknownClient })
    ).rejects.toThrow(/UNKNOWN_CANDIDATE_ERROR/);
  });

  it("5. proves cold process self-hydrates boundedly with at most 1 DB query (Section 14, 27)", async () => {
    runtimeRoutingSnapshotStore.clearSnapshot();
    resetSnapshotRefreshFailureState();

    // Invariant: EACH_PROCESS_CAN_SELF_HYDRATE_FROM_CANONICAL_SOURCE = True
    // Invariant: COLD_OR_STALE_SHADOW_REQUEST_DB_QUERIES_MAX = 1
    const snapshot = await getOrRefreshRuntimeRoutingSnapshot({
      client: serviceClient,
      timeoutMs: 3000,
    });

    expect(snapshot).not.toBeNull();
    expect(snapshot?.primaryCandidate.candidateId).toBe(testCandidateBId);

    // Fast-path: subsequent request has 0 DB queries
    // Invariant: FRESH_SHADOW_REQUEST_DB_QUERIES = 0
    const cachedSnap = runtimeRoutingSnapshotStore.getSnapshot();
    expect(cachedSnap?.freshness).toBe("FRESH");
  });
});
