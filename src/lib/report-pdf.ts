export type ReportForPdfExport = {
  title: string;
  reportType?: string | null;
  content: string;
  createdAt?: string | null;
  courseName?: string | null;
  studentName?: string | null;
};

function sanitizePdfText(str: string | null | undefined): string {
  if (!str) return "";
  return str
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .replace(/[\r\n]+/g, " ");
}

export const REPORT_TYPE_LABELS: Record<string, string> = {
  informe_semestral: "Informe Semestral",
  informe_conductual: "Informe Conductual",
  informe_progreso: "Informe de Progreso",
  informe_personalidad: "Informe de Personalidad",
  otro: "Informe Pedagógico",
};

// La fuente usa WinAnsi: los signos tipográficos viven entre 0x80 y 0x9F.
const WIN_ANSI: Record<string, string> = {
  "€": "\x80", "‚": "\x82", "„": "\x84", "…": "\x85", "‘": "\x91", "’": "\x92",
  "“": "\x93", "”": "\x94", "•": "\x95", "–": "\x96", "—": "\x97", "™": "\x99",
};

function toWinAnsi(str: string): string {
  return str.normalize("NFC").replace(/[^\x00-\xff]/gu, (char) => WIN_ANSI[char] ?? "?");
}

// Ancho útil de la página con Helvetica 10: unos 90 caracteres (70 en mayúsculas).
function wrapLine(line: string): string[] {
  const max = line === line.toUpperCase() ? 70 : 90;
  const indent = line.match(/^\s*/)?.[0] ?? "";
  const wrapped: string[] = [];
  let current = "";
  for (const word of line.trim().split(/\s+/)) {
    if (current && current.length + 1 + word.length > max) {
      wrapped.push(current);
      current = indent + word;
    } else {
      current = current ? `${current} ${word}` : indent + word;
    }
  }
  wrapped.push(current || " ");
  return wrapped;
}

export async function buildReportPdfBuffer(report: ReportForPdfExport): Promise<Buffer> {
  const typeLabel = REPORT_TYPE_LABELS[report.reportType ?? ""] || "Informe Pedagógico";
  const dateStr = report.createdAt
    ? new Date(report.createdAt).toLocaleDateString("es-CL", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : new Date().toLocaleDateString("es-CL", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });

  const lines: string[] = [];
  lines.push(`PROFE A+ - ${typeLabel.toUpperCase()}`);
  lines.push(`TITULO: ${report.title}`);
  if (report.courseName) lines.push(`CURSO: ${report.courseName}`);
  if (report.studentName) lines.push(`ALUMNO: ${report.studentName}`);
  lines.push(`FECHA: ${dateStr}`);
  lines.push("--------------------------------------------------------------------------------");
  lines.push(" ");

  const rawLines = report.content.split("\n");
  for (const rl of rawLines) {
    const trimmed = rl.trimEnd().replace(/\*\*(.+?)\*\*/g, "$1");
    if (trimmed.startsWith("# ")) {
      lines.push(trimmed.slice(2).toUpperCase());
      lines.push(" ");
    } else if (trimmed.startsWith("## ") || trimmed.startsWith("### ")) {
      lines.push(trimmed.replace(/^#+\s*/, ""));
      lines.push(" ");
    } else if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      lines.push(`  * ${trimmed.slice(2)}`);
    } else {
      lines.push(trimmed);
    }
  }

  lines.push(" ");
  lines.push("--------------------------------------------------------------------------------");
  lines.push("Documento generado por Profe A+. Revisar y aprobar antes de utilizar.");

  const printable = lines.flatMap((line) => wrapLine(toWinAnsi(line)));

  const pdfPagesTextStreams: string[] = [];
  const linesPerPage = 42;
  for (let i = 0; i < printable.length; i += linesPerPage) {
    const chunk = printable.slice(i, i + linesPerPage);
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
    offsets[pdfObjCount] = Buffer.byteLength(pdf, "latin1");
    pdf += `${pdfObjCount} 0 obj\n${content}\nendobj\n`;
    return pdfObjCount;
  }

  const catalogId = addObj("<< /Type /Catalog /Pages 2 0 R >>");
  const pageObjIds: number[] = [];
  const pagesObjId = ++pdfObjCount; // reservado: se escribe al final
  const fontObjId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");

  for (let i = 0; i < numPages; i++) {
    const contentsObjId = addObj(
      `<< /Length ${Buffer.byteLength(pdfPagesTextStreams[i], "latin1")} >>\nstream\n${pdfPagesTextStreams[i]}\nendstream`
    );
    const pageObjId = addObj(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentsObjId} 0 R /Resources << /Font << /F1 ${fontObjId} 0 R >> >> >>`
    );
    pageObjIds.push(pageObjId);
  }

  offsets[pagesObjId] = Buffer.byteLength(pdf, "latin1");
  const pagesObj = `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${numPages} >>\nendobj\n`;
  pdf += pagesObj;

  const startXref = Buffer.byteLength(pdf, "latin1");
  pdf += "xref\n";
  pdf += `0 ${pdfObjCount + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= pdfObjCount; i++) {
    const off = String(offsets[i] || 0).padStart(10, "0");
    pdf += `${off} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${pdfObjCount + 1} /Root ${catalogId} 0 R >>\nstartxref\n${startXref}\n%%EOF\n`;

  return Buffer.from(pdf, "latin1");
}
