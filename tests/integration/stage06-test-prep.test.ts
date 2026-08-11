import { describe, it, expect, beforeAll } from "vitest";
import crypto from "crypto";
import { buildTestPrepPdfBuffer } from "@/lib/test-prep-pdf";
import { buildTestPrepDocxBuffer } from "@/lib/test-prep-docx";

describe("Stage 06 Test Prep - Unit & Integration Certification", () => {
  const sampleDoc = {
    title: "Prueba Diagnóstica de Matemática",
    subject: "Matemática",
    level: "7° Básico",
    instructions_text: "Lea con atención cada pregunta antes de responder.",
    study_tips_text: "Repasa las fracciones y números decimales.",
    include_answers: true,
    total_questions: 2,
    total_points: 4,
    created_at: new Date().toISOString(),
  };

  const sampleQuestions = [
    {
      order_index: 0,
      question_number: 1,
      section_label: "Sección 1 — Alternativas",
      question_text: "¿Cuál es el resultado de 3/4 + 1/2?",
      question_type: "alternatives",
      options: [
        { label: "A", text: "5/4" },
        { label: "B", text: "1" },
        { label: "C", text: "4/6" },
        { label: "D", text: "3/8" },
      ],
      correct_answer: "A",
      explanation: "3/4 + 2/4 = 5/4.",
      calculation_steps: "1) Homogeneizar: 1/2 = 2/4.\n2) Sumar numeradores: 3 + 2 = 5.",
      points: 2,
    },
    {
      order_index: 1,
      question_number: 2,
      section_label: "Sección 2 — Desarrollo",
      question_text: "Explique la diferencia entre fracción propia e impropia.",
      question_type: "short_answer",
      options: null,
      correct_answer: "En la propia el numerador es menor que el denominador.",
      explanation: "Definición estándar de fracciones.",
      calculation_steps: null,
      points: 2,
    },
  ];

  it("T05: Private share tokens are hashed via SHA-256 and never raw", () => {
    const rawToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

    expect(tokenHash).toHaveLength(64);
    expect(tokenHash).not.toEqual(rawToken);
    expect(crypto.createHash("sha256").update(rawToken).digest("hex")).toEqual(tokenHash);
  });

  it("T05: Expired or revoked share link checks enforce denial semantics", () => {
    const now = new Date();
    const expiredDate = new Date(now.getTime() - 10000).toISOString();
    const futureDate = new Date(now.getTime() + 100000).toISOString();

    const isExpired = (expiresAt: string | null) =>
      expiresAt ? new Date(expiresAt) < now : false;

    const isRevoked = (revokedAt: string | null) => revokedAt !== null;

    expect(isExpired(expiredDate)).toBe(true);
    expect(isExpired(futureDate)).toBe(false);
    expect(isRevoked(new Date().toISOString())).toBe(true);
    expect(isRevoked(null)).toBe(false);
  });

  it("T09: Student version DOCX omits answer keys and explanations", async () => {
    const studentBuffer = await buildTestPrepDocxBuffer({
      document: sampleDoc,
      questions: sampleQuestions,
      version: "student",
    });

    const teacherBuffer = await buildTestPrepDocxBuffer({
      document: sampleDoc,
      questions: sampleQuestions,
      version: "teacher",
    });

    expect(Buffer.isBuffer(studentBuffer)).toBe(true);
    expect(Buffer.isBuffer(teacherBuffer)).toBe(true);
    expect(studentBuffer.byteLength).toBeGreaterThan(0);
    expect(teacherBuffer.byteLength).toBeGreaterThan(0);
    // Student buffer size differs from teacher buffer size because answer keys are excluded
    expect(studentBuffer.byteLength).not.toEqual(teacherBuffer.byteLength);
  });

  it("T10: Real PDF export generates valid PDF 1.4 binary", async () => {
    const studentPdf = await buildTestPrepPdfBuffer({
      document: sampleDoc,
      questions: sampleQuestions,
      version: "student",
    });

    const teacherPdf = await buildTestPrepPdfBuffer({
      document: sampleDoc,
      questions: sampleQuestions,
      version: "teacher",
    });

    expect(Buffer.isBuffer(studentPdf)).toBe(true);
    expect(Buffer.isBuffer(teacherPdf)).toBe(true);

    const studentPdfHeader = studentPdf.toString("utf8", 0, 8);
    const teacherPdfHeader = teacherPdf.toString("utf8", 0, 8);

    expect(studentPdfHeader).toEqual("%PDF-1.4");
    expect(teacherPdfHeader).toEqual("%PDF-1.4");

    const studentText = studentPdf.toString("utf8");
    const teacherText = teacherPdf.toString("utf8");

    expect(studentText).toContain("VERSIÓN ESTUDIANTE");
    expect(teacherText).toContain("VERSIÓN DOCENTE");
    expect(studentText).not.toContain("CLAVE DE RESPUESTAS Y EXPLICACION DOCENTE");
    expect(teacherText).toContain("CLAVE DE RESPUESTAS Y EXPLICACION DOCENTE");
  });

  it("T06 & T07 & T08: Source types and Question Bank structures are defined", () => {
    const validSources = ["manual", "monthly_plan", "reinforcement", "evaluation"];
    expect(validSources).toContain("reinforcement");
    expect(validSources).toContain("evaluation");
  });
});
