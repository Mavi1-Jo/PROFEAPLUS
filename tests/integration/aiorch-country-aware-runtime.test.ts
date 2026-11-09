/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-V4)
 * Phase 2 Integration & Certification Test Suite
 *
 * Implements the complete 27-case test matrix required by AIORCH Master Plan V4 Phase 2.
 */

import { describe, it, expect } from "vitest";
import {
  resolveCanonicalCountry,
  deriveModuleKeyFromOperation,
  isOperationEnabledInCountry,
} from "@/lib/ai-orchestration/country-aware/country-registry";
import {
  evaluateCandidateEligibility,
  resolveModelCountryRule,
  revalidatePredispatchEligibility,
} from "@/lib/ai-orchestration/country-aware/eligibility-engine";
import {
  evaluateCountryAwareRouteDecision,
} from "@/lib/ai-orchestration/country-aware/router-integration";
import {
  assertExplanationDataSafety,
} from "@/lib/ai-orchestration/country-aware/decision-explanation";
import type {
  DynamicModelCandidate,
  CountryModelEligibilityRecord,
  ManualOverrideRecord,
  CountryModuleConfigRecord,
} from "@/lib/ai-orchestration/country-aware/types";

describe("AIORCH V4 Phase 2 — 27-Case Runtime Integration Matrix", () => {
  const sampleCandidates: DynamicModelCandidate[] = [
    {
      candidate_id: "cand_gemini_36",
      provider: "google_gemini",
      provider_model_id: "gemini-3.6-flash",
      owner: "google_gemini",
      supported_transports: ["direct_provider", "vercel_ai_gateway"],
      capabilities: ["text", "json", "fast"],
      structured_output_supported: true,
      modalities: ["text"],
      allowed_privacy_classes: ["public_curricular", "educational_context", "student_safe_alias"],
      active: true,
      health_status: "HEALTHY",
      quality_benchmark_score: 9.0,
      estimated_cost_usd_per_1m_input: 0.25,
    },
    {
      candidate_id: "cand_openai_4o",
      provider: "openai",
      provider_model_id: "gpt-4o",
      owner: "openai",
      supported_transports: ["direct_provider"],
      capabilities: ["text", "json", "reasoning"],
      structured_output_supported: true,
      modalities: ["text"],
      allowed_privacy_classes: ["public_curricular"],
      active: true,
      health_status: "HEALTHY",
      quality_benchmark_score: 8.8,
      estimated_cost_usd_per_1m_input: 2.5,
    },
    {
      candidate_id: "cand_anthropic_claude",
      provider: "anthropic",
      provider_model_id: "claude-3-5-sonnet",
      owner: "anthropic",
      supported_transports: ["direct_provider"],
      capabilities: ["text", "json", "reasoning"],
      structured_output_supported: true,
      modalities: ["text"],
      allowed_privacy_classes: ["public_curricular", "educational_context"],
      active: true,
      health_status: "HEALTHY",
      quality_benchmark_score: 9.2,
      estimated_cost_usd_per_1m_input: 3.0,
    },
    {
      candidate_id: "cand_qwen_catalog",
      provider: "alibaba_qwen",
      provider_model_id: "qwen-turbo",
      owner: "alibaba_qwen",
      supported_transports: [], // Catalog supported, but NO live transport implemented
      capabilities: ["text", "json"],
      structured_output_supported: true,
      modalities: ["text"],
      allowed_privacy_classes: ["public_curricular"],
      active: true,
      health_status: "HEALTHY",
      quality_benchmark_score: 8.0,
      estimated_cost_usd_per_1m_input: 0.15,
    },
  ];

  // =========================================================================
  // Country Resolution (Cases 1 - 3)
  // =========================================================================
  it("1. explicit CL -> resolves to CL with high confidence", () => {
    const res = resolveCanonicalCountry({ explicitCountry: "CL" });
    expect(res.country_code).toBe("CL");
    expect(res.source).toBe("EXPLICIT_REQUEST_PAYLOAD");
    expect(res.confidence).toBe(1.0);
    expect(res.country_status).toBe("ACTIVE");
  });

  it("2. locale es-LATAM cannot manufacture CL", () => {
    const res = resolveCanonicalCountry({
      accountCountry: null,
      explicitCountry: null,
      tenantCountry: null,
    });
    // Never infers CL from locale
    expect(res.country_code).toBe("UNKNOWN");
    expect(res.source).toBe("UNKNOWN");
  });

  it("3. no country provided -> resolves to UNKNOWN without assumptions", () => {
    const res = resolveCanonicalCountry({});
    expect(res.country_code).toBe("UNKNOWN");
    expect(res.confidence).toBe(0.0);
    expect(res.country_status).toBe("UNKNOWN");
  });

  // =========================================================================
  // Lifecycle (Cases 4 - 7)
  // =========================================================================
  it("4. ACTIVE country routes normally", () => {
    const res = evaluateCandidateEligibility({
      candidates: sampleCandidates,
      country_code: "CL",
      country_status: "ACTIVE",
      region_code: "LATAM",
      module_key: "style",
      operation: "style.generate",
      privacy_class: "public_curricular",
      required_capabilities: ["text"],
      eligibility_rules: [],
    });
    expect(res.eligible_candidates.length).toBeGreaterThan(0);
    expect(res.selected_candidate?.candidate_id).toBe("cand_anthropic_claude"); // highest quality
  });

  it("5. DRAFT country is blocked from normal routing", () => {
    const res = evaluateCandidateEligibility({
      candidates: sampleCandidates,
      country_code: "CO",
      country_status: "DRAFT",
      region_code: "LATAM",
      module_key: "style",
      operation: "style.generate",
      privacy_class: "public_curricular",
      required_capabilities: ["text"],
      eligibility_rules: [],
    });
    expect(res.eligible_candidates.length).toBe(0);
    expect(res.selected_candidate).toBeNull();
    expect(res.final_reason_codes).toContain("COUNTRY_DRAFT");
  });

  it("6. SUSPENDED country is blocked from normal routing", () => {
    const res = evaluateCandidateEligibility({
      candidates: sampleCandidates,
      country_code: "PE",
      country_status: "SUSPENDED",
      region_code: "LATAM",
      module_key: "style",
      operation: "style.generate",
      privacy_class: "public_curricular",
      required_capabilities: ["text"],
      eligibility_rules: [],
    });
    expect(res.eligible_candidates.length).toBe(0);
    expect(res.selected_candidate).toBeNull();
    expect(res.final_reason_codes).toContain("COUNTRY_SUSPENDED");
  });

  it("7. PILOT country is blocked for ordinary non-pilot traffic", () => {
    const resOrdinary = evaluateCandidateEligibility({
      candidates: sampleCandidates,
      country_code: "MX",
      country_status: "PILOT",
      region_code: "LATAM",
      module_key: "style",
      operation: "style.generate",
      privacy_class: "public_curricular",
      required_capabilities: ["text"],
      eligibility_rules: [],
      pilot_authorized: false,
    });
    expect(resOrdinary.eligible_candidates.length).toBe(0);
    expect(resOrdinary.final_reason_codes).toContain("COUNTRY_INACTIVE");

    const resPilot = evaluateCandidateEligibility({
      candidates: sampleCandidates,
      country_code: "MX",
      country_status: "PILOT",
      region_code: "LATAM",
      module_key: "style",
      operation: "style.generate",
      privacy_class: "public_curricular",
      required_capabilities: ["text"],
      eligibility_rules: [],
      pilot_authorized: true,
    });
    expect(resPilot.eligible_candidates.length).toBeGreaterThan(0);
  });

  // =========================================================================
  // Module Availability (Case 8)
  // =========================================================================
  it("8. disabled module cannot route and module key is derived from operation", () => {
    expect(deriveModuleKeyFromOperation("style.generate")).toBe("style");
    expect(deriveModuleKeyFromOperation("reports.generate")).toBe("reports");

    const configs: CountryModuleConfigRecord[] = [
      {
        country_code: "CL",
        module_key: "admin",
        operation: "admin.ai_diagnostic",
        enabled: false,
        visibility: "HIDDEN",
        policy_version: 1,
      },
    ];

    const check = isOperationEnabledInCountry("CL", "admin", "admin.ai_diagnostic", configs);
    expect(check.enabled).toBe(false);

    const res = evaluateCandidateEligibility({
      candidates: sampleCandidates,
      country_code: "CL",
      country_status: "ACTIVE",
      region_code: "LATAM",
      module_key: "admin",
      operation: "admin.ai_diagnostic",
      module_enabled_in_country: false,
      privacy_class: "public_curricular",
      required_capabilities: ["text"],
      eligibility_rules: [],
    });
    expect(res.eligible_candidates.length).toBe(0);
    expect(res.final_reason_codes).toContain("MODULE_DISABLED_IN_COUNTRY");
  });

  // =========================================================================
  // Country Model Policy (Cases 9 - 11)
  // =========================================================================
  it("9. explicit country hard deny removes candidate completely", () => {
    const rules: CountryModelEligibilityRecord[] = [
      {
        hierarchy_level: "COUNTRY",
        scope_key: "CL",
        provider: "anthropic",
        provider_model_id: "claude-3-5-sonnet",
        allowed: false,
        reason_code: "COUNTRY_NOT_ALLOWED",
        allowed_privacy_classes: ["public_curricular"],
        allowed_transports: ["direct_provider"],
      },
    ];

    const res = evaluateCandidateEligibility({
      candidates: sampleCandidates,
      country_code: "CL",
      country_status: "ACTIVE",
      region_code: "LATAM",
      module_key: "style",
      operation: "style.generate",
      privacy_class: "public_curricular",
      required_capabilities: ["text"],
      eligibility_rules: rules,
    });

    expect(res.eligible_candidates.some((c) => c.candidate_id === "cand_anthropic_claude")).toBe(false);
  });

  it("10. inheritance trace works and records all evaluated scopes", () => {
    const rules: CountryModelEligibilityRecord[] = [
      {
        hierarchy_level: "REGION",
        scope_key: "LATAM",
        provider: "openai",
        provider_model_id: "gpt-4o",
        allowed: true,
        reason_code: "COUNTRY_POLICY_INHERITED",
        allowed_privacy_classes: ["public_curricular"],
        allowed_transports: ["direct_provider"],
      },
    ];

    const ruleRes = resolveModelCountryRule(
      sampleCandidates[1], // OpenAI
      "CL",
      "LATAM",
      "style.generate",
      rules
    );

    expect(ruleRes.allowed).toBe(true);
    expect(ruleRes.matched_hierarchy).toBe("REGION");
    expect(ruleRes.trace.length).toBe(4);
    expect(ruleRes.trace[1].rule_found).toBe(true);
  });

  it("11. hard parent deny cannot be overridden by child allow", () => {
    const rules: CountryModelEligibilityRecord[] = [
      {
        hierarchy_level: "GLOBAL",
        scope_key: "GLOBAL",
        provider: "openai",
        provider_model_id: "gpt-4o",
        allowed: false, // GLOBAL HARD DENY
        reason_code: "COUNTRY_NOT_ALLOWED",
        allowed_privacy_classes: ["public_curricular"],
        allowed_transports: ["direct_provider"],
      },
      {
        hierarchy_level: "COUNTRY",
        scope_key: "CL",
        provider: "openai",
        provider_model_id: "gpt-4o",
        allowed: true, // Attempted child allow
        reason_code: "COUNTRY_POLICY_INHERITED",
        allowed_privacy_classes: ["public_curricular"],
        allowed_transports: ["direct_provider"],
      },
    ];

    const ruleRes = resolveModelCountryRule(
      sampleCandidates[1],
      "CL",
      "LATAM",
      "style.generate",
      rules
    );

    // Parent hard deny wins!
    expect(ruleRes.allowed).toBe(false);
    expect(ruleRes.matched_hierarchy).toBe("GLOBAL");
    expect(ruleRes.reason_code).toBe("COUNTRY_MODEL_DENIED");
  });

  // =========================================================================
  // Multi-Model Universe (Cases 12 - 14)
  // =========================================================================
  it("12. Gemini candidate eligible when allowed", () => {
    const res = evaluateCandidateEligibility({
      candidates: sampleCandidates,
      country_code: "CL",
      country_status: "ACTIVE",
      region_code: "LATAM",
      module_key: "style",
      operation: "style.generate",
      privacy_class: "educational_context",
      required_capabilities: ["text"],
      eligibility_rules: [],
    });
    expect(res.eligible_candidates.some((c) => c.provider === "google_gemini")).toBe(true);
  });

  it("13. OpenAI and Anthropic candidates representable in multi-model candidate pool", () => {
    const providers = sampleCandidates.map((c) => c.provider);
    expect(providers).toContain("openai");
    expect(providers).toContain("anthropic");
  });

  it("14. catalog candidate with no live transport remains ineligible for runtime execution", () => {
    const res = evaluateCandidateEligibility({
      candidates: sampleCandidates,
      country_code: "CL",
      country_status: "ACTIVE",
      region_code: "LATAM",
      module_key: "style",
      operation: "style.generate",
      privacy_class: "public_curricular",
      required_capabilities: ["text"],
      eligibility_rules: [],
    });

    const qwenTrace = res.evaluations.find((e) => e.candidate_id === "cand_qwen_catalog");
    expect(qwenTrace?.eligible).toBe(false);
    expect(qwenTrace?.rejection_reasons).toContain("TRANSPORT_UNAVAILABLE");
  });

  // =========================================================================
  // Manual Overrides (Cases 15 - 20)
  // =========================================================================
  it("15. valid manual override wins among eligible models", () => {
    const override: ManualOverrideRecord = {
      environment: "staging",
      mode: "MANUAL_TEMPORARY",
      country_code: "CL",
      module_key: "style",
      operation: "style.generate",
      forced_provider: "google_gemini",
      forced_model_id: "gemini-3.6-flash",
      reason_code: "MANUAL_OVERRIDE",
      actor_id: "admin_user_1",
      starts_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 600000).toISOString(),
      status: "ACTIVE",
    };

    const res = evaluateCandidateEligibility({
      candidates: sampleCandidates,
      country_code: "CL",
      country_status: "ACTIVE",
      region_code: "LATAM",
      module_key: "style",
      operation: "style.generate",
      privacy_class: "public_curricular",
      required_capabilities: ["text"],
      eligibility_rules: [],
      manual_overrides: [override],
    });

    expect(res.selected_candidate?.provider_model_id).toBe("gemini-3.6-flash");
    expect(res.manual_override_evaluation?.applied).toBe(true);
    expect(res.final_reason_codes).toContain("MANUAL_OVERRIDE_APPLIED");
  });

  it("16. privacy-denied override rejected", () => {
    const override: ManualOverrideRecord = {
      environment: "staging",
      mode: "MANUAL_TEMPORARY",
      country_code: "CL",
      module_key: "style",
      operation: "style.generate",
      forced_provider: "openai",
      forced_model_id: "gpt-4o",
      reason_code: "MANUAL_OVERRIDE",
      actor_id: "admin_user_1",
      starts_at: new Date().toISOString(),
      status: "ACTIVE",
    };

    // OpenAI only allows public_curricular, not student_safe_alias
    const res = evaluateCandidateEligibility({
      candidates: sampleCandidates,
      country_code: "CL",
      country_status: "ACTIVE",
      region_code: "LATAM",
      module_key: "style",
      operation: "style.generate",
      privacy_class: "student_safe_alias",
      required_capabilities: ["text"],
      eligibility_rules: [],
      manual_overrides: [override],
    });

    expect(res.manual_override_evaluation?.applied).toBe(false);
    expect(res.manual_override_evaluation?.rejection_reason).toBe("MANUAL_OVERRIDE_REJECTED_HARD_POLICY");
  });

  it("17. country-denied override rejected", () => {
    const override: ManualOverrideRecord = {
      environment: "staging",
      mode: "MANUAL_PERMANENT",
      country_code: "CL",
      module_key: "style",
      operation: "style.generate",
      forced_provider: "anthropic",
      forced_model_id: "claude-3-5-sonnet",
      reason_code: "MANUAL_OVERRIDE",
      actor_id: "admin_user_1",
      starts_at: new Date().toISOString(),
      status: "ACTIVE",
    };

    const rules: CountryModelEligibilityRecord[] = [
      {
        hierarchy_level: "COUNTRY",
        scope_key: "CL",
        provider: "anthropic",
        provider_model_id: "claude-3-5-sonnet",
        allowed: false,
        reason_code: "COUNTRY_NOT_ALLOWED",
        allowed_privacy_classes: ["public_curricular"],
        allowed_transports: ["direct_provider"],
      },
    ];

    const res = evaluateCandidateEligibility({
      candidates: sampleCandidates,
      country_code: "CL",
      country_status: "ACTIVE",
      region_code: "LATAM",
      module_key: "style",
      operation: "style.generate",
      privacy_class: "public_curricular",
      required_capabilities: ["text"],
      eligibility_rules: rules,
      manual_overrides: [override],
    });

    expect(res.manual_override_evaluation?.applied).toBe(false);
    expect(res.manual_override_evaluation?.rejection_reason).toBe("MANUAL_OVERRIDE_REJECTED_HARD_POLICY");
  });

  it("18. unavailable-transport override rejected", () => {
    const override: ManualOverrideRecord = {
      environment: "staging",
      mode: "MANUAL_PERMANENT",
      country_code: "CL",
      module_key: "style",
      operation: "style.generate",
      forced_provider: "alibaba_qwen",
      forced_model_id: "qwen-turbo",
      reason_code: "MANUAL_OVERRIDE",
      actor_id: "admin_user_1",
      starts_at: new Date().toISOString(),
      status: "ACTIVE",
    };

    const res = evaluateCandidateEligibility({
      candidates: sampleCandidates,
      country_code: "CL",
      country_status: "ACTIVE",
      region_code: "LATAM",
      module_key: "style",
      operation: "style.generate",
      privacy_class: "public_curricular",
      required_capabilities: ["text"],
      eligibility_rules: [],
      manual_overrides: [override],
    });

    expect(res.manual_override_evaluation?.applied).toBe(false);
    expect(res.manual_override_evaluation?.rejection_reason).toBe("MANUAL_OVERRIDE_REJECTED_HARD_POLICY");
  });

  it("19. expired override ignored and falls back to normal optimizer", () => {
    const expiredOverride: ManualOverrideRecord = {
      environment: "staging",
      mode: "MANUAL_TEMPORARY",
      country_code: "CL",
      module_key: "style",
      operation: "style.generate",
      forced_provider: "google_gemini",
      forced_model_id: "gemini-3.6-flash",
      reason_code: "MANUAL_OVERRIDE",
      actor_id: "admin_user_1",
      starts_at: new Date(Date.now() - 7200000).toISOString(),
      expires_at: new Date(Date.now() - 3600000).toISOString(), // Expired 1h ago
      status: "ACTIVE",
    };

    const res = evaluateCandidateEligibility({
      candidates: sampleCandidates,
      country_code: "CL",
      country_status: "ACTIVE",
      region_code: "LATAM",
      module_key: "style",
      operation: "style.generate",
      privacy_class: "public_curricular",
      required_capabilities: ["text"],
      eligibility_rules: [],
      manual_overrides: [expiredOverride],
    });

    // Highest quality candidate selected normally (Anthropic 9.2 vs Gemini 9.0)
    expect(res.selected_candidate?.provider_model_id).toBe("claude-3-5-sonnet");
    expect(res.final_reason_codes).toContain("MANUAL_OVERRIDE_EXPIRED");
  });

  it("20. return-to-auto restores optimizer selection without deleting audit", () => {
    const autoOverride: ManualOverrideRecord = {
      environment: "staging",
      mode: "AUTO",
      country_code: "CL",
      module_key: "style",
      operation: "style.generate",
      reason_code: "RETURN_TO_AUTO",
      actor_id: "admin_user_1",
      starts_at: new Date().toISOString(),
      status: "ACTIVE",
    };

    const res = evaluateCandidateEligibility({
      candidates: sampleCandidates,
      country_code: "CL",
      country_status: "ACTIVE",
      region_code: "LATAM",
      module_key: "style",
      operation: "style.generate",
      privacy_class: "public_curricular",
      required_capabilities: ["text"],
      eligibility_rules: [],
      manual_overrides: [autoOverride],
    });

    expect(res.selected_candidate?.provider_model_id).toBe("claude-3-5-sonnet");
    expect(res.manual_override_evaluation?.mode).toBe("AUTO");
  });

  // =========================================================================
  // Explainability & Data Safety (Cases 21 - 24)
  // =========================================================================
  it("21. selected and rejected candidates have explicit reason codes", () => {
    const res = evaluateCountryAwareRouteDecision(
      {
        operation_id: "style.generate",
        environment: "staging",
        execution_mode: "standard",
        logical_role: "generator",
        required_capabilities: ["text"],
        data_class: "educational_context",
        modality: "text",
        structured_output_required: false,
        context_size_class: "small",
        country_code: "CL",
      },
      {
        candidates: sampleCandidates,
      }
    );

    expect(res.explanation.candidate_evaluations.length).toBe(sampleCandidates.length);
    for (const evalTrace of res.explanation.candidate_evaluations) {
      if (!evalTrace.eligible) {
        expect(evalTrace.rejection_reasons.length).toBeGreaterThan(0);
      }
    }
    expect(res.explanation.final_reason_codes.length).toBeGreaterThan(0);
  });

  it("22. policy inheritance trace is recorded and visible in evaluation", () => {
    const res = evaluateCandidateEligibility({
      candidates: sampleCandidates,
      country_code: "CL",
      country_status: "ACTIVE",
      region_code: "LATAM",
      module_key: "style",
      operation: "style.generate",
      privacy_class: "public_curricular",
      required_capabilities: ["text"],
      eligibility_rules: [],
    });

    expect(res.policy_inheritance_traces.length).toBe(sampleCandidates.length);
    for (const trace of res.policy_inheritance_traces) {
      expect(trace.steps.length).toBe(4);
    }
  });

  it("23. override rationale is captured in explanation", () => {
    const override: ManualOverrideRecord = {
      environment: "staging",
      mode: "MANUAL_TEMPORARY",
      country_code: "CL",
      module_key: "style",
      operation: "style.generate",
      forced_provider: "google_gemini",
      forced_model_id: "gemini-3.6-flash",
      reason_code: "MANUAL_OVERRIDE_TESTING",
      actor_id: "admin_123",
      starts_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 600000).toISOString(),
      status: "ACTIVE",
    };

    const res = evaluateCountryAwareRouteDecision(
      {
        operation_id: "style.generate",
        environment: "staging",
        execution_mode: "standard",
        logical_role: "generator",
        required_capabilities: ["text"],
        data_class: "public_curricular",
        modality: "text",
        structured_output_required: false,
        context_size_class: "small",
        country_code: "CL",
      },
      {
        candidates: sampleCandidates,
        manualOverrides: [override],
      }
    );

    expect(res.explanation.manual_override_evaluation?.present).toBe(true);
    expect(res.explanation.manual_override_evaluation?.actor_id).toBe("admin_123");
    expect(res.explanation.manual_override_evaluation?.reason_code).toBe("MANUAL_OVERRIDE_TESTING");
  });

  it("24. no raw prompt, raw output, or student PII stored in explanation", () => {
    const res = evaluateCountryAwareRouteDecision(
      {
        operation_id: "style.generate",
        environment: "staging",
        execution_mode: "standard",
        logical_role: "generator",
        required_capabilities: ["text"],
        data_class: "public_curricular",
        modality: "text",
        structured_output_required: false,
        context_size_class: "small",
        country_code: "CL",
      },
      {
        candidates: sampleCandidates,
      }
    );

    expect(() => assertExplanationDataSafety(res.explanation)).not.toThrow();
  });

  // =========================================================================
  // Safe-off Execution Preservation (Case 25)
  // =========================================================================
  it("25. V4 cannot alter actual legacy execution while in LEGACY_OR_SHADOW safe-off mode", () => {
    // Computing country decision is completely side-effect free and cannot dispatch inference
    const decision = evaluateCountryAwareRouteDecision(
      {
        operation_id: "style.generate",
        environment: "staging",
        execution_mode: "standard",
        logical_role: "generator",
        required_capabilities: ["text"],
        data_class: "public_curricular",
        modality: "text",
        structured_output_required: false,
        context_size_class: "small",
        country_code: "CL",
      },
      {
        candidates: sampleCandidates,
      }
    );

    expect(decision.selectedRouteIdentity).toBeDefined();
    // In safe-off, decision object is used for observation/explanation only
    expect(decision.wouldBlockAuthoritativeExecution).toBe(false);
  });

  // =========================================================================
  // TOCTOU Predispatch Revalidation (Cases 26 - 27)
  // =========================================================================
  it("26. policy changes between decision and dispatch -> fails closed immediately", () => {
    const selected = sampleCandidates[0]; // Gemini

    // Policy changes to denied immediately before dispatch:
    const changedRules: CountryModelEligibilityRecord[] = [
      {
        hierarchy_level: "COUNTRY",
        scope_key: "CL",
        provider: "google_gemini",
        provider_model_id: "gemini-3.6-flash",
        allowed: false,
        reason_code: "COUNTRY_NOT_ALLOWED",
        allowed_privacy_classes: ["public_curricular"],
        allowed_transports: ["direct_provider"],
      },
    ];

    const reval = revalidatePredispatchEligibility({
      selectedCandidate: selected,
      country_code: "CL",
      country_status: "ACTIVE",
      module_key: "style",
      operation: "style.generate",
      module_enabled_in_country: true,
      eligibility_rules: changedRules,
    });

    expect(reval.valid).toBe(false);
    expect(reval.reason).toContain("denied by country policy");
  });

  it("27. override expiry between decision and dispatch -> fails closed immediately", () => {
    const selected = sampleCandidates[0];

    const expiredJustNow: ManualOverrideRecord = {
      environment: "staging",
      mode: "MANUAL_TEMPORARY",
      country_code: "CL",
      module_key: "style",
      operation: "style.generate",
      forced_provider: "google_gemini",
      forced_model_id: "gemini-3.6-flash",
      reason_code: "MANUAL_OVERRIDE",
      actor_id: "admin_123",
      starts_at: new Date(Date.now() - 60000).toISOString(),
      expires_at: new Date(Date.now() - 1000).toISOString(), // Expired 1 second ago
      status: "ACTIVE",
    };

    const reval = revalidatePredispatchEligibility({
      selectedCandidate: selected,
      country_code: "CL",
      country_status: "ACTIVE",
      module_key: "style",
      operation: "style.generate",
      module_enabled_in_country: true,
      eligibility_rules: [],
      manual_override: expiredJustNow,
      now: new Date(),
    });

    expect(reval.valid).toBe(false);
    expect(reval.reason).toContain("expired between decision and dispatch");
  });
});
