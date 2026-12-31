import { TestPrepDocumentForExport, TestPrepQuestionForExport } from "./test-prep-docx";
import { renderTextPdf } from "./report-pdf";

function parseOptions(options: unknown): { label: string; text: string }[] {
  if (!Array.isArray(options)) return [];
  return options.filter(
    (o): o is { label: string; text: string } =>
      typeof o === "object" &&
      o !== null &&
      typeof (o as Record<string, unknown>).label === "string" &&
      typeof (o as Record<string, unknown>).text === "string"
  );
}

export async function buildTestPrepPdfBuffer(args: {
  document: TestPrepDocumentForExport;
  questions: TestPrepQuestionForExport[];
  version?: "student" | "teacher";
}): Promise<Buffer> {
  const { document: doc, questions, version = "teacher" } = args;
  const isStudent = version === "student";

  const sorted = [...questions].sort(
    (a, b) => a.order_index - b.order_index || a.question_number - b.question_number
  );

  const textLines: string[] = [];

  const versionTag = isStudent ? "VERSIÓN ESTUDIANTE" : "VERSIÓN DOCENTE";
  textLines.push(`PROFE A+ - ${versionTag}`);
  textLines.push(`TITULO: ${doc.title || "Material de Preparacion de Prueba"}`);
  textLines.push(`ASIGNATURA: ${doc.subject || "General"}${doc.level ? ` | NIVEL: ${doc.level}` : ""}`);
  textLines.push("--------------------------------------------------------------------------------");

  if (doc.instructions_text?.trim()) {
    textLines.push("INSTRUCCIONES:");
    textLines.push(doc.instructions_text.trim());
    textLines.push(" ");
  }

  if (doc.study_tips_text?.trim()) {
    textLines.push("CONSEJOS DE ESTUDIO:");
    textLines.push(doc.study_tips_text.trim());
    textLines.push(" ");
  }

  textLines.push("PREGUNTAS:");
  textLines.push(" ");

  for (const q of sorted) {
    if (q.section_label) {
      textLines.push(`[${q.section_label}]`);
    }
    const pts = q.points === 1 ? "1 pto" : `${q.points} pts`;
    textLines.push(`${q.question_number}. ${q.question_text} (${pts})`);

    const opts = parseOptions(q.options);
    for (const opt of opts) {
      textLines.push(`   ${opt.label}) ${opt.text}`);
    }

    if (opts.length === 0) {
      textLines.push("   ___________________________________________________________");
    }
    textLines.push(" ");
  }

  if (!isStudent && doc.include_answers && sorted.length > 0) {
    textLines.push("--------------------------------------------------------------------------------");
    textLines.push("CLAVE DE RESPUESTAS Y EXPLICACIÓN DOCENTE (SOLO USO DOCENTE)");
    textLines.push(" ");

    for (const q of sorted) {
      textLines.push(`${q.question_number}. Respuesta: ${q.correct_answer || "—"}`);
      if (q.explanation?.trim()) {
        textLines.push(`   Explicación: ${q.explanation.trim()}`);
      }
      if (q.calculation_steps?.trim()) {
        textLines.push(`   Pasos: ${q.calculation_steps.trim().replace(/\n/g, " | ")}`);
      }
      textLines.push(" ");
    }
  }

  // PROFEA-191: mismo render que los informes (acentos, ajuste de línea y fuente válida).
  return renderTextPdf(textLines.flatMap((line) => line.split(/\r?\n/)));
}
