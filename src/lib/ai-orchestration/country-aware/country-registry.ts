/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-V4)
 * Country Registry & Lifecycle Authority
 *
 * Enforces ISO 3166-1 alpha-2 country codes, lifecycle status rules,
 * and authoritative non-IP country context resolution.
 */

import type {
  CountryRegistryRecord,
  CountryModuleConfigRecord,
} from "./types";

export const DEFAULT_FALLBACK_COUNTRY = "CL";
export const COUNTRY_CODE_REGEX = /^[A-Z]{2}$/;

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

export interface ResolveCountryContextInput {
  readonly explicitCountry?: string | null;
  readonly tenantCountry?: string | null;
  readonly profileLocale?: string | null;
}

/**
 * Authoritative Country Resolution:
 *
 * CRITICAL RULE: IP-based geolocation is STRICTLY FORBIDDEN for AI policy decisions.
 * Precedence:
 * 1. Institution / Tenant / Organization configured country
 * 2. Explicit Product / Domain Market configuration
 * 3. Account profile locale (e.g. "es-CL" -> "CL")
 * 4. Default platform market ("CL")
 */
export function resolveCountryContext(input: ResolveCountryContextInput): string {
  // 1. Tenant/Institution country
  if (input.tenantCountry && isValidCountryCode(input.tenantCountry)) {
    return input.tenantCountry.toUpperCase();
  }

  // 2. Explicit market input
  if (input.explicitCountry && isValidCountryCode(input.explicitCountry)) {
    return input.explicitCountry.toUpperCase();
  }

  // 3. Profile locale (e.g. "es-CL" -> "CL", "es-AR" -> "AR")
  if (input.profileLocale && typeof input.profileLocale === "string") {
    const parts = input.profileLocale.split("-");
    if (parts.length >= 2) {
      const countryPart = parts[1].toUpperCase();
      if (isValidCountryCode(countryPart)) {
        return countryPart;
      }
    }
  }

  // 4. Default canonical market fallback
  return DEFAULT_FALLBACK_COUNTRY;
}

/**
 * Checks if a specific module/operation is enabled for an active country.
 * If no country configuration exists, default behavior follows platform standard.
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
