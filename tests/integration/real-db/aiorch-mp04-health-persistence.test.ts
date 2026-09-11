/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS
 * MP04 Real-DB Integration Tests: Health State Persistence, Probe Retention & Incident Deduplication
 */

import { describe, it, expect, beforeAll } from "vitest";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { HealthRepository } from "@/lib/ai-orchestration/health/health-repository";
import { PortfolioRepository } from "@/lib/ai-orchestrator-economics/portfolio/portfolio-repository";
import type {
  AiModelHealthStateRecord,
  IncidentFingerprintInput,
} from "@/lib/ai-orchestration/health/types";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const anonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const serviceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

describe("AIORCH-ECO-MP04 Real-DB: Health Persistence, Incidents & Failover Events", () => {
  const serviceClient: SupabaseClient = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const anonClient: SupabaseClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });

  let healthRepo: HealthRepository;
  let portfolioRepo: PortfolioRepository;
  let testAdminId: string;

  beforeAll(async () => {
    healthRepo = new HealthRepository(serviceClient);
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
          email: `mp04_admin_${Date.now()}@profea.cl`,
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

  it("1. proves all 3 MP04 tables exist and reject anonymous access", async () => {
    const tables = [
      "ai_model_health_state",
      "ai_model_health_probes",
      "ai_model_incidents",
    ];

    for (const table of tables) {
      const { data, error } = await anonClient.from(table).select();
      expect(data?.length ?? 0).toBe(0);
      if (error) {
        expect(error.code).toBe("42501");
      }
    }
  });

  it("2. proves anonymous writes are strictly rejected on MP04 health tables", async () => {
    const { error: stateErr } = await anonClient
      .from("ai_model_health_state")
      .insert({ target_key: "hack", environment: "local", scope_type: "MODEL", scope_key: "test" });
    expect(stateErr).not.toBeNull();

    const { error: incErr } = await anonClient
      .from("ai_model_incidents")
      .insert({
        fingerprint: "hack",
        status: "OPEN",
        severity: "INFO",
        environment: "local",
        primary_scope_type: "MODEL",
        primary_scope_key: "test",
        failure_category: "PROVIDER_5XX",
        summary_code: "TEST",
      });
    expect(incErr).not.toBeNull();
  });

  it("3. persists, updates, and retrieves current health state deterministically", async () => {
    const timestamp = Date.now();
    const targetKey = `local:MODEL:test-model-${timestamp}:google:us-central1:direct_provider`;

    const record1: AiModelHealthStateRecord = {
      targetKey,
      environment: "local",
      scopeType: "MODEL",
      scopeKey: `test-model-${timestamp}`,
      modelOwner: "google_gemini",
      canonicalModel: `test-model-${timestamp}`,
      exactModelVersion: "v1.0",
      inferenceProvider: "google",
      providerRegion: "us-central1",
      transport: "direct_provider",
      endpointScope: "regional",
      healthState: "SUSPECT",
      consecutiveFailures: 2,
      consecutiveSuccesses: 0,
      failureCountWindow: 2,
      totalRequestsWindow: 10,
      lastFailureCategory: "PROVIDER_5XX",
      lastFailureAt: new Date().toISOString(),
      lastSuccessAt: null,
      circuitOpenedAt: null,
      cooldownUntil: null,
      recoveryConfirmations: 0,
      metadata: { test: true },
      updatedAt: new Date().toISOString(),
    };

    // 1. Upsert initial state
    await healthRepo.upsertHealthState(record1);

    const fetched1 = await healthRepo.getHealthState(targetKey);
    expect(fetched1).not.toBeNull();
    expect(fetched1?.healthState).toBe("SUSPECT");
    expect(fetched1?.consecutiveFailures).toBe(2);
    expect(fetched1?.modelOwner).toBe("google_gemini");

    // 2. Update to CIRCUIT_OPEN
    const record2: AiModelHealthStateRecord = {
      ...record1,
      healthState: "CIRCUIT_OPEN",
      consecutiveFailures: 5,
      circuitOpenedAt: new Date().toISOString(),
      cooldownUntil: new Date(Date.now() + 60000).toISOString(),
    };

    await healthRepo.upsertHealthState(record2);

    const fetched2 = await healthRepo.getHealthState(targetKey);
    expect(fetched2).not.toBeNull();
    expect(fetched2?.healthState).toBe("CIRCUIT_OPEN");
    expect(fetched2?.consecutiveFailures).toBe(5);
    expect(fetched2?.circuitOpenedAt).toBeDefined();
  });

  it("4. records probe sample and proves retention_expires_at exists and defaults to ~14 days", async () => {
    const targetKey = `local:MODEL:probe-test-${Date.now()}`;

    const probeId = await healthRepo.recordProbeSample({
      environment: "local",
      targetKey,
      probeType: "SYNTHETIC_INFERENCE",
      success: true,
      durationMs: 42,
    });

    expect(probeId).toBeDefined();

    const { data: probeRow, error } = await serviceClient
      .from("ai_model_health_probes")
      .select()
      .eq("probe_id", probeId)
      .single();

    expect(error).toBeNull();
    expect(probeRow).not.toBeNull();
    expect(probeRow.retention_expires_at).toBeDefined();

    const expiresAt = new Date(probeRow.retention_expires_at).getTime();
    const createdAt = new Date(probeRow.created_at).getTime();
    const daysDiff = (expiresAt - createdAt) / (1000 * 60 * 60 * 24);

    // Retention duration is approximately 14 days
    expect(Math.round(daysDiff)).toBe(14);
  });

  it("5. deduplicates active incidents and preserves resolved incident history", async () => {
    const timestamp = Date.now();

    // 1. Create approved portfolio for incident foreign key
    const portfolio = await portfolioRepo.createPortfolio({
      environment: "local",
      manifestHash: `hash_inc_${timestamp}`,
      createdBy: testAdminId,
    });
    await portfolioRepo.approvePortfolio(portfolio.portfolioId, testAdminId);

    const incidentInput: IncidentFingerprintInput & {
      readonly configuredPortfolioId?: string | null;
      readonly routingDecisionKey?: string | null;
    } = {
      environment: "local",
      failureCategory: "PROVIDER_5XX",
      primaryScopeType: "MODEL",
      primaryScopeKey: `inc-model-${timestamp}`,
      provider: "google_gemini",
      model: `inc-model-${timestamp}`,
      configuredPortfolioId: portfolio.portfolioId,
      routingDecisionKey: "grading.analyze_submission",
    };

    // 2. First observation -> creates new OPEN incident
    const res1 = await healthRepo.recordIncidentObservation(incidentInput);
    expect(res1.isNew).toBe(true);
    expect(res1.incident.occurrenceCount).toBe(1);
    expect(res1.incident.status).toBe("OPEN");
    expect(res1.incident.configuredPortfolioId).toBe(portfolio.portfolioId);

    // Invariant: Portfolio is NOT mutated by incident creation
    const pfCheck = await portfolioRepo.getPortfolioById(portfolio.portfolioId);
    expect(pfCheck?.status).toBe("APPROVED");

    // 3. Second observation with same fingerprint -> updates existing incident
    const res2 = await healthRepo.recordIncidentObservation(incidentInput);
    expect(res2.isNew).toBe(false);
    expect(res2.incident.incidentId).toBe(res1.incident.incidentId);
    expect(res2.incident.occurrenceCount).toBe(2);

    // 4. Resolve incident
    const resolved = await healthRepo.resolveIncident(
      res1.incident.incidentId,
      testAdminId,
      "Upstream provider resolved 500 error"
    );
    expect(resolved.status).toBe("RESOLVED");
    expect(resolved.resolvedAt).toBeDefined();

    // 5. Invariant: Incident remains permanently in DB after resolution
    const { data: fetchedResolved } = await serviceClient
      .from("ai_model_incidents")
      .select()
      .eq("incident_id", res1.incident.incidentId)
      .single();
    expect(fetchedResolved?.status).toBe("RESOLVED");

    // 6. Subsequent observation with same fingerprint creates a NEW incident
    // Invariant: RESOLVED_INCIDENT_REOPENED_AS_SAME_HISTORICAL_ROW = False
    const res3 = await healthRepo.recordIncidentObservation(incidentInput);
    expect(res3.isNew).toBe(true);
    expect(res3.incident.incidentId).not.toBe(res1.incident.incidentId);
    expect(res3.incident.occurrenceCount).toBe(1);
    expect(res3.incident.status).toBe("OPEN");
  });

  it("6. logs operational failover event linked to incident without creating portfolio transition", async () => {
    // Count transitions before operational failover event
    const { count: transCountBefore } = await serviceClient
      .from("ai_portfolio_transitions")
      .select("*", { count: "exact", head: true })
      .eq("environment", "local");

    // 1. Log operational OUTAGE_FAILOVER event
    const eventId = await healthRepo.logOperationalRoutingEvent({
      environment: "local",
      eventType: "OUTAGE_FAILOVER",
      actorId: testAdminId,
      routingDecisionKey: "messages.generate",
      reason: "Model A provider 5xx threshold tripped; hot failover to Model B",
      metadata: {
        configuredModel: "model-a",
        effectiveModel: "model-b",
        configuredTransport: "direct_provider",
        effectiveTransport: "direct_provider",
      },
    });

    expect(eventId).toBeDefined();

    // 2. Verify row exists in ai_routing_audit_events
    const { data: auditRow, error } = await serviceClient
      .from("ai_routing_audit_events")
      .select()
      .eq("event_id", eventId)
      .single();

    expect(error).toBeNull();
    expect(auditRow).not.toBeNull();
    expect(auditRow.event_type).toBe("OUTAGE_FAILOVER");

    // 3. INVARIANT: Operational failover MUST NOT create an ai_portfolio_transitions entry!
    const { count: transCountAfter } = await serviceClient
      .from("ai_portfolio_transitions")
      .select("*", { count: "exact", head: true })
      .eq("environment", "local");

    expect(transCountAfter).toBe(transCountBefore);
  });

  it("7. Section 30: physically proves root incident dedup across child models under one provider", async () => {
    const ts = Date.now();
    const providerKey = `google_gemini_${ts}`;

    // Child model 1 fails 5xx under provider root scope
    const res1 = await healthRepo.recordIncidentObservation({
      environment: "local",
      failureCategory: "PROVIDER_5XX",
      primaryScopeType: "MODEL_OWNER",
      primaryScopeKey: providerKey,
      provider: providerKey,
      model: `model-a-${ts}`,
      routingDecisionKey: "key-a",
    });
    expect(res1.isNew).toBe(true);
    expect(res1.incident.occurrenceCount).toBe(1);

    // Child model 2 fails 5xx under SAME provider root scope
    const res2 = await healthRepo.recordIncidentObservation({
      environment: "local",
      failureCategory: "PROVIDER_5XX",
      primaryScopeType: "MODEL_OWNER",
      primaryScopeKey: providerKey,
      provider: providerKey,
      model: `model-b-${ts}`,
      routingDecisionKey: "key-b",
    });
    // Invariant: ROOT_INCIDENT_NOT_SPLIT_BY_IRRELEVANT_CHILD_DIMENSIONS = True
    expect(res2.isNew).toBe(false);
    expect(res2.incident.incidentId).toBe(res1.incident.incidentId);
    expect(res2.incident.occurrenceCount).toBe(2);

    // Child model 3 fails 5xx under SAME provider root scope
    const res3 = await healthRepo.recordIncidentObservation({
      environment: "local",
      failureCategory: "PROVIDER_5XX",
      primaryScopeType: "MODEL_OWNER",
      primaryScopeKey: providerKey,
      provider: providerKey,
      model: `model-c-${ts}`,
      routingDecisionKey: "key-c",
    });
    expect(res3.isNew).toBe(false);
    expect(res3.incident.incidentId).toBe(res1.incident.incidentId);
    expect(res3.incident.occurrenceCount).toBe(3);

    // Verify metadata persistence in real Supabase DB
    const { data: rootRow, error: fetchErr } = await serviceClient
      .from("ai_model_incidents")
      .select()
      .eq("incident_id", res1.incident.incidentId)
      .single();

    expect(fetchErr).toBeNull();
    expect(rootRow).not.toBeNull();
    expect(rootRow.occurrence_count).toBe(3);
    const meta = rootRow.metadata as Record<string, unknown>;
    expect(meta.affectedModelCount).toBe(3);
    expect(meta.affectedModels).toContain(`model-a-${ts}`);
    expect(meta.affectedModels).toContain(`model-b-${ts}`);
    expect(meta.affectedModels).toContain(`model-c-${ts}`);

    // Resolve the root incident
    await healthRepo.resolveIncident(res1.incident.incidentId, testAdminId, "Provider outage recovered");

    // Later distinct outage creates new root row
    const resNewOutage = await healthRepo.recordIncidentObservation({
      environment: "local",
      failureCategory: "PROVIDER_5XX",
      primaryScopeType: "MODEL_OWNER",
      primaryScopeKey: providerKey,
      provider: providerKey,
      model: `model-a-${ts}`,
    });
    expect(resNewOutage.isNew).toBe(true);
    expect(resNewOutage.incident.incidentId).not.toBe(res1.incident.incidentId);
  });

  it("8. Section 31: physically proves portfolio non-mutation during child & root outages", async () => {
    const ts = Date.now();

    // 1. Create and approve portfolio
    const pf = await portfolioRepo.createPortfolio({
      environment: "local",
      manifestHash: `hash_non_mutation_${ts}`,
      createdBy: testAdminId,
    });
    await portfolioRepo.approvePortfolio(pf.portfolioId, testAdminId);

    // 2. Count transitions before outage simulation
    const { count: transCountBefore } = await serviceClient
      .from("ai_portfolio_transitions")
      .select("*", { count: "exact", head: true })
      .eq("environment", "local");

    // 3. Simulate child outage, root provider incident, transport incident
    await healthRepo.recordIncidentObservation({
      environment: "local",
      failureCategory: "PROVIDER_5XX",
      primaryScopeType: "MODEL",
      primaryScopeKey: `model-outage-${ts}`,
      configuredPortfolioId: pf.portfolioId,
    });

    await healthRepo.recordIncidentObservation({
      environment: "local",
      failureCategory: "PROVIDER_5XX",
      primaryScopeType: "MODEL_OWNER",
      primaryScopeKey: `provider-outage-${ts}`,
      configuredPortfolioId: pf.portfolioId,
    });

    await healthRepo.recordIncidentObservation({
      environment: "local",
      failureCategory: "TRANSPORT_NETWORK",
      primaryScopeType: "TRANSPORT",
      primaryScopeKey: "vercel_ai_gateway",
      configuredPortfolioId: pf.portfolioId,
    });

    // 4. Log operational failovers
    await healthRepo.logOperationalRoutingEvent({
      environment: "local",
      eventType: "OUTAGE_FAILOVER",
      actorId: testAdminId,
      routingDecisionKey: "grading.analyze",
      reason: "Simulated outage failover",
    });

    // 5. Invariant: Active portfolio status and version remain unchanged
    const pfAfter = await portfolioRepo.getPortfolioById(pf.portfolioId);
    expect(pfAfter?.status).toBe("APPROVED");
    expect(pfAfter?.portfolioVersion).toBe(pf.portfolioVersion);

    // 6. Invariant: ai_portfolio_transitions receives ZERO entries from temporary outages
    const { count: transCountAfter } = await serviceClient
      .from("ai_portfolio_transitions")
      .select("*", { count: "exact", head: true })
      .eq("environment", "local");

    expect(transCountAfter).toBe(transCountBefore);
  });
});
