import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";

// PROFEA-982: botones de la ficha del curso en oscuro y cabecera de "Mis cursos" en teléfono.
const read = (f: string) => readFileSync(f, "utf8");

describe("PROFEA-982: pantallas de cursos", () => {
  it("«Ver Perfil» define texto, borde y fondo oscuros", () => {
    const line = read("src/app/app/cursos/[id]/page.tsx").split("\n").find((l) => l.includes("text-indigo-600"))!;
    for (const c of [/dark:text-/, /dark:border-/, /dark:bg-/]) expect(line).toMatch(c);
  });

  it("«Consentimiento» define texto y borde oscuros", () => {
    const line = read("src/components/students/guardian-consent-modal.tsx").split("\n").find((l) => l.includes("triggerClassName ||"))!;
    for (const c of [/dark:text-/, /dark:border-/]) expect(line).toMatch(c);
  });

  it("la cabecera de «Mis cursos» puede pasar a otra línea", () => {
    expect(read("src/app/app/cursos/page.tsx")).toContain('className="flex flex-wrap items-center justify-between gap-3"');
  });
});
