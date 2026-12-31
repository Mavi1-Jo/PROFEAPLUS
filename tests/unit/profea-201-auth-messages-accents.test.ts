import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

// PROFEA-201: los mensajes de registro se muestran con ortografía correcta.
describe("PROFEA-201 mensajes de acceso con tildes", () => {
  const sources = ["src/app/actions/auth.ts", "src/components/auth/signup-form.tsx"].map((p) => readFileSync(p, "utf8"));

  it("no muestra las palabras sin tilde corregidas", () => {
    for (const source of sources) {
      expect(source).not.toMatch(/La contrasena debe|Las contrasenas?s? no|Terminos y Condiciones de|Politica de Privacidad|No hay sesion/);
    }
  });
});
