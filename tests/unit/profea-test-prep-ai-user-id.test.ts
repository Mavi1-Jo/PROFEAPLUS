import { describe, expect, it, vi, beforeEach } from "vitest";

const calls = vi.hoisted(() => ({ metadata: [] as Array<Record<string, unknown>> }));

vi.mock("@/lib/ai-orchestration", () => ({
  runAiOperation: async (input: { metadata?: Record<string, unknown> }) => {
    calls.metadata.push(input.metadata ?? {});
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
});
