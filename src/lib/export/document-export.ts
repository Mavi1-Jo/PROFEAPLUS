import {
  Document,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  Packer,
  UnderlineType,
} from "docx";

export type ExportDocumentInput = {
  title: string;
  subtitle?: string | null;
  content: string;
  documentType?: string | null;
  authorLabel?: string | null;
  createdAt?: string | null;
  footerNote?: string | null;
};

export function sanitizeFilename(name: string): string {
  const cleaned = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9_\-\s]/gi, "")
    .replace(/\s+/g, "_")
    .slice(0, 80)
    .replace(/^_+|_+$/g, "");
  return cleaned || "documento";
}

export function markdownToDocxParagraphs(content: string): Paragraph[] {
  const lines = content.split("\n");
  const paragraphs: Paragraph[] = [];

  for (const line of lines) {
    const trimmed = line.trimEnd();

    if (trimmed.startsWith("### ")) {
      paragraphs.push(
        new Paragraph({
          text: trimmed.slice(4),
          heading: HeadingLevel.HEADING_3,
          spacing: { before: 200, after: 80 },
        })
      );
    } else if (trimmed.startsWith("## ")) {
      paragraphs.push(
        new Paragraph({
          text: trimmed.slice(3),
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 280, after: 100 },
        })
      );
    } else if (trimmed.startsWith("# ")) {
      paragraphs.push(
        new Paragraph({
          text: trimmed.slice(2),
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 300, after: 120 },
        })
      );
    } else if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      paragraphs.push(
        new Paragraph({
          children: [new TextRun({ text: `•  ${trimmed.slice(2)}` })],
          spacing: { before: 40, after: 40 },
          indent: { left: 360 },
        })
      );
    } else if (trimmed === "") {
      paragraphs.push(new Paragraph({ spacing: { before: 80, after: 80 } }));
    } else {
      paragraphs.push(
        new Paragraph({
          children: [new TextRun({ text: trimmed })],
          spacing: { before: 80, after: 80 },
          alignment: AlignmentType.JUSTIFIED,
        })
      );
    }
  }

  return paragraphs;
}

export async function generateDocxBuffer(
  input: ExportDocumentInput
): Promise<Buffer> {
  const date = input.createdAt
    ? new Date(input.createdAt).toLocaleDateString("es-CL", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : new Date().toLocaleDateString("es-CL", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });

  const headerParagraphs: Paragraph[] = [
    new Paragraph({
      children: [
        new TextRun({
          text: input.title,
          bold: true,
          size: 32,
          underline: { type: UnderlineType.SINGLE },
        }),
      ],
      spacing: { after: 120 },
    }),
  ];

  if (input.subtitle) {
    headerParagraphs.push(
      new Paragraph({
        children: [
          new TextRun({ text: input.subtitle, size: 22, color: "555555" }),
        ],
        spacing: { after: 80 },
      })
    );
  }

  if (input.documentType && input.documentType !== input.title) {
    headerParagraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `Tipo: ${input.documentType}`,
            size: 18,
            color: "777777",
          }),
        ],
        spacing: { after: 60 },
      })
    );
  }

  if (input.authorLabel) {
    headerParagraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `Autor: ${input.authorLabel}`,
            size: 18,
            color: "777777",
          }),
        ],
        spacing: { after: 60 },
      })
    );
  }

  headerParagraphs.push(
    new Paragraph({
      children: [
        new TextRun({ text: `Fecha: ${date}`, size: 18, color: "777777" }),
      ],
      spacing: { after: 320 },
    })
  );

  const contentParagraphs = markdownToDocxParagraphs(input.content);

  const footerText =
    input.footerNote ??
    "Documento generado por Profe A+. Revisar y aprobar antes de utilizar.";

  const footerParagraphs: Paragraph[] = [
    new Paragraph({ spacing: { before: 480 } }),
    new Paragraph({
      children: [
        new TextRun({
          text: footerText,
          size: 16,
          color: "999999",
          italics: true,
        }),
      ],
      alignment: AlignmentType.CENTER,
    }),
  ];

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1000, right: 1000, bottom: 1000, left: 1200 },
          },
        },
        children: [
          ...headerParagraphs,
          ...contentParagraphs,
          ...footerParagraphs,
        ],
      },
    ],
  });

  return Buffer.from(await Packer.toBuffer(doc));
}
