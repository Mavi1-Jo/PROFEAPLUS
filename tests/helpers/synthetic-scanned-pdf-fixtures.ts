import sharp from "sharp";

export async function createSyntheticScannedPdf(textList: string[]): Promise<Uint8Array> {
  const pageCount = textList.length;
  const parts: (string | Uint8Array)[] = [];
  const offsets: number[] = [];
  let currentOffset = 0;

  function push(data: string | Uint8Array) {
    parts.push(data);
    if (typeof data === "string") {
      currentOffset += Buffer.byteLength(data, "latin1");
    } else {
      currentOffset += data.byteLength;
    }
  }

  function pushObj(id: number, content: string | Uint8Array) {
    offsets[id] = currentOffset;
    push(`${id} 0 obj\r\n`);
    push(content);
    push("\r\nendobj\r\n");
  }

  push("%PDF-1.4\r\n%\xE2\xE3\xCF\xD3\r\n");
  pushObj(1, "<<\r\n/Type /Catalog\r\n/Pages 2 0 R\r\n>>");

  const kids: string[] = [];
  for (let i = 0; i < pageCount; i++) kids.push(`${3 + i} 0 R`);
  pushObj(2, `<<\r\n/Type /Pages\r\n/Count ${pageCount}\r\n/Kids [${kids.join(" ")}]\r\n>>`);

  const jpegBuffers: Buffer[] = [];
  for (const t of textList) {
    const rawTxt = (t || "").trim();
    const svg = `<svg width="600" height="300" xmlns="http://www.w3.org/2000/svg">
      <rect width="100%" height="100%" fill="white"/>
      <text x="50" y="150" font-family="Arial" font-size="64" fill="black">${rawTxt}</text>
    </svg>`;
    const jbuf = await sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toBuffer();
    jpegBuffers.push(jbuf);
  }

  const firstPageId = 3;
  const firstContentId = firstPageId + pageCount;
  const firstImgId = firstContentId + pageCount;
  const infoId = firstImgId + pageCount;

  for (let i = 0; i < pageCount; i++) {
    const pId = firstPageId + i;
    const cId = firstContentId + i;
    const imgId = firstImgId + i;
    pushObj(
      pId,
      `<<\r\n/Type /Page\r\n/Parent 2 0 R\r\n/MediaBox [0 0 600 300]\r\n/Contents ${cId} 0 R\r\n/Resources <<\r\n/XObject << /Im${i} ${imgId} 0 R >>\r\n/ProcSet [/PDF /ImageC]\r\n>>\r\n>>`
    );
  }

  for (let i = 0; i < pageCount; i++) {
    const cId = firstContentId + i;
    const contentStr = `q 600 0 0 300 0 0 cm /Im${i} Do Q\r\n`;
    pushObj(cId, `<<\r\n/Length ${contentStr.length}\r\n>>\r\nstream\r\n${contentStr}endstream`);
  }

  for (let i = 0; i < pageCount; i++) {
    const imgId = firstImgId + i;
    const jbuf = jpegBuffers[i];
    offsets[imgId] = currentOffset;
    push(`${imgId} 0 obj\r\n`);
    push(
      `<<\r\n/Type /XObject\r\n/Subtype /Image\r\n/Width 600\r\n/Height 300\r\n/ColorSpace /DeviceRGB\r\n/BitsPerComponent 8\r\n/Filter /DCTDecode\r\n/Length ${jbuf.length}\r\n>>\r\nstream\r\n`
    );
    push(jbuf);
    push("\r\nendstream\r\nendobj\r\n");
  }

  pushObj(infoId, "<<\r\n/Producer (ProfeA+ Synthetic Scanned PDF)\r\n>>");

  const totalObjs = infoId;
  const startxref = currentOffset;
  push(`xref\r\n0 ${totalObjs + 1}\r\n0000000000 65535 f\r\n`);
  for (let i = 1; i <= totalObjs; i++) {
    const padded = String(offsets[i]).padStart(10, "0");
    push(`${padded} 00000 n\r\n`);
  }

  push(
    `trailer\r\n<<\r\n/Size ${totalObjs + 1}\r\n/Root 1 0 R\r\n/Info ${infoId} 0 R\r\n>>\r\nstartxref\r\n${startxref}\r\n%%EOF\r\n`
  );

  const finalBuf = Buffer.concat(parts.map(p => (typeof p === "string" ? Buffer.from(p, "latin1") : p)));
  return new Uint8Array(finalBuf);
}

export async function createSyntheticScannedPdfOnePage(): Promise<Uint8Array> {
  return createSyntheticScannedPdf(["HOLA"]);
}

export async function createSyntheticScannedPdfTwoPages(): Promise<Uint8Array> {
  return createSyntheticScannedPdf(["HOLA", "MUNDO"]);
}

export async function createSyntheticMultiPageScannedPdf(pageCount: number): Promise<Uint8Array> {
  const texts = Array.from({ length: pageCount }, (_, i) => `PAGINA${i + 1}`);
  return createSyntheticScannedPdf(texts);
}

export function createCorruptScannedPdf(validPdf: Uint8Array): Uint8Array {
  const truncatedLength = Math.max(10, Math.floor(validPdf.length / 4));
  const corrupt = new Uint8Array(truncatedLength);
  corrupt.set(validPdf.subarray(0, truncatedLength));
  return corrupt;
}

export function createEncryptedScannedPdf(): Uint8Array {
  const text = "%PDF-1.4\r\n1 0 obj << /Type /Catalog /Pages 2 0 R /Encrypt 3 0 R >> endobj\r\n2 0 obj << /Type /Pages /Count 1 /Kids [4 0 R] >> endobj\r\n3 0 obj << /Filter /Standard /V 1 /R 2 >> endobj\r\n4 0 obj << /Type /Page /Parent 2 0 R >> endobj\r\nxref\r\n0 5\r\n0000000000 65535 f\r\n0000000009 00000 n\r\n0000000072 00000 n\r\n0000000130 00000 n\r\n0000000181 00000 n\r\ntrailer << /Size 5 /Root 1 0 R /Encrypt 3 0 R >>\r\nstartxref\r\n230\r\n%%EOF\r\n";
  return new Uint8Array(Buffer.from(text, "latin1"));
}

export function createOversizedDimensionScannedPdf(): Uint8Array {
  const text = "%PDF-1.4\r\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\r\n2 0 obj << /Type /Pages /Count 1 /Kids [3 0 R] >> endobj\r\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 10000 10000] >> endobj\r\nxref\r\n0 4\r\n0000000000 65535 f\r\n0000000009 00000 n\r\n0000000058 00000 n\r\n0000000115 00000 n\r\ntrailer << /Size 4 /Root 1 0 R >>\r\nstartxref\r\n185\r\n%%EOF\r\n";
  return new Uint8Array(Buffer.from(text, "latin1"));
}
