import {
  Document,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  Packer,
  UnderlineType,
  BorderStyle,
} from "docx";

export type TestPrepDocumentForExport = {
  title: string;
  subject: string;
  level: string | null;
  instructions_text: string | null;
  study_tips_text: string | null;
  include_answers: boolean;
  total_questions: number | null;
  total_points: number | null;
  created_at: string;
};

export type TestPrepQuestionOption = {
  label: string;
  text: string;
};

export type TestPrepQuestionForExport = {
  order_index: number;
  question_number: number;
  section_label: string | null;
  question_text: string;
  question_type: string;
  options: unknown;
  correct_answer: string | null;
  explanation: string | null;
  calculation_steps: string | null;
  points: number;
};

function safe(text: string | null | undefined): string {
  return (text ?? "").trim();
}

function parseOptions(options: unknown): TestPrepQuestionOption[] {
  if (!Array.isArray(options)) return [];
  return options.filter(
    (o): o is TestPrepQuestionOption =>
      typeof o === "object" &&
      o !== null &&
      typeof (o as Record<string, unknown>).label === "string" &&
      typeof (o as Record<string, unknown>).text === "string"
  );
}

function dividerParagraph(): Paragraph {
  return new Paragraph({
    border: {
      bottom: {
        color: "CCCCCC",
        style: BorderStyle.SINGLE,
        size: 6,
        space: 1,
      },
    },
    spacing: { before: 200, after: 200 },
  });
}

function emptyLine(before = 80, after = 80): Paragraph {
  return new Paragraph({ spacing: { before, after } });
}

function sectionHeading(label: string): Paragraph {
  return new Paragraph({
    children: [
      new TextRun({
        text: label,
        bold: true,
        size: 22,
        color: "222222",
      }),
    ],
    heading: HeadingLevel.HEADING_3,
    spacing: { before: 280, after: 100 },
  });
}

function questionParagraphs(q: TestPrepQuestionForExport): Paragraph[] {
  const ps: Paragraph[] = [];
  const pts = q.points === 1 ? "1 pto" : `${q.points} pts`;

  ps.push(
    new Paragraph({
      children: [
        new TextRun({ text: `${q.question_number}. `, bold: true, size: 22 }),
        new TextRun({ text: safe(q.question_text), size: 22 }),
        new TextRun({ text: `  (${pts})`, size: 18, color: "888888" }),
      ],
      spacing: { before: 140, after: 60 },
    })
  );

  const opts = parseOptions(q.options);
  for (const opt of opts) {
    ps.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `   ${opt.label})  ${safe(opt.text)}`,
            size: 20,
          }),
        ],
        spacing: { before: 40, after: 40 },
        indent: { left: 360 },
      })
    );
  }

  if (
    opts.length === 0 &&
    [
      "short_answer",
      "open_response",
      "essay",
      "matching",
      "fill_blank",
      "reading_comprehension",
    ].includes(q.question_type)
  ) {
    ps.push(
      new Paragraph({
        children: [
          new TextRun({
            text: "   ___________________________________________________________",
            size: 20,
            color: "AAAAAA",
          }),
        ],
        spacing: { before: 60, after: 60 },
        indent: { left: 360 },
      })
    );
  }

  return ps;
}

function answerKeyParagraphs(q: TestPrepQuestionForExport): Paragraph[] {
  const ps: Paragraph[] = [];

  ps.push(
    new Paragraph({
      children: [
        new TextRun({ text: `${q.question_number}. `, bold: true, size: 20 }),
        new TextRun({ text: "Respuesta: ", bold: true, size: 20 }),
        new TextRun({
          text: safe(q.correct_answer) || "—",
          size: 20,
          color: "1A5C2A",
        }),
      ],
      spacing: { before: 120, after: 40 },
    })
  );

  if (safe(q.explanation)) {
    ps.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `   Explicación: ${safe(q.explanation)}`,
            size: 18,
            color: "333333",
          }),
        ],
        spacing: { before: 30, after: 30 },
        indent: { left: 360 },
      })
    );
  }

  if (safe(q.calculation_steps)) {
    const steps = safe(q.calculation_steps).split("\n");
    ps.push(
      new Paragraph({
        children: [
          new TextRun({
            text: "   Pasos de cálculo:",
            bold: true,
            size: 18,
            color: "333333",
          }),
        ],
        spacing: { before: 40, after: 20 },
        indent: { left: 360 },
      })
    );
    for (const step of steps) {
      const t = step.trim();
      if (t) {
        ps.push(
          new Paragraph({
            children: [
              new TextRun({ text: `   ${t}`, size: 18, color: "444444" }),
            ],
            spacing: { before: 20, after: 20 },
            indent: { left: 720 },
          })
        );
      }
    }
  }

  return ps;
}

