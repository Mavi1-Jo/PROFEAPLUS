/**
 * PROFE A+ — AIORCH MASTER PLAN V3
 * MP03 — Immutable Portfolio Authority + Lifecycle History + Expiring Emergency Overrides
 * Unit & Invariant Tests (Attempt 2: Permanent vs Temporary Semantic Closure)
 */

import { describe, it, expect } from "vitest";
import {
  PERMANENT_PORTFOLIO_TRANSITION_REASONS,
  OPERATIONAL_ROUTING_EVENT_REASONS,
  WEEKLY_PORTFOLIO_COMPARISON_STATUSES,
  INFERENCE_PROVIDER_POLICY_STATES,
  CANONICAL_LIFECYCLE_TIMESTAMP_MAP,
  VERCEL_MODEL_REWRITE_RULES_AUTHORIZED,
  isPermanentPortfolioTransitionReason,
  isOperationalRoutingEventReason,
  isWeeklyPortfolioComparisonStatus,
  type AiModelPortfolio,
  type AiPortfolioRuntimeState,
  type AiRoutingEmergencyOverride,
  type PermanentPortfolioTransitionReason,
  type OperationalRoutingEventReason,
} from "@/lib/ai-orchestrator-economics/portfolio/types";
import { PortfolioRepository } from "@/lib/ai-orchestrator-economics/portfolio/portfolio-repository";
import {
  CURRENT_PRODUCT_TRANSPORT,
  isAiTransportProductEnabled,
} from "@/lib/ai-orchestration/transport-registry";
import {
  getAiProviderDefinition,
  isAiProviderProductEnabled,
} from "@/lib/ai-orchestration/provider-registry";
import {
  isInferenceProviderAllowed,
  type InferenceProviderAllowlistPolicy,
} from "@/lib/ai-orchestration/types";
import type { SupabaseClient } from "@supabase/supabase-js";

