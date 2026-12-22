import { describe, it, expect } from "vitest";
import { buildReportPdfBuffer } from "@/lib/report-pdf";

const paragraph = "Durante este período el curso concluyó la unidad de números y debe reforzar la resolución de problemas. ".repeat(12);

async function build(content = paragraph) {
  const buffer = await buildReportPdfBuffer({ title: "Informe de Progreso", reportType: "informe_progreso", content });
  return buffer.toString("latin1");
}

const textLines = (pdf: string) => [...pdf.matchAll(/^\((.*)\) '$/gm)].map((m) => m[1]);

describe("PROFEA-958 — PDF de informes", () => {
  it("no repite números de objeto y la fuente apunta a una fuente", async () => {
    const pdf = await build();
    const ids = [...pdf.matchAll(/^(\d+) 0 obj$/gm)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    const fontId = pdf.match(/\/F1 (\d+) 0 R/)?.[1];
    expect(pdf).toMatch(new RegExp(`^${fontId} 0 obj\\n<< /Type /Font `, "m"));
  });

  it("cada posición de la tabla xref apunta a su objeto", async () => {
    const pdf = await build();
    const entries = [...pdf.matchAll(/^(\d{10}) 00000 n $/gm)];
    entries.forEach((entry, index) => {
      expect(pdf.slice(Number(entry[1])).startsWith(`${index + 1} 0 obj`)).toBe(true);
    });
  });

  it("escribe tildes y signos tipográficos en WinAnsi", async () => {
    const pdf = await build("La niña avanzó: “muy bien” — sigue así 🎉");
    expect(pdf).toContain("La niña avanzó: \x93muy bien\x94 \x97 sigue así ?");
  });

  it("parte los párrafos para que no se salgan de la página", async () => {
    const lines = textLines(await build());
    expect(lines.length).toBeGreaterThan(12);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(90);
    expect(lines.join(" ")).toContain("resolución de problemas.");
  });

  it("quita las marcas de negrita", async () => {
    expect(await build("Un **logro** importante")).toContain("(Un logro importante) '");
  });
});
