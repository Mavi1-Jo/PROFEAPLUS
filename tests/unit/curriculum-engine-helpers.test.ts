import { describe, it, expect } from "vitest";
import {
  normalizeSubject,
  normalizeEducationLevel,
  formatObjectiveWithProvenance,
  formatMultipleObjectives,
  parseObjectiveProvenance,
  searchLearningObjectives,
  CANONICAL_BASELINE_OAS,
} from "@/lib/curriculum/curriculum-engine-service";

describe("Curriculum Engine Helpers (P0-01)", () => {
  describe("normalizeSubject", () => {
    it("normalizes language variations to LENGUAJE", () => {
      expect(normalizeSubject("Lenguaje")).toBe("LENGUAJE");
      expect(normalizeSubject("Lenguaje y Comunicación")).toBe("LENGUAJE");
      expect(normalizeSubject("lengua castellana")).toBe("LENGUAJE");
      expect(normalizeSubject("Literatura")).toBe("LENGUAJE");
    });

    it("normalizes math variations to MATEMATICAS", () => {
      expect(normalizeSubject("Matemática")).toBe("MATEMATICAS");
      expect(normalizeSubject("Matemáticas")).toBe("MATEMATICAS");
      expect(normalizeSubject("Álgebra")).toBe("MATEMATICAS");
    });

    it("normalizes science variations to CIENCIAS_NATURALES", () => {
      expect(normalizeSubject("Ciencias Naturales")).toBe("CIENCIAS_NATURALES");
      expect(normalizeSubject("Biología")).toBe("CIENCIAS_NATURALES");
    });

    it("normalizes history variations to HISTORIA_GEOGRAFIA_CS", () => {
      expect(normalizeSubject("Historia")).toBe("HISTORIA_GEOGRAFIA_CS");
      expect(normalizeSubject("Historia, Geografía y Ciencias Sociales")).toBe("HISTORIA_GEOGRAFIA_CS");
    });

    it("returns undefined for unrecognized or empty subject", () => {
      expect(normalizeSubject("")).toBeUndefined();
      expect(normalizeSubject(undefined)).toBeUndefined();
      expect(normalizeSubject("Astronáutica Cuántica")).toBeUndefined();
    });
  });

  describe("normalizeEducationLevel", () => {
    it("normalizes basic cycle 1 (1°-4° básico)", () => {
      expect(normalizeEducationLevel("1° Básico")).toBe("BASICA_1_4");
      expect(normalizeEducationLevel("4° basico")).toBe("BASICA_1_4");
      expect(normalizeEducationLevel("BASICA_1_4")).toBe("BASICA_1_4");
    });

    it("normalizes basic cycle 2 (5°-6° básico)", () => {
      expect(normalizeEducationLevel("5° Básico")).toBe("BASICA_5_6");
      expect(normalizeEducationLevel("6° basico")).toBe("BASICA_5_6");
    });

    it("normalizes secondary cycle 1 (1°-2° medio)", () => {
      expect(normalizeEducationLevel("1° Medio")).toBe("MEDIA_1_2");
      expect(normalizeEducationLevel("2° medio")).toBe("MEDIA_1_2");
    });

    it("returns undefined for unrecognized level", () => {
      expect(normalizeEducationLevel("")).toBeUndefined();
      expect(normalizeEducationLevel(undefined)).toBeUndefined();
      expect(normalizeEducationLevel("Doctorado")).toBeUndefined();
    });
  });

  describe("Provenance Formatting and Parsing", () => {
    const sampleOa = CANONICAL_BASELINE_OAS[0];

    it("formats single OA with full provenance metadata", () => {
      const formatted = formatObjectiveWithProvenance(sampleOa);
      expect(formatted).toBe(`[OA 01 | MINEDUC CL 2018] ${sampleOa.description}`);
    });

    it("formats multiple OAs into bullet points", () => {
      const multiple = formatMultipleObjectives([CANONICAL_BASELINE_OAS[0], CANONICAL_BASELINE_OAS[1]]);
      expect(multiple).toContain(`- [OA 01 | MINEDUC CL 2018]`);
      expect(multiple).toContain(`- [OA 05 | MINEDUC CL 2018]`);
    });

    it("parses provenance from formatted catalog string", () => {
      const formatted = formatObjectiveWithProvenance(sampleOa);
      const parsed = parseObjectiveProvenance(formatted);
      expect(parsed.isCatalog).toBe(true);
      expect(parsed.code).toBe("OA 01");
      expect(parsed.country).toBe("CL");
      expect(parsed.version).toBe("2018");
    });

    it("returns isCatalog=false for custom teacher text", () => {
      const parsed = parseObjectiveProvenance("Los estudiantes resolverán ejercicios prácticos en parejas.");
      expect(parsed.isCatalog).toBe(false);
      expect(parsed.code).toBeUndefined();
    });
  });

  describe("searchLearningObjectives", () => {
    it("finds OA by code", () => {
      const results = searchLearningObjectives("OA 04");
      expect(results.length).toBe(1);
      expect(results[0].oa_id).toBe("cl_mat_b14_oa04");
    });

    it("finds OA by keyword in description", () => {
      const results = searchLearningObjectives("células");
      expect(results.length).toBe(1);
      expect(results[0].oa_id).toBe("cl_cn_b56_oa01");
    });

    it("finds OA by axis", () => {
      const results = searchLearningObjectives("Lectura");
      expect(results.length).toBe(2);
      expect(results.every((r) => r.subject === "LENGUAJE")).toBe(true);
    });

    it("returns empty array when query does not match", () => {
      const results = searchLearningObjectives("astrofisica nuclear no existente");
      expect(results.length).toBe(0);
    });
  });
});
