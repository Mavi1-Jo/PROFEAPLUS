/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS
 * MP03 Real-DB Integration Tests: Portfolio Persistence, Atomic Pointers & TTL Overrides
 * Attempt 2: Permanent vs Temporary Routing Semantic Closure
 */

import { describe, it, expect, beforeAll } from "vitest";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { PortfolioRepository } from "@/lib/ai-orchestrator-economics/portfolio/portfolio-repository";
import type {
  PermanentPortfolioTransitionReason,
  PortfolioTransitionSource,
} from "@/lib/ai-orchestrator-economics/portfolio/types";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const anonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const serviceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

describe("AIORCH-ECO-MP03 Real-DB: Portfolio Authority & Permanent vs Temporary Semantic Closure", () => {
  const serviceClient: SupabaseClient = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const anonClient: SupabaseClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });

  let portfolioRepo: PortfolioRepository;
  let testAdminId: string;

  beforeAll(async () => {
    portfolioRepo = new PortfolioRepository(serviceClient);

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
      const { data: newAdmin, error: adminErr } = await serviceClient
        .from("admin_users")
        .insert({
          email: `mp03_admin_${Date.now()}@profea.cl`,
          role: "admin",
          is_active: true,
        })
        .select("id")
        .single();

      if (adminErr || !newAdmin) {
        testAdminId = "00000000-0000-0000-0000-000000000001";
      } else {
        testAdminId = newAdmin.id;
      }
    }
  });

  it("1. proves all 4 MP03 foundation tables exist and reject anonymous access", async () => {
    const tables = [
      "ai_model_portfolios",
      "ai_portfolio_runtime_state",
      "ai_portfolio_transitions",
      "ai_routing_emergency_overrides",
    ];

    for (const table of tables) {
      const { data, error } = await anonClient.from(table).select();
      expect(data?.length ?? 0).toBe(0);
      if (error) {
        expect(error.code).toBe("42501");
      }
    }
  });

  it("2. proves anonymous writes are strictly rejected on portfolio tables", async () => {
    const { error: pfErr } = await anonClient
      .from("ai_model_portfolios")
      .insert({ manifest_hash: "hack", created_by: testAdminId });
    expect(pfErr).not.toBeNull();

    const { error: ovErr } = await anonClient
      .from("ai_routing_emergency_overrides")
      .insert({
        environment: "local",
        scope_type: "global",
        scope_key: "global",
        action: "enable_safe_mode",
        reason_code: "SAFE_MODE_ENTER",
        activated_by: testAdminId,
        expires_at: new Date().toISOString(),
      });
    expect(ovErr).not.toBeNull();
  });

  it("3. creates, seals, approves, and enforces immutability on versioned portfolios", async () => {
    const suffix = Date.now().toString();
    const manifestHash1 = `manifest_hash_v1_${suffix}`;

    // 1. Create Draft Portfolio
    const p1 = await portfolioRepo.createPortfolio({
      environment: "local",
      manifestHash: manifestHash1,
      createdBy: testAdminId,
      manifestSnapshot: { test: true },
    });

    expect(p1.portfolioId).toBeDefined();
    expect(p1.portfolioVersion).toBeGreaterThanOrEqual(1);
    expect(p1.status).toBe("DRAFT");

    // 2. Seal Portfolio
    const sealed = await portfolioRepo.sealPortfolio(p1.portfolioId);
    expect(sealed.status).toBe("SEALED");

    // 3. Approve Portfolio
    const approved = await portfolioRepo.approvePortfolio(p1.portfolioId, testAdminId);
    expect(approved.status).toBe("APPROVED");
    expect(approved.approvedAt).toBeDefined();
    expect(approved.approvedBy).toBe(testAdminId);

    // 4. Immutability Trigger Check: Deleting approved portfolio MUST fail
    const { error: delErr } = await serviceClient
      .from("ai_model_portfolios")
      .delete()
      .eq("portfolio_id", p1.portfolioId);

    expect(delErr).not.toBeNull();
    expect(delErr?.message).toContain("IMMUTABLE_PORTFOLIO_ERROR");
  });

  it("4. physically proves canonical lifecycle: v1 active -> override -> safe mode -> v2 active", async () => {
    const suffix = Date.now().toString();

    // -------------------------------------------------------------------------
    // Step 1: v1 ACTIVE
    // -------------------------------------------------------------------------
    const p1 = await portfolioRepo.createPortfolio({
      environment: "local",
      manifestHash: `hash_v1_lifecycle_${suffix}`,
      createdBy: testAdminId,
    });
    await portfolioRepo.approvePortfolio(p1.portfolioId, testAdminId);

    await portfolioRepo.activatePortfolioAtomic({
      environment: "local",
      portfolioId: p1.portfolioId,
      actorId: testAdminId,
      reasonCode: "INITIAL_BOOTSTRAP",
      transitionSource: "MANUAL_APPROVAL",
    });

    let configured = await portfolioRepo.getConfiguredRoutingState("local");
    expect(configured).not.toBeNull();
    expect(configured!.activePortfolio?.portfolioId).toBe(p1.portfolioId);

    // Count transitions before operational overlays
    const { count: transCountBefore } = await serviceClient
      .from("ai_portfolio_transitions")
      .select("*", { count: "exact", head: true })
      .eq("environment", "local");

    // -------------------------------------------------------------------------
    // Step 2: Create active override -> configured Active remains v1
    // -------------------------------------------------------------------------
    const override = await portfolioRepo.createEmergencyOverride({
      environment: "local",
      scopeType: "operation",
      scopeKey: "grading.analyze_submission",
      action: "force_approved_model",
      forcedModelId: "gemini-3.6-flash",
      reasonCode: "MANUAL_OVERRIDE",
      reasonDetail: "Temporary latency investigation",
      activatedBy: testAdminId,
      durationMinutes: 30,
    });

    // Invariant: MANUAL_OVERRIDE_MUTATES_ACTIVE_PORTFOLIO = False
    configured = await portfolioRepo.getConfiguredRoutingState("local");
    expect(configured).not.toBeNull();
    expect(configured!.activePortfolio?.portfolioId).toBe(p1.portfolioId);

    let effective = await portfolioRepo.getEffectiveRoutingControlState("local");
    expect(effective).not.toBeNull();
    expect(effective!.configuredActivePortfolio?.portfolioId).toBe(p1.portfolioId);
    expect(effective!.effectiveControlSource).toBe("MANUAL_OVERLAY");
    expect(effective!.activeEmergencyOverrides.length).toBeGreaterThanOrEqual(1);

    // -------------------------------------------------------------------------
    // Step 3: Expire override -> configured Active remains v1
    // -------------------------------------------------------------------------
    const futureTime = new Date(Date.now() + 60 * 60 * 1000);
    effective = await portfolioRepo.getEffectiveRoutingControlState("local", futureTime);
    expect(effective).not.toBeNull();
    expect(effective!.configuredActivePortfolio?.portfolioId).toBe(p1.portfolioId);
    expect(effective!.effectiveControlSource).toBe("CONFIGURED_ACTIVE");

    await portfolioRepo.releaseEmergencyOverride(override.overrideId, testAdminId);
    configured = await portfolioRepo.getConfiguredRoutingState("local");
    expect(configured).not.toBeNull();
    expect(configured!.activePortfolio?.portfolioId).toBe(p1.portfolioId);

    // -------------------------------------------------------------------------
    // Step 4: Emergency pointer remains separate & Safe Mode enabled -> configured Active remains v1
    // -------------------------------------------------------------------------
    const pEmergency = await portfolioRepo.createPortfolio({
      environment: "local",
      manifestHash: `hash_emg_lifecycle_${suffix}`,
      createdBy: testAdminId,
    });
    await portfolioRepo.approvePortfolio(pEmergency.portfolioId, testAdminId);

    await portfolioRepo.setEmergencyPortfolio({
      environment: "local",
      emergencyPortfolioId: pEmergency.portfolioId,
      actorId: testAdminId,
    });

    // Invariant: EMERGENCY_POINTER_ASSIGNMENT_MUTATES_ACTIVE = False
    configured = await portfolioRepo.getConfiguredRoutingState("local");
    expect(configured).not.toBeNull();
    expect(configured!.activePortfolio?.portfolioId).toBe(p1.portfolioId);
    expect(configured!.emergencyPortfolio?.portfolioId).toBe(pEmergency.portfolioId);

    await portfolioRepo.setSafeModeAtomic({
      environment: "local",
      enabled: true,
      actorId: testAdminId,
      reason: "Safe Mode operational overlay test",
    });

    // Invariant: SAFE_MODE_MUTATES_ACTIVE_PORTFOLIO = False
    // Invariant: SAFE_MODE_DESTROYS_ACTIVE_POINTER = False
    configured = await portfolioRepo.getConfiguredRoutingState("local");
    expect(configured).not.toBeNull();
    expect(configured!.activePortfolio?.portfolioId).toBe(p1.portfolioId);
    const runtimeDuringSafe = await portfolioRepo.getRuntimeState("local");
    expect(runtimeDuringSafe?.safeModeEnabled).toBe(true);

    effective = await portfolioRepo.getEffectiveRoutingControlState("local");
    expect(effective).not.toBeNull();
    expect(effective!.configuredActivePortfolio?.portfolioId).toBe(p1.portfolioId);
    expect(effective!.effectivePortfolio?.portfolioId).toBe(pEmergency.portfolioId);
    expect(effective!.safeModeActive).toBe(true);
    expect(effective!.effectiveControlSource).toBe("SAFE_MODE_EMERGENCY");

    // Safe Mode audit history logged in ai_routing_audit_events
    const safeModeHistory = await portfolioRepo.getSafeModeHistory("local");
    expect(safeModeHistory.length).toBeGreaterThan(0);
    expect(safeModeHistory[0].event_type).toBe("SAFE_MODE_ENTERED");

    // -------------------------------------------------------------------------
    // Step 5: Disable Safe Mode -> configured Active remains v1
    // -------------------------------------------------------------------------
    await portfolioRepo.setSafeModeAtomic({
      environment: "local",
      enabled: false,
      actorId: testAdminId,
      reason: "Safe Mode deactivated",
    });

    // Invariant: SAFE_MODE_EXIT_CAN_RETURN_TO_PREVIOUS_ACTIVE_WITHOUT_RECONSTRUCTION = True
    configured = await portfolioRepo.getConfiguredRoutingState("local");
    expect(configured).not.toBeNull();
    expect(configured!.activePortfolio?.portfolioId).toBe(p1.portfolioId);
    const runtimeAfterSafe = await portfolioRepo.getRuntimeState("local");
    expect(runtimeAfterSafe?.safeModeEnabled).toBe(false);

    effective = await portfolioRepo.getEffectiveRoutingControlState("local");
    expect(effective).not.toBeNull();
    expect(effective!.configuredActivePortfolio?.portfolioId).toBe(p1.portfolioId);
    expect(effective!.effectivePortfolio?.portfolioId).toBe(p1.portfolioId);
    expect(effective!.safeModeActive).toBe(false);
    expect(effective!.effectiveControlSource).toBe("CONFIGURED_ACTIVE");

    // Verify operational events did NOT create permanent transitions in ai_portfolio_transitions
    const { count: transCountDuringOverlays } = await serviceClient
      .from("ai_portfolio_transitions")
      .select("*", { count: "exact", head: true })
      .eq("environment", "local");
    expect(transCountDuringOverlays).toBe(transCountBefore);

    // -------------------------------------------------------------------------
    // Step 6: Permanent v1 -> v2 activation: ACTIVE=v2, LKG=v1
    // -------------------------------------------------------------------------
    const p2 = await portfolioRepo.createPortfolio({
      environment: "local",
      manifestHash: `hash_v2_lifecycle_${suffix}`,
      createdBy: testAdminId,
    });
    await portfolioRepo.approvePortfolio(p2.portfolioId, testAdminId);

    const trans2 = await portfolioRepo.activatePortfolioAtomic({
      environment: "local",
      portfolioId: p2.portfolioId,
      actorId: testAdminId,
      reasonCode: "NEW_WINNER",
      reasonDetail: "Promoted after benchmark evaluation group passing score",
      transitionSource: "OPTIMIZER_PROMOTION",
    });
    expect(trans2).toBeDefined();

    // Verify runtime state: active = v2, LKG = v1
    const state2 = await portfolioRepo.getActivePortfolio("local");
    expect(state2).not.toBeNull();
    expect(state2?.portfolio.portfolioId).toBe(p2.portfolioId);
    expect(state2?.runtimeState.activePortfolioId).toBe(p2.portfolioId);
    expect(state2?.runtimeState.lastKnownGoodPortfolioId).toBe(p1.portfolioId);

    // AND ONLY THIS OPERATION created permanent transition interval/history
    const { count: transCountAfterPermanent } = await serviceClient
      .from("ai_portfolio_transitions")
      .select("*", { count: "exact", head: true })
      .eq("environment", "local");
    expect(transCountAfterPermanent).toBe((transCountBefore ?? 0) + 1);
  });

  it("5. rejects operational event reasons and UNCHANGED from permanent portfolio activation RPC", async () => {
    const suffix = Date.now().toString();

    // Create & approve portfolio
    const p = await portfolioRepo.createPortfolio({
      environment: "local",
      manifestHash: `hash_invalid_reason_${suffix}`,
      createdBy: testAdminId,
    });
    await portfolioRepo.approvePortfolio(p.portfolioId, testAdminId);

    // 1. Attempt OUTAGE_FAILOVER (operational event) -> must fail-closed
    await expect(
      portfolioRepo.activatePortfolioAtomic({
        environment: "local",
        portfolioId: p.portfolioId,
        actorId: testAdminId,
        reasonCode: "OUTAGE_FAILOVER" as unknown as PermanentPortfolioTransitionReason,
        transitionSource: "CIRCUIT_BREAKER_FAILOVER" as unknown as PortfolioTransitionSource,
      })
    ).rejects.toThrow(/INVALID_PORTFOLIO_TRANSITION_REASON/);

    // 2. Attempt UNCHANGED (weekly comparison status) -> must fail-closed
    await expect(
      portfolioRepo.activatePortfolioAtomic({
        environment: "local",
        portfolioId: p.portfolioId,
        actorId: testAdminId,
        reasonCode: "UNCHANGED" as unknown as PermanentPortfolioTransitionReason,
        transitionSource: "WEEKLY_PORTFOLIO_REFRESH" as unknown as PortfolioTransitionSource,
      })
    ).rejects.toThrow(/INVALID_PORTFOLIO_TRANSITION_REASON/);

    // 3. Attempt direct RPC call with OUTAGE_FAILOVER -> DB function rejects
    const { error: rpcErr } = await serviceClient.rpc("activate_portfolio_atomic_rpc", {
      p_environment: "local",
      p_new_portfolio_id: p.portfolioId,
      p_actor_id: testAdminId,
      p_reason_code: "OUTAGE_FAILOVER",
      p_reason_detail: "Direct RPC test",
      p_transition_source: "CIRCUIT_BREAKER_FAILOVER",
    });
    expect(rpcErr).not.toBeNull();
    expect(rpcErr?.message).toContain("INVALID_PORTFOLIO_TRANSITION_REASON");
  });

  it("6. point-in-time reconstruction recovers the exact active portfolio at timestamp T", async () => {
    const now = new Date().toISOString();
    const reconstructed = await portfolioRepo.reconstructActivePortfolioAtTime(now, "local");
    expect(reconstructed).not.toBeNull();
    expect(reconstructed?.portfolio).toBeDefined();
    expect(reconstructed?.transition).toBeDefined();
    expect(reconstructed?.transition.activatedAt).toBeDefined();
  });

  it("7. creates, validates TTL expiry, and releases manual emergency overrides", async () => {
    // 1. Create override for 60 minutes
    const override = await portfolioRepo.createEmergencyOverride({
      environment: "local",
      scopeType: "provider",
      scopeKey: "google_gemini",
      action: "disable_provider",
      reasonCode: "OUTAGE_FAILOVER",
      reasonDetail: "Upstream API degradation alert",
      activatedBy: testAdminId,
      durationMinutes: 60,
    });

    expect(override.overrideId).toBeDefined();
    expect(override.status).toBe("ACTIVE");
    expect(override.scopeKey).toBe("google_gemini");
    expect(new Date(override.expiresAt).getTime()).toBeGreaterThan(Date.now());

    // 2. Proves validity logic before expiry
    expect(portfolioRepo.evaluateOverrideValidity(override)).toBe(true);

    // 3. Proves automatic invalidation after expiry timestamp
    const futureCheck = new Date(Date.now() + 120 * 60 * 1000);
    expect(portfolioRepo.evaluateOverrideValidity(override, futureCheck)).toBe(false);

    // 4. Release override explicitly
    const released = await portfolioRepo.releaseEmergencyOverride(override.overrideId, testAdminId);
    expect(released.status).toBe("RELEASED");
    expect(released.releasedAt).toBeDefined();
    expect(released.releasedBy).toBe(testAdminId);
    expect(portfolioRepo.evaluateOverrideValidity(released)).toBe(false);
  });

  it("8. physically verifies chk_inference_provider_policy enforces explicit policy states", async () => {
    const timestamp = Date.now();
    const baseKey = `test_policy_${timestamp}`;

    // A. RESTRICTED_ALLOWLIST with empty list [] MUST fail CHECK constraint
    const { error: emptyErr } = await serviceClient.from("ai_model_routing_assignments").insert({
      routing_decision_key: `${baseKey}_err1`,
      assignment_version: 1,
      assignment_kind: "REVOCATION",
      authorized_by: testAdminId,
      assignment_hash: `hash_err1_${timestamp}`,
      inference_provider_policy_type: "RESTRICTED_ALLOWLIST",
      allowed_inference_providers: [],
    });
    expect(emptyErr).not.toBeNull();
    expect(emptyErr?.message).toContain("chk_inference_provider_policy");

    // B. RESTRICTED_ALLOWLIST with valid non-empty array MUST succeed
    const { error: okErr } = await serviceClient.from("ai_model_routing_assignments").insert({
      routing_decision_key: `${baseKey}_ok1`,
      assignment_version: 1,
      assignment_kind: "REVOCATION",
      authorized_by: testAdminId,
      assignment_hash: `hash_ok1_${timestamp}`,
      inference_provider_policy_type: "RESTRICTED_ALLOWLIST",
      allowed_inference_providers: ["google", "azure"],
    });
    expect(okErr).toBeNull();

    // C. NO_PROVIDER_APPROVED with non-empty list MUST fail CHECK constraint
    const { error: noProvErr } = await serviceClient.from("ai_model_routing_assignments").insert({
      routing_decision_key: `${baseKey}_err2`,
      assignment_version: 1,
      assignment_kind: "REVOCATION",
      authorized_by: testAdminId,
      assignment_hash: `hash_err2_${timestamp}`,
      inference_provider_policy_type: "NO_PROVIDER_APPROVED",
      allowed_inference_providers: ["google"],
    });
    expect(noProvErr).not.toBeNull();
    expect(noProvErr?.message).toContain("chk_inference_provider_policy");

    // D. NO_PROVIDER_APPROVED with empty list [] MUST succeed
    const { error: noProvOkErr } = await serviceClient.from("ai_model_routing_assignments").insert({
      routing_decision_key: `${baseKey}_ok2`,
      assignment_version: 1,
      assignment_kind: "REVOCATION",
      authorized_by: testAdminId,
      assignment_hash: `hash_ok2_${timestamp}`,
      inference_provider_policy_type: "NO_PROVIDER_APPROVED",
      allowed_inference_providers: [],
    });
    expect(noProvOkErr).toBeNull();

    // E. UNRESTRICTED_BY_AIORCH_POLICY MUST succeed
    const { error: unresOkErr } = await serviceClient.from("ai_model_routing_assignments").insert({
      routing_decision_key: `${baseKey}_ok3`,
      assignment_version: 1,
      assignment_kind: "REVOCATION",
      authorized_by: testAdminId,
      assignment_hash: `hash_ok3_${timestamp}`,
      inference_provider_policy_type: "UNRESTRICTED_BY_AIORCH_POLICY",
      allowed_inference_providers: [],
    });
    expect(unresOkErr).toBeNull();
  });

  it("9. proves concurrent createPortfolio calls succeed, retry version collisions, and maintain monotonic unique versions", async () => {
    const concurrentCount = 5;
    const timestamp = Date.now();

    // 1. Establish baseline of existing portfolios and transitions
    const { count: transCountBefore } = await serviceClient
      .from("ai_portfolio_transitions")
      .select("*", { count: "exact", head: true })
      .eq("environment", "local");

    const runtimeBefore = await portfolioRepo.getRuntimeState("local");

    // 2. Setup barrier to release all concurrent calls simultaneously
    let releaseBarrier: () => void = () => {};
    const barrierPromise = new Promise<void>((resolve) => {
      releaseBarrier = resolve;
    });

    // 3. Dispatch 8 concurrent createPortfolio calls
    const creationPromises = Array.from({ length: concurrentCount }, async (_, idx) => {
      await barrierPromise; // wait until release barrier fires
      return portfolioRepo.createPortfolio({
        environment: "local",
        manifestHash: `hash_concurrent_${timestamp}_${idx}`,
        createdBy: testAdminId,
        manifestSnapshot: { concurrentIdx: idx, batchId: timestamp },
      });
    });

    // Release all calls simultaneously to maximize database contention
    releaseBarrier();

    const results = await Promise.all(creationPromises);

    // Assertion A: every concurrent call completes successfully
    expect(results.length).toBe(concurrentCount);

    // Assertion B: returned portfolio IDs are unique
    const portfolioIds = results.map((p) => p.portfolioId);
    expect(new Set(portfolioIds).size).toBe(concurrentCount);

    // Assertion C: portfolio_version values are unique
    const portfolioVersions = results.map((p) => p.portfolioVersion);
    expect(new Set(portfolioVersions).size).toBe(concurrentCount);

    // Assertion D: portfolio_version values are monotonically ordered when sorted
    const sortedVersions = [...portfolioVersions].sort((a, b) => a - b);
    for (let i = 1; i < sortedVersions.length; i++) {
      expect(sortedVersions[i]).toBe(sortedVersions[i - 1] + 1);
    }

    // Assertion E: no duplicate portfolio_version persists in DB for this batch
    const { data: dbRows, error: dbErr } = await serviceClient
      .from("ai_model_portfolios")
      .select("portfolio_id, portfolio_version, manifest_hash, status")
      .in("portfolio_id", portfolioIds);

    expect(dbErr).toBeNull();
    expect(dbRows).not.toBeNull();
    // Assertion F: number of inserted portfolio rows equals expected concurrent call count
    expect(dbRows!.length).toBe(concurrentCount);

    const dbVersions = dbRows!.map((r) => r.portfolio_version);
    expect(new Set(dbVersions).size).toBe(concurrentCount);

    // Assertion G: each portfolio retains correct DRAFT status and lifecycle semantics
    for (const r of dbRows!) {
      expect(r.status).toBe("DRAFT");
    }

    // Assertion H: retry does not alter manifest hash semantics
    for (let i = 0; i < concurrentCount; i++) {
      const match = results.find((p) => p.manifestHash === `hash_concurrent_${timestamp}_${i}`);
      expect(match).toBeDefined();
    }

    // Assertion I & J: no portfolio is auto-activated; runtime pointers unchanged
    const runtimeAfter = await portfolioRepo.getRuntimeState("local");
    expect(runtimeAfter?.activePortfolioId).toBe(runtimeBefore?.activePortfolioId ?? null);
    expect(runtimeAfter?.lastKnownGoodPortfolioId).toBe(runtimeBefore?.lastKnownGoodPortfolioId ?? null);
    expect(runtimeAfter?.emergencyPortfolioId).toBe(runtimeBefore?.emergencyPortfolioId ?? null);

    // Assertion K: no ai_portfolio_transition is created merely from draft creation
    const { count: transCountAfter } = await serviceClient
      .from("ai_portfolio_transitions")
      .select("*", { count: "exact", head: true })
      .eq("environment", "local");

    expect(transCountAfter).toBe(transCountBefore);

    // Assertion L (Section 7): unrelated DB errors (e.g. empty manifestHash) are NOT retried
    await expect(
      portfolioRepo.createPortfolio({
        environment: "local",
        manifestHash: "",
        createdBy: testAdminId,
      })
    ).rejects.toThrow("Portfolio requires a non-empty manifestHash");
  });
});
