/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-V4)
 * Country Registry & Canonical Country Resolution Authority
 *
 * Enforces ISO 3166-1 alpha-2 country codes, lifecycle status rules,
 * non-IP country resolution, and explicit UNKNOWN country state.
 *
 * Invariants:
 * - COUNTRY_FROM_IP_ALLOWED = False
 * - COUNTRY_FROM_BROWSER_LOCALE_ALLOWED = False
 * - COUNTRY_FROM_LANGUAGE_ALLOWED = False
 * - COUNTRY_FROM_TIMEZONE_ALLOWED = False
 * - UNKNOWN_COUNTRY_SUPPORTED = True
 * - UNKNOWN_COUNTRY_AUTOMATICALLY_ASSUMES_CL = False
 */

import type {
  CountryRegistryRecord,
  CountryLifecycleStatus,
  CountryModuleConfigRecord,
  CanonicalCountryResolution,
} from "./types";

export const CURRENT_DEFAULT_MARKET_COUNTRY = "CL";
export const CURRENT_DEFAULT_MARKET_COUNTRY_IS_EXPLICIT_CONFIG = true;

export const COUNTRY_CODE_REGEX = /^[A-Z]{2}$/;

export const SUPPORTED_ROUTING_COUNTRIES = Object.freeze(["CL", "MX"] as const);
export type SupportedRoutingCountry = (typeof SUPPORTED_ROUTING_COUNTRIES)[number];

export const COUNTRY_SOURCE_DOMAIN = Object.freeze([
  "unconfirmed",
  "signup_explicit",
  "user_confirmed",
  "admin_verified",
  "legacy_unverified",
  // PROFEA-717/718 (Owner decision 2026-12-21): country inferred from the Vercel edge
  // geolocation header (x-vercel-ip-country) at signup, written server-side only.
  "ip_geolocation",
] as const);
export type CountrySource = (typeof COUNTRY_SOURCE_DOMAIN)[number];

export const AUTHORITATIVE_COUNTRY_SOURCES = Object.freeze([
  "signup_explicit",
  "user_confirmed",
  "admin_verified",
  "ip_geolocation",
] as const);

export const NONAUTHORITATIVE_COUNTRY_SOURCES = Object.freeze([
  "unconfirmed",
  "legacy_unverified",
] as const);

export function isAuthoritativeCountrySource(source?: string | null): boolean {
  if (!source || typeof source !== "string") return false;
  return (AUTHORITATIVE_COUNTRY_SOURCES as readonly string[]).includes(source.trim().toLowerCase());
}

/**
 * Normalizes input to explicit country domain: CL, MX, or UNKNOWN.
 * Rules: trim, uppercase, exact supported ISO code validation.
 * Missing, empty, null, and unsupported codes return "UNKNOWN".
 */
export function normalizeCountryCode(code?: string | null): string {
  if (!code || typeof code !== "string") {
    return "UNKNOWN";
  }
  const trimmed = code.trim().toUpperCase();
  if (!COUNTRY_CODE_REGEX.test(trimmed)) {
    return "UNKNOWN";
  }
  if (!SUPPORTED_ROUTING_COUNTRIES.includes(trimmed as SupportedRoutingCountry)) {
    return "UNKNOWN";
  }
  return trimmed;
}

/**
 * Validates that a string is a valid ISO 3166-1 alpha-2 country code.
 */
export function isValidCountryCode(code: string): boolean {
  return typeof code === "string" && COUNTRY_CODE_REGEX.test(code.toUpperCase());
}

/**
 * Normal Admin Visibility Rule:
 * Only ACTIVE countries appear in normal operational view.
 * DRAFT and PILOT countries are hidden from standard views.
 */
export function getActiveCountriesForAdmin(
  countries: readonly CountryRegistryRecord[]
): readonly CountryRegistryRecord[] {
  return countries.filter((c) => c.status === "ACTIVE");
}

/**
 * Filters countries visible to privileged audit/pilot view.
 */
export function getPrivilegedCountries(
  countries: readonly CountryRegistryRecord[]
): readonly CountryRegistryRecord[] {
  return countries.filter((c) => c.status === "ACTIVE" || c.status === "PILOT");
}

export interface ResolveCanonicalCountryInput {
  readonly tenantCountry?: string | null;
  readonly explicitCountry?: string | null;
  readonly accountCountry?: string | null;
  readonly allowDefaultMarketConfig?: boolean;
  readonly knownCountries?: readonly CountryRegistryRecord[];
}

