import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

// PROFEA-35: los Términos publicados no quedan con el marcador sin rellenar.
describe("PROFEA-35 contacto en los Términos", () => {
  it("muestra el correo de contacto y no el marcador", () => {
    const src = readFileSync("src/app/terminos/page.tsx", "utf8");
    expect(src).toContain("desarrollo.profea@gmail.com");
    expect(src).not.toContain("[Correo de contacto]");
  });
});
