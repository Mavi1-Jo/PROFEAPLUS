import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const page = readFileSync(join(process.cwd(), "src/app/app/informes/[id]/page.tsx"), "utf8");

describe("PROFEA-29: un informe aprobado se muestra de solo lectura (el servidor solo deja editar borradores)", () => {
  it("el editor con boton Guardar solo se muestra para borradores", () => {
    expect(page).toContain('doc.status !== "draft" ?');
    expect(page).toMatch(/<ReportEditor[\s\S]*initialContent=\{content\}/);
  });

  it("el informe aprobado explica por que no se edita, en vez de fallar al guardar", () => {
    expect(page).toContain('doc.status === "approved"');
    expect(page).toContain("Este informe ya está aprobado y no se puede editar");
  });

  it("la restriccion del servidor sigue vigente", () => {
    const action = readFileSync(join(process.cwd(), "src/app/actions/reports-persistence.ts"), "utf8");
    expect(action).toContain('current.status !== "draft"');
    expect(action).toContain("Solo se pueden editar borradores");
  });
});
