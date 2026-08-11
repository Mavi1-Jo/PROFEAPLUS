import "server-only";
import {
  PrivateImageMime,
  PrivateImageOcrError,
  SAFE_PUBLIC_IMAGE_ERROR_MESSAGE,
  validatePrivateImageInput
} from "./file-validation";
import { normalizePrivateImage } from "./image-normalizer";
import {
  createPrivateSpanishOcrWorker,
  ocrConcurrencyMutex,
  PrivateOcrWorker
} from "./tesseract-worker-wrapper";

export { PrivateImageOcrError };

export const OCR_OPERATION_TIMEOUT_MS = 15_000;
export const MAX_PRIVATE_OCR_TEXT_CHARS = 50_000;

export type PrivateImageOcrInput = {
  bytes: Uint8Array;
  declaredMime: string;
  fileName?: string;
};

export type PrivateImageOcrResult = {
  text: string;
  confidence: number;
  detectedMime: PrivateImageMime;
  byteLength: number;
  width: number;
  height: number;
};

export async function extractTextFromPrivateImage(
  input: PrivateImageOcrInput,
  options?: {
    timeoutMs?: number;
    createWorkerOverride?: () => Promise<PrivateOcrWorker>;
  }
): Promise<PrivateImageOcrResult> {
  const { detectedMime, byteLength } = validatePrivateImageInput(input);
  const { normalizedBytes, width, height } = await normalizePrivateImage({
    bytes: input.bytes,
    detectedMime
  });

  const releaseMutex = await ocrConcurrencyMutex.acquire();
  let worker: PrivateOcrWorker | null = null;
  let timer: NodeJS.Timeout | null = null;

  try {
    const factory = options?.createWorkerOverride || createPrivateSpanishOcrWorker;
    worker = await factory();

    const ocrPromise = worker.recognize(normalizedBytes);

    const timeoutLimit = options?.timeoutMs ?? OCR_OPERATION_TIMEOUT_MS;
    const timeoutPromise = new Promise<{ text: string; confidence: number }>((_, reject) => {
      timer = setTimeout(() => {
        reject(new PrivateImageOcrError(SAFE_PUBLIC_IMAGE_ERROR_MESSAGE));
      }, timeoutLimit);
    });

    const rawResult = await Promise.race([ocrPromise, timeoutPromise]);

    if (timer) {
      clearTimeout(timer);
      timer = null;
    }

    let cleanedText = (rawResult.text || "").normalize("NFC").trim();
    // Collapse horizontal whitespace while preserving newlines
    cleanedText = cleanedText
      .split("\n")
      .map(line => line.replace(/[ \t]+/g, " ").trim())
      .join("\n")
      .trim();

    if (!cleanedText || cleanedText.length === 0) {
      throw new PrivateImageOcrError(SAFE_PUBLIC_IMAGE_ERROR_MESSAGE);
    }

    if (cleanedText.length > MAX_PRIVATE_OCR_TEXT_CHARS) {
      throw new PrivateImageOcrError(SAFE_PUBLIC_IMAGE_ERROR_MESSAGE);
    }

    let rawConf = typeof rawResult.confidence === "number" ? rawResult.confidence : 0;
    if (isNaN(rawConf) || !isFinite(rawConf)) {
      rawConf = 0;
    }
    const confidence = Math.max(0, Math.min(100, Number(rawConf.toFixed(2))));

    return {
      text: cleanedText,
      confidence,
      detectedMime,
      byteLength,
      width,
      height
    };
  } catch (err) {
    if (err instanceof PrivateImageOcrError) {
      throw err;
    }
    throw new PrivateImageOcrError(SAFE_PUBLIC_IMAGE_ERROR_MESSAGE);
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
