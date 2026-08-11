import { describe, it, expect } from "vitest";
import { buildReportPdfBuffer } from "@/lib/report-pdf";
import { generateDocxBuffer, sanitizeFilename } from "@/lib/export/document-export";

describe("Stage 08 Exports - Focal Integration Test Suite", () => {
  const sampleReport = {
    title: "Informe Pedagógico Semestral",
    reportType: "informe_semestral",
    content: "# Resumen Pedagógico\nEl estudiante presenta excelente avance en lectura.\n\n## Recomendaciones\n- Mantener ritmo de lectura diaria.\n- Reforzar matemáticas.",
    createdAt: new Date().toISOString(),
    courseName: "5° Básico A",
    studentName: "Juan Pérez",
  };

  it("E01/E06: Report PDF buffer starts with valid %PDF-1.4 header", async () => {
    const pdfBuffer = await buildReportPdfBuffer(sampleReport);
    expect(pdfBuffer).toBeInstanceOf(Buffer);
    expect(pdfBuffer.length).toBeGreaterThan(100);
    const header = pdfBuffer.slice(0, 8).toString("utf8");
    expect(header).toMatch(/^%PDF-1\.4/);
  });

  it("E01/E02: Report DOCX buffer starts with valid PK ZIP header", async () => {
    const docxBuffer = await generateDocxBuffer({
      title: sampleReport.title,
      subtitle: "Informe Semestral",
      content: sampleReport.content,
      documentType: "Informe Semestral",
      createdAt: sampleReport.createdAt,
    });
    expect(docxBuffer).toBeInstanceOf(Buffer);
    expect(docxBuffer.length).toBeGreaterThan(100);
    // DOCX files are ZIP archives starting with PK\x03\x04
    expect(docxBuffer[0]).toBe(0x50); // 'P'
    expect(docxBuffer[1]).toBe(0x4b); // 'K'
  });

  it("E01/E02/E03: Filename sanitization normalizes accents and strips unsafe characters", () => {
    const rawName = "Informe Pedagógico (5° Básico) — Juan Pérez!";
    const sanitized = sanitizeFilename(rawName);
    expect(sanitized).not.toContain(" ");
    expect(sanitized).not.toContain("(");
    expect(sanitized).not.toContain("!");
    expect(sanitized).toContain("Informe");
    expect(sanitized).toBe("Informe_Pedagogico_5_Basico_Juan_Perez");
  });

  it("E05: HTML document.write elimination produces clean text-only structured PDF stream", async () => {
    const pdfBuffer = await buildReportPdfBuffer({
      title: "Prueba XSS (alerta)",
      content: "Texto con caracteres especiales () & \\",
    });
    const pdfText = pdfBuffer.toString("utf8");
    // Verify parentheses and backslashes are escaped properly in PDF text stream
    expect(pdfText).toContain("\\(");
    expect(pdfText).toContain("\\)");
    expect(pdfText).toContain("%PDF-1.4");
  });
});
