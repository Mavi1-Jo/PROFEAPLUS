/**
 * PROFEA-976 — el PDF de informes no deja texto fuera de la página con palabras o
 * direcciones web muy largas. Anchos de Helvetica (milésimas de em): W 944, ñ 556, i 222.
 * A 10 pt caben 512 pt entre márgenes: 54 «W», 92 «ñ» o 230 «i».
 */
import { describe, expect, it } from "vitest";
import { buildReportPdfBuffer } from "@/lib/report-pdf";

async function build(content: string) {
  const buffer = await buildReportPdfBuffer({ title: "Informe de Progreso", reportType: "informe_progreso", content });
  return buffer.toString("latin1");
}

const textLines = (pdf: string) => [...pdf.matchAll(/^\((.*)\) '$/gm)].map((m) => m[1]);

/** Líneas del cuerpo: entre los dos separadores, sin las vacías. */
async function body(content: string) {
  const lines = textLines(await build(content));
  const separators = lines.flatMap((line, i) => (line.startsWith("-----") ? [i] : []));
  return lines.slice(separators[0] + 1, separators[1]).filter((line) => line.trim());
}

describe("PROFEA-976 — palabras muy largas en el PDF de informes", () => {
  it("una palabra del ancho exacto de la página queda en una línea", async () => {
    expect(await body("W".repeat(54))).toEqual(["W".repeat(54)]);
  });

  it("un carácter más de lo que cabe la parte en dos, sin perder ninguno", async () => {
    expect(await body("W".repeat(55))).toEqual(["W".repeat(54), "W"]);
  });

  it("parte según el ancho de la letra, no según la cantidad de caracteres", async () => {
    expect(await body("i".repeat(231))).toEqual(["i".repeat(230), "i"]);
  });

  it("no daña tildes ni eñes al partir texto continuo", async () => {
    expect(await body("ñ".repeat(200))).toEqual(["ñ".repeat(92), "ñ".repeat(92), "ñ".repeat(16)]);
    const mixed = "áéíóúñÁÉÍÓÚÑ".repeat(30);
    expect((await body(mixed)).join("")).toBe(mixed);
  });

  it("parte una dirección web larga y conserva el texto que la sigue", async () => {
    const url = `https://ejemplo.cl/informes/${"seguimiento-pedagogico-".repeat(12)}fin`;
    const lines = await body(`Ver ${url} antes de la reunión`);

    expect(lines.length).toBeGreaterThan(2);
    expect(lines[0].startsWith("Ver https://")).toBe(true);
    expect(lines.join("").replace(/ /g, "")).toBe(`Ver${url}antesdelareunión`.replace(/ /g, ""));
  });

  it("no saca de la página una palabra ancha que sigue a un texto corto", async () => {
    expect(await body(`Nota ${"W".repeat(52)}`)).toEqual(["Nota", "W".repeat(52)]);
  });

  it("mantiene la sangría de una lista al partir", async () => {
    const lines = await body(`- ${"W".repeat(120)}`);

    expect(lines.length).toBe(3);
    expect(lines.every((line) => line.startsWith("  "))).toBe(true);
    expect(lines.join("").replace(/[ *]/g, "")).toBe("W".repeat(120));
  });

  it("reparte en varias páginas todas las líneas partidas", async () => {
    const pdf = await build("W".repeat(54 * 100));

    expect(pdf.match(/\/Count (\d+)/)?.[1]).toBe("3");
    expect(textLines(pdf).filter((line) => line.startsWith("W")).join("")).toBe("W".repeat(54 * 100));
    for (const stream of pdf.match(/BT [\s\S]*?ET/g)!) {
      expect(textLines(stream).length).toBeLessThanOrEqual(42);
    }
  });
});
