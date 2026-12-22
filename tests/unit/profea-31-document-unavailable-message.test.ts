import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

describe("PROFEA-31: la pantalla muestra por qué no se generó el documento", () => {
  it("el botón enseña el error devuelto por la acción", () => {
    const button = readFileSync("src/components/institutional-documents/generate-institutional-document-button.tsx", "utf8");
    expect(button).toContain("toast.error(result.error)");
  });
});