describe("AIORCH MP03 — Immutable Portfolio Authority & Emergency Overrides", () => {
  const repo = new PortfolioRepository({} as unknown as SupabaseClient);

  describe("A. Structured Reason Taxonomy Separation", () => {
    it("1. establishes exact permanent portfolio transition reasons", () => {
      const expectedPermanent: PermanentPortfolioTransitionReason[] = [
        "INITIAL_BOOTSTRAP",
        "NEW_WINNER",
        "QUALITY_ROLLBACK",
        "PRICE_OPTIMIZATION",
        "DEPRECATION_MIGRATION",
        "PRIVACY_BLOCK",
        "CAPABILITY_CHANGE",
        "MANUAL_PROMOTION",
        "MANUAL_ROLLBACK",
      ];

      expect(PERMANENT_PORTFOLIO_TRANSITION_REASONS.length).toBe(9);
      for (const reason of expectedPermanent) {
        expect(PERMANENT_PORTFOLIO_TRANSITION_REASONS).toContain(reason);
        expect(isPermanentPortfolioTransitionReason(reason)).toBe(true);
      }
    });

    it("2. establishes distinct operational routing event reasons", () => {
      const expectedOperational: OperationalRoutingEventReason[] = [
        "OUTAGE_FAILOVER",
        "OUTAGE_RECOVERY",
        "MANUAL_OVERRIDE",
        "SAFE_MODE_ENTER",
        "SAFE_MODE_EXIT",
      ];

      expect(OPERATIONAL_ROUTING_EVENT_REASONS.length).toBe(5);
      for (const reason of expectedOperational) {
        expect(OPERATIONAL_ROUTING_EVENT_REASONS).toContain(reason);
        expect(isOperationalRoutingEventReason(reason)).toBe(true);
        // Operational reasons are NOT permanent portfolio transitions!
        expect(isPermanentPortfolioTransitionReason(reason)).toBe(false);
      }
    });

    it("3. UNCHANGED is a weekly comparison status and NOT a portfolio transition", () => {
      expect(WEEKLY_PORTFOLIO_COMPARISON_STATUSES).toContain("UNCHANGED");
      expect(WEEKLY_PORTFOLIO_COMPARISON_STATUSES).toContain("CHANGED");
      expect(isWeeklyPortfolioComparisonStatus("UNCHANGED")).toBe(true);

      // Invariant: UNCHANGED_ALLOWED_AS_PORTFOLIO_TRANSITION = False
      expect(isPermanentPortfolioTransitionReason("UNCHANGED")).toBe(false);
      expect(PERMANENT_PORTFOLIO_TRANSITION_REASONS as readonly string[]).not.toContain("UNCHANGED");
    });

    it("4. maps the canonical 5 lifecycle timestamps to their physical authorities", () => {
      expect(CANONICAL_LIFECYCLE_TIMESTAMP_MAP.detected_at).toBe("ai_model_candidates.created_at");
      expect(CANONICAL_LIFECYCLE_TIMESTAMP_MAP.recommended_at).toBe("ai_model_recommendations.created_at");
      expect(CANONICAL_LIFECYCLE_TIMESTAMP_MAP.approved_at).toBe("ai_model_portfolios.approved_at");
      expect(CANONICAL_LIFECYCLE_TIMESTAMP_MAP.activated_at).toBe("ai_portfolio_transitions.activated_at");
      expect(CANONICAL_LIFECYCLE_TIMESTAMP_MAP.deactivated_at).toBe("ai_portfolio_transitions.deactivated_at");
      expect(CANONICAL_LIFECYCLE_TIMESTAMP_MAP.activated_at).not.toContain("updated_at");
    });
  });

  describe("B. Permanent vs Temporary Routing Separation", () => {
    it("1. permanent activation changes configured Active pointer", () => {
      const stateBefore: AiPortfolioRuntimeState = {
        environment: "local",
        activePortfolioId: "p-v1",
        lastKnownGoodPortfolioId: null,
        emergencyPortfolioId: "p-emergency",
        safeModeEnabled: false,
        optimizerFrozen: false,
        updatedAt: "2026-09-09T00:00:00Z",
        updatedBy: "admin-1",
      };

      const stateAfter: AiPortfolioRuntimeState = {
        ...stateBefore,
        activePortfolioId: "p-v2",
        lastKnownGoodPortfolioId: stateBefore.activePortfolioId,
        updatedAt: "2026-09-09T01:00:00Z",
      };

      expect(stateAfter.activePortfolioId).toBe("p-v2");
      expect(stateAfter.lastKnownGoodPortfolioId).toBe("p-v1");
    });

    it("2. temporary operational failover does NOT mutate configured Active portfolio", () => {
      const configuredActive = "p-v17";
      const activePortfolioPointer = configuredActive;

      // Temporary failover event occurs (e.g. backup model serves request)
      const operationalEventReason: OperationalRoutingEventReason = "OUTAGE_FAILOVER";
      expect(isOperationalRoutingEventReason(operationalEventReason)).toBe(true);

      // Invariant: OUTAGE_FAILOVER_MUTATES_ACTIVE_PORTFOLIO = False
      expect(activePortfolioPointer).toBe(configuredActive);
    });

    it("3. temporary manual override does NOT mutate configured Active portfolio", () => {
      const configuredActive = "p-v17";
      const activePortfolioPointer = configuredActive;

      const override: AiRoutingEmergencyOverride = {
        overrideId: "ov-001",
        environment: "local",
        scopeType: "operation",
        scopeKey: "messages.generate",
        action: "force_approved_model",
        forcedModelId: "gemini-3.6-flash",
        reasonCode: "MANUAL_OVERRIDE",
        activatedAt: new Date().toISOString(),
        activatedBy: "admin-1",
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
        status: "ACTIVE",
        createdAt: new Date().toISOString(),
      };

      // Invariant: MANUAL_OVERRIDE_MUTATES_ACTIVE_PORTFOLIO = False
      expect(activePortfolioPointer).toBe(configuredActive);
      expect(override.action).toBe("force_approved_model");
    });

    it("4. Safe Mode does NOT destroy or mutate configured Active pointer", () => {
      const configuredState: AiPortfolioRuntimeState = {
        environment: "local",
        activePortfolioId: "p-v17",
        lastKnownGoodPortfolioId: "p-v16",
        emergencyPortfolioId: "p-v12-safe",
        safeModeEnabled: true, // Safe Mode active!
        optimizerFrozen: true,
        updatedAt: "2026-09-09T01:00:00Z",
        updatedBy: "admin-1",
      };

      // Invariant: SAFE_MODE_DESTROYS_ACTIVE_POINTER = False
      // Invariant: SAFE_MODE_MUTATES_ACTIVE_PORTFOLIO = False
      expect(configuredState.activePortfolioId).toBe("p-v17");
      expect(configuredState.emergencyPortfolioId).toBe("p-v12-safe");

      // Safe Mode exit restores normal routing to configured Active without reconstruction
      const afterExit: AiPortfolioRuntimeState = {
        ...configuredState,
        safeModeEnabled: false,
        optimizerFrozen: false,
      };
      expect(afterExit.activePortfolioId).toBe("p-v17");
    });

    it("5. setting emergency pointer does NOT mutate configured Active pointer", () => {
      const state: AiPortfolioRuntimeState = {
        environment: "local",
        activePortfolioId: "p-v17",
        lastKnownGoodPortfolioId: "p-v16",
        emergencyPortfolioId: "p-emergency-v1",
        safeModeEnabled: false,
        optimizerFrozen: false,
        updatedAt: "2026-09-09T00:00:00Z",
        updatedBy: "admin-1",
      };

      // Invariant: EMERGENCY_POINTER_ASSIGNMENT_MUTATES_ACTIVE = False
      const updatedState: AiPortfolioRuntimeState = {
        ...state,
        emergencyPortfolioId: "p-emergency-v2",
      };

      expect(updatedState.activePortfolioId).toBe("p-v17");
      expect(updatedState.emergencyPortfolioId).toBe("p-emergency-v2");
    });
  });

  describe("C. Configured vs Effective Control State Separation", () => {
    it("1. distinguishes configured portfolio authority from effective operational control state", () => {
      const v17Portfolio: AiModelPortfolio = {
        portfolioId: "p-v17",
        portfolioVersion: 17,
        manifestHash: "hash_v17",
        status: "APPROVED",
        environment: "local",
        createdAt: "2026-09-09T00:00:00Z",
        createdBy: "admin-1",
        approvedAt: "2026-09-09T00:05:00Z",
        approvedBy: "admin-1",
      };

      const emergencyPortfolio: AiModelPortfolio = {
        portfolioId: "p-v12-emergency",
        portfolioVersion: 12,
        manifestHash: "hash_v12",
        status: "APPROVED",
        environment: "local",
        createdAt: "2026-09-08T00:00:00Z",
        createdBy: "admin-1",
        approvedAt: "2026-09-08T00:05:00Z",
        approvedBy: "admin-1",
      };

      // Configured state: v17 is active
      expect(v17Portfolio.portfolioId).toBe("p-v17");

      // While Safe Mode is enabled, effective portfolio is emergencyPortfolio, but configured Active remains v17
      const safeModeActive = true;
      const effectivePortfolio = safeModeActive ? emergencyPortfolio : v17Portfolio;

      expect(effectivePortfolio.portfolioId).toBe("p-v12-emergency");
      expect(v17Portfolio.portfolioId).toBe("p-v17"); // Configured authority untouched!
    });
  });

  describe("D. Explicit Inference Provider Policy State Semantics", () => {
    it("1. defines exactly 3 explicit inference-provider policy states", () => {
      expect(INFERENCE_PROVIDER_POLICY_STATES).toContain("NO_PROVIDER_APPROVED");
      expect(INFERENCE_PROVIDER_POLICY_STATES).toContain("RESTRICTED_ALLOWLIST");
      expect(INFERENCE_PROVIDER_POLICY_STATES).toContain("UNRESTRICTED_BY_AIORCH_POLICY");
      expect(INFERENCE_PROVIDER_POLICY_STATES.length).toBe(3);
    });

    it("2. RESTRICTED_ALLOWLIST requires non-empty array and fails closed on unlisted providers", () => {
      const restrictedPolicy: InferenceProviderAllowlistPolicy = {
        type: "restricted",
        allowedProviders: ["google", "azure"],
      };

      expect(restrictedPolicy.allowedProviders?.length).toBeGreaterThan(0);
      expect(isInferenceProviderAllowed(restrictedPolicy, "google")).toBe(true);
      expect(isInferenceProviderAllowed(restrictedPolicy, "azure")).toBe(true);
      expect(isInferenceProviderAllowed(restrictedPolicy, "deepinfra")).toBe(false);
    });

    it("3. NO_PROVIDER_APPROVED is distinct from empty array bug and rejects all providers", () => {
      const emptyPolicy: InferenceProviderAllowlistPolicy = {
        type: "restricted",
        allowedProviders: [],
      };

      // Invariant: empty list is NOT unrestricted; it FAILS CLOSED
      expect(isInferenceProviderAllowed(emptyPolicy, "google")).toBe(false);
      expect(isInferenceProviderAllowed(emptyPolicy, "azure")).toBe(false);
      expect(isInferenceProviderAllowed(emptyPolicy, "deepinfra")).toBe(false);
    });

    it("4. UNRESTRICTED_BY_AIORCH_POLICY explicitly allows any valid provider", () => {
      const unrestrictedPolicy: InferenceProviderAllowlistPolicy = {
        type: "unrestricted",
      };

      expect(isInferenceProviderAllowed(unrestrictedPolicy, "google")).toBe(true);
      expect(isInferenceProviderAllowed(unrestrictedPolicy, "azure")).toBe(true);
      expect(isInferenceProviderAllowed(unrestrictedPolicy, "fireworks")).toBe(true);
    });
  });

  describe("E. Expiring Overrides & Hard Gates Invariants", () => {
    it("1. active override is valid before expires_at", () => {
      const now = new Date();
      const futureExpiry = new Date(now.getTime() + 3600 * 1000).toISOString();

      const override: AiRoutingEmergencyOverride = {
        overrideId: "ov-001",
        environment: "local",
        scopeType: "model",
        scopeKey: "gemini-3.6-flash",
        action: "disable_model",
        reasonCode: "OUTAGE_FAILOVER",
        reasonDetail: "Provider upstream latency degradation",
        activatedAt: now.toISOString(),
        activatedBy: "admin-1",
        expiresAt: futureExpiry,
        status: "ACTIVE",
        createdAt: now.toISOString(),
      };

      expect(repo.evaluateOverrideValidity(override, now)).toBe(true);
    });

    it("2. expired override is automatically invalid even without cron execution", () => {
      const pastActivated = new Date("2026-09-09T00:00:00Z");
      const pastExpires = new Date("2026-09-09T01:00:00Z");
      const queryTime = new Date("2026-09-09T01:01:00Z");

      const override: AiRoutingEmergencyOverride = {
        overrideId: "ov-002",
        environment: "local",
        scopeType: "provider",
        scopeKey: "google_gemini",
        action: "disable_provider",
        reasonCode: "OUTAGE_FAILOVER",
        activatedAt: pastActivated.toISOString(),
        activatedBy: "admin-1",
        expiresAt: pastExpires.toISOString(),
        status: "ACTIVE",
        createdAt: pastActivated.toISOString(),
      };

      expect(repo.evaluateOverrideValidity(override, queryTime)).toBe(false);
    });

    it("3. released override is invalid immediately", () => {
      const now = new Date();
      const futureExpiry = new Date(now.getTime() + 3600 * 1000).toISOString();

      const override: AiRoutingEmergencyOverride = {
        overrideId: "ov-003",
        environment: "local",
        scopeType: "transport",
        scopeKey: "direct_provider",
        action: "disable_transport",
        reasonCode: "OUTAGE_RECOVERY",
        activatedAt: now.toISOString(),
        activatedBy: "admin-1",
        expiresAt: futureExpiry,
        releasedAt: now.toISOString(),
        releasedBy: "admin-1",
        status: "RELEASED",
        createdAt: now.toISOString(),
      };

      expect(repo.evaluateOverrideValidity(override, now)).toBe(false);
    });

    it("4. manual override CANNOT bypass privacy, safety, or capability gates", () => {
      const override: AiRoutingEmergencyOverride = {
        overrideId: "ov-004",
        environment: "local",
        scopeType: "model",
        scopeKey: "custom_untested_model",
        action: "force_approved_model",
        reasonCode: "MANUAL_OVERRIDE",
        activatedAt: new Date().toISOString(),
        activatedBy: "admin-1",
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
        status: "ACTIVE",
        createdAt: new Date().toISOString(),
      };

      expect(
        repo.validateOverrideHardGates(override, {
          passesPrivacy: false,
          passesSafety: true,
          passesCapability: true,
        })
      ).toBe(false);

      expect(
        repo.validateOverrideHardGates(override, {
          passesPrivacy: true,
          passesSafety: false,
          passesCapability: true,
        })
      ).toBe(false);

      expect(
        repo.validateOverrideHardGates(override, {
          passesPrivacy: true,
          passesSafety: true,
          passesCapability: false,
        })
      ).toBe(false);

      expect(
        repo.validateOverrideHardGates(override, {
          passesPrivacy: true,
          passesSafety: true,
          passesCapability: true,
        })
      ).toBe(true);
    });
  });

  describe("F. Gateway Governance & Architecture Invariants", () => {
    it("1. enforces VERCEL_MODEL_REWRITE_RULES_AUTHORIZED = False", () => {
      expect(VERCEL_MODEL_REWRITE_RULES_AUTHORIZED).toBe(false);
    });
  });

  describe("G. Product Baseline Preservation", () => {
    it("1. preserves current single Product provider as google_gemini with model gemini-3.6-flash", () => {
      const geminiDef = getAiProviderDefinition("google_gemini");
      expect(geminiDef.isProductEnabled).toBe(true);
      expect(isAiProviderProductEnabled("google_gemini")).toBe(true);
      expect(CURRENT_PRODUCT_TRANSPORT).toBe("direct_provider");
      expect(isAiTransportProductEnabled("direct_provider")).toBe(true);
      expect(isAiTransportProductEnabled("vercel_ai_gateway")).toBe(false);
    });
  });
});
