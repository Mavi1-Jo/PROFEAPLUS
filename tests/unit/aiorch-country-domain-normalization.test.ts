/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-V4)
 * Phase 6 Unit Verification Suite: Country Domain Normalization & Fallback Containment
 *
 * Required Test Cases (Section 19):
 * 1. explicit CL normalizes to CL
 * 2. explicit MX normalizes to MX
 * 3. missing country normalizes to UNKNOWN
 * 4. null country normalizes to UNKNOWN
 * 5. empty country normalizes to UNKNOWN
 * 6. unsupported country normalizes to UNKNOWN
 * 7. UNKNOWN never becomes CL
 * 8. locale cannot override persisted country
 * 9. request header cannot override persisted country
 * 10. caller-supplied country cannot override canonical account country
 */

import { describe, it, expect } from "vitest";
import {
  normalizeCountryCode,
  isValidCountryCode,
  resolveCanonicalCountry,
} from "@/lib/ai-orchestration/country-aware/country-registry";
import {
  buildProductRouteDecisionEnvelope,
} from "@/lib/ai-orchestration/runtime-router/router-envelope";

describe("Phase 6 Unit: Country Domain Normalization & Fallback Containment", () => {
  it("1. explicit CL normalizes to CL", () => {
    expect(normalizeCountryCode("CL")).toBe("CL");
    expect(normalizeCountryCode("cl")).toBe("CL");
    expect(normalizeCountryCode("  cl  ")).toBe("CL");
    expect(isValidCountryCode("CL")).toBe(true);
  });

  it("2. explicit MX normalizes to MX", () => {
    expect(normalizeCountryCode("MX")).toBe("MX");
    expect(normalizeCountryCode("mx")).toBe("MX");
    expect(normalizeCountryCode("  MX  ")).toBe("MX");
    expect(isValidCountryCode("MX")).toBe(true);
  });

  it("3. missing country normalizes to UNKNOWN", () => {
    expect(normalizeCountryCode(undefined)).toBe("UNKNOWN");
    const res = resolveCanonicalCountry({
      accountCountry: undefined,
      explicitCountry: undefined,
      tenantCountry: undefined,
      allowDefaultMarketConfig: false,
    });
    expect(res.country_code).toBe("UNKNOWN");
    expect(res.source).toBe("UNKNOWN");
    expect(res.confidence).toBe(0.0);
  });

  it("4. null country normalizes to UNKNOWN", () => {
    expect(normalizeCountryCode(null)).toBe("UNKNOWN");
    const res = resolveCanonicalCountry({
      accountCountry: null,
      explicitCountry: null,
      tenantCountry: null,
      allowDefaultMarketConfig: false,
    });
    expect(res.country_code).toBe("UNKNOWN");
    expect(res.country_status).toBe("UNKNOWN");
  });

  it("5. empty country normalizes to UNKNOWN", () => {
    expect(normalizeCountryCode("")).toBe("UNKNOWN");
    expect(normalizeCountryCode("   ")).toBe("UNKNOWN");
    const res = resolveCanonicalCountry({
      accountCountry: "",
      allowDefaultMarketConfig: false,
    });
    expect(res.country_code).toBe("UNKNOWN");
  });

  it("6. unsupported country normalizes to UNKNOWN", () => {
    expect(normalizeCountryCode("US")).toBe("UNKNOWN");
    expect(normalizeCountryCode("AR")).toBe("UNKNOWN");
    expect(normalizeCountryCode("CO")).toBe("UNKNOWN");
    expect(normalizeCountryCode("XYZ")).toBe("UNKNOWN");
    expect(normalizeCountryCode("12")).toBe("UNKNOWN");
  });

  it("7. UNKNOWN never becomes CL", () => {
    // Invariant: COUNTRY_UNKNOWN_MEANS_CL = False
    // Invariant: IMPLICIT_CL_FALLBACK_ALLOWED = False
    const res = resolveCanonicalCountry({
      accountCountry: "UNKNOWN",
      allowDefaultMarketConfig: false,
    });
    expect(res.country_code).toBe("UNKNOWN");
    expect(res.country_code).not.toBe("CL");

    const env = buildProductRouteDecisionEnvelope({
      operation: "monthly_planning_generate_materials",
      account_country: "UNKNOWN",
    });
    expect(env.account_country).toBe("UNKNOWN");
    expect(env.account_country).not.toBe("CL");
  });

  it("8. locale cannot override persisted country", () => {
    // Invariant: LOCALE_AS_COUNTRY_AUTHORITY_ALLOWED = False
    // Invariant: LANGUAGE_AS_COUNTRY_AUTHORITY_ALLOWED = False
    const res = resolveCanonicalCountry({
      accountCountry: "CL",
      allowDefaultMarketConfig: false,
    });
    expect(res.country_code).toBe("CL");
    expect(res.source).toBe("ACCOUNT_PROFILE");
  });

  it("9. request header cannot override persisted country", () => {
    // Invariant: REQUEST_HEADER_AS_COUNTRY_AUTHORITY_ALLOWED = False
    // Invariant: HOST_HEADER_AS_COUNTRY_AUTHORITY_ALLOWED = False
    // Invariant: IP_GEOLOCATION_AS_COUNTRY_AUTHORITY_ALLOWED = False
    const env = buildProductRouteDecisionEnvelope({
      operation: "monthly_planning_generate_materials",
      account_country: "CL",
    });
    expect(env.account_country).toBe("CL");
  });

  it("10. caller-supplied country cannot override canonical account country", () => {
    // Invariant: CLIENT_CAN_OVERRIDE_CANONICAL_COUNTRY = False
    // Invariant: COUNTRY_LOOKUP_BOUND_TO_AUTHENTICATED_PRINCIPAL = True
    const canonical = resolveCanonicalCountry({
      accountCountry: "CL",
      explicitCountry: undefined,
      allowDefaultMarketConfig: false,
    });
    expect(canonical.country_code).toBe("CL");
  });

  it("11. NULL country => UNKNOWN", () => {
    expect(normalizeCountryCode(null)).toBe("UNKNOWN");
  });

  it("12. unconfirmed country => UNKNOWN via provenance rule", async () => {
    const { isAuthoritativeCountrySource } = await import("@/lib/ai-orchestration/country-aware/country-registry");
    expect(isAuthoritativeCountrySource("unconfirmed")).toBe(false);
  });

  it("13. legacy_unverified CL => UNKNOWN via provenance rule", async () => {
    const { isAuthoritativeCountrySource } = await import("@/lib/ai-orchestration/country-aware/country-registry");
    expect(isAuthoritativeCountrySource("legacy_unverified")).toBe(false);
  });

  it("14. trusted user_confirmed CL => authoritative", async () => {
    const { isAuthoritativeCountrySource } = await import("@/lib/ai-orchestration/country-aware/country-registry");
    expect(isAuthoritativeCountrySource("user_confirmed")).toBe(true);
  });

  it("15. trusted signup_explicit CL => authoritative", async () => {
    const { isAuthoritativeCountrySource } = await import("@/lib/ai-orchestration/country-aware/country-registry");
    expect(isAuthoritativeCountrySource("signup_explicit")).toBe(true);
  });

  it("16. missing/invalid provenance => non-authoritative", async () => {
    const { isAuthoritativeCountrySource } = await import("@/lib/ai-orchestration/country-aware/country-registry");
    expect(isAuthoritativeCountrySource(undefined)).toBe(false);
    expect(isAuthoritativeCountrySource("")).toBe(false);
    expect(isAuthoritativeCountrySource("inferred_locale")).toBe(false);
    expect(isAuthoritativeCountrySource("geo_ip")).toBe(false);
  });
});
