/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-V4)
 * Phase 1 Integration & Security Certification Test Suite
 *
 * Validates:
 * A. Active countries only normal visibility contract
 * B. DRAFT/PILOT do not appear as normal active markets
 * C. Module enablement per country
 * D. Country hard-deny removes candidate
 * E. Regional/global inheritance
 * F. Country does not directly select model
 * G. Privacy outranks manual override
 * H. Country deny outranks manual override
 * I. Chinese owners can be represented
 * J. Unknown/future model can enter catalog without router source branch
 * K. Gateway same-model-only authority preserved
 * L. Decision explanation contains candidate/rejection/selection reasons
 * M. No raw prompt/output/PII in explanation persistence
 */

import { describe, it, expect } from "vitest";
import {
  isValidCountryCode,
  getActiveCountriesForAdmin,
  getPrivilegedCountries,
  resolveCountryContext,
  isOperationEnabledInCountry,
} from "@/lib/ai-orchestration/country-aware/country-registry";
import {
  resolveModelCountryRule,
  evaluateCandidateEligibility,
  validateGatewayCrossModelFallback,
} from "@/lib/ai-orchestration/country-aware/eligibility-engine";
import {
  buildDecisionExplanation,
  assertExplanationDataSafety,
} from "@/lib/ai-orchestration/country-aware/decision-explanation";
import type {
  CountryRegistryRecord,
  CountryModuleConfigRecord,
  CountryModelEligibilityRecord,
  DynamicModelCandidate,
  ManualOverrideRecord,
} from "@/lib/ai-orchestration/country-aware/types";
import { REAL_AI_PROVIDER_IDS } from "@/lib/ai-orchestration/types";

