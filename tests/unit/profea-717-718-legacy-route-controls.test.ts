import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assertEconomicFirewall,
  resolveLegacyControlsMode,
  runLegacyRouteControls,
} from "@/lib/ai/legacy-route-controls";

const base = {
  operation: "test.op",
  model: "gemini-3.6-flash",
  provider: "gemini",
  runtimeEnv: "production",
  estimatedInputTokens: 500,
  resolveCountry: async () => "CL",
};

describe("PROFEA-717/718 controles de la ruta AI Gateway legacy", () => {
  afterEach(() => {
    delete process.env.AI_LEGACY_ROUTE_CONTROLS;
    vi.restoreAllMocks();
  });

  describe("firewall economico (siempre activo)", () => {
    it("calcula costo peor-caso positivo para un modelo con tarifa", () => {
      expect(assertEconomicFirewall({ ...base })).toBeGreaterThan(0);
    });
    it("falla cerrado con modelo sin tarifa", () => {
      expect(() => assertEconomicFirewall({ ...base, model: "modelo-x" })).toThrow(/AIORCH_ECONOMIC_DENIAL/);
    });
    it.each([0, -1, Number.NaN])("falla cerrado con estimacion de entrada %s", (n) => {
      expect(() => assertEconomicFirewall({ ...base, estimatedInputTokens: n })).toThrow(/AIORCH_ECONOMIC_DENIAL/);
    });
    it.each([0, -5, 8193, Number.POSITIVE_INFINITY])("falla cerrado con salida no acotada %s", (n) => {
      expect(() => assertEconomicFirewall({ ...base, maxOutputTokens: n })).toThrow(/AIORCH_ECONOMIC_DENIAL/);
    });
    it("acepta salida acotada o sin definir (usa el tope por defecto)", () => {
      expect(assertEconomicFirewall({ ...base, maxOutputTokens: 8192 })).toBeGreaterThan(0);
      expect(assertEconomicFirewall({ ...base })).toBeGreaterThan(0);
    });
  });

  describe("pais", () => {
    it("modo por defecto es observe; enforce solo con el valor explicito", () => {
      expect(resolveLegacyControlsMode()).toBe("observe");
      process.env.AI_LEGACY_ROUTE_CONTROLS = "enforce";
      expect(resolveLegacyControlsMode()).toBe("enforce");
      process.env.AI_LEGACY_ROUTE_CONTROLS = "cualquier-otro";
      expect(resolveLegacyControlsMode()).toBe("observe");
    });

    it("enforce bloquea pais UNKNOWN antes de cualquier red", async () => {
      process.env.AI_LEGACY_ROUTE_CONTROLS = "enforce";
      await expect(
        runLegacyRouteControls({ ...base, userId: "u1", resolveCountry: async () => "UNKNOWN" }),
      ).rejects.toThrow(/AIORCH_COUNTRY_BLOCKED/);
    });

    it("observe no bloquea pais UNKNOWN pero lo registra", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const r = await runLegacyRouteControls({ ...base, runtimeEnv: "local", userId: "u1", resolveCountry: async () => "UNKNOWN" });
      expect(r.countryCode).toBe("UNKNOWN");
      expect(warn).toHaveBeenCalled();
    });

    it("sin usuario (llamada de sistema) no se evalua pais", async () => {
      const resolve = vi.fn(async () => "UNKNOWN");
      await runLegacyRouteControls({ ...base, runtimeEnv: "local", resolveCountry: resolve });
      expect(resolve).not.toHaveBeenCalled();
    });

    it("pais valido pasa en enforce (reserva en memoria del plano de control)", async () => {
      process.env.AI_LEGACY_ROUTE_CONTROLS = "enforce";
      const r = await runLegacyRouteControls({ ...base, runtimeEnv: "local", userId: "u1" });
      expect(r.countryCode).toBe("CL");
      await r.settle(true, 0.0001);
    });
  });

  it("el firewall economico bloquea tambien en modo observe", async () => {
    await expect(runLegacyRouteControls({ ...base, runtimeEnv: "local", model: "modelo-x" })).rejects.toThrow(/AIORCH_ECONOMIC_DENIAL/);
  });
});