/**
 * Canonical Country Resolver:
 *
 * Precedence:
 * 1. Institution / Tenant / Organization configured country
 * 2. Explicit request market country
 * 3. Account profile country_code
 * 4. Explicit platform default market configuration (if explicitly requested)
 * 5. UNKNOWN (Zero assumption, fails closed for country-regulated operations)
 *
 * STRICT PROHIBITIONS:
 * - No IP inference
 * - No browser locale inference (es-LATAM != CL)
 * - No language inference (es != ES)
 * - No timezone inference
 */
export function resolveCanonicalCountry(
  input: ResolveCanonicalCountryInput
): CanonicalCountryResolution {
  const known = input.knownCountries || [
    {
      country_code: "CL",
      name: "Chile",
      status: "ACTIVE" as CountryLifecycleStatus,
      region_code: "LATAM",
      default_locale: "es-CL",
      currency: "CLP",
      legal_jurisdiction: "Chile",
    },
    {
      country_code: "MX",
      name: "México",
      status: "PILOT" as CountryLifecycleStatus,
      region_code: "LATAM",
      default_locale: "es-MX",
      currency: "MXN",
      legal_jurisdiction: "México",
    },
  ];

  function getStatus(code: string): CountryLifecycleStatus | "UNKNOWN" {
    const found = known.find((k) => k.country_code.toUpperCase() === code.toUpperCase());
    return found ? found.status : "UNKNOWN";
  }

  // 1. Tenant / Institution operational country
  if (input.tenantCountry && isValidCountryCode(input.tenantCountry)) {
    const code = input.tenantCountry.toUpperCase();
    return {
      country_code: code,
      source: "TENANT_CONFIGURATION",
      confidence: 1.0,
      country_status: getStatus(code),
      policy_version: 1,
    };
  }

  // 2. Explicit request payload country
  if (input.explicitCountry && isValidCountryCode(input.explicitCountry)) {
    const code = input.explicitCountry.toUpperCase();
    return {
      country_code: code,
      source: "EXPLICIT_REQUEST_PAYLOAD",
      confidence: 1.0,
      country_status: getStatus(code),
      policy_version: 1,
    };
  }

  // 3. Explicit account / profile country_code
  if (input.accountCountry && isValidCountryCode(input.accountCountry)) {
    const code = input.accountCountry.toUpperCase();
    return {
      country_code: code,
      source: "ACCOUNT_PROFILE",
      confidence: 1.0,
      country_status: getStatus(code),
      policy_version: 1,
    };
  }

  // 4. Explicit default market configuration (Chile CL)
  if (input.allowDefaultMarketConfig) {
    return {
      country_code: CURRENT_DEFAULT_MARKET_COUNTRY,
      source: "PLATFORM_DEFAULT_CONFIG",
      confidence: 0.9,
      country_status: getStatus(CURRENT_DEFAULT_MARKET_COUNTRY),
      policy_version: 1,
    };
  }

  // 5. Explicit UNKNOWN state (Zero implicit inference)
  return {
    country_code: "UNKNOWN",
    source: "UNKNOWN",
    confidence: 0.0,
    country_status: "UNKNOWN",
    policy_version: 1,
  };
}

/**
 * Backward-compatible resolver for phase 1 context input.
 */
export function resolveCountryContext(input: {
  readonly explicitCountry?: string | null;
  readonly tenantCountry?: string | null;
  readonly profileLocale?: string | null;
}): string {
  if (input.tenantCountry && isValidCountryCode(input.tenantCountry)) return input.tenantCountry.toUpperCase();
  if (input.explicitCountry && isValidCountryCode(input.explicitCountry)) return input.explicitCountry.toUpperCase();
  if (input.profileLocale && typeof input.profileLocale === "string") {
    const parts = input.profileLocale.split("-");
    if (parts.length >= 2 && isValidCountryCode(parts[1])) return parts[1].toUpperCase();
  }
  return CURRENT_DEFAULT_MARKET_COUNTRY;
}

/**
 * Derives canonical module key from an operation key.
 * e.g. "style.generate" -> "style", "reports.generate" -> "reports"
 */
export function deriveModuleKeyFromOperation(operation: string): string {
  if (!operation || typeof operation !== "string") return "unknown";
  return operation.split(".")[0] || operation;
}

/**
 * Checks if a specific module/operation is enabled for an active country.
 */
export function isOperationEnabledInCountry(
  countryCode: string,
  moduleKey: string,
  operation: string,
  configs: readonly CountryModuleConfigRecord[]
): { enabled: boolean; visibility: string } {
  const normalizedCountry = countryCode.toUpperCase();
  const match = configs.find(
    (c) =>
      c.country_code.toUpperCase() === normalizedCountry &&
      c.module_key === moduleKey &&
      c.operation === operation
  );

  if (!match) {
    // Default: If country is supported and no explicit restriction is configured, operation is enabled
    return { enabled: true, visibility: "VISIBLE" };
  }

  return { enabled: match.enabled, visibility: match.visibility };
}
