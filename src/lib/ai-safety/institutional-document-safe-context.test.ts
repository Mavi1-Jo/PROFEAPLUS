import { describe, it, expect } from "vitest";
import { buildInstitutionalDocumentAiSafeContext } from "./institutional-document-safe-context";

async function runTests() {
  console.log("Running institutional-document-safe-context tests...");

  // Test 1: Permite texto institucional simple
  const t1 = buildInstitutionalDocumentAiSafeContext({
    documentType: "Reglamento",
    objective: "Regular uso de biblioteca",
    audience: "Estudiantes y apoderados",
    additionalContext: "Mantener un tono amable y recordar el horario de 8:00 a 16:00.",
  });
  if (t1.blocked) throw new Error("Test 1 failed: Should not block normal text");
  if (!t1.safePromptContext.includes("Reglamento")) throw new Error("Test 1 failed: Missing document type");
  if (!t1.safePromptContext.includes("teacherReviewRequired: true")) throw new Error("Test 1 failed: Missing teacherReviewRequired");
  
  // Test 2: Bloquea salud y diagnóstico
  const t2 = buildInstitutionalDocumentAiSafeContext({
    documentType: "Acta",
    additionalContext: "El estudiante Juan Pérez fue diagnosticado con TEA.",
  });
  if (!t2.blocked) throw new Error("Test 2 failed: Should block diagnosis");
  if (!t2.teacherMessage?.includes("diagnósticos")) throw new Error("Test 2 failed: Wrong message");

  // Test 3: Bloquea sanciones individuales explícitas (sanción/expulsión)
  const t3 = buildInstitutionalDocumentAiSafeContext({
    documentType: "Comunicado",
    additionalContext: "Se decidió la expulsión inmediata de María por conducta problemática.",
  });
  if (!t3.blocked) throw new Error("Test 3 failed: Should block disciplinary decision");

  // Test 4: Reemplaza RUT sin bloquear si el contexto no tiene palabras prohibidas (pero el RUT en sí se omite en el free text sanitizado)
  // Nota: prepareInstitutionalDocumentFreeTextForAi lo trata como nivel "red" porque la Regex lo marca.
  const t4 = buildInstitutionalDocumentAiSafeContext({
    documentType: "Protocolo",
    additionalContext: "El RUT es 12.345.678-9",
  });
  if (!t4.blocked) throw new Error("Test 4 failed: Should block RUT detection directly according to data-safety-check");

  // Test 5: Conserva objetivo y audiencia permitidos
  const t5 = buildInstitutionalDocumentAiSafeContext({
    documentType: "Circular",
    objective: "Avisar sobre reunión",
    audience: "Padres de Primero Medio",
  });
  if (t5.blocked) throw new Error("Test 5 failed");
  if (!t5.safePromptContext.includes("Avisar sobre reunión")) throw new Error("Test 5 failed: Missing objective");
  if (!t5.safePromptContext.includes("Padres de Primero Medio")) throw new Error("Test 5 failed: Missing audience");

  console.log("All institutional-document-safe-context tests passed! ✅");
}

describe("institutional-document-safe-context", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
