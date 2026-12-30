import { describe, it, expect } from "vitest";
import { generateSigeCalificacionesCsv } from "@/lib/export/sige-exporter";

// PROFEA-90: el nombre del archivo conserva las letras de un curso con tildes.
describe("PROFEA-90 nombre del archivo SIGE", () => {
  it("quita las tildes sin reemplazar la letra por guion bajo", () => {
    const res = generateSigeCalificacionesCsv({ courseName: "Matemática 4° Básico", evaluationTitle: "Prueba 1", students: [] } as never);
    expect(res.filename).toContain("SIGE_CALIFICACIONES_Matematica_4__Basico_");
  });
});
