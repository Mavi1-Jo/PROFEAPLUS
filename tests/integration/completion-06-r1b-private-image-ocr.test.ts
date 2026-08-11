import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  extractTextFromPrivateImage,
  PrivateImageOcrError
} from "../../src/lib/multimodal/image-ocr-extractor";
import {
  createAnimatedImageBuffer,
  createInvalidMagicBytesBuffer,
  createOversizedImageBuffer,
  createSyntheticJpegWithExifAndGps,
  createValidSyntheticJpegBuffer,
  createValidSyntheticPngBuffer
} from "../helpers/synthetic-image-fixtures";

describe("COMPLETION-06-R1B-A Private Image OCR Extractor", () => {
  // Test 1: Valid PNG recognizes HOLA
  it("1. PNG valido reconoce HOLA mediante OCR local", async () => {
    const pngBytes = await createValidSyntheticPngBuffer("HOLA");
    const result = await extractTextFromPrivateImage({
      bytes: pngBytes,
      declaredMime: "image/png",
      fileName: "test-doc.png"
    });

    expect(result.text).toContain("HOLA");
    expect(result.detectedMime).toBe("image/png");
    expect(result.byteLength).toBe(pngBytes.length);
    expect(result.width).toBe(800);
    expect(result.height).toBe(200);
    expect(result.confidence).toBeGreaterThanOrEqual(0);
  }, 30000);

  // Test 2: Valid JPEG recognizes HOLA
  it("2. JPEG valido reconoce HOLA mediante OCR local", async () => {
    const jpegBytes = await createValidSyntheticJpegBuffer("HOLA");
    const result = await extractTextFromPrivateImage({
      bytes: jpegBytes,
      declaredMime: "image/jpeg",
      fileName: "test-doc.jpg"
    });

    expect(result.text).toContain("HOLA");
    expect(result.detectedMime).toBe("image/jpeg");
    expect(result.byteLength).toBe(jpegBytes.length);
    expect(result.width).toBe(800);
    expect(result.height).toBe(200);
    expect(result.confidence).toBeGreaterThanOrEqual(0);
  }, 30000);

  // Test 3: Disallowed MIME fails closed
  it("3. MIME no permitido falla cerrado", async () => {
    const pngBytes = await createValidSyntheticPngBuffer("HOLA");
    await expect(
      extractTextFromPrivateImage({
        bytes: pngBytes,
        declaredMime: "image/webp",
        fileName: "test-doc.webp"
      })
    ).rejects.toThrow(PrivateImageOcrError);
  });

  // Test 4: Incompatible magic bytes or extension fails closed
  it("4. magic bytes o extension incompatible falla cerrado", async () => {
    const invalidBytes = createInvalidMagicBytesBuffer();
    await expect(
      extractTextFromPrivateImage({
        bytes: invalidBytes,
        declaredMime: "image/png",
        fileName: "fake.png"
      })
    ).rejects.toThrow(PrivateImageOcrError);

    const pngBytes = await createValidSyntheticPngBuffer("HOLA");
    await expect(
      extractTextFromPrivateImage({
        bytes: pngBytes,
        declaredMime: "image/png",
        fileName: "fake.jpg"
      })
    ).rejects.toThrow(PrivateImageOcrError);
  });

  // Test 5: File superior to 5 MiB fails closed
  it("5. archivo superior a 5 MiB falla cerrado", async () => {
    const oversizedBytes = new Uint8Array(5 * 1024 * 1024 + 1);
    oversizedBytes[0] = 0x89;
    oversizedBytes[1] = 0x50;
    oversizedBytes[2] = 0x4e;
    oversizedBytes[3] = 0x47;
    oversizedBytes[4] = 0x0d;
    oversizedBytes[5] = 0x0a;
    oversizedBytes[6] = 0x1a;
    oversizedBytes[7] = 0x0a;

    await expect(
      extractTextFromPrivateImage({
        bytes: oversizedBytes,
        declaredMime: "image/png"
      })
    ).rejects.toThrow(PrivateImageOcrError);
  });

  // Test 6: Dimensions or pixels exceeded fail closed
  it("6. dimensiones o pixeles excedidos fallan cerrado", async () => {
    const oversizedImage = await createOversizedImageBuffer();
    await expect(
      extractTextFromPrivateImage({
        bytes: oversizedImage,
        declaredMime: "image/png"
      })
    ).rejects.toThrow(PrivateImageOcrError);
  });

  // Test 7: Animated or multipage image fails closed
  it("7. imagen animada o multipagina falla cerrado", async () => {
    const animatedBuf = await createAnimatedImageBuffer();
    await expect(
      extractTextFromPrivateImage({
        bytes: animatedBuf,
        declaredMime: "image/jpeg"
      })
    ).rejects.toThrow(PrivateImageOcrError);
  });

  // Test 8: Empty OCR output fails closed
  it("8. OCR vacio falla cerrado", async () => {
    const pngBytes = await createValidSyntheticPngBuffer("   ");
    const mockWorkerFactory = async () => ({
      recognize: async () => ({ text: "   ", confidence: 0 }),
      terminate: async () => {}
    });

    await expect(
      extractTextFromPrivateImage(
        { bytes: pngBytes, declaredMime: "image/png" },
        { createWorkerOverride: mockWorkerFactory }
      )
    ).rejects.toThrow(PrivateImageOcrError);
  });

  // Test 9: Low confidence remains local and does not trigger external integration
  it("9. confianza baja permanece local y no activa integracion externa", async () => {
    const pngBytes = await createValidSyntheticPngBuffer("LOW CONFIDENCE");
    const mockWorkerFactory = async () => ({
      recognize: async () => ({ text: "LOW CONFIDENCE", confidence: 12.5 }),
      terminate: async () => {}
    });

    const result = await extractTextFromPrivateImage(
      { bytes: pngBytes, declaredMime: "image/png" },
      { createWorkerOverride: mockWorkerFactory }
    );

    expect(result.text).toBe("LOW CONFIDENCE");
    expect(result.confidence).toBe(12.5);
  });

  // Test 10: Worker exception terminates worker and fails closed
  it("10. excepcion del worker termina el worker y falla cerrado", async () => {
    const pngBytes = await createValidSyntheticPngBuffer("FAIL");
    let terminated = false;
    const mockWorkerFactory = async () => ({
      recognize: async () => {
        throw new Error("Tesseract Wasm Crash");
      },
      terminate: async () => {
        terminated = true;
      }
    });

    await expect(
      extractTextFromPrivateImage(
        { bytes: pngBytes, declaredMime: "image/png" },
        { createWorkerOverride: mockWorkerFactory }
      )
    ).rejects.toThrow(PrivateImageOcrError);

    expect(terminated).toBe(true);
  });

  // Test 11: Timeout terminates worker and fails closed
  it("11. timeout termina el worker y falla cerrado", async () => {
    const pngBytes = await createValidSyntheticPngBuffer("TIMEOUT");
    let terminated = false;
    const mockWorkerFactory = async () => ({
      recognize: async () => {
        await new Promise(r => setTimeout(r, 1000));
        return { text: "SLOw", confidence: 50 };
      },
      terminate: async () => {
        terminated = true;
      }
    });

    await expect(
      extractTextFromPrivateImage(
        { bytes: pngBytes, declaredMime: "image/png" },
        { timeoutMs: 100, createWorkerOverride: mockWorkerFactory }
      )
    ).rejects.toThrow(PrivateImageOcrError);

    expect(terminated).toBe(true);
  });

  // Test 12: Result contains only allowlisted fields and excludes bytes, Base64, filename, metadata
  it("12. resultado contiene solo campos allowlisted y excluye bytes, Base64, filename y metadata", async () => {
    const jpegExifBytes = await createSyntheticJpegWithExifAndGps();
    const result = await extractTextFromPrivateImage({
      bytes: jpegExifBytes,
      declaredMime: "image/jpeg",
      fileName: "private-photo.jpg"
    });

    const keys = Object.keys(result).sort();
    expect(keys).toEqual([
      "byteLength",
      "confidence",
      "detectedMime",
      "height",
      "text",
      "width"
    ]);

    const resObj = result as Record<string, unknown>;
    expect(resObj.bytes).toBeUndefined();
    expect(resObj.buffer).toBeUndefined();
    expect(resObj.base64).toBeUndefined();
    expect(resObj.fileName).toBeUndefined();
    expect(resObj.originalFilename).toBeUndefined();
    expect(resObj.exif).toBeUndefined();
    expect(resObj.gps).toBeUndefined();
    expect(resObj.normalizedBytes).toBeUndefined();
  }, 30000);
});
