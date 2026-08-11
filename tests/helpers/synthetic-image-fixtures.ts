import sharp from "sharp";

export async function createValidSyntheticPngBuffer(text: string = "HOLA 123"): Promise<Uint8Array> {
  const svg = `<svg width="800" height="200" xmlns="http://www.w3.org/2000/svg">
    <rect width="100%" height="100%" fill="white"/>
    <text x="50" y="120" font-family="Arial" font-size="72" fill="black">${text}</text>
  </svg>`;
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  return new Uint8Array(buf);
}

export async function createValidSyntheticJpegBuffer(text: string = "HOLA 123"): Promise<Uint8Array> {
  const svg = `<svg width="800" height="200" xmlns="http://www.w3.org/2000/svg">
    <rect width="100%" height="100%" fill="white"/>
    <text x="50" y="120" font-family="Arial" font-size="72" fill="black">${text}</text>
  </svg>`;
  const buf = await sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toBuffer();
  return new Uint8Array(buf);
}

export async function createSyntheticJpegWithExifAndGps(): Promise<Uint8Array> {
  const baseJpeg = await createValidSyntheticJpegBuffer("EXIF_TEST");
  const exifHeader = Buffer.from([
    0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x02, 0x00,
    0x0e, 0x01, 0x02, 0x00, 0x0f, 0x00, 0x00, 0x00, 0x26, 0x00, 0x00, 0x00,
    0x25, 0x88, 0x04, 0x00, 0x01, 0x00, 0x00, 0x00, 0x36, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00,
    0x53, 0x59, 0x4e, 0x54, 0x48, 0x45, 0x54, 0x49, 0x43, 0x5f, 0x44, 0x45, 0x53, 0x43, 0x00,
    0x01, 0x00, 0x00, 0x00, 0x01, 0x00, 0x04, 0x00, 0x02, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00
  ]);
  const app1Marker = Buffer.from([0xff, 0xe1, 0x00, exifHeader.length + 2]);
  const app1Segment = Buffer.concat([app1Marker, exifHeader]);
  const combined = Buffer.concat([baseJpeg.subarray(0, 2), app1Segment, baseJpeg.subarray(2)]);
  return new Uint8Array(combined);
}

export function createEmptyImageBuffer(): Uint8Array {
  return new Uint8Array(0);
}

export function createInvalidMagicBytesBuffer(): Uint8Array {
  return new Uint8Array([0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77]);
}

export function createTruncatedPngBuffer(): Uint8Array {
  const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return pngHeader;
}

export async function createOversizedImageBuffer(): Promise<Uint8Array> {
  const svg = `<svg width="2049" height="100" xmlns="http://www.w3.org/2000/svg">
    <rect width="100%" height="100%" fill="white"/>
  </svg>`;
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  return new Uint8Array(buf);
}

export async function createAnimatedImageBuffer(): Promise<Uint8Array> {
  // Multipage / animated GIF/PNG buffer
  const svg1 = `<svg width="100" height="100"><rect fill="red" width="100" height="100"/></svg>`;
  const svg2 = `<svg width="100" height="100"><rect fill="blue" width="100" height="100"/></svg>`;
  const b1 = await sharp(Buffer.from(svg1)).toBuffer();
  const b2 = await sharp(Buffer.from(svg2)).toBuffer();

  // Create multipage animated GIF using sharp
  const animated = await sharp(b1)
    .joinChannel(b2)
    .gif({ loop: 0, delay: [100, 100] })
    .toBuffer();
  return new Uint8Array(animated);
}


