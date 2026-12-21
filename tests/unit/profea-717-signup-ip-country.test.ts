import { describe, it, expect, vi, beforeEach } from "vitest";

const updateMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    from: () => ({
      update: (payload: unknown) => {
        updateMock(payload);
        const chain = {
          eq: () => chain,
          select: () => Promise.resolve({ data: [{ user_id: "u1" }], error: null }),
        };
        return chain;
      },
    }),
  }),
}));

import { resolveIpCountryFromHeaders, recordSignupIpCountry } from "@/lib/auth/signup-country";
import { isAuthoritativeCountrySource } from "@/lib/ai-orchestration/country-aware/country-registry";

const h = (v: string | null) => ({ get: (n: string) => (n === "x-vercel-ip-country" ? v : null) });

describe("PROFEA-717 country from IP at signup", () => {
  beforeEach(() => updateMock.mockClear());

  it("accepts supported countries from the Vercel header, normalizing case", () => {
    expect(resolveIpCountryFromHeaders(h("cl"))).toBe("CL");
    expect(resolveIpCountryFromHeaders(h(" MX "))).toBe("MX");
  });

  it("rejects missing, malformed or unsupported countries (fail-closed)", () => {
    expect(resolveIpCountryFromHeaders(h(null))).toBeNull();
    expect(resolveIpCountryFromHeaders(h(""))).toBeNull();
    expect(resolveIpCountryFromHeaders(h("CHL"))).toBeNull();
    expect(resolveIpCountryFromHeaders(h("AR"))).toBeNull();
  });

  it("ip_geolocation is an authoritative source; unconfirmed/legacy still are not", () => {
    expect(isAuthoritativeCountrySource("ip_geolocation")).toBe(true);
    expect(isAuthoritativeCountrySource("unconfirmed")).toBe(false);
    expect(isAuthoritativeCountrySource("legacy_unverified")).toBe(false);
  });

  it("writes the ip_geolocation provenance server-side only for a valid country", async () => {
    expect(await recordSignupIpCountry("u1", null)).toBe(false);
    expect(updateMock).not.toHaveBeenCalled();
    expect(await recordSignupIpCountry("u1", "CL")).toBe(true);
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({ country_code: "CL", country_source: "ip_geolocation" })
    );
  });
});
