import { TestPrepDocumentForExport, TestPrepQuestionForExport } from "./test-prep-docx";

function sanitizePdfText(str: string | null | undefined): string {
  if (!str) return "";
  return str
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .replace(/[\r\n]+/g, " ");
}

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
    textLines.push("CLAVE DE RESPUESTAS Y EXPLICACION DOCENTE (USO DOCENTE ONLY)");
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

  // ── Construct PDF 1.4 Binary Streams ──────────────────────────────────────────

  const pdfPagesTextStreams: string[] = [];
  const linesPerPage = 42;
  for (let i = 0; i < textLines.length; i += linesPerPage) {
    const chunk = textLines.slice(i, i + linesPerPage);
    let streamText = "BT /F1 10 Tf 50 780 Td 14 TL\n";
    for (const l of chunk) {
      streamText += `(${sanitizePdfText(l)}) '\n`;
    }
    streamText += "ET";
    pdfPagesTextStreams.push(streamText);
  }

  if (pdfPagesTextStreams.length === 0) {
    pdfPagesTextStreams.push("BT /F1 10 Tf 50 780 Td (Sin contenido) ' ET");
  }

  const numPages = pdfPagesTextStreams.length;

  let pdfObjCount = 0;
  const offsets: number[] = [];

  let pdf = "%PDF-1.4\n";

  function addObj(content: string): number {
    pdfObjCount++;
    offsets[pdfObjCount] = Buffer.byteLength(pdf, "utf8");
    pdf += `${pdfObjCount} 0 obj\n${content}\nendobj\n`;
    return pdfObjCount;
  }

  // 1: Catalog
  const catalogId = addObj("<< /Type /Catalog /Pages 2 0 R >>");

  // 2: Pages placeholder (will build page ref list)
  const pageObjIds: number[] = [];

  // Font object
  const fontObjId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");

  for (let i = 0; i < numPages; i++) {
    const contentsObjId = addObj(`<< /Length ${Buffer.byteLength(pdfPagesTextStreams[i], "utf8")} >>\nstream\n${pdfPagesTextStreams[i]}\nendstream`);
    const pageObjId = addObj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentsObjId} 0 R /Resources << /Font << /F1 ${fontObjId} 0 R >> >> >>`);
    pageObjIds.push(pageObjId);
  }

  // Now overwrite/update Pages object at index 2
  offsets[2] = Buffer.byteLength(pdf, "utf8");
  const pagesObj = `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map(id => `${id} 0 R`).join(" ")}] /Count ${numPages} >>\nendobj\n`;
  pdf += pagesObj;

  const startXref = Buffer.byteLength(pdf, "utf8");
  pdf += "xref\n";
  pdf += `0 ${pdfObjCount + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= pdfObjCount; i++) {
    const off = String(offsets[i] || 0).padStart(10, "0");
    pdf += `${off} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${pdfObjCount + 1} /Root ${catalogId} 0 R >>\nstartxref\n${startXref}\n%%EOF\n`;

  return Buffer.from(pdf, "utf8");
}
