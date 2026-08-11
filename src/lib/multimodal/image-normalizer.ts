import "server-only";
import sharp from "sharp";
import {
  MAX_PRIVATE_IMAGE_HEIGHT,
  MAX_PRIVATE_IMAGE_PIXELS,
  MAX_PRIVATE_IMAGE_WIDTH,
  PrivateImageMime,
  PrivateImageOcrError,
  SAFE_PUBLIC_IMAGE_ERROR_MESSAGE
} from "./file-validation";

export class PrivateImageNormalizationError extends PrivateImageOcrError {
  constructor(message: string = SAFE_PUBLIC_IMAGE_ERROR_MESSAGE) {
    super(message);
    this.name = "PrivateImageNormalizationError";
  }
}

export async function normalizePrivateImage(input: {
  bytes: Uint8Array;
  detectedMime: PrivateImageMime;
}): Promise<{
  normalizedBytes: Uint8Array;
  width: number;
  height: number;
}> {
  if (!input || !(input.bytes instanceof Uint8Array) || input.bytes.length === 0) {
    throw new PrivateImageNormalizationError(SAFE_PUBLIC_IMAGE_ERROR_MESSAGE);
  }

  try {
    const sharpInstance = sharp(Buffer.from(input.bytes), {
      limitInputPixels: MAX_PRIVATE_IMAGE_PIXELS,
      failOn: "warning"
    });

    const metadata = await sharpInstance.metadata();

    if (!metadata.width || !metadata.height || typeof metadata.width !== "number" || typeof metadata.height !== "number") {
      throw new PrivateImageNormalizationError(SAFE_PUBLIC_IMAGE_ERROR_MESSAGE);
    }

    if (metadata.width > MAX_PRIVATE_IMAGE_WIDTH || metadata.height > MAX_PRIVATE_IMAGE_HEIGHT) {
      throw new PrivateImageNormalizationError(SAFE_PUBLIC_IMAGE_ERROR_MESSAGE);
    }

    if (metadata.width * metadata.height > MAX_PRIVATE_IMAGE_PIXELS) {
      throw new PrivateImageNormalizationError(SAFE_PUBLIC_IMAGE_ERROR_MESSAGE);
    }

    if ((metadata.pages && metadata.pages > 1) || (metadata.delay && metadata.delay.length > 0) || metadata.isProgressive) {
      // Reject animated or multipage images
      if ((metadata.pages && metadata.pages > 1) || (metadata.delay && metadata.delay.length > 0)) {
        throw new PrivateImageNormalizationError(SAFE_PUBLIC_IMAGE_ERROR_MESSAGE);
      }
    }

    // Physically re-encode to PNG (stripping EXIF, GPS, XMP, ICC)
    const pngBuffer = await sharpInstance.png().toBuffer();

    return {
      normalizedBytes: new Uint8Array(pngBuffer),
      width: metadata.width,
      height: metadata.height
    };
  } catch (err) {
    if (err instanceof PrivateImageNormalizationError) {
      throw err;
    }
    throw new PrivateImageNormalizationError(SAFE_PUBLIC_IMAGE_ERROR_MESSAGE);
  }
}
