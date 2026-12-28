import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";

describe("PROFEA-984: Importar alumnos en teléfono", () => {
  const src = readFileSync("src/components/courses/bulk-student-import-modal.tsx", "utf8");

  it("los pasos pueden pasar a otra línea", () => {
    expect(src).toMatch(/flex flex-wrap items-center justify-between[^"]*border-y/);
  });

  it("el pie compensa el margen de la ventana", () => {
    const footer = src.split("\n").find((l) => l.includes("<DialogFooter"))!;
    for (const c of ["-mx-6", "-mb-6", "w-auto"]) expect(footer).toContain(c);
  });
});
