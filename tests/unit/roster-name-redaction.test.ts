import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  ROSTER_NAME_PLACEHOLDER,
  buildRosterNameRedactor,
  clearRosterRedactorCache,
  getRosterNameRedactor,
} from "@/lib/ai-safety/roster-name-redaction";

const P = ROSTER_NAME_PLACEHOLDER;
const redact = buildRosterNameRedactor([
  { first_name: "Zacarias", last_name: "Quilodran" },
  { first_name: "María José", last_name: "Pérez Soto" },
  { first_name: "Ana", last_name: "Rosa" },
]);

describe("PROFEA-137/144: nombre de estudiante escrito a mano en texto libre", () => {
  it("reemplaza nombre y apellido sin importar mayúsculas, tildes ni orden", () => {
    expect(redact("Zacarias Quilodran participó en clase.")).toBe(`${P} participó en clase.`);
    expect(redact("zacarías quilodrán participó")).toBe(`${P} participó`);
    expect(redact("Quilodran, Zacarias faltó el lunes")).toBe(`${P} faltó el lunes`);
    expect(redact("Quilodran Zacarias faltó")).toBe(`${P} faltó`);
  });

  it("reconoce el nombre completo y las formas cortas habituales", () => {
    expect(redact("María José Pérez Soto entregó")).toBe(`${P} entregó`);
    expect(redact("María Pérez entregó")).toBe(`${P} entregó`);
    expect(redact("maria jose perez entregó")).toBe(`${P} entregó`);
    expect(redact("Llamar a Pérez Soto, María José hoy")).toBe(`Llamar a ${P} hoy`);
  });

  it("reemplaza cada aparición", () => {
    expect(redact("Zacarias Quilodran y luego Zacarias Quilodran otra vez")).toBe(`${P} y luego ${P} otra vez`);
  });

  it("no toca un nombre de pila suelto ni palabras comunes", () => {
    expect(redact("Zacarias participó en clase")).toBe("Zacarias participó en clase");
    expect(redact("La rosa es una flor")).toBe("La rosa es una flor");
    expect(redact("Ana leyó un texto sobre la rosa")).toBe("Ana leyó un texto sobre la rosa");
  });

  it("respeta el límite de palabra", () => {
    expect(redact("Zacarias Quilodranesco")).toBe("Zacarias Quilodranesco");
    expect(redact("Ana Rosa, la alumna, llegó")).toBe(`${P}, la alumna, llegó`);
  });

  it("sin nómina o sin apellido no cambia nada", () => {
    expect(buildRosterNameRedactor([])("Zacarias Quilodran")).toBe("Zacarias Quilodran");
    expect(buildRosterNameRedactor([{ first_name: "Zacarias", last_name: "" }])("Zacarias Quilodran")).toBe("Zacarias Quilodran");
  });

  it("guarda la nómina en caché y falla cerrado si no se puede leer", async () => {
    clearRosterRedactorCache();
    const loader = vi.fn().mockResolvedValue([{ first_name: "Zacarias", last_name: "Quilodran" }]);
    const a = await getRosterNameRedactor("u1", loader, 1000);
    await getRosterNameRedactor("u1", loader, 2000);
    expect(loader).toHaveBeenCalledTimes(1);
    expect(a("Zacarias Quilodran")).toBe(P);

    clearRosterRedactorCache();
    await expect(getRosterNameRedactor("u2", vi.fn().mockRejectedValue(new Error("db")), 1000)).rejects.toThrow("db");
  });
});

describe("el gateway aplica el filtro antes del proveedor", () => {
  beforeEach(() => {
    clearRosterRedactorCache();
    vi.resetModules();
  });

  it("cambia el nombre en el prompt, la instrucción de sistema y las partes de texto", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-dummy-service-key");
    vi.doMock("@/lib/supabase/service", () => ({
      createServiceClient: () => ({
        from: () => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: [{ first_name: "Zacarias", last_name: "Quilodran" }], error: null }) }) }) }),
      }),
    }));
    const { redactRosterNamesInRequest } = await import("@/lib/ai/provider-gateway");
    const out = await redactRosterNamesInRequest({
      operation: "report_generate",
      userId: "u1",
      systemInstruction: "Eres un asistente. Zacarias Quilodran es un ejemplo.",
      prompt: "Resumen de Zacarias Quilodran.",
      content: [{ type: "text", text: "Nota: quilodran zacarias." }],
    } as never);
    expect(JSON.stringify(out)).not.toMatch(/Zacarias|Quilodran/i);
    expect(out.prompt).toBe(`Resumen de ${P}.`);
  });

  it("no pasa el texto si la nómina no se puede leer", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-dummy-service-key");
    vi.doMock("@/lib/supabase/service", () => ({
      createServiceClient: () => ({
        from: () => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: null, error: { message: "boom" } }) }) }) }),
      }),
    }));
    const { redactRosterNamesInRequest } = await import("@/lib/ai/provider-gateway");
    await expect(
      redactRosterNamesInRequest({ operation: "report_generate", userId: "u9", prompt: "Zacarias Quilodran" } as never)
    ).rejects.toThrow(/No pudimos verificar los datos de los estudiantes/);
  });

  it("un identificador que no es uuid no tiene nómina: no bloquea ni filtra", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-dummy-service-key");
    vi.doMock("@/lib/supabase/service", () => ({
      createServiceClient: () => ({
        from: () => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: null, error: { code: "22P02", message: "invalid input syntax for type uuid" } }) }) }) }),
      }),
    }));
    const { redactRosterNamesInRequest } = await import("@/lib/ai/provider-gateway");
    const out = await redactRosterNamesInRequest({ operation: "report_generate", userId: "user-1", prompt: "Hola" } as never);
    expect(out.prompt).toBe("Hola");
  });
});
