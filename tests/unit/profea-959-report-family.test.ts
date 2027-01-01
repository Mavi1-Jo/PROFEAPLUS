/**
 * PROFEA-959: pedir un informe más cálido no puede hacer que la IA invente
 * apoyo de la familia ni califique cómo se hizo el trabajo.
 */
import { describe, it, expect } from "vitest";
import { FACTS_RULE } from "@/lib/ai/graph/report/nodes";

describe("PROFEA-959 — la regla de veracidad cubre familia y tono", () => {
  it("prohíbe inventar apoyo familiar y dedicación, aunque se pida más calidez", () => {
    expect(FACTS_RULE).toContain("apoyo de la familia");
    expect(FACTS_RULE).toContain("dedicación");
    expect(FACTS_RULE).toContain("no autoriza a añadir hechos");
  });
});
