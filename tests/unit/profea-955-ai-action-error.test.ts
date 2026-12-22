import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/legal/server-legal-guard", () => ({
  isLegalAcceptanceRequiredError: (e: unknown) => e instanceof Error && e.message === "LEGAL_REQUIRED_MSG",
}));

import { toAiActionErrorMessage } from "@/lib/ai/action-error";

describe("PROFEA-955: errores esperados de IA llegan a la pantalla como texto amable", () => {
  it("limite de IA: mensaje claro, sin terminos tecnicos", () => {
    const msg = toAiActionErrorMessage(
      new Error("Alcanzaste el límite de IA avanzada por ahora. Puedes seguir usando funciones simples con IA estándar."),
    );
    expect(msg).toContain("límite temporal de IA avanzada");
    expect(msg).not.toMatch(/React|Minified|Error:/i);
  });

  it("enfriamiento de funcion pesada", () => {
    const msg = toAiActionErrorMessage(new Error("Esta función usa IA avanzada y estará disponible nuevamente en unas horas."));
    expect(msg).toContain("disponible nuevamente en unas horas");
  });

  it("bloqueo de seguridad de datos: se muestra el texto del bloqueo", () => {
    const msg = toAiActionErrorMessage(new Error("Detectamos información sensible en el texto."));
    expect(msg).toBe("Detectamos información sensible en el texto.");
  });

  it("aceptacion legal pendiente: pasa el mensaje tal cual", () => {
    expect(toAiActionErrorMessage(new Error("LEGAL_REQUIRED_MSG"))).toBe("LEGAL_REQUIRED_MSG");
  });

  it("curso ajeno: mensaje propio para el profesor", () => {
    expect(toAiActionErrorMessage(new Error("El curso especificado no existe o no pertenece al usuario."))).toBe(
      "El curso especificado no existe o no pertenece al usuario.",
    );
  });

  it("errores de sesion siguen lanzandose (null) para abrir el dialogo de inicio de sesion", () => {
    expect(toAiActionErrorMessage(new Error("Unauthorized"))).toBeNull();
    expect(toAiActionErrorMessage(new Error("No autenticado"))).toBeNull();
  });

  it("error desconocido: mensaje generico, nunca el texto interno", () => {
    const msg = toAiActionErrorMessage(new Error("duplicate key value violates unique constraint pg_foo"));
    expect(msg).not.toContain("pg_foo");
    expect(msg).toContain("No pudimos completar esta generación");
  });
});
