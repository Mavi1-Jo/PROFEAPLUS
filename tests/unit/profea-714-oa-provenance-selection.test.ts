import { describe, expect, it } from "vitest";
import {
  CANONICAL_BASELINE_OAS,
  formatMultipleObjectives,
  formatObjectiveWithProvenance,
  lookupLearningObjectives,
  normalizeEducationLevel,
  normalizeSubject,
  parseObjectiveProvenance,
  searchLearningObjectives,
} from "@/lib/curriculum/curriculum-engine-service";

/**
 * PROFEA-714 -- procedencia, seleccion y alineacion de OA.
 * El catalogo es REFERENCIAL (6 OA): no acredita cobertura curricular completa.
 */
describe("PROFEA-714 catalogo referencial de OA", () => {
  it("el catalogo contiene exactamente seis OA activos y con procedencia completa", () => {
    expect(CANONICAL_BASELINE_OAS).toHaveLength(6);
    for (const oa of CANONICAL_BASELINE_OAS) {
      expect(oa.active).toBe(true);
      expect(oa.country).toBe("CL");
      expect(oa.curriculum_version).toMatch(/^\d{4}$/);
      expect(oa.code).toMatch(/^OA \d+$/);
      expect(oa.description.length).toBeGreaterThan(20);
    }
    expect(new Set(CANONICAL_BASELINE_OAS.map((o) => o.oa_id)).size).toBe(6);
  });

  it("la procedencia se escribe y se lee de vuelta (ida y vuelta)", () => {
    const oa = CANONICAL_BASELINE_OAS[0];
    const text = formatObjectiveWithProvenance(oa);
    expect(parseObjectiveProvenance(text)).toEqual({
      code: oa.code.toUpperCase(),
      country: oa.country,
      version: oa.curriculum_version,
      isCatalog: true,
    });
  });

  it("texto manual no se marca como procedente del catalogo", () => {
    expect(parseObjectiveProvenance("Fortalecer lectura inicial").isCatalog).toBe(false);
    expect(parseObjectiveProvenance("").isCatalog).toBe(false);
  });

  it("seleccion multiple se formatea como lista con procedencia por OA", () => {
    const two = CANONICAL_BASELINE_OAS.slice(0, 2);
    const out = formatMultipleObjectives(two).split("\n");
    expect(out).toHaveLength(2);
    expect(out.every((l) => l.startsWith("- [OA "))).toBe(true);
    expect(formatMultipleObjectives([])).toBe("");
  });

  it("filtra por asignatura y nivel y busca por texto", () => {
    const mat = lookupLearningObjectives({ subject: "MATEMATICAS", level: "BASICA_1_4", activeOnly: true });
    expect(mat.map((o) => o.oa_id).sort()).toEqual(["cl_mat_b14_oa04", "cl_mat_b14_oa09"]);
    expect(searchLearningObjectives("celula").map((o) => o.oa_id)).toEqual(["cl_cn_b56_oa01"]);
  });

  it("asignaturas/niveles sin catalogo devuelven vacio (alternativa: entrada manual)", () => {
    expect(lookupLearningObjectives({ subject: "MUSICA", level: "BASICA_1_4" })).toHaveLength(0);
    expect(lookupLearningObjectives({ country: "MX" as never })).toHaveLength(0);
    expect(searchLearningObjectives("zzz-inexistente")).toHaveLength(0);
  });

  it("normaliza asignatura y nivel libres, y no inventa los desconocidos", () => {
    expect(normalizeSubject("Matemática")).toBe("MATEMATICAS");
    expect(normalizeEducationLevel("3° básico")).toBe("BASICA_1_4");
    expect(normalizeSubject("Asignatura inventada")).toBeUndefined();
    expect(normalizeEducationLevel(undefined)).toBeUndefined();
  });
});
