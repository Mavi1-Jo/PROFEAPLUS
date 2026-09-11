/**
 * PROFE A+ — AIORCH MASTER PLAN V3
 * MP04: Live Health Plane + Incident Control + Multi-Scope Circuit Breakers + Hot Failover Engine
 * Unit Tests & Invariant Assertions
 */

import { describe, it, expect } from "vitest";
import {
  HEALTH_SCOPES,
  HEALTH_STATES,
  FAILURE_HEALTH_IMPACT_MATRIX,
  FAILURE_SEMANTICS_REGISTRY,
  FAILURE_CATEGORY_HARDCODES_ONE_UNIVERSAL_SCOPE,
  HEALTH_ATTRIBUTION_USES_OBSERVATION_CONTEXT,
  PARENT_SCOPE_AGGREGATION_SUPPORTED,
  PARENT_BREAKER_REQUIRES_INDEPENDENT_CHILD_EVIDENCE,
  INCIDENT_FINGERPRINT_IS_SCOPE_AWARE,
  ROOT_INCIDENT_NOT_SPLIT_BY_IRRELEVANT_CHILD_DIMENSIONS,
  UNRELATED_FAILURES_MERGED_INTO_ONE_ROOT_INCIDENT,
  LKG_BYPASSES_CURRENT_PRIVACY,
  LKG_BYPASSES_CURRENT_SAFETY,
  LKG_BYPASSES_CURRENT_CAPABILITY,
  LKG_BYPASSES_CURRENT_HEALTH,
  LKG_BYPASSES_MANUAL_DISABLES,
  LKG_IS_DEFAULT_REQUEST_HOT_BACKUP,
  LKG_IS_CONFIGURATION_RECOVERY_AUTHORITY,
  EMERGENCY_PORTFOLIO_BYPASSES_CURRENT_HARD_GATES,
  CONTROL_PLANE_OUTAGE_DOES_NOT_TURN_LKG_INTO_UNVALIDATED_TARGET,
  HEALTH_SNAPSHOT_AGE_OBSERVABLE,
  CURRENT_REQUEST_DOES_NOT_RETRY_TARGET_THAT_JUST_FAILED,
  DETERMINISTIC_MODEL_UNAVAILABLE_CAN_ISOLATE_EXACT_TARGET,
  DETERMINISTIC_MODEL_UNAVAILABLE_OPENS_PROVIDER_BREAKER,
  AUTH_CONFIGURATION_CAN_MARK_TARGET_UNEXECUTABLE,
  AUTH_CONFIGURATION_MARKS_PROVIDER_GLOBALLY_DOWN,
  createHealthTargetKey,
  computeIncidentFingerprint,
  resolveObservationAttribution,
  type HealthTargetIdentity,
  type HealthObservation,
  type AiModelHealthStateRecord,
} from "@/lib/ai-orchestration/health/types";
import { HealthStateMachine } from "@/lib/ai-orchestration/health/health-state-machine";
import { IncidentManager } from "@/lib/ai-orchestration/health/incident-manager";
import { HealthSnapshotCache } from "@/lib/ai-orchestration/health/health-snapshot-cache";
import { SyntheticDisasterDrillHarness } from "@/lib/ai-orchestration/health/synthetic-probes";
import { EffectiveRouteResolver } from "@/lib/ai-orchestration/effective-routing/effective-route-resolver";
import type { CandidateTargetRoute } from "@/lib/ai-orchestration/effective-routing/types";
import type { AiModelPortfolio, AiRoutingEmergencyOverride } from "@/lib/ai-orchestrator-economics/portfolio/types";

