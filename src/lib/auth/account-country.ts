import {
  SUPPORTED_ROUTING_COUNTRIES,
  isAuthoritativeCountrySource,
  type SupportedRoutingCountry,
} from "@/lib/ai-orchestration/country-aware/country-registry";

export const USER_CONFIRMED_COUNTRY_SOURCE = "user_confirmed";

export const ACCOUNT_COUNTRY_LABELS: Record<SupportedRoutingCountry, string> = {
  CL: "Chile",
  MX: "México",
};

export function parseSupportedCountry(value: unknown): SupportedRoutingCountry | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return (SUPPORTED_ROUTING_COUNTRIES as readonly string[]).includes(code)
    ? (code as SupportedRoutingCountry)
    : null;
}

export interface AccountCountryStatus {
  countryCode: SupportedRoutingCountry | null;
  source: string | null;
  /** true when the AI country control accepts this account's country as authoritative. */
  isAuthoritative: boolean;
  /** true only when the user themselves (or an admin) confirmed it; false for IP-derived. */
  isUserConfirmed: boolean;
}

export function describeAccountCountry(
  row: { country_code?: string | null; country_source?: string | null } | null | undefined
): AccountCountryStatus {
  const countryCode = parseSupportedCountry(row?.country_code ?? null);
  const source = row?.country_source ?? null;
  const isAuthoritative = Boolean(countryCode) && isAuthoritativeCountrySource(source);
  return {
    countryCode,
    source,
    isAuthoritative,
    isUserConfirmed: isAuthoritative && (source === USER_CONFIRMED_COUNTRY_SOURCE || source === "admin_verified"),
  };
}
