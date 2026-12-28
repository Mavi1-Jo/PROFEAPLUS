import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";

// PROFEA-979: un recuadro con fondo claro sin variante oscura hereda el texto claro del tema.
const FILES = [
  "src/app/app/comunicaciones/page.tsx",
  "src/app/app/informes/page.tsx",
  "src/app/app/evaluaciones/page.tsx",
  "src/app/app/estilo/page.tsx",
  "src/app/app/admin/ai-diagnostics/page.tsx",
  "src/components/reinforcement/reinforcement-list.tsx",
];
const TRANSLUCENT_LIGHT = /\bbg-(?:(?:amber|blue|red)-50\/\d+|white\/\d+)/;

describe("PROFEA-979: recuadros claros legibles en modo oscuro", () => {
  for (const file of FILES) {
    it(file, () => {
      const lines = readFileSync(file, "utf8").split("\n").filter((l) => TRANSLUCENT_LIGHT.test(l));
      expect(lines.length).toBeGreaterThan(0);
      expect(lines.filter((l) => !/\bdark:bg-/.test(l))).toEqual([]);
    });
  }
});
