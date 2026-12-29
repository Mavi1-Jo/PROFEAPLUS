/**
 * PROFEA-660: sin sesión, ninguna operación con IA llega a los datos ni a la IA.
 * La aceptación legal se deja pasar a propósito: cada operación debe cortar por sí misma.
 * Con sesión, se comprueba además el permiso: términos sin aceptar y diagnóstico sin ser administrador.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const state = vi.hoisted(() => ({
  data: [] as string[],
  ai: [] as string[],
  user: null as null | { id: string },
  legalAccepted: true,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user }, error: null }) },
    from: (table: string) => {
      state.data.push(table);
      // La lista de administradores responde "no está": es lo que ve un docente.
      if (table === "admin_users" && state.user) {
        const chain = { select: () => chain, eq: () => chain, single: async () => ({ data: null }) };
        return chain;
      }
      throw new Error("acceso a datos sin sesión");
    },
    rpc: (name: string) => {
      state.data.push(`rpc:${name}`);
      throw new Error("acceso a datos sin sesión");
    },
  }),
}));
vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: async () => {
    if (!state.legalAccepted) throw new Error("LEGAL_ACCEPTANCE_REQUIRED");
  },
  isLegalAcceptanceRequiredError: (error: Error) => error.message === "LEGAL_ACCEPTANCE_REQUIRED",
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/ai-orchestration", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  runAiOperation: async () => {
    state.ai.push("runAiOperation");
    throw new Error("IA sin sesión");
  },
}));
vi.mock("@/lib/ai-credit-guard", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  runWithAiCredits: async () => {
    state.ai.push("runWithAiCredits");
    throw new Error("IA sin sesión");
  },
}));
vi.mock("@/lib/profea-usage", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  runWithProfeaUsage: async () => {
    state.ai.push("runWithProfeaUsage");
    throw new Error("IA sin sesión");
  },
}));
vi.mock("@/lib/ai/graph/report/workflow", () => ({
  getReportGraph: async () => {
    state.ai.push("reportGraph");
    throw new Error("IA sin sesión");
  },
}));
vi.mock("@/lib/ai/graph/grading/workflow", () => ({
  getGradingGraph: async () => {
    state.ai.push("gradingGraph");
    throw new Error("IA sin sesión");
  },
}));

const ID = "00000000-0000-4000-a000-000000000001";

async function drain(generator: AsyncGenerator<unknown>) {
  const out: unknown[] = [];
  for await (const item of generator) out.push(item);
  return out;
}

const SESSION_REQUIRED = /Unauthorized|No autenticado|No autorizado|AUTH_REQUIRED/;

const operations: Array<[string, () => Promise<unknown>, RegExp?]> = [
  ["sugerencia de reforzamiento", async () => (await import("@/app/actions/reinforcement")).generateReinforcementSuggestion({ studentId: ID, courseId: ID })],
  ["revisión pedagógica", async () => (await import("@/app/actions/quality-checks")).runQualityCheck({ title: "t", originalText: "texto ficticio con más de veinte caracteres" })],
  ["narrativa semanal", async () => (await import("@/app/actions/weekly-summary")).generateWeeklySummaryNarrative(ID)],
  ["documento escolar", async () => (await import("@/app/actions/institutional-documents")).generateInstitutionalDocument({ documentType: "acta_reunion" as never })],
  ["estilo de redacción", async () => (await import("@/app/actions/style")).generateStyleProfile("muestra ficticia de redacción ".repeat(10)),
    // Esta acción no le dice al docente que inicie sesión; solo responde con un error genérico.
    /No se pudo completar/],
  ["diagnóstico de IA", async () => (await import("@/app/actions/admin-ai-diagnostics")).runAdminAiDiagnostics()],
  ["memoria del alumno", async () => (await import("@/app/actions/memory")).generateStudentMemory({ studentId: ID, courseId: ID })],
  ["banco de preguntas", async () => (await import("@/app/actions/question-bank")).generateQuestionBankItems({ subject: "Lenguaje", level: "6°", learningObjective: "OA ficticio", count: 1 } as never)],
  ["recurso pedagógico", async () => (await import("@/app/actions/resources")).generateTeachingResource({ subject: "Lenguaje", level: "6°", resourceType: "guia", learningObjective: "OA ficticio" } as never)],
  ["mensaje a apoderados", async () => (await import("@/app/actions/messages")).generateMessage({ courseId: ID, studentId: ID, messageType: "general", tone: "formal", context: null })],
  ["mensaje desde tarea", async () => (await import("@/app/actions/messages")).generateMessageFromTask(ID)],
  ["mensaje desde alerta", async () => (await import("@/app/actions/messages")).generateMessageFromAlert(ID)],
  ["informe", async () => drain((await import("@/app/actions/report")).runReportAgent("hilo", { courseId: ID, docType: "otro" }))],
  ["corrección", async () => drain((await import("@/app/actions/grading")).runGradingAgent("hilo", { courseId: ID, title: "t", studentAnswer: "respuesta ficticia" }))],
  ["análisis de planificación", async () => (await import("@/app/actions/monthly-planning")).analyzeMonthlyPlanDocument(ID)],
  ["materiales de la semana", async () => (await import("@/app/actions/monthly-planning")).generateMonthlyPlanWeekMaterials(ID, { materialTypes: ["guide"] })],
  ["ajuste de material", async () => (await import("@/app/actions/monthly-planning")).adjustMonthlyPlanMaterial(ID, { instruction: "hazlo más breve y claro" })],
  ["estructura de prueba", async () => (await import("@/app/actions/test-prep")).suggestTestPrepBlueprint({ documentId: ID } as never)],
  ["preguntas de prueba", async () => (await import("@/app/actions/test-prep")).generateTestPrepQuestions({ documentId: ID } as never)],
];

/** Rechazo: la operación falla o devuelve un error; nunca un resultado. */
async function outcome(run: () => Promise<unknown>): Promise<string> {
  try {
    return JSON.stringify(await run()) ?? "undefined";
  } catch (error) {
    return `error: ${(error as Error).message}`;
  }
}

function reset() {
  state.data.length = 0;
  state.ai.length = 0;
  state.user = null;
  state.legalAccepted = true;
}

describe("PROFEA-660: operaciones con IA sin sesión", () => {
  beforeEach(reset);

  it.each(operations)("%s", async (_name, run, expected = SESSION_REQUIRED) => {
    const result = await outcome(run);
    expect(state.ai).toEqual([]);
    expect(state.data).toEqual([]);
    expect(result).toMatch(expected);
  });
});

/** El diagnóstico es solo para administradores y no pasa por la aceptación legal del docente. */
const teacherOperations = operations.filter(([name]) => name !== "diagnóstico de IA");

describe("PROFEA-660: operaciones con IA con sesión pero sin permiso", () => {
  beforeEach(reset);

  it.each(teacherOperations)("%s: sin términos aceptados no llega a los datos ni a la IA", async (_name, run) => {
    state.user = { id: ID };
    state.legalAccepted = false;
    await outcome(run);
    expect(state.ai).toEqual([]);
    expect(state.data).toEqual([]);
  });

  it("diagnóstico de IA: un docente que no es administrador no llega a la IA", async () => {
    state.user = { id: ID };
    const result = await outcome(operations.find(([name]) => name === "diagnóstico de IA")![1]);
    expect(state.ai).toEqual([]);
    expect(state.data).toEqual(["admin_users"]);
    expect(result).toBe("error: No autorizado");
  });
});
