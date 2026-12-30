import { describe, it, expect } from "vitest";
import { buildTestPrepPdfBuffer } from "@/lib/test-prep-pdf";

const document = {
  title: "Prueba de fracciones", subject: "Matemática", level: "4° Básico",
  instructions_text: null, study_tips_text: null, include_answers: true,
  total_questions: 1, total_points: 1, created_at: "2026-12-01T00:00:00Z",
};
const questions = [{
  order_index: 1, question_number: 1, section_label: "Selección múltiple",
  question_text: "¿Cuál fracción es equivalente? " + "Explica tu razonamiento. ".repeat(8) + "FIN",
  question_type: "alternativas", options: [{ label: "A", text: "Opción correcta" }],
  correct_answer: "A", explanation: "Explicación breve.", calculation_steps: null, points: 1,
}];

// PROFEA-191: el PDF conserva acentos, no corta el texto y es un archivo válido.
describe("PROFEA-191 contenido del PDF de prueba", () => {
  it("escribe los acentos, ajusta las líneas largas y no repite objetos", async () => {
    const pdf = (await buildTestPrepPdfBuffer({ document, questions })).toString("latin1");
    expect(pdf).toContain("Matemática");
    expect(pdf).toContain("¿Cuál fracción");
    expect(pdf).toContain("FIN");
    const ids = [...pdf.matchAll(/^(\d+) 0 obj$/gm)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("la versión estudiante no lleva la clave", async () => {
    const pdf = (await buildTestPrepPdfBuffer({ document, questions, version: "student" })).toString("latin1");
    expect(pdf).not.toContain("CLAVE DE RESPUESTAS");
  });
});
