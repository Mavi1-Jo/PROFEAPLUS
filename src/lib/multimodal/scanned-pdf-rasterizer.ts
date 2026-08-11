/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { createCanvas } from "@napi-rs/canvas";
import {
  MAX_DOCUMENT_PROCESSING_MS,
  MAX_PAGE_HEIGHT,
  MAX_PAGE_PIXELS,
  MAX_PAGE_WIDTH,
  MAX_RASTERIZED_PAGE_BYTES,
  MAX_TOTAL_PIXELS,
  MAX_TOTAL_RASTERIZED_BYTES,
  PRIVATE_PDF_MAX_PAGES,
  PrivatePdfInput,
  PrivateScannedPdfOcrError,
  SAFE_PUBLIC_PDF_ERROR_MESSAGE,
  validatePrivateScannedPdfInput
} from "./file-validation";

export type RasterizedPage = {
  pageNumber: number;
  pngBytes: Uint8Array;
  width: number;
  height: number;
};

export type RasterizationResult = {
  pages: RasterizedPage[];
  totalPages: number;
  totalPixels: number;
  totalBytes: number;
};

export async function rasterizePrivateScannedPdf(
  input: PrivatePdfInput,
  options?: {
    timeoutMs?: number;
  }
): Promise<RasterizationResult> {
  validatePrivateScannedPdfInput(input);

  let loadingTask: { promise: Promise<any>; destroy: () => Promise<void> } | null = null;
  let timer: NodeJS.Timeout | null = null;

  try {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

    const timeoutLimit = options?.timeoutMs ?? MAX_DOCUMENT_PROCESSING_MS;

    const docParams: any = {
      data: input.bytes,
      isEvalSupported: false,
      useSystemFonts: true,
      disableFontFace: true,
      stopAtErrors: true
    };

    loadingTask = pdfjs.getDocument(docParams);

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new PrivateScannedPdfOcrError(SAFE_PUBLIC_PDF_ERROR_MESSAGE));
      }, timeoutLimit);
    });

    const pdfDoc = await Promise.race([loadingTask.promise, timeoutPromise]);

    if (timer) {
      clearTimeout(timer);
      timer = null;
    }

    if (!pdfDoc || typeof pdfDoc.numPages !== "number" || pdfDoc.numPages < 1 || pdfDoc.numPages > PRIVATE_PDF_MAX_PAGES) {
      throw new PrivateScannedPdfOcrError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
    }

    const totalPages = pdfDoc.numPages;
    const pages: RasterizedPage[] = [];
    let totalPixels = 0;
    let totalBytes = 0;

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      let page: any = null;
      try {
        page = await pdfDoc.getPage(pageNum);
        const baseViewport = page.getViewport({ scale: 1.0 });
        const baseW = baseViewport.width;
        const baseH = baseViewport.height;

        if (!baseW || !baseH || isNaN(baseW) || isNaN(baseH) || baseW <= 0 || baseH <= 0) {
          throw new PrivateScannedPdfOcrError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
        }

        let scale = 150 / 72; // ~2.083 DPI target
        let targetW = Math.floor(baseW * scale);
        let targetH = Math.floor(baseH * scale);

        if (targetW > MAX_PAGE_WIDTH || targetH > MAX_PAGE_HEIGHT || targetW * targetH > MAX_PAGE_PIXELS) {
          const scaleW = MAX_PAGE_WIDTH / baseW;
          const scaleH = MAX_PAGE_HEIGHT / baseH;
          const scalePix = Math.sqrt(MAX_PAGE_PIXELS / (baseW * baseH));
          scale = Math.min(scale, scaleW, scaleH, scalePix);
          targetW = Math.floor(baseW * scale);
          targetH = Math.floor(baseH * scale);
        }

        if (targetW <= 0 || targetH <= 0 || targetW > MAX_PAGE_WIDTH || targetH > MAX_PAGE_HEIGHT) {
          throw new PrivateScannedPdfOcrError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
        }

        const pagePixels = targetW * targetH;
        if (pagePixels > MAX_PAGE_PIXELS || totalPixels + pagePixels > MAX_TOTAL_PIXELS) {
          throw new PrivateScannedPdfOcrError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
        }

        const viewport = page.getViewport({ scale });
        const canvas = createCanvas(targetW, targetH);
        const canvasContext = canvas.getContext("2d");

        await page.render({ canvasContext, viewport }).promise;

        const pngBuffer = await canvas.encode("png");

        if (!pngBuffer || pngBuffer.length === 0 || pngBuffer.length > MAX_RASTERIZED_PAGE_BYTES) {
          throw new PrivateScannedPdfOcrError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
        }

        if (totalBytes + pngBuffer.length > MAX_TOTAL_RASTERIZED_BYTES) {
          throw new PrivateScannedPdfOcrError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
        }

        totalPixels += pagePixels;
        totalBytes += pngBuffer.length;

        pages.push({
          pageNumber: pageNum,
          pngBytes: new Uint8Array(pngBuffer),
          width: targetW,
          height: targetH
        });
      } finally {
        if (page && typeof page.cleanup === "function") {
          page.cleanup();
        }
      }
    }

    if (pdfDoc && typeof pdfDoc.cleanup === "function") {
      pdfDoc.cleanup();
    }

    return {
      pages,
      totalPages,
      totalPixels,
      totalBytes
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
    if (loadingTask && typeof loadingTask.destroy === "function") {
      await loadingTask.destroy().catch(() => {});
    }
  }
}
