import "server-only";
import {
  MAX_DOCUMENT_PROCESSING_MS,
  PrivatePdfInput,
  PrivateScannedPdfOcrError,
  SAFE_PUBLIC_PDF_ERROR_MESSAGE,
  validatePrivateScannedPdfInput
} from "./file-validation";
import { normalizePrivateImage } from "./image-normalizer";
import { MAX_PRIVATE_OCR_TEXT_CHARS } from "./image-ocr-extractor";
import { rasterizePrivateScannedPdf } from "./scanned-pdf-rasterizer";
import {
  createPrivateSpanishOcrWorker,
  ocrConcurrencyMutex,
  PrivateOcrWorker
} from "./tesseract-worker-wrapper";

export { PrivateScannedPdfOcrError };

export type PrivateScannedPdfOcrInput = PrivatePdfInput;

export type PrivateScannedPdfOcrResult = {
  text: string;
  confidence: number;
  pageCount: number;
  ocrPageCount: number;
  detectedMime: "application/pdf";
  byteLength: number;
};

export async function extractTextFromPrivateScannedPdf(
  input: PrivateScannedPdfOcrInput,
  options?: {
    timeoutMs?: number;
    createWorkerOverride?: () => Promise<PrivateOcrWorker>;
  }
): Promise<PrivateScannedPdfOcrResult> {
  validatePrivateScannedPdfInput(input);

  const timeoutLimit = options?.timeoutMs ?? MAX_DOCUMENT_PROCESSING_MS;

  const rasterResult = await rasterizePrivateScannedPdf(input, {
    timeoutMs: timeoutLimit
  });

  const releaseMutex = await ocrConcurrencyMutex.acquire();
  let worker: PrivateOcrWorker | null = null;
  let timer: NodeJS.Timeout | null = null;

  try {
    const factory = options?.createWorkerOverride || createPrivateSpanishOcrWorker;
    worker = await factory();

    const pageTexts: string[] = [];
    const pageConfidences: number[] = [];

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new PrivateScannedPdfOcrError(SAFE_PUBLIC_PDF_ERROR_MESSAGE));
      }, timeoutLimit);
    });

    const ocrTask = (async () => {
      for (const page of rasterResult.pages) {
        const { normalizedBytes } = await normalizePrivateImage({
          bytes: page.pngBytes,
          detectedMime: "image/png"
        });

        const rawResult = await worker!.recognize(normalizedBytes);

        let cleanedText = (rawResult.text || "").normalize("NFC").trim();
        cleanedText = cleanedText
          .split("\n")
          .map(line => line.replace(/[ \t]+/g, " ").trim())
          .join("\n")
          .trim();

        if (cleanedText && cleanedText.length > 0) {
          if (cleanedText.length > MAX_PRIVATE_OCR_TEXT_CHARS) {
            throw new PrivateScannedPdfOcrError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
          }
          pageTexts.push(cleanedText);
          let rawConf = typeof rawResult.confidence === "number" ? rawResult.confidence : 0;
          if (isNaN(rawConf) || !isFinite(rawConf)) {
            rawConf = 0;
          }
          pageConfidences.push(Math.max(0, Math.min(100, Number(rawConf.toFixed(2)))));
        }
      }
    })();

    await Promise.race([ocrTask, timeoutPromise]);

    if (timer) {
      clearTimeout(timer);
      timer = null;
    }

    const fullText = pageTexts.join("\n\n").trim();

    if (!fullText || fullText.length === 0) {
      throw new PrivateScannedPdfOcrError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
    }

    const aggregatedConfidence = pageConfidences.length > 0
      ? Math.max(0, Math.min(100, Number((pageConfidences.reduce((a, b) => a + b, 0) / pageConfidences.length).toFixed(2))))
      : 0;

    return {
      text: fullText,
      confidence: aggregatedConfidence,
      pageCount: rasterResult.totalPages,
      ocrPageCount: pageTexts.length,
      detectedMime: "application/pdf",
      byteLength: input.bytes.length
    };
  } catch (err) {
    if (err instanceof PrivateScannedPdfOcrError) {
      throw err;
    }
    throw new PrivateScannedPdfOcrError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
  } finally {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (worker) {
      await worker.terminate().catch(() => {});
      worker = null;
    }
    releaseMutex();
  }
}