export async function buildTestPrepDocxBuffer(args: {
  document: TestPrepDocumentForExport;
  questions: TestPrepQuestionForExport[];
  version?: "student" | "teacher";
}): Promise<Buffer> {
  const { document: doc, questions, version = "teacher" } = args;
  const isStudent = version === "student";

  const sorted = [...questions].sort(
    (a, b) => a.order_index - b.order_index || a.question_number - b.question_number
  );

  const sections: { label: string | null; qs: TestPrepQuestionForExport[] }[] =
    [];
  for (const q of sorted) {
    const label = q.section_label ?? null;
    const existing = sections.find((s) => s.label === label);
    if (existing) {
      existing.qs.push(q);
    } else {
      sections.push({ label, qs: [q] });
    }
  }

  const totalPoints =
    doc.total_points ?? questions.reduce((s, q) => s + q.points, 0);

  // ── Header ──────────────────────────────────────────────────────────────────
  const children: Paragraph[] = [
    new Paragraph({
      children: [
        new TextRun({
          text: safe(doc.title) || "Material de Preparación de Prueba",
          bold: true,
          size: 36,
          underline: { type: UnderlineType.SINGLE },
        }),
      ],
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
    }),

    new Paragraph({
      children: [
        new TextRun({ text: `Asignatura: ${safe(doc.subject)}`, size: 20 }),
        ...(doc.level
          ? [new TextRun({ text: `   |   Nivel: ${safe(doc.level)}`, size: 20 })]
          : []),
        new TextRun({
          text: `   |   Puntaje total: ${totalPoints} pts   |   ${questions.length} preguntas`,
          size: 20,
          color: "555555",
        }),
      ],
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
    }),

    emptyLine(40, 40),

    new Paragraph({
      children: [
        new TextRun({ text: "Nombre estudiante: ", bold: true, size: 20 }),
        new TextRun({
          text: "_______________________________________________",
          size: 20,
          color: "777777",
        }),
        new TextRun({ text: "   Fecha: ", bold: true, size: 20 }),
        new TextRun({ text: "____ / ____ / ______", size: 20, color: "777777" }),
      ],
      spacing: { before: 60, after: 60 },
    }),

    dividerParagraph(),
  ];

  // ── Instructions ────────────────────────────────────────────────────────────
  if (safe(doc.instructions_text)) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({ text: "Instrucciones:", bold: true, size: 22 }),
        ],
        spacing: { before: 100, after: 60 },
      }),
      new Paragraph({
        children: [
          new TextRun({ text: safe(doc.instructions_text), size: 20 }),
        ],
        spacing: { before: 40, after: 80 },
        alignment: AlignmentType.JUSTIFIED,
      })
    );
  }

  if (safe(doc.study_tips_text)) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({ text: "Consejos de estudio:", bold: true, size: 22 }),
        ],
        spacing: { before: 100, after: 60 },
      }),
      new Paragraph({
        children: [new TextRun({ text: safe(doc.study_tips_text), size: 20 })],
        spacing: { before: 40, after: 80 },
        alignment: AlignmentType.JUSTIFIED,
      })
    );
  }

  // ── Questions ────────────────────────────────────────────────────────────────
  children.push(
    new Paragraph({
      children: [
        new TextRun({ text: "Preguntas", bold: true, size: 26 }),
      ],
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 200, after: 100 },
    })
  );

  for (const section of sections) {
    if (section.label) {
      children.push(sectionHeading(section.label));
    }
    for (const q of section.qs) {
      children.push(...questionParagraphs(q));
    }
    children.push(emptyLine(60, 60));
  }

  // ── Answer key ──────────────────────────────────────────────────────────────
  if (!isStudent && doc.include_answers && sorted.length > 0) {
    children.push(
      dividerParagraph(),
      new Paragraph({
        children: [
          new TextRun({
            text: "Clave de respuestas y explicación docente",
            bold: true,
            size: 26,
          }),
        ],
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 200, after: 100 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: "Esta sección es para uso docente. No entregar al estudiante.",
            size: 18,
            italics: true,
            color: "888888",
          }),
        ],
        spacing: { before: 40, after: 120 },
      })
    );

    for (const q of sorted) {
      children.push(...answerKeyParagraphs(q));
    }
  }

  // ── Footer ───────────────────────────────────────────────────────────────────
  children.push(
    emptyLine(300, 0),
    new Paragraph({
      children: [
        new TextRun({
          text: "Material generado con Profe A+. Revisar y editar antes de utilizar con estudiantes.",
          size: 16,
          color: "AAAAAA",
          italics: true,
        }),
      ],
      alignment: AlignmentType.CENTER,
    })
  );

  const docx = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1000, right: 900, bottom: 1000, left: 1200 },
          },
        },
        children,
      },
    ],
  });

  return Buffer.from(await Packer.toBuffer(docx));
}
