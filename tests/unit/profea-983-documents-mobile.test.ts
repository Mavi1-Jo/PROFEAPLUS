import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";

describe("PROFEA-983: Documentos escolares en teléfono", () => {
  it("el título y los botones pueden pasar a otra línea", () => {
    const page = readFileSync("src/app/app/documentos-institucionales/page.tsx", "utf8");
    expect(page).toContain('className="flex flex-wrap items-center justify-between gap-3"');
    expect(page).toContain('className="flex flex-wrap gap-2"');
  });
});
