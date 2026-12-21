import { beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.hoisted(() => vi.fn());
const updateSpy = vi.hoisted(() => vi.fn());
const updateResult = vi.hoisted(() => ({ value: { data: [{ user_id: "u1" }], error: null as unknown } }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser } }),
}));
vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    from: () => ({
      update: (payload: unknown) => {
        updateSpy(payload);
        const chain = {
          eq: (col: string, val: string) => {
            updateSpy({ eq: [col, val] });
            return chain;
          },
          select: () => Promise.resolve(updateResult.value),
        };
        return chain;
      },
    }),
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { confirmAccountCountry } from "@/app/actions/account-country";
import { describeAccountCountry, parseSupportedCountry } from "@/lib/auth/account-country";
import { mapUserFacingError } from "@/lib/ai/user-facing-error";

function form(country: string) {
  const f = new FormData();
  f.set("country", country);
  return f;
}

describe("PROFEA-717 country confirmation on screen", () => {
  beforeEach(() => {
    updateSpy.mockClear();
    getUser.mockReset();
    updateResult.value = { data: [{ user_id: "u1" }], error: null };
  });

  it("parses only supported countries", () => {
    expect(parseSupportedCountry("cl")).toBe("CL");
    expect(parseSupportedCountry("MX")).toBe("MX");
    expect(parseSupportedCountry("AR")).toBeNull();
    expect(parseSupportedCountry(null)).toBeNull();
  });

  it("describes provenance: ip_geolocation is authoritative but not user confirmed", () => {
    expect(describeAccountCountry({ country_code: "CL", country_source: "ip_geolocation" })).toMatchObject({
      isAuthoritative: true,
      isUserConfirmed: false,
    });
    expect(describeAccountCountry({ country_code: "CL", country_source: "user_confirmed" })).toMatchObject({
      isAuthoritative: true,
      isUserConfirmed: true,
    });
    expect(describeAccountCountry({ country_code: null, country_source: "unconfirmed" })).toMatchObject({
      isAuthoritative: false,
      countryCode: null,
    });
    expect(describeAccountCountry({ country_code: "CL", country_source: "legacy_unverified" }).isAuthoritative).toBe(false);
  });

  it("rejects unsupported countries and anonymous callers without writing", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    expect((await confirmAccountCountry(form("AR"))).success).toBe(false);
    getUser.mockResolvedValue({ data: { user: null } });
    expect((await confirmAccountCountry(form("CL"))).success).toBe(false);
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it("writes user_confirmed for the caller's own profile only", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    const res = await confirmAccountCountry(form("MX"));
    expect(res).toMatchObject({ success: true, country: "MX" });
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ country_code: "MX", country_source: "user_confirmed" })
    );
    expect(updateSpy).toHaveBeenCalledWith({ eq: ["user_id", "u1"] });
  });

  it("reports a clear error when the profile cannot be updated", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    updateResult.value = { data: [], error: null };
    const res = await confirmAccountCountry(form("CL"));
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/No pudimos guardar/);
  });

  it("maps country blocks to an actionable message without technical terms", () => {
    const unknown = mapUserFacingError(new Error("[AIORCH_COUNTRY_BLOCKED] Execution blocked: account country is UNKNOWN."));
    expect(unknown).toMatch(/confirmar tu país/);
    expect(unknown).toContain("/app/configuracion/pais");
    expect(unknown).not.toMatch(/AIORCH|UNKNOWN/);
    const inactive = mapUserFacingError(new Error("[AIORCH_COUNTRY_INACTIVE] Country AR is not ACTIVE"));
    expect(inactive).toMatch(/no está disponible para el país/);
  });
});
