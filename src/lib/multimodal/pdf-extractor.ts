import "server-only";
import type pdfParse from "pdf-parse";
// @ts-expect-error - pdf-parse/lib/pdf-parse.js bypasses index.js module.parent check
import pdfParseFn from "pdf-parse/lib/pdf-parse.js";
import {
  PRIVATE_PDF_MAX_PAGES,
  SAFE_PUBLIC_PDF_ERROR_MESSAGE,
  PrivatePdfInput,
  PrivatePdfValidationError,
  validatePrivatePdfInput,
} from "./file-validation";

export type PrivatePdfExtractionResult = {
  text: string;
  pageCount: number;
  detectedMime: "application/pdf";
  byteLength: number;
};

export async function extractPrivatePdf(
  input: PrivatePdfInput,
): Promise<PrivatePdfExtractionResult> {
  validatePrivatePdfInput(input);

  const buffer = new Uint8Array(
    input.bytes.buffer.slice(
      input.bytes.byteOffset,
      input.bytes.byteOffset + input.bytes.byteLength,
    ),
  );

  let parsed: pdfParse.Result;
  try {
    const parseImpl =
      typeof pdfParseFn === "function"
        ? pdfParseFn
        : (pdfParseFn as { default: typeof pdfParseFn }).default;
    parsed = await parseImpl(buffer, { max: PRIVATE_PDF_MAX_PAGES });
  } catch {
    throw new PrivatePdfValidationError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
  }

  const pageCount = parsed.numpages;
  if (!pageCount || pageCount > PRIVATE_PDF_MAX_PAGES) {
    throw new PrivatePdfValidationError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
  }

  const rawText = parsed.text || "";
  const normalizedText = rawText
    .replace(/\r\n/g, "\n")
    .replace(/\0/g, "")
    .trim();

  if (!normalizedText || normalizedText.length === 0) {
    throw new PrivatePdfValidationError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
  }

  return {
    text: normalizedText,
    pageCount,
    detectedMime: "application/pdf",
    byteLength: input.bytes.length,
  };
}
