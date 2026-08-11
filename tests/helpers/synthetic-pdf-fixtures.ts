import * as zlib from "zlib";

function buildSyntheticPdf(text: string, pagesCount: number = 1): Uint8Array {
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
  for (let i = 0; i < pagesCount; i++) {
    kids.push(`${3 + i} 0 R`);
  }
  pushObj(2, `<<\r\n/Type /Pages\r\n/Count ${pagesCount}\r\n/Kids [${kids.join(" ")}]\r\n>>`);

  const firstPageId = 3;
  const firstContentId = firstPageId + pagesCount;
  const fontId = firstContentId + pagesCount;
  const infoId = fontId + 1;

  for (let i = 0; i < pagesCount; i++) {
    const pageId = firstPageId + i;
    const contentId = firstContentId + i;
    pushObj(
      pageId,
      `<<\r\n/Type /Page\r\n/Parent 2 0 R\r\n/MediaBox [0 0 612 792]\r\n/Contents ${contentId} 0 R\r\n/Resources <<\r\n/Font << /F1 ${fontId} 0 R >>\r\n/ProcSet [/PDF /Text /ImageB /ImageC /ImageI]\r\n>>\r\n>>`
    );
  }

  for (let i = 0; i < pagesCount; i++) {
    const contentId = firstContentId + i;
    const rawText = (text || "").replace(/[^a-zA-Z0-9 ]/g, "");
    const streamText = rawText ? `BT /F1 12 Tf 72 712 Td (${rawText} Pagina ${i + 1}) Tj ET\r\n` : "BT /F1 12 Tf 72 712 Td () Tj ET\r\n";
    const compressed = zlib.deflateSync(Buffer.from(streamText, "ascii"));

    offsets[contentId] = currentOffset;
    push(`${contentId} 0 obj\r\n`);
    push(`<<\r\n/Filter /FlateDecode\r\n/Length ${compressed.length}\r\n>>\r\nstream\r\n`);
    push(compressed);
    push("\r\nendstream\r\nendobj\r\n");
  }

  pushObj(fontId, "<<\r\n/Type /Font\r\n/Subtype /Type1\r\n/BaseFont /Helvetica\r\n/Encoding /WinAnsiEncoding\r\n>>");
  pushObj(infoId, "<<\r\n/Producer (ProfeA+)\r\n/CreationDate (D:20260727000000Z)\r\n>>");

  const totalObjs = infoId;
  const startxref = currentOffset;

  push(`xref\r\n0 ${totalObjs + 1}\r\n0000000000 65535 f\r\n`);
  for (let i = 1; i <= totalObjs; i++) {
    const padded = String(offsets[i]).padStart(10, "0");
    push(`${padded} 00000 n\r\n`);
  }

  push(
    `trailer\r\n<<\r\n/Size ${totalObjs + 1}\r\n/Root 1 0 R\r\n/Info ${infoId} 0 R\r\n/ID [<110DD61FD57444010B1AB5FF38782F0F> <110DD61FD57444010B1AB5FF38782F0F>]\r\n>>\r\nstartxref\r\n${startxref}\r\n%%EOF\r\n`
  );

  const finalBuf = Buffer.concat(
    parts.map(p => (typeof p === "string" ? Buffer.from(p, "latin1") : p))
  );

  return new Uint8Array(finalBuf);
}

export function createSyntheticTextPdf(): Uint8Array {
  return buildSyntheticPdf("Examen de Historia 1810", 1);
}

export function createSyntheticBlankPdf(): Uint8Array {
  return buildSyntheticPdf("", 1);
}

export function createSyntheticMultiPagePdf(pageCount: number): Uint8Array {
  return buildSyntheticPdf("Evaluacion Docente", pageCount);
}

export function createCorruptPdfFromValid(validPdf: Uint8Array): Uint8Array {
  const truncatedLength = Math.max(10, Math.floor(validPdf.length / 4));
  const corrupt = new Uint8Array(truncatedLength);
  corrupt.set(validPdf.subarray(0, truncatedLength));
  return corrupt;
}

export function createOversizedPdfBytes(): Uint8Array {
  const size = 6 * 1024 * 1024; // 6MB > 5MB limit
  const buf = new Uint8Array(size);
  const header = Buffer.from("%PDF-1.4\n");
  buf.set(header, 0);
  return buf;
}