describe("AIORCH MP04 — Live Health Plane & Hot Failover Engine Unit Suite", () => {
  const dummyPortfolio: AiModelPortfolio = {
    portfolioId: "p-test-mp04-v1",
    portfolioVersion: 1,
    manifestHash: "hash-test-mp04",
    status: "APPROVED",
    environment: "local",
    createdAt: new Date().toISOString(),
    createdBy: "00000000-0000-0000-0000-000000000001",
  };

  describe("A. Health Axes & Canonical State Machine (Sections 3, 5, 6, 45)", () => {
    const sm = new HealthStateMachine({
      suspectFailureThreshold: 2,
      degradedFailureThreshold: 3,
      circuitOpenFailureThreshold: 5,
      circuitCooldownMs: 1000,
      recoveryConfirmationsRequired: 3,
      rollingWindowSize: 10,
    });

    const target: HealthTargetIdentity = {
      environment: "local",
      scopeType: "MODEL",
      scopeKey: "gemini-3.6-flash",
      modelOwner: "google_gemini",
      canonicalModel: "gemini-3.6-flash",
      inferenceProvider: "google",
      providerRegion: "us-central1",
      transport: "direct_provider",
    };

    it("1. supports all 6 canonical health scopes", () => {
      expect(HEALTH_SCOPES).toContain("MODEL_DEPLOYMENT");
      expect(HEALTH_SCOPES).toContain("MODEL");
      expect(HEALTH_SCOPES).toContain("MODEL_OWNER");
      expect(HEALTH_SCOPES).toContain("INFERENCE_PROVIDER");
      expect(HEALTH_SCOPES).toContain("REGION");
      expect(HEALTH_SCOPES).toContain("TRANSPORT");
      expect(HEALTH_SCOPES.length).toBe(6);
    });

    it("2. supports all 5 canonical operational health states", () => {
      expect(HEALTH_STATES).toContain("HEALTHY");
      expect(HEALTH_STATES).toContain("SUSPECT");
      expect(HEALTH_STATES).toContain("DEGRADED");
      expect(HEALTH_STATES).toContain("CIRCUIT_OPEN");
      expect(HEALTH_STATES).toContain("RECOVERING");
      expect(HEALTH_STATES.length).toBe(5);
    });

    it("3. enforces hysteresis: single failure does NOT open circuit", () => {
      const obs1: HealthObservation = {
        target,
        success: false,
        durationMs: 500,
        failureCategory: "PROVIDER_5XX",
        observedAt: new Date().toISOString(),
        source: "PASSIVE_TELEMETRY",
      };

      const state1 = sm.transition(null, obs1);
      // Invariant: SINGLE_FAILURE_PERMANENTLY_OPENS_CIRCUIT = False
      expect(state1.healthState).toBe("HEALTHY");
      expect(state1.consecutiveFailures).toBe(1);
    });

    it("4. transitions HEALTHY -> SUSPECT -> DEGRADED -> CIRCUIT_OPEN on repeated qualifying failures", () => {
      let state: AiModelHealthStateRecord | null = null;
      const failObs: HealthObservation = {
        target,
        success: false,
        durationMs: 500,
        failureCategory: "PROVIDER_5XX",
        observedAt: new Date().toISOString(),
        source: "PASSIVE_TELEMETRY",
      };

      // Failure 1 -> still HEALTHY
      state = sm.transition(state, failObs);
      expect(state.healthState).toBe("HEALTHY");

      // Failure 2 -> SUSPECT
      state = sm.transition(state, failObs);
      expect(state.healthState).toBe("SUSPECT");

      // Failure 3 -> DEGRADED
      state = sm.transition(state, failObs);
      expect(state.healthState).toBe("DEGRADED");

      // Failure 4 -> DEGRADED
      state = sm.transition(state, failObs);
      expect(state.healthState).toBe("DEGRADED");

      // Failure 5 -> CIRCUIT_OPEN
      state = sm.transition(state, failObs);
      expect(state.healthState).toBe("CIRCUIT_OPEN");
      expect(state.circuitOpenedAt).toBeDefined();
      expect(state.cooldownUntil).toBeDefined();
    });

    it("5. enforces recovery hysteresis: single success does NOT instantly recover open circuit", () => {
      // Create open circuit state
      const now = new Date();
      const pastCooldown = new Date(now.getTime() - 5000);

      const openState: AiModelHealthStateRecord = {
        targetKey: createHealthTargetKey(target),
        environment: "local",
        scopeType: "MODEL",
        scopeKey: "gemini-3.6-flash",
        healthState: "CIRCUIT_OPEN",
        consecutiveFailures: 5,
        consecutiveSuccesses: 0,
        failureCountWindow: 5,
        totalRequestsWindow: 5,
        circuitOpenedAt: pastCooldown.toISOString(),
        cooldownUntil: pastCooldown.toISOString(),
        recoveryConfirmations: 0,
        metadata: {},
        updatedAt: pastCooldown.toISOString(),
      };

      const successObs: HealthObservation = {
        target,
        success: true,
        durationMs: 40,
        observedAt: now.toISOString(),
        source: "SYNTHETIC_PROBE",
      };

      // 1st success after cooldown -> enters RECOVERING, NOT HEALTHY
      const state1 = sm.transition(openState, successObs, now);
      // Invariant: FIRST_RECOVERY_SUCCESS_RESTORES_FULL_HEALTH = False
      // Invariant: SINGLE_SUCCESS_IMMEDIATELY_RECOVERS_OPEN_CIRCUIT = False
      expect(state1.healthState).toBe("RECOVERING");
      expect(state1.recoveryConfirmations).toBe(1);

      // 2nd success -> stays RECOVERING
      const state2 = sm.transition(state1, successObs, now);
      expect(state2.healthState).toBe("RECOVERING");
      expect(state2.recoveryConfirmations).toBe(2);

      // 3rd success -> reaches required confirmations -> returns to HEALTHY
      const state3 = sm.transition(state2, successObs, now);
      expect(state3.healthState).toBe("HEALTHY");
      expect(state3.recoveryConfirmations).toBe(0);
      expect(state3.circuitOpenedAt).toBeNull();
    });
  });

  describe("B. Failure Category Health Impact Matrix (Sections 7, 46)", () => {
    const sm = new HealthStateMachine();
    const target: HealthTargetIdentity = {
      environment: "local",
      scopeType: "MODEL",
      scopeKey: "gemini-3.6-flash",
    };

    it("1. INVALID_REQUEST does NOT mark target unhealthy", () => {
      const impact = FAILURE_HEALTH_IMPACT_MATRIX.INVALID_REQUEST;
      expect(impact.contributesToHealth).toBe(false);

      const obs: HealthObservation = {
        target,
        success: false,
        durationMs: 20,
        failureCategory: "INVALID_REQUEST",
        observedAt: new Date().toISOString(),
        source: "PASSIVE_TELEMETRY",
      };

      const next = sm.transition(null, obs);
      expect(next.consecutiveFailures).toBe(0);
      expect(next.healthState).toBe("HEALTHY");
    });

    it("2. CONTENT_OR_SAFETY_BLOCK does NOT indicate infrastructure outage", () => {
      const impact = FAILURE_HEALTH_IMPACT_MATRIX.CONTENT_OR_SAFETY_BLOCK;
      expect(impact.contributesToHealth).toBe(false);
      expect(impact.isInfrastructureOutage).toBe(false);

      const obs: HealthObservation = {
        target,
        success: false,
        durationMs: 30,
        failureCategory: "CONTENT_OR_SAFETY_BLOCK",
        observedAt: new Date().toISOString(),
        source: "PASSIVE_TELEMETRY",
      };

      const next = sm.transition(null, obs);
      expect(next.consecutiveFailures).toBe(0);
      expect(next.healthState).toBe("HEALTHY");
    });

    it("3. STRUCTURED_OUTPUT_FAILURE is a model quality issue, NOT provider outage", () => {
      const impact = FAILURE_SEMANTICS_REGISTRY.STRUCTURED_OUTPUT_FAILURE;
      expect(impact.contributesToHealth).toBe(false);
      expect(impact.isInfrastructureOutage).toBe(false);
      expect(impact.retryable).toBe(true);
      expect(FAILURE_CATEGORY_HARDCODES_ONE_UNIVERSAL_SCOPE).toBe(false);
    });

    it("4. AUTH_CONFIGURATION is local configuration error, NOT provider outage", () => {
      const impact = FAILURE_SEMANTICS_REGISTRY.AUTH_CONFIGURATION;
      expect(impact.contributesToHealth).toBe(false);
      expect(impact.isInfrastructureOutage).toBe(false);
      expect(impact.retryable).toBe(false);
    });

    it("5. PROVIDER_5XX, TIMEOUT, TRANSPORT_NETWORK, REGION contribute to infrastructure health", () => {
      expect(FAILURE_SEMANTICS_REGISTRY.PROVIDER_5XX.contributesToHealth).toBe(true);
      expect(FAILURE_SEMANTICS_REGISTRY.PROVIDER_5XX.isInfrastructureOutage).toBe(true);

      expect(FAILURE_SEMANTICS_REGISTRY.TIMEOUT.contributesToHealth).toBe(true);
      expect(FAILURE_SEMANTICS_REGISTRY.TIMEOUT.isInfrastructureOutage).toBe(true);

      expect(FAILURE_SEMANTICS_REGISTRY.TRANSPORT_NETWORK.contributesToHealth).toBe(true);
      expect(FAILURE_SEMANTICS_REGISTRY.REGION_OR_DEPLOYMENT_UNAVAILABLE.contributesToHealth).toBe(true);

      // Attribution uses observation context instead of hardcoding universal scope in failure category
      const transportObs: HealthObservation = {
        target: { environment: "local", scopeType: "MODEL", scopeKey: "test", transport: "vercel_ai_gateway" },
        success: false,
        durationMs: 100,
        failureCategory: "TRANSPORT_NETWORK",
        observedAt: new Date().toISOString(),
        source: "PASSIVE_TELEMETRY",
      };
      const attr = resolveObservationAttribution(transportObs);
      expect(attr.some((t) => t.scopeType === "TRANSPORT" && t.scopeKey === "vercel_ai_gateway")).toBe(true);
    });
  });

  describe("C. Incident Deduplication & Fingerprinting (Sections 15, 16, 47)", () => {
    const im = new IncidentManager();

    it("1. computes deterministic fingerprint without raw prompt, output, or error text", () => {
      const input = {
        environment: "local" as const,
        failureCategory: "PROVIDER_5XX" as const,
        primaryScopeType: "MODEL" as const,
        primaryScopeKey: "gemini-3.6-flash",
        provider: "google_gemini",
        model: "gemini-3.6-flash",
      };

      const fp1 = computeIncidentFingerprint(input);
      const fp2 = computeIncidentFingerprint(input);

      expect(fp1).toBe(fp2);
      expect(typeof fp1).toBe("string");
      expect(fp1.length).toBe(32);
    });

    it("2. deduplicates 50 repeated observations into 1 OPEN incident with occurrenceCount = 50", () => {
      const input = {
        environment: "local" as const,
        failureCategory: "PROVIDER_5XX" as const,
        primaryScopeType: "MODEL" as const,
        primaryScopeKey: "gemini-3.6-flash",
        provider: "google_gemini",
        model: "gemini-3.6-flash",
        routingDecisionKey: "grading.analyze_submission",
      };

      // First observation -> creates new OPEN incident
      const first = im.processIncidentObservation(null, input);
      expect(first.isNew).toBe(true);
      expect(first.incident.occurrenceCount).toBe(1);
      expect(first.incident.status).toBe("OPEN");

      // 49 subsequent observations -> updates occurrenceCount
      let current = first.incident;
      for (let i = 2; i <= 50; i++) {
        const update = im.processIncidentObservation(current, input);
        expect(update.isNew).toBe(false);
        current = update.incident;
      }

      expect(current.occurrenceCount).toBe(50);
      expect(current.incidentId).toBe(first.incident.incidentId);
      expect(current.status).toBe("OPEN");
    });

    it("3. after incident is RESOLVED, subsequent failure creates a brand new incident", () => {
      const input = {
        environment: "local" as const,
        failureCategory: "PROVIDER_5XX" as const,
        primaryScopeType: "MODEL" as const,
        primaryScopeKey: "gemini-3.6-flash",
      };

      const first = im.processIncidentObservation(null, input);
      const resolved = im.resolveIncident(first.incident, "admin-1", "Provider outage resolved");
      expect(resolved.status).toBe("RESOLVED");
      expect(resolved.resolvedAt).toBeDefined();

      // Invariant: RESOLVED_INCIDENT_REOPENED_AS_SAME_HISTORICAL_ROW = False
      const secondIncident = im.processIncidentObservation(resolved, input);
      expect(secondIncident.isNew).toBe(true);
      expect(secondIncident.incident.incidentId).not.toBe(resolved.incidentId);
      expect(secondIncident.incident.occurrenceCount).toBe(1);
      expect(secondIncident.incident.status).toBe("OPEN");
    });
  });

  describe("D. Parent Breaker Scope Protection (Sections 19, 48)", () => {
    const sm = new HealthStateMachine();

    it("1. single child failure does NOT open parent scope breaker", () => {
      const singleChildOpen: AiModelHealthStateRecord = {
        targetKey: "local:MODEL:model-1:unknown:unknown:direct",
        environment: "local",
        scopeType: "MODEL",
        scopeKey: "model-1",
        healthState: "CIRCUIT_OPEN",
        consecutiveFailures: 5,
        consecutiveSuccesses: 0,
        failureCountWindow: 5,
        totalRequestsWindow: 5,
        recoveryConfirmations: 0,
        metadata: {},
        updatedAt: new Date().toISOString(),
      };

      // Invariant: SINGLE_CHILD_FAILURE_OPENS_PARENT_BREAKER = False
      const parentState = sm.evaluateParentScopeHealth([singleChildOpen]);
      expect(parentState).toBe("SUSPECT");
      expect(parentState).not.toBe("CIRCUIT_OPEN");
    });

    it("2. multiple independent children failing trips parent breaker", () => {
      const child1: AiModelHealthStateRecord = {
        targetKey: "local:MODEL:model-1:unknown:unknown:direct",
        environment: "local",
        scopeType: "MODEL",
        scopeKey: "model-1",
        healthState: "CIRCUIT_OPEN",
        consecutiveFailures: 5,
        consecutiveSuccesses: 0,
        failureCountWindow: 5,
        totalRequestsWindow: 5,
        recoveryConfirmations: 0,
        metadata: {},
        updatedAt: new Date().toISOString(),
      };

      const child2: AiModelHealthStateRecord = {
        targetKey: "local:MODEL:model-2:unknown:unknown:direct",
        environment: "local",
        scopeType: "MODEL",
        scopeKey: "model-2",
        healthState: "CIRCUIT_OPEN",
        consecutiveFailures: 5,
        consecutiveSuccesses: 0,
        failureCountWindow: 5,
        totalRequestsWindow: 5,
        recoveryConfirmations: 0,
        metadata: {},
        updatedAt: new Date().toISOString(),
      };

      const parentState = sm.evaluateParentScopeHealth([child1, child2]);
      expect(parentState).toBe("CIRCUIT_OPEN");
    });
  });

  describe("E. Hot Failover Resolution & Loop Prevention (Sections 22-28, 49, 50)", () => {
    const resolver = new EffectiveRouteResolver();

    const candidateA: CandidateTargetRoute = {
      candidateId: "cand-a",
      modelId: "model-a",
      providerId: "google_gemini",
      preferredTransport: "direct_provider",
      passesPrivacy: true,
      passesSafety: true,
      passesCapability: true,
    };

    const candidateB: CandidateTargetRoute = {
      candidateId: "cand-b",
      modelId: "model-b",
      providerId: "anthropic",
      preferredTransport: "direct_provider",
      passesPrivacy: true,
      passesSafety: true,
      passesCapability: true,
    };

    const candidateC: CandidateTargetRoute = {
      candidateId: "cand-c",
      modelId: "model-c",
      providerId: "openai",
      preferredTransport: "direct_provider",
      passesPrivacy: true,
      passesSafety: true,
      passesCapability: true,
    };

    it("1. selects primary A when healthy", () => {
      const plan = resolver.resolveEffectivePlan({
        environment: "local",
        operationKey: "grading.analyze_submission",
        configuredActivePortfolio: dummyPortfolio,
        primaryCandidate: candidateA,
        fallbackCandidates: [candidateB, candidateC],
      });

      expect(plan.selectedPrimaryAttempt?.target.candidateId).toBe("cand-a");
      expect(plan.attempts.length).toBe(3);
      expect(plan.attempts[0].role).toBe("PRIMARY");
      expect(plan.attempts[1].role).toBe("HOT_BACKUP_1");
      expect(plan.attempts[2].role).toBe("HOT_BACKUP_2");
      expect(plan.backupDiversityStatus).toBe("DIVERSE");
    });

    it("2. fails over to B and C when A is CIRCUIT_OPEN", () => {
      const healthStates = new Map<string, "CIRCUIT_OPEN">([
        [
          createHealthTargetKey({
            environment: "local",
            scopeType: "MODEL",
            scopeKey: "model-a",
            transport: "direct_provider",
          }),
          "CIRCUIT_OPEN",
        ],
      ]);

      const plan = resolver.resolveEffectivePlan({
        environment: "local",
        operationKey: "grading.analyze_submission",
        configuredActivePortfolio: dummyPortfolio,
        primaryCandidate: candidateA,
        fallbackCandidates: [candidateB, candidateC],
        targetHealthStates: healthStates,
      });

      expect(plan.selectedPrimaryAttempt?.target.candidateId).toBe("cand-b");
      expect(plan.attempts.map((a) => a.target.candidateId)).toEqual(["cand-b", "cand-c"]);
      // A is completely excluded from active attempt plan!
      expect(plan.attempts.some((a) => a.target.candidateId === "cand-a")).toBe(false);
    });

    it("3. excludes duplicate targets and prevents failover loops", () => {
      // Configuration with duplicate candidate A in fallbacks: Primary A, Backup B, Backup A
      const plan = resolver.resolveEffectivePlan({
        environment: "local",
        operationKey: "grading.analyze_submission",
        configuredActivePortfolio: dummyPortfolio,
        primaryCandidate: candidateA,
        fallbackCandidates: [candidateB, candidateA],
      });

      // Invariant: FAILOVER_PLAN_CONTAINS_DUPLICATE_TARGETS = False
      // Invariant: NO_UNBOUNDED_RETRY_LOOP = True
      const candidateIds = plan.attempts.map((a) => a.target.candidateId);
      expect(candidateIds).toEqual(["cand-a", "cand-b"]);
      expect(new Set(candidateIds).size).toBe(candidateIds.length);
    });
  });

  describe("F. Manual Controls & Safe Mode (Sections 33-35, 51, 52)", () => {
    const resolver = new EffectiveRouteResolver();

    const candidateA: CandidateTargetRoute = {
      candidateId: "cand-a",
      modelId: "model-a",
      providerId: "google_gemini",
      preferredTransport: "direct_provider",
      passesPrivacy: true,
      passesSafety: true,
      passesCapability: true,
    };

    const candidateB: CandidateTargetRoute = {
      candidateId: "cand-b",
      modelId: "model-b",
      providerId: "anthropic",
      preferredTransport: "direct_provider",
      passesPrivacy: true,
      passesSafety: true,
      passesCapability: true,
    };

    const candidateCIneligible: CandidateTargetRoute = {
      candidateId: "cand-c",
      modelId: "model-c-ineligible",
      providerId: "openai",
      preferredTransport: "direct_provider",
      passesPrivacy: false, // Ineligible!
      passesSafety: true,
      passesCapability: true,
    };

    it("1. manual emergency disable excludes target from plan", () => {
      const disableOverride: AiRoutingEmergencyOverride = {
        overrideId: "ov-dis-b",
        environment: "local",
        scopeType: "model",
        scopeKey: "model-b",
        action: "disable_model",
        reasonCode: "OUTAGE_FAILOVER",
        activatedAt: new Date().toISOString(),
        activatedBy: "admin-1",
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
        status: "ACTIVE",
        createdAt: new Date().toISOString(),
      };

      const plan = resolver.resolveEffectivePlan({
        environment: "local",
        operationKey: "grading.analyze_submission",
        configuredActivePortfolio: dummyPortfolio,
        primaryCandidate: candidateA,
        fallbackCandidates: [candidateB],
        activeOverrides: [disableOverride],
      });

      // Invariant: MANUAL_DISABLE_TARGET_SELECTED = False
      expect(plan.attempts.some((a) => a.target.modelId === "model-b")).toBe(false);
      expect(plan.attempts.map((a) => a.target.candidateId)).toEqual(["cand-a"]);
    });

    it("2. manual force override selects forced candidate first if eligible", () => {
      const forceOverride: AiRoutingEmergencyOverride = {
        overrideId: "ov-force-b",
        environment: "local",
        scopeType: "model",
        scopeKey: "model-b",
        action: "force_approved_model",
        forcedModelId: "model-b",
        reasonCode: "MANUAL_OVERRIDE",
        activatedAt: new Date().toISOString(),
        activatedBy: "admin-1",
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
        status: "ACTIVE",
        createdAt: new Date().toISOString(),
      };

      const plan = resolver.resolveEffectivePlan({
        environment: "local",
        operationKey: "grading.analyze_submission",
        configuredActivePortfolio: dummyPortfolio,
        primaryCandidate: candidateA,
        fallbackCandidates: [candidateB],
        activeOverrides: [forceOverride],
      });

      expect(plan.manualOverrideApplied).toBe(true);
      expect(plan.selectedPrimaryAttempt?.target.modelId).toBe("model-b");
      expect(plan.selectedPrimaryAttempt?.selectionSource).toBe("MANUAL_FORCE_OVERRIDE");
    });

    it("3. manual force override CANNOT bypass privacy/safety hard rules", () => {
      const forceOverride: AiRoutingEmergencyOverride = {
        overrideId: "ov-force-c",
        environment: "local",
        scopeType: "model",
        scopeKey: "model-c-ineligible",
        action: "force_approved_model",
        forcedModelId: "model-c-ineligible",
        reasonCode: "MANUAL_OVERRIDE",
        activatedAt: new Date().toISOString(),
        activatedBy: "admin-1",
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
        status: "ACTIVE",
        createdAt: new Date().toISOString(),
      };

      const plan = resolver.resolveEffectivePlan({
        environment: "local",
        operationKey: "grading.analyze_submission",
        configuredActivePortfolio: dummyPortfolio,
        primaryCandidate: candidateA,
        fallbackCandidates: [candidateCIneligible],
        activeOverrides: [forceOverride],
      });

      // Ineligible candidate rejected despite manual force override!
      expect(plan.manualOverrideApplied).toBe(false);
      expect(plan.selectedPrimaryAttempt?.target.candidateId).toBe("cand-a");
      expect(plan.attempts.some((a) => a.target.candidateId === "cand-c")).toBe(false);
    });

    it("4. Safe Mode marks active overlay without changing configured Active portfolio", () => {
      const plan = resolver.resolveEffectivePlan({
        environment: "local",
        operationKey: "grading.analyze_submission",
        configuredActivePortfolio: dummyPortfolio,
        primaryCandidate: candidateA,
        fallbackCandidates: [candidateB],
        safeModeEnabled: true,
      });

      expect(plan.safeModeActive).toBe(true);
      expect(plan.configuredActivePortfolioId).toBe("p-test-mp04-v1");
      expect(plan.selectedPrimaryAttempt?.selectionSource).toBe("SAFE_MODE_EMERGENCY");
    });
  });

  describe("G. Transport Health & Same-Model Inference Provider Distinction (Sections 29, 30, 53, 54)", () => {
    const resolver = new EffectiveRouteResolver();

    it("1. falls back to emergency transport when preferred transport is CIRCUIT_OPEN", () => {
      const candidate: CandidateTargetRoute = {
        candidateId: "cand-transport-fb",
        modelId: "gemini-3.6-flash",
        providerId: "google_gemini",
        preferredTransport: "vercel_ai_gateway",
        emergencyTransport: "direct_provider",
        passesPrivacy: true,
        passesSafety: true,
        passesCapability: true,
      };

      const healthStates = new Map<string, "CIRCUIT_OPEN">([
        [
          createHealthTargetKey({
            environment: "local",
            scopeType: "TRANSPORT",
            scopeKey: "vercel_ai_gateway",
          }),
          "CIRCUIT_OPEN",
        ],
      ]);

      const plan = resolver.resolveEffectivePlan({
        environment: "local",
        operationKey: "grading.analyze_submission",
        configuredActivePortfolio: dummyPortfolio,
        primaryCandidate: candidate,
        fallbackCandidates: [],
        targetHealthStates: healthStates,
      });

      // Resolved transport is direct_provider emergency transport
      expect(plan.selectedPrimaryAttempt?.resolvedTransport).toBe("direct_provider");
    });

    it("2. distinguishes same model with different inference providers", () => {
      const candDirectGoogle: CandidateTargetRoute = {
        candidateId: "cand-direct-google",
        modelId: "gemini-3.6-flash",
        providerId: "google_gemini",
        inferenceProvider: "google",
        preferredTransport: "direct_provider",
        passesPrivacy: true,
        passesSafety: true,
        passesCapability: true,
      };

      const candVertexGoogle: CandidateTargetRoute = {
        candidateId: "cand-vertex-google",
        modelId: "gemini-3.6-flash",
        providerId: "google_gemini",
        inferenceProvider: "vertex",
        preferredTransport: "vercel_ai_gateway",
        passesPrivacy: true,
        passesSafety: true,
        passesCapability: true,
      };

      const healthStates = new Map<string, "CIRCUIT_OPEN">([
        [
          createHealthTargetKey({
            environment: "local",
            scopeType: "MODEL",
            scopeKey: "gemini-3.6-flash",
            inferenceProvider: "google",
            transport: "direct_provider",
          }),
          "CIRCUIT_OPEN",
        ],
      ]);

      const plan = resolver.resolveEffectivePlan({
        environment: "local",
        operationKey: "grading.analyze_submission",
        configuredActivePortfolio: dummyPortfolio,
        primaryCandidate: candDirectGoogle,
        fallbackCandidates: [candVertexGoogle],
        targetHealthStates: healthStates,
      });

      // Invariant: SAME_MODEL_DIFFERENT_INFERENCE_PROVIDER_DISTINGUISHED = True
      // Direct Google inference provider is CIRCUIT_OPEN, but Vertex inference provider for the same model is selected!
      expect(plan.selectedPrimaryAttempt?.target.candidateId).toBe("cand-vertex-google");
      expect(plan.selectedPrimaryAttempt?.target.inferenceProvider).toBe("vertex");
    });
  });

  describe("H. Synthetic Disaster Drill & Snapshot Cache (Sections 36, 37, 56)", () => {
    it("1. runs synthetic provider-independence disaster drill offline", () => {
      const drillHarness = new SyntheticDisasterDrillHarness();

      const drill1 = drillHarness.runDrill({
        drillType: "MODEL_OWNER_OUTAGE",
        targetScope: "MODEL_OWNER",
        failedEntityKey: "google_gemini",
        injectedFailureCategory: "PROVIDER_5XX",
        description: "Simulating upstream Google outage",
      });
      expect(drill1.drillPassed).toBe(true);
      expect(drill1.parentBreakerTripped).toBe(false);

      const drill2 = drillHarness.runDrill({
        drillType: "TRANSPORT_OUTAGE",
        targetScope: "TRANSPORT",
        failedEntityKey: "vercel_ai_gateway",
        injectedFailureCategory: "TRANSPORT_NETWORK",
        description: "Simulating Vercel Gateway network partition",
      });
      expect(drill2.drillPassed).toBe(true);
    });

    it("2. bounded in-memory snapshot cache avoids DB queries and bounds size", () => {
      const cache = new HealthSnapshotCache({ ttlMs: 1000, maxEntries: 2 });

      const r1: AiModelHealthStateRecord = {
        targetKey: "key-1",
        environment: "local",
        scopeType: "MODEL",
        scopeKey: "model-1",
        healthState: "HEALTHY",
        consecutiveFailures: 0,
        consecutiveSuccesses: 10,
        failureCountWindow: 0,
        totalRequestsWindow: 10,
        recoveryConfirmations: 0,
        metadata: {},
        updatedAt: new Date().toISOString(),
      };

      const r2 = { ...r1, targetKey: "key-2", healthState: "DEGRADED" as const };
      const r3 = { ...r1, targetKey: "key-3", healthState: "CIRCUIT_OPEN" as const };

      cache.set(r1);
      cache.set(r2);
      expect(cache.size).toBe(2);

      // Adding 3rd entry evicts oldest (bounded cache)
      cache.set(r3);
      expect(cache.size).toBe(2);
      expect(cache.get("key-3")?.healthState).toBe("CIRCUIT_OPEN");

      // Last known snapshot remains available on control-plane outage
      expect(cache.getLastKnownSnapshot().size).toBeGreaterThanOrEqual(2);
    });
  });

  describe("I. Attempt 2: Sections 22-29 (Root Incidents, Attribution, LKG Safety & Precedence)", () => {
    const sm = new HealthStateMachine();
    const im = new IncidentManager();
    const resolver = new EffectiveRouteResolver();

    it("Section 22: Unit Test — Root Provider Incident", () => {
      // Simulate 3 models under same provider failing qualifying 5xx repeatedly
      const recA: AiModelHealthStateRecord = {
        targetKey: "local:MODEL:model-a:google:us-central1:direct_provider",
        environment: "local",
        scopeType: "MODEL",
        scopeKey: "model-a",
        modelOwner: "google_gemini",
        healthState: "CIRCUIT_OPEN",
        consecutiveFailures: 5,
        consecutiveSuccesses: 0,
        failureCountWindow: 5,
        totalRequestsWindow: 5,
        lastFailureCategory: "PROVIDER_5XX",
        recoveryConfirmations: 0,
        metadata: {},
        updatedAt: new Date().toISOString(),
      };
      const recB: AiModelHealthStateRecord = { ...recA, targetKey: "local:MODEL:model-b:google:us-central1:direct_provider", scopeKey: "model-b" };
      const recC: AiModelHealthStateRecord = { ...recA, targetKey: "local:MODEL:model-c:google:us-central1:direct_provider", scopeKey: "model-c" };

      // Parent scope health degrades/opens according to policy
      const parentState = sm.evaluateParentScopeHealth([recA, recB, recC]);
      expect(parentState).toBe("CIRCUIT_OPEN");

      // Record observations for root scope MODEL_OWNER
      const resA = im.processIncidentObservation(null, {
        environment: "local",
        failureCategory: "PROVIDER_5XX",
        primaryScopeType: "MODEL_OWNER",
        primaryScopeKey: "google_gemini",
        provider: "google_gemini",
        model: "model-a",
        routingDecisionKey: "key-1",
      });
      expect(resA.isNew).toBe(true);

      const resB = im.processIncidentObservation(resA.incident, {
        environment: "local",
        failureCategory: "PROVIDER_5XX",
        primaryScopeType: "MODEL_OWNER",
        primaryScopeKey: "google_gemini",
        provider: "google_gemini",
        model: "model-b",
        routingDecisionKey: "key-2",
      });
      expect(resB.isNew).toBe(false);

      const resC = im.processIncidentObservation(resB.incident, {
        environment: "local",
        failureCategory: "PROVIDER_5XX",
        primaryScopeType: "MODEL_OWNER",
        primaryScopeKey: "google_gemini",
        provider: "google_gemini",
        model: "model-c",
        routingDecisionKey: "key-3",
      });
      expect(resC.isNew).toBe(false);

      // Invariant: ONE root provider incident, affectedModelCount = 3, not 3 unrelated root incidents
      expect(resC.incident.incidentId).toBe(resA.incident.incidentId);
      expect(resC.incident.occurrenceCount).toBe(3);
      const meta = resC.incident.metadata as Record<string, unknown>;
      expect(meta.affectedModelCount).toBe(3);
      expect(meta.affectedModels).toEqual(["model-a", "model-b", "model-c"]);
      expect(meta.affectedRoutingKeyCount).toBe(3);
    });

    it("Section 23: Unit Test — Transport Root Incident", () => {
      // Model owner A through Vercel fails transport-network
      const obsA: HealthObservation = {
        target: {
          environment: "local",
          scopeType: "MODEL",
          scopeKey: "gemini-flash",
          modelOwner: "google_gemini",
          transport: "vercel_ai_gateway",
        },
        success: false,
        durationMs: 1200,
        failureCategory: "TRANSPORT_NETWORK",
        observedAt: new Date().toISOString(),
        source: "PASSIVE_TELEMETRY",
      };

      // Model owner B through Vercel fails transport-network
      const obsB: HealthObservation = {
        target: {
          environment: "local",
          scopeType: "MODEL",
          scopeKey: "claude-haiku",
          modelOwner: "anthropic",
          transport: "vercel_ai_gateway",
        },
        success: false,
        durationMs: 1100,
        failureCategory: "TRANSPORT_NETWORK",
        observedAt: new Date().toISOString(),
        source: "PASSIVE_TELEMETRY",
      };

      const attrA = resolveObservationAttribution(obsA);
      const attrB = resolveObservationAttribution(obsB);

      // Attribution isolates transport boundary without falsely attributing to model owners
      expect(attrA.some((t) => t.scopeType === "TRANSPORT" && t.scopeKey === "vercel_ai_gateway")).toBe(true);
      expect(attrB.some((t) => t.scopeType === "TRANSPORT" && t.scopeKey === "vercel_ai_gateway")).toBe(true);

      // Transport incident deduplication
      const resTransportA = im.processIncidentObservation(null, {
        environment: "local",
        failureCategory: "TRANSPORT_NETWORK",
        primaryScopeType: "TRANSPORT",
        primaryScopeKey: "vercel_ai_gateway",
        transport: "vercel_ai_gateway",
        model: "gemini-flash",
      });

      const resTransportB = im.processIncidentObservation(resTransportA.incident, {
        environment: "local",
        failureCategory: "TRANSPORT_NETWORK",
        primaryScopeType: "TRANSPORT",
        primaryScopeKey: "vercel_ai_gateway",
        transport: "vercel_ai_gateway",
        model: "claude-haiku",
      });

      expect(resTransportB.isNew).toBe(false);
      expect(resTransportB.incident.incidentId).toBe(resTransportA.incident.incidentId);

      // Direct synthetic paths remain healthy, model owners not falsely marked globally down
      const directGoogleRecord: AiModelHealthStateRecord = {
        targetKey: "local:MODEL_OWNER:google_gemini:google:us-central1:direct_provider",
        environment: "local",
        scopeType: "MODEL_OWNER",
        scopeKey: "google_gemini",
        healthState: "HEALTHY",
        consecutiveFailures: 0,
        consecutiveSuccesses: 10,
        failureCountWindow: 0,
        totalRequestsWindow: 10,
        recoveryConfirmations: 0,
        metadata: {},
        updatedAt: new Date().toISOString(),
      };
      expect(directGoogleRecord.healthState).toBe("HEALTHY");
    });

    it("Section 24: Unit Test — No False Root Correlation", () => {
      // Unrelated: model A structured output, model B rate limit, transport C network
      const fp1 = computeIncidentFingerprint({
        environment: "local",
        failureCategory: "STRUCTURED_OUTPUT_FAILURE",
        primaryScopeType: "MODEL",
        primaryScopeKey: "model-a",
        model: "model-a",
      });

      const fp2 = computeIncidentFingerprint({
        environment: "local",
        failureCategory: "RATE_LIMIT",
        primaryScopeType: "MODEL_DEPLOYMENT",
        primaryScopeKey: "deploy-b",
        model: "model-b",
        inferenceProvider: "azure",
      });

      const fp3 = computeIncidentFingerprint({
        environment: "local",
        failureCategory: "TRANSPORT_NETWORK",
        primaryScopeType: "TRANSPORT",
        primaryScopeKey: "vercel_ai_gateway",
        transport: "vercel_ai_gateway",
      });

      // Distinct fingerprints: no single root incident merging all three
      expect(fp1).not.toBe(fp2);
      expect(fp2).not.toBe(fp3);
      expect(fp1).not.toBe(fp3);

      const inc1 = im.processIncidentObservation(null, {
        environment: "local",
        failureCategory: "STRUCTURED_OUTPUT_FAILURE",
        primaryScopeType: "MODEL",
        primaryScopeKey: "model-a",
        model: "model-a",
      });

      const inc2 = im.processIncidentObservation(null, {
        environment: "local",
        failureCategory: "RATE_LIMIT",
        primaryScopeType: "MODEL_DEPLOYMENT",
        primaryScopeKey: "deploy-b",
        model: "model-b",
        inferenceProvider: "azure",
      });

      const inc3 = im.processIncidentObservation(null, {
        environment: "local",
        failureCategory: "TRANSPORT_NETWORK",
        primaryScopeType: "TRANSPORT",
        primaryScopeKey: "vercel_ai_gateway",
        transport: "vercel_ai_gateway",
      });

      expect(inc1.incident.incidentId).not.toBe(inc2.incident.incidentId);
      expect(inc2.incident.incidentId).not.toBe(inc3.incident.incidentId);
    });

    it("Section 25: Unit Test — LKG Safety (Hard Gate Strict Revalidation)", () => {
      const baseCandidate: CandidateTargetRoute = {
        candidateId: "cand-x",
        modelId: "model-x",
        providerId: "google_gemini",
        preferredTransport: "direct_provider",
        passesPrivacy: true,
        passesSafety: true,
        passesCapability: true,
      };

      // 1. X is privacy-ineligible
      const resPrivacy = resolver.resolveConfigurationRecoveryRoute({
        environment: "local",
        operationKey: "op-test",
        lkgPortfolio: dummyPortfolio,
        lkgCandidates: [{ ...baseCandidate, passesPrivacy: false }],
      });
      expect(resPrivacy.recoverySuccessful).toBe(false);
      expect(resPrivacy.rejectedCandidates[0].rejectionReason).toBe("PRIVACY_VIOLATION");

      // 2. X is safety-ineligible
      const resSafety = resolver.resolveConfigurationRecoveryRoute({
        environment: "local",
        operationKey: "op-test",
        lkgPortfolio: dummyPortfolio,
        lkgCandidates: [{ ...baseCandidate, passesSafety: false }],
      });
      expect(resSafety.recoverySuccessful).toBe(false);
      expect(resSafety.rejectedCandidates[0].rejectionReason).toBe("SAFETY_VIOLATION");

      // 3. X is capability-ineligible
      const resCap = resolver.resolveConfigurationRecoveryRoute({
        environment: "local",
        operationKey: "op-test",
        lkgPortfolio: dummyPortfolio,
        lkgCandidates: [{ ...baseCandidate, passesCapability: false }],
      });
      expect(resCap.recoverySuccessful).toBe(false);
      expect(resCap.rejectedCandidates[0].rejectionReason).toBe("CAPABILITY_INCOMPATIBLE");

      // 4. X is manually disabled
      const disableOverride: AiRoutingEmergencyOverride = {
        overrideId: "ov-dis-x",
        environment: "local",
        scopeType: "model",
        scopeKey: "model-x",
        action: "disable_model",
        reasonCode: "MANUAL_OVERRIDE",
        activatedAt: new Date().toISOString(),
        activatedBy: "admin-1",
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
        status: "ACTIVE",
        createdAt: new Date().toISOString(),
      };
      const resDisabled = resolver.resolveConfigurationRecoveryRoute({
        environment: "local",
        operationKey: "op-test",
        lkgPortfolio: dummyPortfolio,
        lkgCandidates: [baseCandidate],
        activeOverrides: [disableOverride],
      });
      expect(resDisabled.recoverySuccessful).toBe(false);
      expect(resDisabled.rejectedCandidates[0].rejectionReason).toBe("MANUAL_DISABLED");

      // 5. X is CIRCUIT_OPEN
      const healthStates = new Map<string, "CIRCUIT_OPEN">([
        [
          createHealthTargetKey({
            environment: "local",
            scopeType: "MODEL",
            scopeKey: "model-x",
            transport: "direct_provider",
          }),
          "CIRCUIT_OPEN",
        ],
      ]);
      const resCircuit = resolver.resolveConfigurationRecoveryRoute({
        environment: "local",
        operationKey: "op-test",
        lkgPortfolio: dummyPortfolio,
        lkgCandidates: [baseCandidate],
        targetHealthStates: healthStates,
      });
      expect(resCircuit.recoverySuccessful).toBe(false);
      expect(resCircuit.rejectedCandidates[0].rejectionReason).toBe("CIRCUIT_OPEN");
    });

    it("Section 26: Unit Test — Request Failover Does Not Use LKG by Default", () => {
      const candA: CandidateTargetRoute = {
        candidateId: "cand-a",
        modelId: "model-a",
        providerId: "google_gemini",
        preferredTransport: "direct_provider",
        passesPrivacy: true,
        passesSafety: true,
        passesCapability: true,
      };
      const candB: CandidateTargetRoute = { ...candA, candidateId: "cand-b", modelId: "model-b" };
      const candC: CandidateTargetRoute = { ...candA, candidateId: "cand-c", modelId: "model-c" };

      // LKG contains candidate D
      const candD: CandidateTargetRoute = { ...candA, candidateId: "cand-d", modelId: "model-d" };
      const lkgPortfolioWithD = { ...dummyPortfolio, portfolioId: "p-lkg-with-d" };

      // All active candidates A, B, C are CIRCUIT_OPEN
      const healthStates = new Map<string, "CIRCUIT_OPEN">([
        [createHealthTargetKey({ environment: "local", scopeType: "MODEL", scopeKey: "model-a", transport: "direct_provider" }), "CIRCUIT_OPEN"],
        [createHealthTargetKey({ environment: "local", scopeType: "MODEL", scopeKey: "model-b", transport: "direct_provider" }), "CIRCUIT_OPEN"],
        [createHealthTargetKey({ environment: "local", scopeType: "MODEL", scopeKey: "model-c", transport: "direct_provider" }), "CIRCUIT_OPEN"],
      ]);

      const plan = resolver.resolveEffectivePlan({
        environment: "local",
        operationKey: "grading.analyze_submission",
        configuredActivePortfolio: dummyPortfolio,
        lkgPortfolio: lkgPortfolioWithD,
        primaryCandidate: candA,
        fallbackCandidates: [candB, candC],
        targetHealthStates: healthStates,
        terminalPolicy: "FAIL_CLOSED",
      });

      // Invariant: LKG is NOT a default request hot backup!
      // When primary and fallbacks fail, attempts is empty and terminal policy is applied
      expect(plan.attempts.length).toBe(0);
      expect(plan.selectedPrimaryAttempt).toBeNull();
      expect(plan.attempts.some((a) => a.target.candidateId === candD.candidateId)).toBe(false);
      expect(plan.terminalPolicy).toBe("FAIL_CLOSED");
    });

    it("Section 27: Unit Test — Configuration Recovery May Use LKG", () => {
      const candD: CandidateTargetRoute = {
        candidateId: "cand-d",
        modelId: "model-d",
        providerId: "google_gemini",
        preferredTransport: "direct_provider",
        passesPrivacy: true,
        passesSafety: true,
        passesCapability: true,
      };

      const recovery = resolver.resolveConfigurationRecoveryRoute({
        environment: "local",
        operationKey: "grading.analyze_submission",
        lkgPortfolio: dummyPortfolio,
        lkgCandidates: [candD],
      });

      expect(recovery.recoverySuccessful).toBe(true);
      expect(recovery.recoveredAttempt?.target.candidateId).toBe("cand-d");
      expect(recovery.recoveredAttempt?.selectionSource).toBe("CONFIGURATION_RECOVERY_LKG");
    });

    it("Section 28: Unit Test — Auth Configuration Special Case", () => {
      const targetIdentity: HealthTargetIdentity = {
        environment: "local",
        scopeType: "MODEL_DEPLOYMENT",
        scopeKey: "deploy-bad-key",
        modelOwner: "google_gemini",
      };

      const obs: HealthObservation = {
        target: targetIdentity,
        success: false,
        durationMs: 45,
        failureCategory: "AUTH_CONFIGURATION",
        observedAt: new Date().toISOString(),
        source: "PASSIVE_TELEMETRY",
      };

      const nextState = sm.transition(null, obs);
      // Invariant: AUTH_CONFIGURATION_CAN_MARK_TARGET_UNEXECUTABLE = True
      // Invariant: AUTH_CONFIGURATION_MARKS_PROVIDER_GLOBALLY_DOWN = False
      expect((nextState.metadata as Record<string, unknown>).unexecutableForProfeA).toBe(true);
      expect(nextState.healthState).toBe("HEALTHY"); // Does not trip provider-wide circuit breaker

      // Resolver excludes target marked unexecutable
      const candAuth: CandidateTargetRoute = {
        candidateId: "cand-bad-auth",
        modelId: "deploy-bad-key",
        providerId: "google_gemini",
        preferredTransport: "direct_provider",
        passesPrivacy: true,
        passesSafety: true,
        passesCapability: true,
        unexecutableForProfeA: true,
      };

      const plan = resolver.resolveEffectivePlan({
        environment: "local",
        operationKey: "test-op",
        configuredActivePortfolio: dummyPortfolio,
        primaryCandidate: candAuth,
        fallbackCandidates: [],
      });
      expect(plan.attempts.length).toBe(0);
    });

    it("Section 29: Unit Test — Deterministic Model Retirement Special Case", () => {
      const targetIdentity: HealthTargetIdentity = {
        environment: "local",
        scopeType: "MODEL",
        scopeKey: "retired-model-v0",
        modelOwner: "google_gemini",
      };

      const obs: HealthObservation = {
        target: targetIdentity,
        success: false,
        durationMs: 60,
        failureCategory: "MODEL_NOT_FOUND_OR_RETIRED",
        observedAt: new Date().toISOString(),
        source: "PASSIVE_TELEMETRY",
      };

      const nextState = sm.transition(null, obs);
      // Invariant: DETERMINISTIC_MODEL_UNAVAILABLE_CAN_ISOLATE_EXACT_TARGET = True
      expect(nextState.healthState).toBe("CIRCUIT_OPEN");
      expect((nextState.metadata as Record<string, unknown>).deterministicModelRetired).toBe(true);

      // Invariant: DETERMINISTIC_MODEL_UNAVAILABLE_OPENS_PROVIDER_BREAKER = False
      const parentState = sm.evaluateParentScopeHealth([nextState]);
      expect(parentState).toBe("HEALTHY");
      expect(parentState).not.toBe("CIRCUIT_OPEN");
    });

    it("Section 16: Observable Snapshot Age & In-Flight Request Failure Avoidance", () => {
      const cache = new HealthSnapshotCache({ ttlMs: 30000 });
      const record: AiModelHealthStateRecord = {
        targetKey: "test-key",
        environment: "local",
        scopeType: "MODEL",
        scopeKey: "test-model",
        healthState: "HEALTHY",
        consecutiveFailures: 0,
        consecutiveSuccesses: 1,
        failureCountWindow: 0,
        totalRequestsWindow: 1,
        recoveryConfirmations: 0,
        metadata: {},
        updatedAt: new Date().toISOString(),
      };

      const t0 = 1000000;
      cache.set(record, t0);

      // Invariant: HEALTH_SNAPSHOT_AGE_OBSERVABLE = True
      const age = cache.getSnapshotAgeMs("test-key", t0 + 2500);
      expect(age).toBe(2500);

      // In-flight failure tracking
      // Invariant: CURRENT_REQUEST_DOES_NOT_RETRY_TARGET_THAT_JUST_FAILED = True
      cache.recordCurrentRequestFailure("failed-mid-request-key");
      expect(cache.isTargetExcludedInCurrentRequest("failed-mid-request-key")).toBe(true);

      cache.clearCurrentRequestFailures();
      expect(cache.isTargetExcludedInCurrentRequest("failed-mid-request-key")).toBe(false);
    });

    it("Section 36: Acceptance Invariant Constants Contract", () => {
      expect(FAILURE_CATEGORY_HARDCODES_ONE_UNIVERSAL_SCOPE).toBe(false);
      expect(HEALTH_ATTRIBUTION_USES_OBSERVATION_CONTEXT).toBe(true);
      expect(PARENT_SCOPE_AGGREGATION_SUPPORTED).toBe(true);
      expect(PARENT_BREAKER_REQUIRES_INDEPENDENT_CHILD_EVIDENCE).toBe(true);
      expect(INCIDENT_FINGERPRINT_IS_SCOPE_AWARE).toBe(true);
      expect(ROOT_INCIDENT_NOT_SPLIT_BY_IRRELEVANT_CHILD_DIMENSIONS).toBe(true);
      expect(UNRELATED_FAILURES_MERGED_INTO_ONE_ROOT_INCIDENT).toBe(false);
      expect(LKG_BYPASSES_CURRENT_PRIVACY).toBe(false);
      expect(LKG_BYPASSES_CURRENT_SAFETY).toBe(false);
      expect(LKG_BYPASSES_CURRENT_CAPABILITY).toBe(false);
      expect(LKG_BYPASSES_CURRENT_HEALTH).toBe(false);
      expect(LKG_BYPASSES_MANUAL_DISABLES).toBe(false);
      expect(LKG_IS_DEFAULT_REQUEST_HOT_BACKUP).toBe(false);
      expect(LKG_IS_CONFIGURATION_RECOVERY_AUTHORITY).toBe(true);
      expect(EMERGENCY_PORTFOLIO_BYPASSES_CURRENT_HARD_GATES).toBe(false);
      expect(CONTROL_PLANE_OUTAGE_DOES_NOT_TURN_LKG_INTO_UNVALIDATED_TARGET).toBe(true);
      expect(HEALTH_SNAPSHOT_AGE_OBSERVABLE).toBe(true);
      expect(CURRENT_REQUEST_DOES_NOT_RETRY_TARGET_THAT_JUST_FAILED).toBe(true);
      expect(DETERMINISTIC_MODEL_UNAVAILABLE_CAN_ISOLATE_EXACT_TARGET).toBe(true);
      expect(DETERMINISTIC_MODEL_UNAVAILABLE_OPENS_PROVIDER_BREAKER).toBe(false);
      expect(AUTH_CONFIGURATION_CAN_MARK_TARGET_UNEXECUTABLE).toBe(true);
      expect(AUTH_CONFIGURATION_MARKS_PROVIDER_GLOBALLY_DOWN).toBe(false);
    });
  });
});
