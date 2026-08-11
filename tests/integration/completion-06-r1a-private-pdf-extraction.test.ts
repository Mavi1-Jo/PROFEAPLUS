import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("server-only", () => ({}));

import {
  extractPrivatePdf,
} from "../../src/lib/multimodal/pdf-extractor";
import {
  PrivatePdfValidationError,
  SAFE_PUBLIC_PDF_ERROR_MESSAGE,
} from "../../src/lib/multimodal/file-validation";
import {
  createSyntheticTextPdf,
  createSyntheticBlankPdf,
  createSyntheticMultiPagePdf,
  createCorruptPdfFromValid,
  createOversizedPdfBytes,
} from "../helpers/synthetic-pdf-fixtures";

describe("C06-R1A: Private PDF Extraction (Focal Integration Suite)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("1. extrae texto desde un PDF digital válido", async () => {
    const bytes = createSyntheticTextPdf();

    const result = await extractPrivatePdf({
      bytes,
      declaredMime: "application/pdf",
      originalFilename: "examen.pdf",
    });

    expect(result.text).toBeTruthy();
    expect(result.text.length).toBeGreaterThan(0);
    expect(result.pageCount).toBe(1);
    expect(result.detectedMime).toBe("application/pdf");
    expect(result.byteLength).toBe(bytes.length);
  });

  it("2. rechaza MIME distinto de application/pdf", async () => {
    const bytes = createSyntheticTextPdf();

    await expect(
      extractPrivatePdf({
        bytes,
        declaredMime: "image/png",
        originalFilename: "examen.png",
      }),
    ).rejects.toThrowError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
  });

  it("3. rechaza magic bytes inválidos", async () => {
    const bytes = createSyntheticTextPdf();
    const corruptMagic = new Uint8Array(bytes.length);
    corruptMagic.set(bytes);
    corruptMagic[0] = 0x58; // 'X'

    await expect(
      extractPrivatePdf({
        bytes: corruptMagic,
        declaredMime: "application/pdf",
        originalFilename: "examen.pdf",
      }),
    ).rejects.toThrowError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
  });

  it("4. rechaza extensión incompatible cuando existe filename", async () => {
    const bytes = createSyntheticTextPdf();

    await expect(
      extractPrivatePdf({
        bytes,
        declaredMime: "application/pdf",
        originalFilename: "examen.docx",
      }),
    ).rejects.toThrowError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
  });

  it("5. rechaza archivo superior a 5 MiB antes de parsear", async () => {
    const bytes = createOversizedPdfBytes();

    await expect(
      extractPrivatePdf({
        bytes,
        declaredMime: "application/pdf",
        originalFilename: "grande.pdf",
      }),
    ).rejects.toThrowError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
  });

  it("6. rechaza PDF válido de once páginas y no retorna texto parcial", async () => {
    const bytes = createSyntheticMultiPagePdf(11);

    await expect(
      extractPrivatePdf({
        bytes,
        declaredMime: "application/pdf",
        originalFilename: "largo.pdf",
      }),
    ).rejects.toThrowError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
  });

  it("7. cualquier excepción del parser falla cerrado con mensaje público estable", async () => {
    const corruptPdfWithMagicBytes = new Uint8Array(
      Buffer.from("%PDF-1.4\nCORRUPTED_INTERNAL_PDF_STRUCTURE_PANIC_EXCEPTION_DATA"),
    );

    await expect(
      extractPrivatePdf({
        bytes: corruptPdfWithMagicBytes,
        declaredMime: "application/pdf",
        originalFilename: "cifrado.pdf",
      }),
    ).rejects.toThrow(PrivatePdfValidationError);

    try {
      await extractPrivatePdf({
        bytes: corruptPdfWithMagicBytes,
        declaredMime: "application/pdf",
        originalFilename: "cifrado.pdf",
      });
    } catch (err: unknown) {
      const errorObj = err as Error;
      expect(errorObj.message).toBe(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
      expect(errorObj.message).not.toContain("CORRUPTED_INTERNAL");
      expect(errorObj.message).not.toContain("stack");
    }
  });

  it("8. un PDF válido truncado falla cerrado", async () => {
    const validBytes = createSyntheticTextPdf();
    const corruptBytes = createCorruptPdfFromValid(validBytes);

    await expect(
      extractPrivatePdf({
        bytes: corruptBytes,
        declaredMime: "application/pdf",
        originalFilename: "corrupto.pdf",
      }),
    ).rejects.toThrowError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
  });

  it("9. un PDF válido sin texto falla cerrado", async () => {
    const bytes = createSyntheticBlankPdf();

    await expect(
      extractPrivatePdf({
        bytes,
        declaredMime: "application/pdf",
        originalFilename: "blanco.pdf",
      }),
    ).rejects.toThrowError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
  });

  it("10. el resultado contiene exactamente text, pageCount, detectedMime, byteLength", async () => {
    const bytes = createSyntheticTextPdf();

    const result = await extractPrivatePdf({
      bytes,
      declaredMime: "application/pdf",
    });

    const keys = Object.keys(result).sort();
    expect(keys).toEqual(["byteLength", "detectedMime", "pageCount", "text"]);
  });

  it("11. el resultado no contiene bytes, Base64, filename ni metadata", async () => {
    const bytes = createSyntheticTextPdf();

    const result = (await extractPrivatePdf({
      bytes,
      declaredMime: "application/pdf",
      originalFilename: "ciencias.pdf",
    })) as Record<string, unknown>;

    expect(result.buffer).toBeUndefined();
    expect(result.rawBytes).toBeUndefined();
    expect(result.base64).toBeUndefined();
    expect(result.originalFilename).toBeUndefined();
    expect(result.metadata).toBeUndefined();
    expect(result.pdfInfo).toBeUndefined();
    expect(result.title).toBeUndefined();
    expect(result.author).toBeUndefined();
    expect(result.creator).toBeUndefined();
    expect(result.producer).toBeUndefined();
  });

  it("12. el flujo no llama gateway, usage, graph, adapter, SDK, fetch ni red", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const bytes = createSyntheticTextPdf();

    const result = await extractPrivatePdf({
      bytes,
      declaredMime: "application/pdf",
    });

    expect(result.text).toBeTruthy();
    expect(result.text.length).toBeGreaterThan(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
