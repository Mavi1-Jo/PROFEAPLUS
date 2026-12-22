import {
  Document,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  Packer,
  UnderlineType,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
} from "docx";
import { splitMarkdownTables } from "@/lib/text/markdown-tables";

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

function inlineRuns(text: string, bold = false): TextRun[] {
  return text
    .split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`)/)
    .filter(Boolean)
    .map((part) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return new TextRun({ text: part.slice(2, -2), bold: true });
      }
      if (part.length > 2 && part.startsWith("*") && part.endsWith("*")) {
        return new TextRun({ text: part.slice(1, -1), italics: true, bold });
      }
      if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) {
        return new TextRun({ text: part.slice(1, -1), bold });
      }
      return new TextRun({ text: part, bold });
    });
}

function docxTable(header: string[], rows: string[][]): Table {
  const row = (values: string[], isHeader: boolean) =>
    new TableRow({
      tableHeader: isHeader,
      children: header.map(
        (_, i) =>
          new TableCell({
            margins: { top: 60, bottom: 60, left: 100, right: 100 },
            children: [new Paragraph({ children: inlineRuns(values[i] ?? "", isHeader) })],
          })
      ),
    });
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [row(header, true), ...rows.map((r) => row(r, false))],
  });
}

function markdownLine(line: string): Paragraph {
  const trimmed = line.trim();
  const heading = /^(#{1,4}) (.*)$/.exec(trimmed);

  if (heading) {
    const levels = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4];
    return new Paragraph({
      children: inlineRuns(heading[2]),
      heading: levels[heading[1].length - 1],
      spacing: { before: 280, after: 100 },
    });
  }
  if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
    return new Paragraph({
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "CCCCCC" } },
      spacing: { before: 120, after: 120 },
    });
  }
  if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
    return new Paragraph({
      children: [new TextRun({ text: "•  " }), ...inlineRuns(trimmed.slice(2))],
      spacing: { before: 40, after: 40 },
      indent: { left: 360 },
    });
  }
  if (trimmed === "") {
    return new Paragraph({ spacing: { before: 80, after: 80 } });
  }
  return new Paragraph({
    children: inlineRuns(trimmed),
    spacing: { before: 80, after: 80 },
    alignment: AlignmentType.LEFT,
  });
}

export function markdownToDocxParagraphs(content: string): (Paragraph | Table)[] {
  return splitMarkdownTables(content).flatMap((block) =>
    block.type === "table"
      ? [docxTable(block.header, block.rows)]
      : block.text.split("\n").map(markdownLine)
  );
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
