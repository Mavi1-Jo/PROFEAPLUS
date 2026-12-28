/**
 * PROFEA-276 — la memoria con IA no inventa historial: sin antecedentes no se llama a la IA,
 * y con solo notas del docente no se agrega actividad ficticia.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { __setMemoryDeps, generateStudentMemory } from "@/app/actions/memory";

const STUDENT = "11111111-1111-4111-a111-111111111111";
const COURSE = "22222222-2222-4222-a222-222222222222";

let notes: string | null = null;
let prompts: string[] = [];
let usageCalls = 0;

async function setup() {
  const single = (table: string) => async () => {
    if (table === "courses") return { data: { name: "4° A", level: "4° Básico" } };
    if (table === "students") return { data: { first_name: "Ana", last_name: "Rojas", notes } };
    return { data: null };
  };
  await __setMemoryDeps({
    requireCurrentLegalAcceptance: (async () => {}) as never,
    createClient: async () =>
      ({
        auth: { getUser: async () => ({ data: { user: { id: "teacher-1" } } }) },
        from: (table: string) => {
          const query = { select: () => query, eq: () => query, single: single(table) };
          return query;
        },
      }) as never,
    getStudentHistory: (async () => ({ success: true, events: [] })) as never,
    listStudentMemories: (async () => ({ ok: true, data: [] })) as never,
    runWithProfeaUsage: (async (params: { execute: () => unknown }) => {
      usageCalls += 1;
      return params.execute();
    }) as never,
    runAiGateway: (async (params: { prompt: string }) => {
      prompts.push(params.prompt);
      return {
        result: {
          text: JSON.stringify({ strengths: [], improvements: [], evolution: "Sin evidencia.", action_plan: "Observar." }),
        },
      };
    }) as never,
    saveStudentMemory: (async () => ({ success: true, id: "draft-1" })) as never,
  });
}

describe("PROFEA-276 — memoria pedagógica sin datos", () => {
  beforeEach(async () => {
    notes = null;
    prompts = [];
    usageCalls = 0;
    await setup();
  });

  it("sin historial ni notas del docente avisa que falta información y no usa la IA", async () => {
    // Se devuelve como dato: en producción Next oculta el texto de los errores lanzados.
    expect(await generateStudentMemory({ studentId: STUDENT, courseId: COURSE })).toEqual({
      error: expect.stringContaining("Aún no hay evidencia suficiente"),
    });

    expect(usageCalls).toBe(0);
    expect(prompts).toEqual([]);
  });

  it("con solo notas del docente no agrega actividad ficticia ni pide deducir fortalezas", async () => {
    notes = "Participa en clases.";

    await generateStudentMemory({ studentId: STUDENT, courseId: COURSE });

    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain("Participa en clases.");
    expect(prompts[0]).not.toContain("Registro de actividad pedagógica inicial");
    expect(prompts[0]).not.toContain("deduce fortalezas");
    expect(prompts[0]).toContain("no hay evidencia suficiente");
  });
});
