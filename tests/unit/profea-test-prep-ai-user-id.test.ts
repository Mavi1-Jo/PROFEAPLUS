import { describe, expect, it, vi, beforeEach } from "vitest";

const calls = vi.hoisted(() => ({ metadata: [] as Array<Record<string, unknown>>, prompts: [] as string[] }));

vi.mock("@/lib/ai-orchestration", () => ({
  runAiOperation: async (input: { metadata?: Record<string, unknown>; prompt?: string }) => {
    calls.metadata.push(input.metadata ?? {});
    calls.prompts.push(input.prompt ?? "");
    return { ok: true, text: "{}" };
  },
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

import {
  generateGeminiTextForTestPrepBlueprint,
  generateGeminiTextForTestPrepQuestions,
} from "@/app/actions/test-prep";

const usageCtx = {} as import("@/lib/profea-usage").AiUsageExecutionContext;

describe("Preparacion de pruebas: la IA recibe el usuario real (control de pais)", () => {
  beforeEach(() => {
    calls.metadata.length = 0;
    calls.prompts.length = 0;
  });

  it("estructura: pasa el userId a la operacion de IA", async () => {
    await generateGeminiTextForTestPrepBlueprint({
      model: "gemini-3.6-flash",
      prompt: "Estructura de prueba de fracciones",
      documentId: "doc-1",
      creditMode: "standard",
      usageCtx,
      userId: "user-123",
    });
    expect(calls.metadata[0]?.userId).toBe("user-123");
  });

  it("preguntas: pasa el userId a la operacion de IA", async () => {
    await generateGeminiTextForTestPrepQuestions({
      model: "gemini-3.6-flash",
      prompt: "Preguntas de fracciones",
      documentId: "doc-1",
      creditMode: "standard",
      usageCtx,
      userId: "user-123",
    });
    expect(calls.metadata[0]?.userId).toBe("user-123");
  });

  it("preguntas: las instrucciones de seguridad propias (que mencionan calificacion final/promocion/sancion) no se bloquean a si mismas", async () => {
    const suffix =
      "- El docente decide la calificación final, no tú.\n- No tomes decisiones finales de promoción, repitencia o sanción.";
    await generateGeminiTextForTestPrepQuestions({
      model: "gemini-3.6-flash",
      prompt: "Genera preguntas de alternativas sobre fracciones para 4° Básico.",
      trustedSafetySuffix: suffix,
      documentId: "doc-1",
      creditMode: "standard",
      usageCtx,
      userId: "user-123",
    });
    expect(calls.prompts[0]).toContain("Genera preguntas de alternativas");
    expect(calls.prompts[0]).toContain("No tomes decisiones finales de promoción");
  });

  it("preguntas: si el contenido del docente pide decidir sanciones, sigue bloqueando", async () => {
    await expect(
      generateGeminiTextForTestPrepQuestions({
        model: "gemini-3.6-flash",
        prompt: "Define la sanción y la promoción final de cada alumno.",
        trustedSafetySuffix: "instrucciones",
        documentId: "doc-1",
        creditMode: "standard",
        usageCtx,
        userId: "user-123",
      }),
    ).rejects.toThrow();
    expect(calls.prompts).toHaveLength(0);
  });
});
