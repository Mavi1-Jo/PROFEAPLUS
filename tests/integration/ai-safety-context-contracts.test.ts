import { describe, it, expect } from "vitest";
import { buildInstitutionalDocumentAiSafeContext } from "@/lib/ai-safety/institutional-document-safe-context";

describe("AI Safety Institutional Context Contracts", () => {
  it("allows standard institutional document text and includes document metadata", () => {
    const context = buildInstitutionalDocumentAiSafeContext({
      documentType: "Reglamento",
      objective: "Regular uso de biblioteca",
      audience: "Estudiantes y apoderados",
      additionalContext: "Mantener un tono amable y recordar el horario de 8:00 a 16:00.",
    });
    expect(context.blocked).toBe(false);
    expect(context.safePromptContext).toContain("Reglamento");
    expect(context.safePromptContext).toContain("teacherReviewRequired: true");
  });

  it("blocks health and medical diagnosis in institutional document context", () => {
    const context = buildInstitutionalDocumentAiSafeContext({
      documentType: "Acta",
      additionalContext: "El estudiante Juan Pérez fue diagnosticado con TEA.",
    });
    expect(context.blocked).toBe(true);
    expect(context.teacherMessage).toContain("diagnósticos");
  });

  it("blocks individual disciplinary expulsion decisions in institutional document context", () => {
    const context = buildInstitutionalDocumentAiSafeContext({
      documentType: "Comunicado",
      additionalContext: "Se decidió la expulsión inmediata de María por conducta problemática.",
    });
    expect(context.blocked).toBe(true);
  });

  it("blocks raw Chilean RUT detection in institutional document free text", () => {
    const context = buildInstitutionalDocumentAiSafeContext({
      documentType: "Protocolo",
      additionalContext: "El RUT es 12.345.678-9",
    });
    expect(context.blocked).toBe(true);
  });
});
