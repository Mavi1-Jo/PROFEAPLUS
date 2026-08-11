import "server-only";

export const PRIVATE_PDF_MAX_BYTES = 5 * 1024 * 1024; // 5MB
export const PRIVATE_PDF_MAX_PAGES = 10;
export const PRIVATE_PDF_MIME = "application/pdf";
export const SAFE_PUBLIC_PDF_ERROR_MESSAGE = "No pudimos procesar este PDF de forma segura.";

export const MAX_PRIVATE_IMAGE_BYTES = 5_242_880; // 5MB
export const MAX_PRIVATE_IMAGE_WIDTH = 2_048;
export const MAX_PRIVATE_IMAGE_HEIGHT = 2_048;
export const MAX_PRIVATE_IMAGE_PIXELS = 4_194_304;
export const SAFE_PUBLIC_IMAGE_ERROR_MESSAGE = "No pudimos extraer texto de esta imagen de forma segura.";

export const MAX_RASTERIZED_PAGE_BYTES = 8 * 1024 * 1024; // 8MB
export const MAX_TOTAL_RASTERIZED_BYTES = 40 * 1024 * 1024; // 40MB
export const MAX_PAGE_WIDTH = 4096;
export const MAX_PAGE_HEIGHT = 4096;
export const MAX_PAGE_PIXELS = 8_000_000;
export const MAX_TOTAL_PIXELS = 40_000_000;
export const MAX_DOCUMENT_PROCESSING_MS = 60_000;

export type PrivatePdfInput = {
  bytes: Uint8Array;
  declaredMime: string;
  originalFilename?: string;
};

export type PrivateImageMime = "image/png" | "image/jpeg";

export class PrivateImageOcrError extends Error {
  constructor(message: string = SAFE_PUBLIC_IMAGE_ERROR_MESSAGE) {
    super(message);
    this.name = "PrivateImageOcrError";
  }
}

export class PrivatePdfValidationError extends Error {
  constructor(message: string = SAFE_PUBLIC_PDF_ERROR_MESSAGE) {
    super(message);
    this.name = "PrivatePdfValidationError";
  }
}

export class PrivateScannedPdfOcrError extends PrivatePdfValidationError {
  constructor(message: string = SAFE_PUBLIC_PDF_ERROR_MESSAGE) {
    super(message);
    this.name = "PrivateScannedPdfOcrError";
  }
}

export class PrivateImageValidationError extends PrivateImageOcrError {
  constructor(message: string = SAFE_PUBLIC_IMAGE_ERROR_MESSAGE) {
    super(message);
    this.name = "PrivateImageValidationError";
  }
}

export function validatePrivatePdfInput(input: PrivatePdfInput): void {
  if (!input || !(input.bytes instanceof Uint8Array)) {
    throw new PrivatePdfValidationError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
  }

  if (input.bytes.length === 0 || input.bytes.length > PRIVATE_PDF_MAX_BYTES) {
    throw new PrivatePdfValidationError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
  }

  const normalizedMime = (input.declaredMime || "").trim().toLowerCase();
  if (normalizedMime !== PRIVATE_PDF_MIME) {
    throw new PrivatePdfValidationError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
  }

  // Magic bytes check: %PDF- (0x25, 0x50, 0x44, 0x46, 0x2D)
  if (
    input.bytes.length < 5 ||
    input.bytes[0] !== 0x25 ||
    input.bytes[1] !== 0x50 ||
    input.bytes[2] !== 0x44 ||
    input.bytes[3] !== 0x46 ||
    input.bytes[4] !== 0x2d
  ) {
    throw new PrivatePdfValidationError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
  }

  if (input.originalFilename !== undefined && input.originalFilename !== null && input.originalFilename.trim() !== "") {
    const rawFilename = input.originalFilename.trim();
    // Check for NUL bytes or control characters
    if (/[\x00-\x1F\x7F]/.test(rawFilename)) {
      throw new PrivatePdfValidationError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
    }

    const basename = rawFilename.split(/[/\\]/).pop() || "";
    if (!basename.toLowerCase().endsWith(".pdf")) {
      throw new PrivatePdfValidationError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
    }
  }
}

export function validatePrivateScannedPdfInput(input: PrivatePdfInput): void {
  try {
    validatePrivatePdfInput(input);
  } catch (err) {
    if (err instanceof PrivatePdfValidationError) {
      throw new PrivateScannedPdfOcrError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
    }
    throw new PrivateScannedPdfOcrError(SAFE_PUBLIC_PDF_ERROR_MESSAGE);
  }
}

export function validatePrivateImageInput(input: {
  bytes: Uint8Array;
  declaredMime: string;
  fileName?: string;
}): {
  detectedMime: PrivateImageMime;
  byteLength: number;
} {
  if (!input || !(input.bytes instanceof Uint8Array)) {
    throw new PrivateImageValidationError(SAFE_PUBLIC_IMAGE_ERROR_MESSAGE);
  }

  if (input.bytes.length === 0 || input.bytes.length > MAX_PRIVATE_IMAGE_BYTES) {
    throw new PrivateImageValidationError(SAFE_PUBLIC_IMAGE_ERROR_MESSAGE);
  }

  const normalizedMime = (input.declaredMime || "").trim().toLowerCase();
  if (normalizedMime !== "image/png" && normalizedMime !== "image/jpeg") {
    throw new PrivateImageValidationError(SAFE_PUBLIC_IMAGE_ERROR_MESSAGE);
  }

  let detectedMime: PrivateImageMime | null = null;
  const bytes = input.bytes;

  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    detectedMime = "image/png";
  } else if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    detectedMime = "image/jpeg";
  }

  if (!detectedMime || detectedMime !== normalizedMime) {
    throw new PrivateImageValidationError(SAFE_PUBLIC_IMAGE_ERROR_MESSAGE);
  }

  if (input.fileName !== undefined && input.fileName !== null && input.fileName.trim() !== "") {
    const rawFilename = input.fileName.trim();
    if (/[\x00-\x1F\x7F]/.test(rawFilename)) {
      throw new PrivateImageValidationError(SAFE_PUBLIC_IMAGE_ERROR_MESSAGE);
    }

    const basename = rawFilename.split(/[/\\]/).pop() || "";
    const lowerName = basename.toLowerCase();

    if (detectedMime === "image/png" && !lowerName.endsWith(".png")) {
      throw new PrivateImageValidationError(SAFE_PUBLIC_IMAGE_ERROR_MESSAGE);
    }
    if (detectedMime === "image/jpeg" && !lowerName.endsWith(".jpg") && !lowerName.endsWith(".jpeg")) {
      throw new PrivateImageValidationError(SAFE_PUBLIC_IMAGE_ERROR_MESSAGE);
    }
  }

  return {
    detectedMime,
    byteLength: input.bytes.length
  };
}