describe("AIORCH V4 Phase 1 — Global Multi-Model & Country-Aware Foundation", () => {
  // Sample test countries
  const sampleCountries: CountryRegistryRecord[] = [
    {
      country_code: "CL",
      name: "Chile",
      status: "ACTIVE",
      region_code: "LATAM",
      default_locale: "es-CL",
      currency: "CLP",
      legal_jurisdiction: "Chile",
    },
    {
      country_code: "MX",
      name: "México",
      status: "PILOT",
      region_code: "LATAM",
      default_locale: "es-MX",
      currency: "MXN",
      legal_jurisdiction: "México",
    },
    {
      country_code: "CO",
      name: "Colombia",
      status: "DRAFT",
      region_code: "LATAM",
      default_locale: "es-CO",
      currency: "COP",
      legal_jurisdiction: "Colombia",
    },
    {
      country_code: "PE",
      name: "Perú",
      status: "SUSPENDED",
      region_code: "LATAM",
      default_locale: "es-PE",
      currency: "PEN",
      legal_jurisdiction: "Perú",
    },
  ];

  // A. Active countries only normal visibility contract
  it("A. enforces normal admin country visibility rule (status === ACTIVE only)", () => {
    expect(isValidCountryCode("CL")).toBe(true);
    expect(isValidCountryCode("invalid")).toBe(false);

    const active = getActiveCountriesForAdmin(sampleCountries);
    expect(active.length).toBe(1);
    expect(active[0].country_code).toBe("CL");
    expect(active[0].status).toBe("ACTIVE");
  });

  // B. DRAFT/PILOT do not appear as normal active markets
  it("B. strictly hides DRAFT and PILOT from standard admin view while allowing privileged view", () => {
    const active = getActiveCountriesForAdmin(sampleCountries);
    const codes = active.map((c) => c.country_code);
    expect(codes).not.toContain("MX"); // PILOT
    expect(codes).not.toContain("CO"); // DRAFT
    expect(codes).not.toContain("PE"); // SUSPENDED

    const privileged = getPrivilegedCountries(sampleCountries);
    const privCodes = privileged.map((c) => c.country_code);
    expect(privCodes).toContain("CL");
    expect(privCodes).toContain("MX");
    expect(privCodes).not.toContain("CO"); // DRAFT still hidden
    expect(privCodes).not.toContain("PE"); // SUSPENDED hidden
  });

  // C. Module enablement per country
  it("C. validates module and operation enablement per country", () => {
    const configs: CountryModuleConfigRecord[] = [
      {
        country_code: "CL",
        module_key: "style",
        operation: "style.generate",
        enabled: true,
        visibility: "VISIBLE",
        policy_version: 1,
      },
      {
        country_code: "CL",
        module_key: "admin",
        operation: "admin.ai_diagnostic",
        enabled: false,
        visibility: "HIDDEN",
        policy_version: 1,
      },
    ];

    const styleCheck = isOperationEnabledInCountry("CL", "style", "style.generate", configs);
    expect(styleCheck.enabled).toBe(true);
    expect(styleCheck.visibility).toBe("VISIBLE");

    const adminCheck = isOperationEnabledInCountry("CL", "admin", "admin.ai_diagnostic", configs);
    expect(adminCheck.enabled).toBe(false);
    expect(adminCheck.visibility).toBe("HIDDEN");

    // Unconfigured operation inherits enabled default
    const unconfigured = isOperationEnabledInCountry("CL", "reports", "reports.generate", configs);
    expect(unconfigured.enabled).toBe(true);
  });

  // Authoritative country source without IP
  it("resolves authoritative country context with non-IP precedence", () => {
    // 1. Tenant precedence
    expect(
      resolveCountryContext({
        tenantCountry: "CL",
        explicitCountry: "MX",
        profileLocale: "es-AR",
      })
    ).toBe("CL");

    // 2. Explicit market precedence over profile locale
    expect(
      resolveCountryContext({
        tenantCountry: null,
        explicitCountry: "CL",
        profileLocale: "es-MX",
      })
    ).toBe("CL");

    // 3. Profile locale parsed to ISO code
    expect(
      resolveCountryContext({
        tenantCountry: null,
        explicitCountry: null,
        profileLocale: "es-CL",
      })
    ).toBe("CL");

    // 4. Default fallback is CL
    expect(
      resolveCountryContext({
        tenantCountry: null,
        explicitCountry: null,
        profileLocale: null,
      })
    ).toBe("CL");
  });

  // Sample dynamic candidates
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
      quality_benchmark_score: 8.5,
    },
    {
      candidate_id: "cand_qwen_turbo",
      provider: "alibaba_qwen",
      provider_model_id: "qwen-turbo",
      owner: "alibaba_qwen",
      supported_transports: ["direct_provider"],
      capabilities: ["text", "json"],
      structured_output_supported: true,
      modalities: ["text"],
      allowed_privacy_classes: ["public_curricular"],
      active: true,
      health_status: "HEALTHY",
      quality_benchmark_score: 8.0,
    },
  ];

  // D. Country hard-deny removes candidate
  it("D. removes candidate completely when country hard-deny applies", () => {
    const rules: CountryModelEligibilityRecord[] = [
      {
        hierarchy_level: "COUNTRY",
        scope_key: "CL",
        provider: "openai",
        provider_model_id: "gpt-4o",
        allowed: false,
        reason_code: "COUNTRY_NOT_ALLOWED",
        reason_detail: "Jurisdiction policy restriction in Chile",
        allowed_privacy_classes: ["public_curricular"],
        allowed_transports: ["direct_provider"],
      },
    ];

    const result = evaluateCandidateEligibility({
      candidates: sampleCandidates,
      country_code: "CL",
      region_code: "LATAM",
      operation: "style.generate",
      privacy_class: "public_curricular",
      required_capabilities: ["text"],
      eligibility_rules: rules,
    });

    const eligibleIds = result.eligible_candidates.map((c) => c.candidate_id);
    expect(eligibleIds).not.toContain("cand_openai_4o");
    expect(eligibleIds).toContain("cand_gemini_36");

    const deniedTrace = result.evaluations.find((e) => e.candidate_id === "cand_openai_4o");
    expect(deniedTrace?.eligible).toBe(false);
    expect(deniedTrace?.rejection_reasons).toContain("COUNTRY_NOT_ALLOWED");
  });

  // E. Regional/global inheritance
  it("E. resolves eligibility hierarchically (GLOBAL -> REGION -> COUNTRY -> OPERATION)", () => {
    const rules: CountryModelEligibilityRecord[] = [
      {
        hierarchy_level: "REGION",
        scope_key: "LATAM",
        provider: "alibaba_qwen",
        provider_model_id: "qwen-turbo",
        allowed: false,
        reason_code: "COUNTRY_NOT_ALLOWED",
        allowed_privacy_classes: ["public_curricular"],
        allowed_transports: ["direct_provider"],
      },
    ];

    // Chile (CL) in LATAM inherits the regional rule
    const ruleCL = resolveModelCountryRule(
      sampleCandidates[2], // Qwen
      "CL",
      "LATAM",
      "style.generate",
      rules
    );
    expect(ruleCL.allowed).toBe(false);
    expect(ruleCL.matched_hierarchy).toBe("REGION");

    // Region rule allows by default
    const regionAllowRules: CountryModelEligibilityRecord[] = [
      {
        hierarchy_level: "REGION",
        scope_key: "LATAM",
        provider: "alibaba_qwen",
        provider_model_id: "qwen-turbo",
        allowed: true,
        reason_code: "COUNTRY_POLICY_INHERITED",
        allowed_privacy_classes: ["public_curricular"],
        allowed_transports: ["direct_provider"],
      },
    ];

    const inheritedCL = resolveModelCountryRule(
      sampleCandidates[2],
      "CL",
      "LATAM",
      "style.generate",
      regionAllowRules
    );
    expect(inheritedCL.allowed).toBe(true);
    expect(inheritedCL.matched_hierarchy).toBe("REGION");

    // Parent hard deny CANNOT be overridden by child allow (Phase 2 invariant)
    const denyParentAllowChildRules: CountryModelEligibilityRecord[] = [
      ...rules, // REGION allowed: false
      {
        hierarchy_level: "COUNTRY",
        scope_key: "CL",
        provider: "alibaba_qwen",
        provider_model_id: "qwen-turbo",
        allowed: true,
        reason_code: "COUNTRY_POLICY_INHERITED",
        allowed_privacy_classes: ["public_curricular"],
        allowed_transports: ["direct_provider"],
      },
    ];

    const hardDenyPrevails = resolveModelCountryRule(
      sampleCandidates[2],
      "CL",
      "LATAM",
      "style.generate",
      denyParentAllowChildRules
    );
    expect(hardDenyPrevails.allowed).toBe(false);
    expect(hardDenyPrevails.matched_hierarchy).toBe("REGION");
  });

  // F. Country does not directly select model
  it("F. verifies country acts as eligibility filter, not direct model selector", () => {
    const result = evaluateCandidateEligibility({
      candidates: sampleCandidates,
      country_code: "CL",
      region_code: "LATAM",
      operation: "style.generate",
      privacy_class: "public_curricular",
      required_capabilities: ["text"],
      eligibility_rules: [],
    });

    // Multiple models from different providers remain eligible; router selects champion based on score/portfolio
    expect(result.eligible_candidates.length).toBeGreaterThan(1);
    expect(result.eligible_candidates.some((c) => c.provider === "google_gemini")).toBe(true);
    expect(result.eligible_candidates.some((c) => c.provider === "openai")).toBe(true);
  });

  // G. Privacy outranks manual override
  it("G. strictly rejects manual override if the model violates data privacy class", () => {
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
      expires_at: new Date(Date.now() + 3600000).toISOString(),
      status: "ACTIVE",
    };

    // Operation requires "educational_context" which OpenAI candidate does NOT allow
    const result = evaluateCandidateEligibility({
      candidates: sampleCandidates,
      country_code: "CL",
      region_code: "LATAM",
      operation: "style.generate",
      privacy_class: "educational_context",
      required_capabilities: ["text"],
      eligibility_rules: [],
      manual_override: override,
    });

    expect(result.manual_override_evaluation?.applied).toBe(false);
    expect(result.manual_override_evaluation?.rejection_reason).toBe(
      "MANUAL_OVERRIDE_REJECTED_HARD_POLICY"
    );
    expect(result.final_reason_codes).toContain("MANUAL_OVERRIDE_REJECTED_HARD_POLICY");
  });

  // H. Country deny outranks manual override
  it("H. strictly rejects manual override if the model has a country hard deny", () => {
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

    const rules: CountryModelEligibilityRecord[] = [
      {
        hierarchy_level: "COUNTRY",
        scope_key: "CL",
        provider: "alibaba_qwen",
        provider_model_id: "qwen-turbo",
        allowed: false,
        reason_code: "COUNTRY_NOT_ALLOWED",
        allowed_privacy_classes: ["public_curricular"],
        allowed_transports: ["direct_provider"],
      },
    ];

    const result = evaluateCandidateEligibility({
      candidates: sampleCandidates,
      country_code: "CL",
      region_code: "LATAM",
      operation: "style.generate",
      privacy_class: "public_curricular",
      required_capabilities: ["text"],
      eligibility_rules: rules,
      manual_override: override,
    });

    expect(result.manual_override_evaluation?.applied).toBe(false);
    expect(result.manual_override_evaluation?.rejection_reason).toBe(
      "MANUAL_OVERRIDE_REJECTED_HARD_POLICY"
    );
    expect(result.final_reason_codes).toContain("MANUAL_OVERRIDE_REJECTED_HARD_POLICY");
  });

  // I. Chinese owners can be represented
  it("I. verifies Chinese model owners are canonically defined in catalog types", () => {
    const chineseOwners = ["alibaba_qwen", "deepseek", "minimax", "moonshot", "zai"] as const;
    for (const owner of chineseOwners) {
      expect(REAL_AI_PROVIDER_IDS).toContain(owner);
    }
  });

  // J. Unknown/future model can enter catalog without router source branch
  it("J. allows future unknown model to enter dynamic catalog and be evaluated without router code edits", () => {
    const futureCandidate: DynamicModelCandidate = {
      candidate_id: "cand_future_v1",
      provider: "future_provider",
      provider_model_id: "quantum-llm-1",
      owner: "future_provider",
      supported_transports: ["direct_provider"],
      capabilities: ["text", "json", "super_fast"],
      structured_output_supported: true,
      modalities: ["text"],
      allowed_privacy_classes: ["public_curricular", "educational_context"],
      active: true,
      health_status: "HEALTHY",
      quality_benchmark_score: 9.8,
    };

    const result = evaluateCandidateEligibility({
      candidates: [...sampleCandidates, futureCandidate],
      country_code: "CL",
      region_code: "LATAM",
      operation: "style.generate",
      privacy_class: "educational_context",
      required_capabilities: ["text"],
      eligibility_rules: [],
    });

    const eligibleIds = result.eligible_candidates.map((c) => c.candidate_id);
    expect(eligibleIds).toContain("cand_future_v1");
  });

  // K. Gateway same-model-only authority preserved
  it("K. preserves Vercel AI Gateway authority: same model family only, no cross-model autonomous fallback", () => {
    const valid = validateGatewayCrossModelFallback("gemini-3.6-flash", "gemini-3.6-flash");
    expect(valid.allowed).toBe(true);

    const invalid = validateGatewayCrossModelFallback("gemini-3.6-flash", "gpt-4o");
    expect(invalid.allowed).toBe(false);
    expect(invalid.reason).toContain("cross-model autonomous fallback");
  });

  // L. Decision explanation contains candidate/rejection/selection reasons
  it("L. constructs complete reconstructible decision explanation record", () => {
    const explanation = buildDecisionExplanation({
      environment: "staging",
      country_code: "CL",
      region_code: "LATAM",
      module_key: "style",
      operation: "style.generate",
      task_class: "standard",
      step_role: "generator",
      privacy_class: "public_curricular",
      required_capabilities: ["text"],
      candidates_before_filter_count: 3,
      candidate_evaluations: [
        {
          candidate_id: "cand_gemini_36",
          provider: "google_gemini",
          model_id: "gemini-3.6-flash",
          owner: "google_gemini",
          transports_considered: ["direct_provider"],
          eligible: true,
          rejection_reasons: [],
          health_status: "HEALTHY",
          evidence_state: "SUFFICIENT",
          final_score: 9.0,
        },
      ],
      selected_candidate_id: "cand_gemini_36",
      selected_model: "gemini-3.6-flash",
      selected_provider: "google_gemini",
      selected_transport: "direct_provider",
      selected_route_identity: "google_gemini::gemini-3.6-flash::direct_provider",
      final_reason_codes: ["SELECTED_BEST_ELIGIBLE"],
      policy_version: 1,
    });

    expect(explanation.country_code).toBe("CL");
    expect(explanation.selected_route_identity).toBe(
      "google_gemini::gemini-3.6-flash::direct_provider"
    );
    expect(explanation.final_reason_codes).toContain("SELECTED_BEST_ELIGIBLE");
    expect(explanation.candidate_evaluations.length).toBe(1);
  });

  // M. No raw prompt/output/PII in explanation persistence
  it("M. asserts zero raw prompt, raw output, attachments, or student PII in decision explanation", () => {
    const validExplanation = buildDecisionExplanation({
      environment: "staging",
      country_code: "CL",
      region_code: "LATAM",
      module_key: "style",
      operation: "style.generate",
      task_class: "standard",
      step_role: "generator",
      privacy_class: "public_curricular",
      required_capabilities: ["text"],
      candidates_before_filter_count: 1,
      candidate_evaluations: [],
      selected_candidate_id: "cand_gemini_36",
      selected_model: "gemini-3.6-flash",
      selected_provider: "google_gemini",
      selected_transport: "direct_provider",
      selected_route_identity: "google_gemini::gemini-3.6-flash::direct_provider",
      final_reason_codes: ["SELECTED_BEST_ELIGIBLE"],
      policy_version: 1,
    });

    expect(() => assertExplanationDataSafety(validExplanation)).not.toThrow();

    // Injected forbidden prompt or student PII throws
    const taintedExplanation = {
      ...validExplanation,
      raw_prompt: "Write a summary for student Juan Perez",
    } as unknown as typeof validExplanation;

    expect(() => assertExplanationDataSafety(taintedExplanation)).toThrow(
      /forbidden data safety key/
    );
  });
});
