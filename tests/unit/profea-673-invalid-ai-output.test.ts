/**
 * PROFEA-673 — una respuesta de la IA vacía, cortada o incompleta no se guarda ni se presenta
 * como éxito: la operación falla (así no descuenta cupo) y no escribe nada.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  aiText: "",
  writes: [] as string[],
  completed: 0,
}));

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: async () => {},
  isLegalAcceptanceRequiredError: () => false,
}));
vi.mock("@/lib/ai-credit-guard", () => ({
  runWithAiCredits: async ({ execute }: { execute: (ctx: object) => Promise<unknown> }) => {
    const result = await execute({});
    state.completed += 1;
    return { result };
  },
}));
vi.mock("@/lib/ai-orchestration", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  runAiOperation: async () => ({ ok: true, text: state.aiText }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    from: (table: string) => {
      const row = {
        id: "row-1",
        title: "Fila ficticia",
        name: "Curso ficticio",
        level: "8° Básico",
        week_start: "2026-12-21",
        week_end: "2026-12-27",
        alerts_total: 2,
      };
      const query: Record<string, unknown> = {
        single: async () => ({ data: row, error: null }),
        maybeSingle: async () => ({ data: row, error: null }),
        then: (resolve: (value: unknown) => void) => resolve({ data: [], error: null }),
      };
      for (const method of ["select", "eq", "neq", "in", "is", "not", "or", "gte", "lte", "gt", "lt", "order", "limit", "range"]) {
        query[method] = () => query;
      }
      for (const method of ["insert", "update", "upsert", "delete"]) {
        query[method] = () => {
          state.writes.push(`${method}:${table}`);
          return query;
        };
      }
      return query;
    },
  }),
}));

import { generateTeachingResource } from "@/app/actions/resources";
import { generateQuestionBankItems } from "@/app/actions/question-bank";
import { runQualityCheck } from "@/app/actions/quality-checks";
import { generateInstitutionalDocument } from "@/app/actions/institutional-documents";
import { generateMessage } from "@/app/actions/messages";
import { generateWeeklySummaryNarrative } from "@/app/actions/weekly-summary";
import { __setMemoryDeps, generateStudentMemory } from "@/app/actions/memory";
import { __setStyleDeps, generateStyleProfile } from "@/app/actions/style";

/** Devuelve true si la acción terminó informando un fallo (excepción o `error`/`ok: false`). */
async function failed(run: () => Promise<unknown>): Promise<boolean> {
  try {
    const value = (await run()) as { error?: unknown; ok?: boolean } | undefined;
    return Boolean(value?.error) || value?.ok === false;
  } catch {
    return true;
  }
}

const COMMON_BAD = ["", "{", "{}", "[]", "null", '"texto suelto"'];

const operations: Array<{ name: string; run: () => Promise<unknown>; incomplete: unknown[] }> = [
  {
    name: "recurso",
    run: () => generateTeachingResource({ subject: "Matemática" }),
    incomplete: [{ title: "T" }, { title: "T", content_text: "   " }, { content_text: "C" }],
  },
  {
    name: "preguntas",
    run: () => generateQuestionBankItems({ subject: "Matemática", count: 3 }),
    incomplete: [{ questions: [] }, { questions: [{}] }, { questions: [{ question_text: " " }] }, { questions: "no" }],
  },
  {
    name: "revisión pedagógica",
    run: () => runQualityCheck({ title: "t", originalText: "texto ficticio con más de veinte caracteres" }),
    incomplete: [{ overall_score: 7 }, { improved_text: "Texto" }],
  },
  {
    name: "documento escolar",
    run: () => generateInstitutionalDocument({ documentType: "acta_reunion" as never }),
    incomplete: [{ title: "T" }, { content_md: "C" }, { title: "T", content_md: " " }],
  },
  {
    name: "mensaje",
    run: () => generateMessage({ courseId: null, studentId: null, messageType: "reminder", tone: "formal", context: "Reunión" } as never),
    incomplete: [{ subject: "Asunto" }, { subject: "Asunto", body: "  " }],
  },
  {
    name: "narrativa semanal",
    run: () => generateWeeklySummaryNarrative("00000000-0000-4000-a000-000000000001"),
    incomplete: [{ narrative: "" }, { narrative: "   " }],
  },
];

beforeEach(() => {
  state.aiText = "";
  state.writes = [];
  state.completed = 0;
});

describe.each(operations)("PROFEA-673 — $name", ({ run, incomplete }) => {
  it.each([...COMMON_BAD, ...incomplete.map((value) => JSON.stringify(value))])(
    "rechaza la respuesta %j sin guardar ni dar por hecha la operación",
    async (text) => {
      state.aiText = text;

      expect(await failed(run)).toBe(true);
      expect(state.writes).toEqual([]);
      expect(state.completed).toBe(0);
    },
  );
});

// Estas dos operaciones reciben sus dependencias inyectadas.
const injected = {
  requireCurrentLegalAcceptance: (async () => {}) as never,
  runWithProfeaUsage: (async ({ execute }: { execute: (ctx: object) => Promise<unknown> }) => {
    const result = await execute({});
    state.completed += 1;
    return { result };
  }) as never,
  runAiOperation: (async () => ({ ok: true, text: state.aiText })) as never,
  runAiGateway: (async () => ({ text: state.aiText })) as never,
};
const teacherClient = async () =>
  ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    from: () => {
      const query = {
        select: () => query,
        eq: () => query,
        single: async () => ({ data: { name: "4° A", first_name: "Ana", last_name: "Ficticia", notes: "Participa." } }),
      };
      return query;
    },
  }) as never;

describe("PROFEA-673 — memoria pedagógica", () => {
  it.each(COMMON_BAD)("rechaza la respuesta %j sin guardar ni dar por hecha la operación", async (text) => {
    state.aiText = text;
    await __setMemoryDeps({
      ...injected,
      createClient: teacherClient,
      getStudentHistory: (async () => ({ success: true, events: [] })) as never,
      listStudentMemories: (async () => ({ ok: true, data: [] })) as never,
      saveStudentMemory: (async () => {
        state.writes.push("save:student_memory");
        return { success: true };
      }) as never,
    });

    expect(
      await failed(() =>
        generateStudentMemory({
          studentId: "11111111-1111-4111-a111-111111111111",
          courseId: "22222222-2222-4222-a222-222222222222",
        }),
      ),
    ).toBe(true);
    expect(state.writes).toEqual([]);
    expect(state.completed).toBe(0);
  });
});

describe("PROFEA-673 — estilo de redacción", () => {
  it.each(COMMON_BAD)("rechaza la respuesta %j sin darla por hecha", async (text) => {
    state.aiText = text;
    await __setStyleDeps({ ...injected, createClient: teacherClient });

    expect(await failed(() => generateStyleProfile("Texto ficticio de muestra del docente. ".repeat(5)))).toBe(true);
    expect(state.completed).toBe(0);
  });
});
