/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  PrivatePiiRedactionError,
  redactPrivatePii
} from "@/lib/multimodal/pii-redactor";
import { extractTextFromPrivateScannedPdf } from "@/lib/multimodal/scanned-pdf-ocr-extractor";
import { createSyntheticScannedPdfOnePage } from "../helpers/synthetic-scanned-pdf-fixtures";

describe("COMPLETION-06-R2 Private PII Redaction Suite", () => {
  it("1. redacta correctamente RUT, email, teléfono y nombre de estudiante", () => {
    const rawText = "Alumno: Juan Perez Silva\nRUT: 12.345.678-9\nContacto: juan.perez@escuela.cl\nTelefono: +56912345678";
    const result = redactPrivatePii({ text: rawText });

    expect(result.sanitizedText).toContain("[NOMBRE_ESTUDIANTE]");
    expect(result.sanitizedText).toContain("[RUT_REDACTADO]");
    expect(result.sanitizedText).toContain("[EMAIL_REDACTADO]");
    expect(result.sanitizedText).toContain("[TELEFONO_REDACTADO]");
    expect(result.sanitizedText).not.toContain("Juan Perez");
    expect(result.sanitizedText).not.toContain("12.345.678-9");
    expect(result.sanitizedText).not.toContain("juan.perez@escuela.cl");
    expect(result.redactedCount).toBeGreaterThanOrEqual(4);
    expect(result.detectedCategories).toEqual(["EMAIL", "NOMBRE_ESTUDIANTE", "RUT", "TELEFONO"]);
  });

  it("2. texto limpio sin PII retorna texto intacto con redactedCount 0", () => {
    const cleanText = "Evaluacion de Historia Universal\nPregunta 1: Explique la Revolucion Francesa.";
    const result = redactPrivatePii({ text: cleanText });

    expect(result.sanitizedText).toBe(cleanText);
    expect(result.redactedCount).toBe(0);
    expect(result.detectedCategories).toEqual([]);
    expect(result.byteLength).toBeGreaterThan(0);
  });

  it("3. entrada nula o tipo no string falla cerrado", () => {
    expect(() => redactPrivatePii(null as any)).toThrow(PrivatePiiRedactionError);
    expect(() => redactPrivatePii({ text: 12345 as any })).toThrow(PrivatePiiRedactionError);
  });

  it("4. texto vacio falla cerrado", () => {
    expect(() => redactPrivatePii({ text: "" })).toThrow(PrivatePiiRedactionError);
  });

  it("5. procesa múltiples entidades PII en el mismo documento", () => {
    const multiText = "Estudiante: Maria Gomez\nRUT: 9.876.543-2\nEmail: maria@colegio.cl\nEstudiante: Carlos Soto\nRUT: 11.222.333-K";
    const result = redactPrivatePii({ text: multiText });

    expect(result.redactedCount).toBeGreaterThanOrEqual(4);
    expect(result.sanitizedText).not.toContain("Maria Gomez");
    expect(result.sanitizedText).not.toContain("Carlos Soto");
    expect(result.sanitizedText).not.toContain("9.876.543-2");
    expect(result.sanitizedText).not.toContain("11.222.333-K");
  });

  it("6. no llama gateway, usage, graph, Supabase, fetch ni red", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const result = redactPrivatePii({ text: "Texto de prueba sin PII" });

    expect(result.sanitizedText).toBeDefined();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("7. resultado contiene estrictamente los 4 campos allowlisted", () => {
    const result = redactPrivatePii({ text: "RUT: 12.345.678-9" });
    const keys = Object.keys(result).sort();
    expect(keys).toEqual(["byteLength", "detectedCategories", "redactedCount", "sanitizedText"]);
  });

  it("8. resultado excluye texto crudo con PII, Base64, filename, paths y metadata", () => {
    const result = redactPrivatePii({ text: "Correo: test@escuela.cl" }) as Record<string, unknown>;

    expect(result.rawText).toBeUndefined();
    expect(result.bytes).toBeUndefined();
    expect(result.base64).toBeUndefined();
    expect(result.filename).toBeUndefined();
    expect(result.path).toBeUndefined();
    expect(result.metadata).toBeUndefined();
  });

  it("9. pipeline integrado R1B-B + R2 procesa y sanitiza texto extraido", async () => {
    const pdfBytes = await createSyntheticScannedPdfOnePage();
    const extracted = await extractTextFromPrivateScannedPdf({
      bytes: pdfBytes,
      declaredMime: "application/pdf"
    });

    const redacted = redactPrivatePii({ text: extracted.text });
    expect(redacted.sanitizedText).toBeDefined();
    expect(redacted.byteLength).toBeGreaterThan(0);
  }, 30_000);
});
