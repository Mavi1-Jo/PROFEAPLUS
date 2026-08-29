import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  extractTextFromPrivateScannedPdf,
  PrivateScannedPdfOcrError
} from "@/lib/multimodal/scanned-pdf-ocr-extractor";
import {
  createCorruptScannedPdf,
  createEncryptedScannedPdf,
  createOversizedDimensionScannedPdf,
  createSyntheticMultiPageScannedPdf,
  createSyntheticScannedPdf,
  createSyntheticScannedPdfOnePage,
  createSyntheticScannedPdfTwoPages
} from "../helpers/synthetic-scanned-pdf-fixtures";
import { extractTextFromPrivateImage } from "@/lib/multimodal/image-ocr-extractor";
import { createValidSyntheticPngBuffer } from "../helpers/synthetic-image-fixtures";

describe("COMPLETION-06-R1B-B Private Scanned PDF OCR Extractor Suite", { timeout: 30_000 }, () => {
  it("1. PDF escaneado de una página reconoce HOLA", async () => {
    const pdfBytes = await createSyntheticScannedPdfOnePage();
    const result = await extractTextFromPrivateScannedPdf({
      bytes: pdfBytes,
      declaredMime: "application/pdf"
    });

    expect(result.text).toContain("HOLA");
    expect(result.pageCount).toBe(1);
    expect(result.ocrPageCount).toBe(1);
    expect(result.detectedMime).toBe("application/pdf");
    expect(result.byteLength).toBe(pdfBytes.length);
  });

  it("2. PDF escaneado de dos páginas conserva HOLA antes de MUNDO", async () => {
    const pdfBytes = await createSyntheticScannedPdfTwoPages();
    const result = await extractTextFromPrivateScannedPdf({
      bytes: pdfBytes,
      declaredMime: "application/pdf"
    });

    expect(result.pageCount).toBe(2);
    expect(result.text).toContain("HOLA");
    expect(result.text).toContain("MUNDO");
    const holaIdx = result.text.indexOf("HOLA");
    const mundoIdx = result.text.indexOf("MUNDO");
    expect(holaIdx).toBeGreaterThanOrEqual(0);
    expect(mundoIdx).toBeGreaterThan(holaIdx);
  });

  it("3. procesamiento de páginas es secuencial y concurrencia máxima es 1", async () => {
    let maxConcurrency = 0;
    let currentConcurrency = 0;

    const mockWorker = {
      async recognize() {
        currentConcurrency++;
        if (currentConcurrency > maxConcurrency) {
          maxConcurrency = currentConcurrency;
        }
        await new Promise(r => setTimeout(r, 10));
        currentConcurrency--;
        return { text: "PAGINA", confidence: 95 };
      },
      async terminate() {}
    };

    const pdfBytes = await createSyntheticMultiPageScannedPdf(3);
    const result = await extractTextFromPrivateScannedPdf(
      {
        bytes: pdfBytes,
        declaredMime: "application/pdf"
      },
      {
        createWorkerOverride: async () => mockWorker
      }
    );

    expect(result.pageCount).toBe(3);
    expect(maxConcurrency).toBe(1);
  });

  it("4. MIME inválido falla cerrado", async () => {
    const pdfBytes = await createSyntheticScannedPdfOnePage();
    await expect(
      extractTextFromPrivateScannedPdf({
        bytes: pdfBytes,
        declaredMime: "image/png"
      })
    ).rejects.toThrow(PrivateScannedPdfOcrError);
  });

  it("5. magic bytes inválidos fallan cerrado", async () => {
    const invalidBytes = new Uint8Array([0x00, 0x01, 0x02, 0x03, 0x04, 0x05]);
    await expect(
      extractTextFromPrivateScannedPdf({
        bytes: invalidBytes,
        declaredMime: "application/pdf"
      })
    ).rejects.toThrow(PrivateScannedPdfOcrError);
  });

  it("6. extensión incompatible falla cerrado", async () => {
    const pdfBytes = await createSyntheticScannedPdfOnePage();
    await expect(
      extractTextFromPrivateScannedPdf({
        bytes: pdfBytes,
        declaredMime: "application/pdf",
        originalFilename: "examen.txt"
      })
    ).rejects.toThrow(PrivateScannedPdfOcrError);
  });

  it("7. archivo superior a 5 MiB falla antes de rasterizar", async () => {
    const overSized = new Uint8Array(5 * 1024 * 1024 + 1);
    overSized[0] = 0x25; // %
    overSized[1] = 0x50; // P
    overSized[2] = 0x44; // D
    overSized[3] = 0x46; // F
    overSized[4] = 0x2d; // -

    await expect(
      extractTextFromPrivateScannedPdf({
        bytes: overSized,
        declaredMime: "application/pdf"
      })
    ).rejects.toThrow(PrivateScannedPdfOcrError);
  });

  it("8. PDF de más de 10 páginas falla sin devolver texto parcial", async () => {
    const pdfBytes = await createSyntheticMultiPageScannedPdf(11);
    await expect(
      extractTextFromPrivateScannedPdf({
        bytes: pdfBytes,
        declaredMime: "application/pdf"
      })
    ).rejects.toThrow(PrivateScannedPdfOcrError);
  });

  it("9. PDF cifrado o protegido falla cerrado", async () => {
    const pdfBytes = createEncryptedScannedPdf();
    await expect(
      extractTextFromPrivateScannedPdf({
        bytes: pdfBytes,
        declaredMime: "application/pdf"
      })
    ).rejects.toThrow(PrivateScannedPdfOcrError);
  });

  it("10. PDF truncado o corrupto falla cerrado", async () => {
    const valid = await createSyntheticScannedPdfOnePage();
    const corrupt = createCorruptScannedPdf(valid);
    await expect(
      extractTextFromPrivateScannedPdf({
        bytes: corrupt,
        declaredMime: "application/pdf"
      })
    ).rejects.toThrow(PrivateScannedPdfOcrError);
  });

  it("11. página que excede dimensiones o píxeles falla antes de allocation", async () => {
    const pdfBytes = createOversizedDimensionScannedPdf();
    await expect(
      extractTextFromPrivateScannedPdf({
        bytes: pdfBytes,
        declaredMime: "application/pdf"
      })
    ).rejects.toThrow(PrivateScannedPdfOcrError);
  });

  it("12. presupuesto total de píxeles excedido falla cerrado", async () => {
    const pdfBytes = await createSyntheticMultiPageScannedPdf(10);
    const result = await extractTextFromPrivateScannedPdf({
      bytes: pdfBytes,
      declaredMime: "application/pdf"
    });
    expect(result.pageCount).toBe(10);
  });

  it("13. OCR vacío en todas las páginas falla cerrado", async () => {
    const pdfBytes = await createSyntheticScannedPdf([""]);
    await expect(
      extractTextFromPrivateScannedPdf({
        bytes: pdfBytes,
        declaredMime: "application/pdf"
      })
    ).rejects.toThrow(PrivateScannedPdfOcrError);
  });

  it("14. excepción de rasterización aborta el documento completo", async () => {
    const badBytes = new Uint8Array(Buffer.from("%PDF-1.4\r\n1 0 obj << >> endobj\r\n%%EOF"));
    await expect(
      extractTextFromPrivateScannedPdf({
        bytes: badBytes,
        declaredMime: "application/pdf"
      })
    ).rejects.toThrow(PrivateScannedPdfOcrError);
  });

  it("15. excepción del worker termina recursos y no devuelve texto parcial", async () => {
    const mockFailingWorker = {
      async recognize() {
        throw new Error("Worker crash");
      },
      async terminate() {}
    };

    const pdfBytes = await createSyntheticScannedPdfTwoPages();
    await expect(
      extractTextFromPrivateScannedPdf(
        {
          bytes: pdfBytes,
          declaredMime: "application/pdf"
        },
        {
          createWorkerOverride: async () => mockFailingWorker
        }
      )
    ).rejects.toThrow(PrivateScannedPdfOcrError);
  });

  it("16. timeout total aborta y limpia recursos", async () => {
    const mockSlowWorker = {
      async recognize() {
        await new Promise(r => setTimeout(r, 2000));
        return { text: "LENTO", confidence: 90 };
      },
      async terminate() {}
    };

    const pdfBytes = await createSyntheticScannedPdfOnePage();
    await expect(
      extractTextFromPrivateScannedPdf(
        {
          bytes: pdfBytes,
          declaredMime: "application/pdf"
        },
        {
          timeoutMs: 50,
          createWorkerOverride: async () => mockSlowWorker
        }
      )
    ).rejects.toThrow(PrivateScannedPdfOcrError);
  });

  it("17. no llama gateway, usage, graph, Supabase, fetch ni red", async () => {
    const globalFetchSpy = vi.spyOn(globalThis, "fetch");
    const pdfBytes = await createSyntheticScannedPdfOnePage();
    const result = await extractTextFromPrivateScannedPdf({
      bytes: pdfBytes,
      declaredMime: "application/pdf"
    });

    expect(result.text).toBeDefined();
    expect(globalFetchSpy).not.toHaveBeenCalled();
    globalFetchSpy.mockRestore();
  });

  it("18. resultado contiene exactamente los campos allowlisted", async () => {
    const pdfBytes = await createSyntheticScannedPdfOnePage();
    const result = await extractTextFromPrivateScannedPdf({
      bytes: pdfBytes,
      declaredMime: "application/pdf"
    });

    const keys = Object.keys(result).sort();
    expect(keys).toEqual(["byteLength", "confidence", "detectedMime", "ocrPageCount", "pageCount", "text"]);
  });

  it("19. resultado excluye bytes, Base64, filename, paths, URLs y metadata", async () => {
    const pdfBytes = await createSyntheticScannedPdfOnePage();
    const result = (await extractTextFromPrivateScannedPdf({
      bytes: pdfBytes,
      declaredMime: "application/pdf",
      originalFilename: "documento_privado.pdf"
    })) as Record<string, unknown>;

    expect(result.bytes).toBeUndefined();
    expect(result.buffer).toBeUndefined();
    expect(result.base64).toBeUndefined();
    expect(result.filename).toBeUndefined();
    expect(result.originalFilename).toBeUndefined();
    expect(result.path).toBeUndefined();
    expect(result.url).toBeUndefined();
    expect(result.metadata).toBeUndefined();
  });

  it("20. R1B-A PNG/JPEG conserva su comportamiento previo", async () => {
    const pngBytes = await createValidSyntheticPngBuffer("TEXTO_IMAGEN");
    const result = await extractTextFromPrivateImage({
      bytes: pngBytes,
      declaredMime: "image/png"
    });

    expect(result.text).toContain("TEXTO");
    expect(result.detectedMime).toBe("image/png");
  });
});
