import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  getTeacherCountryPack,
  updateTeacherCountryPack,
} from "@/app/actions/country-pack";
import {
  COUNTRY_PACKS,
  resolveCountryPack,
} from "@/lib/country-pack/country-pack-service";

vi.mock("@/lib/supabase/server", () => {
  return {
    createClient: vi.fn(),
  };
});

import { createClient } from "@/lib/supabase/server";

describe("P2-03 Country Pack Regionalization Unit Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Domain & Framework Presets", () => {
    it("has Chile as GA active canonical baseline", () => {
      const chile = COUNTRY_PACKS.CL;
      expect(chile.metadata.status).toBe("GA");
      expect(chile.metadata.country_code).toBe("CL");
      expect(chile.grading.default_scale).toBe("CHILE_NUMERIC_1_TO_7");
      expect(chile.grading.passing_grade).toBe(4.0);
      expect(chile.grading.minimum_grade).toBe(1.0);
      expect(chile.grading.maximum_grade).toBe(7.0);
      expect(chile.vocabulary.guardian).toBe("Apoderado");
    });

    it("has Mexico, Colombia, Peru and Argentina configured as pilot frameworks", () => {
      const pilots = ["MX", "CO", "PE", "AR"] as const;
      pilots.forEach((code) => {
        const pack = COUNTRY_PACKS[code];
        expect(pack).toBeDefined();
        expect(pack.metadata.country_code).toBe(code);
        expect(pack.grading.passing_grade).toBeGreaterThan(0);
        expect(pack.grading.maximum_grade).toBeGreaterThan(pack.grading.passing_grade);
        expect(pack.metadata.official_currency).toBeTruthy();
      });
    });

    it("resolves Chile fallback for unknown country codes fail-safe", () => {
      const resolved = resolveCountryPack("UNKNOWN");
      expect(resolved.metadata.country_code).toBe("CL");
    });
  });

  describe("Server Action: getTeacherCountryPack", () => {
    it("returns default Chile pack and all 5 supported frameworks when unauthenticated", async () => {
      vi.mocked(createClient).mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({ data: { user: null } }),
        },
      } as unknown as Awaited<ReturnType<typeof createClient>>);

      const result = await getTeacherCountryPack();

      expect(result.success).toBe(true);
      expect(result.activePack.metadata.country_code).toBe("CL");
      expect(result.isConfirmed).toBe(false);
      expect(result.availablePacks).toHaveLength(5);

      const codes = result.availablePacks.map((p) => p.countryCode);
      expect(codes).toEqual(["CL", "MX", "CO", "PE", "AR"]);
    });

    it("loads teacher custom country preference from profile when authenticated", async () => {
      vi.mocked(createClient).mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: "user_docente_mx" } },
          }),
        },
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { country_code: "MX", country_source: "user_confirmed" },
              }),
            }),
          }),
        }),
      } as unknown as Awaited<ReturnType<typeof createClient>>);

      const result = await getTeacherCountryPack();

      expect(result.success).toBe(true);
      expect(result.activePack.metadata.country_code).toBe("MX");
      expect(result.activePack.metadata.country_name).toBe("México");
      expect(result.isConfirmed).toBe(true);
    });
  });

  describe("Server Action: updateTeacherCountryPack", () => {
    it("rejects unsupported country codes fail-closed", async () => {
      const result = await updateTeacherCountryPack("US");
      expect(result.success).toBe(false);
      expect(result.error).toMatch(/no soportado|inválido/i);
    });

    it("rejects unauthenticated caller fail-closed", async () => {
      vi.mocked(createClient).mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({ data: { user: null } }),
        },
      } as unknown as Awaited<ReturnType<typeof createClient>>);

      const result = await updateTeacherCountryPack("CO");
      expect(result.success).toBe(false);
      expect(result.error).toMatch(/iniciar sesión/i);
    });

    it("successfully updates profile and returns new resolved active pack", async () => {
      const updateMock = vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null }),
      });

      vi.mocked(createClient).mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: "user_docente_123" } },
          }),
        },
        from: vi.fn().mockReturnValue({
          update: updateMock,
        }),
      } as unknown as Awaited<ReturnType<typeof createClient>>);

      const result = await updateTeacherCountryPack("PE");
      expect(result.success).toBe(true);
      expect(result.activePack?.metadata.country_code).toBe("PE");
      expect(result.activePack?.metadata.country_name).toBe("Perú");
      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          country_code: "PE",
          country_source: "user_confirmed",
        })
      );
    });
  });
});
