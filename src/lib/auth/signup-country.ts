import { createServiceClient } from "@/lib/supabase/service";
import {
  COUNTRY_CODE_REGEX,
  SUPPORTED_ROUTING_COUNTRIES,
  type SupportedRoutingCountry,
} from "@/lib/ai-orchestration/country-aware/country-registry";

export const VERCEL_IP_COUNTRY_HEADER = "x-vercel-ip-country";
export const IP_GEOLOCATION_COUNTRY_SOURCE = "ip_geolocation";

/**
 * Reads the country that Vercel's edge derived from the client IP.
 * Vercel overwrites this header on every request, so a client cannot spoof it when
 * the app is served by Vercel. Outside Vercel (local dev) the header is absent and the
 * country stays unconfirmed (fail-closed). Only routing-supported countries are returned.
 */
export function resolveIpCountryFromHeaders(
  headers: { get(name: string): string | null }
): SupportedRoutingCountry | null {
  const raw = headers.get(VERCEL_IP_COUNTRY_HEADER)?.trim().toUpperCase();
  if (!raw || !COUNTRY_CODE_REGEX.test(raw)) return null;
  return (SUPPORTED_ROUTING_COUNTRIES as readonly string[]).includes(raw)
    ? (raw as SupportedRoutingCountry)
    : null;
}

/**
 * Records the IP-derived country on a freshly created profile. Server-side only (service
 * client), never through client-controlled signup metadata. Only touches profiles that are
 * still 'unconfirmed', so it never overwrites an explicit, user-confirmed or admin value.
 * Never throws: a failure leaves the country unconfirmed (fail-closed) and signup proceeds.
 */
export async function recordSignupIpCountry(
  userId: string,
  country: SupportedRoutingCountry | null
): Promise<boolean> {
  if (!country || !userId) return false;
  try {
    const { data, error } = await createServiceClient()
      .from("profiles")
      .update({
        country_code: country,
        country_source: IP_GEOLOCATION_COUNTRY_SOURCE,
        country_confirmed_at: new Date().toISOString(),
      })
      .eq("user_id", userId)
      .eq("country_source", "unconfirmed")
      .select("user_id");
    if (error) {
      console.error("[SIGNUP_IP_COUNTRY_FAILED]", error.code ?? "unknown");
      return false;
    }
    return Array.isArray(data) && data.length > 0;
  } catch (err) {
    console.error("[SIGNUP_IP_COUNTRY_FAILED]", err instanceof Error ? err.name : "unknown");
    return false;
  }
}
