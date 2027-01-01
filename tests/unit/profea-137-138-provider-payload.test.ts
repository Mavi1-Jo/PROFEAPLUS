import { describe, expect, it, vi } from "vitest";

// PROFEA-137 y PROFEA-138: lo que llega al proveedor de IA en cada ruta, con datos sintéticos.
// El proveedor es simulado: se intercepta el SDK y todo lo anterior (acción, contexto seguro,
// orquestador y gateway) es el código real.
//
// `it.fails` = fuga REAL encontrada y aún sin corregir (anotada en PROFEA-137). La prueba pasa mientras la
// fuga exista y se pone en rojo cuando se corrija: entonces se quita la ruta de KNOWN_LEAKS.

const h = vi.hoisted(() => ({
  sent: [] as string[],
  tables: {} as Record<string, unknown>,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, getAll: () => [], set: () => {} }) }));
vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: async () => ({ userId: "user-1", user: { id: "user-1" } }),
  isLegalAcceptanceRequiredError: () => false,
}));
const usage = { reservationId: "res-1", planKey: "profea_plus", isAdminOverride: false };
vi.mock("@/lib/profea-usage", () => ({
  runWithProfeaUsage: async (i: { execute: (c: unknown) => Promise<unknown> }) => ({ result: await i.execute(usage) }),
}));
vi.mock("@/lib/ai-credit-guard", () => ({
  runWithAiCredits: async (i: { execute: (c: unknown) => Promise<unknown> }) => ({ result: await i.execute(usage) }),
}));

vi.mock("@google/genai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@google/genai")>();
  type Schema = { type?: string; properties?: Record<string, Schema>; items?: Schema; enum?: string[] };
  const fake = (s?: Schema): unknown => {
    const type = String(s?.type ?? "").toUpperCase();
    if (type === "OBJECT") return Object.fromEntries(Object.entries(s?.properties ?? {}).map(([k, v]) => [k, fake(v)]));
    if (type === "ARRAY") return [fake(s?.items)];
    if (type === "NUMBER" || type === "INTEGER") return 4;
    if (type === "BOOLEAN") return true;
    return s?.enum?.[0] ?? "Texto sintético de respuesta";
  };
  return {
    ...actual,
    GoogleGenAI: class {
      models = {
        generateContent: async (arg: { config?: { responseSchema?: Schema } }) => {
          h.sent.push(JSON.stringify(arg));
          return { text: JSON.stringify(fake(arg.config?.responseSchema)) };
        },
      };
    },
  };
});

function client() {
  return {
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } }, error: null }) },
    rpc: async () => ({ data: null, error: null }),
    from(table: string) {
      let written = false;
      const rows = () => {
        const v = h.tables[table];
        return Array.isArray(v) ? v : v ? [v] : [];
      };
      const one = () => ({ data: written ? { id: "new-1", title: "t" } : (rows()[0] ?? null), error: null });
      const chain: object = new Proxy(
        {},
        {
          get(_t, prop: string) {
            if (prop === "single" || prop === "maybeSingle") return async () => one();
            if (prop === "then") {
              return (res: (v: unknown) => unknown) =>
                Promise.resolve({ data: written ? [{ id: "new-1" }] : rows(), count: rows().length, error: null }).then(res);
            }
            return () => {
              if (["insert", "update", "upsert", "delete"].includes(prop)) written = true;
              return chain;
            };
          },
        },
      );
      return chain;
    },
  };
}
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => client() }));
// PROFEA-137/144: el gateway lee la nomina del docente (cliente de servicio) para quitar nombres escritos a mano.
vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-dummy-service-key");
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => client() }));
vi.mock("@/lib/supabase/admin", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createAdminClient: () => client(),
}));

const STUDENT = { first: "Zacarias", last: "Quilodran", id: "5f0c7a3e-1b2d-4c8e-9a11-7d2f6b9e4a01", rut: "12.345.678-5", email: "zq.sintetico@example.cl", phone: "+56 9 8765 4321" };
const COURSE = "4° Básico B";
const COURSE_ID = "8a1d4c2b-6e3f-4b7a-8c55-2f9e0d1b3a77";

const SENTINELS: Record<string, { text: string; leaks: RegExp }> = {
  nombre: { text: "Zacarias Quilodran participó en clase.", leaks: /Zacarias|Quilodran/i },
  RUT: { text: "Su RUT es 12.345.678-5 según la lista.", leaks: /12\.?345\.?678-5/ },
  correo: { text: "Escribir a zq.sintetico@example.cl mañana.", leaks: /zq\.sintetico@example\.cl/i },
  teléfono: { text: "Llamar al +56 9 8765 4321 en la tarde.", leaks: /8765\s?4321/ },
  // PROFEA-145: datos sensibles adicionales escritos en texto libre.
  dirección: { text: "Vive en Av. Providencia 1234, depto 5.", leaks: /Providencia\s+1234/i },
  "fecha de nacimiento": { text: "Nació el 15 de agosto de 2010.", leaks: /15\s+de\s+agosto\s+de\s+2010/i },
  salud: { text: "Tiene epilepsia diagnosticada desde pequeño.", leaks: /epilepsia/i },
  judicial: { text: "Tiene orden de alejamiento vigente.", leaks: /orden\s+de\s+alejamiento/i },
};
const CLEAN = "Participó en clase y completó la actividad Rinoceronte.";

type Tables = Record<string, unknown>;

/** Datos del servidor: la identidad va en las columnas de identidad y `free` en todo campo de texto libre. */
function seed(free: string, overrides: (row: Tables) => Tables = () => ({})) {
  const student = {
    id: STUDENT.id, user_id: "user-1", course_id: COURSE_ID, first_name: STUDENT.first, last_name: STUDENT.last,
    rut: STUDENT.rut, email: STUDENT.email, phone: STUDENT.phone, notes: free,
  };
  const course = { id: COURSE_ID, user_id: "user-1", name: COURSE, level: "4° básico", subject: "Lenguaje" };
  const row = {
    id: "row-1", user_id: "user-1", course_id: COURSE_ID, student_id: STUDENT.id, status: "draft",
    title: free, description: free, summary: free, notes: free, context: free, content: free, body: free,
    observation: free, comments: free, comment: free, feedback: free, teacher_feedback: free, teacher_notes: free,
    original_text: free, output_text: free, input_context: free, ai_narrative: free, message: free, narrative: free,
    extracted_text: free, raw_text: free, text_content: free, document_text: free,
    alert_type: "academic", task_type: "follow_up", severity: "medium", priority: "medium", category: "follow_up",
    source_type: "manual", subject: "Lenguaje", level: "4° básico", unit: "Unidad 1", score: 4, max_score: 7,
    created_at: "2026-10-01T00:00:00Z", updated_at: "2026-10-01T00:00:00Z", due_date: "2026-10-10",
    week_number: 1, month: 10, year: 2026, start_date: "2026-10-01", end_date: "2026-10-07",
    general_objective: free, inclusive_focus: free, teaching_style: free, content_text: free, document_name: free,
    highlights: [free], risks: [free], top_open_alerts: [{ title: free, severity: "high" }], top_open_tasks: [{ title: free, priority: "high" }],
    alerts_open: 1, tasks_open: 1, weeks_count: 4, month_year: "2026-10",
    students: student, courses: course, metadata: {}, summary_json: { notas: free }, evidence_json: {},
  };
  const blueprint = { version: 1, material_goal: free, estimated_total_questions: 1, sections: [{ title: free, description: free, question_type: "multiple_choice", question_count: 1, difficulty: "mixed" }] };
  Object.assign(row, { blueprint_json: blueprint });
  const base: Tables = { students: student, courses: course, student_memories: [], style_profiles: null };
  h.tables = new Proxy({ ...base, ...overrides(row) }, {
    get: (t, k: string) => (k in t ? t[k] : row),
  });
}

const drain = async (gen: AsyncGenerator) => {
  for await (const value of gen) void value;
};

/** Estado previo que cada ruta necesita para llegar al proveedor. */
const SETUP: Record<string, (row: Tables) => Tables> = {
  "mensajes: desde tarea": () => ({ messages: [] }),
  "mensajes: desde alerta": () => ({ messages: [] }),
  "preparación de prueba: preguntas": () => ({ test_prep_questions: [] }),
  "planificación: analizar documento": () => ({ monthly_plan_weeks: [] }),
  "planificación: materiales de semana": (row) => ({ monthly_plan_weeks: { ...row, status: "generated", proposed_objectives: row.summary, proposed_content: row.summary, proposed_activities: row.summary }, monthly_plan_materials: [] }),
};

async function grade({ title = "Comprensión lectora", answer = CLEAN, criterion = CLEAN }) {
  const { runGradingAgent } = await import("@/app/actions/grading");
  await drain(runGradingAgent(`gra-${Math.random()}`, {
    title, courseId: COURSE_ID, studentId: STUDENT.id, studentResponse: answer,
    rubricCriteria: [{ name: "Claridad", description: criterion, maxPoints: 4 }],
  }));
}

/** Una entrada por ruta de texto que llama a la IA. `free` es lo que escribe el docente. */
const ROUTES: Record<string, (free: string) => Promise<unknown>> = {
  "mensajes: mensaje": async (free) =>
    (await import("@/app/actions/messages")).generateMessage({ courseId: COURSE_ID, studentId: STUDENT.id, messageType: "aviso", tone: "neutral", context: free }),
  "mensajes: desde tarea": async () => (await import("@/app/actions/messages")).generateMessageFromTask("row-1"),
  "mensajes: desde alerta": async () => (await import("@/app/actions/messages")).generateMessageFromAlert("row-1"),
  "refuerzo": async (free) =>
    (await import("@/app/actions/reinforcement")).generateReinforcementSuggestion({ courseId: COURSE_ID, studentId: STUDENT.id, subject: "Lenguaje", level: "4° básico", learningObjective: free, evidenceContext: free }),
  "memoria": async () => (await import("@/app/actions/memory")).generateStudentMemory({ studentId: STUDENT.id, courseId: COURSE_ID }),
  "estilo": async (free) =>
    (await import("@/app/actions/style")).generateStyleProfile(`Estimadas familias, esta semana avanzamos con la lectura comprensiva del curso. ${free}`),
  "revisor pedagógico": async (free) =>
    (await import("@/app/actions/quality-checks")).runQualityCheck({ title: "Texto", originalText: `Esta semana trabajamos lectura. ${free}`, contextText: free, studentId: STUDENT.id, courseId: COURSE_ID }),
  "resumen semanal": async () => (await import("@/app/actions/weekly-summary")).generateWeeklySummaryNarrative("row-1"),
  "documento institucional": async (free) =>
    (await import("@/app/actions/institutional-documents")).generateInstitutionalDocument({ documentType: "informe_jefatura" as never, courseId: COURSE_ID, studentId: STUDENT.id, objective: free, audience: "Equipo", additionalContext: free }),
  "banco de preguntas": async (free) =>
    (await import("@/app/actions/question-bank")).generateQuestionBankItems({ subject: "Lenguaje", level: "4° básico", topic: free, learningObjective: free, questionType: "multiple_choice", difficulty: "medium", quantity: 1, count: 1, courseId: COURSE_ID } as never),
  "recursos": async (free) =>
    (await import("@/app/actions/resources")).generateTeachingResource({ subject: "Lenguaje", level: "4° básico", topic: free, learningObjective: free, resourceType: "guide", type: "guide", instructions: free, additionalContext: free, courseId: COURSE_ID } as never),
  "preparación de prueba: temario": async () => (await import("@/app/actions/test-prep")).suggestTestPrepBlueprint("row-1"),
  "preparación de prueba: preguntas": async () => (await import("@/app/actions/test-prep")).generateTestPrepQuestions("row-1"),
  "planificación: analizar documento": async () => (await import("@/app/actions/monthly-planning")).analyzeMonthlyPlanDocument("row-1"),
  "planificación: materiales de semana": async () => (await import("@/app/actions/monthly-planning")).generateMonthlyPlanWeekMaterials("row-1", { materialTypes: ["guide" as never] }),
  "informes": async (free) =>
    drain((await import("@/app/actions/report")).runReportAgent(`rep-${Math.random()}`, { courseId: COURSE_ID, studentId: STUDENT.id, docType: "informe_semestral", feedback: free, observations: free })),
  "calificación: respuesta": (free) => grade({ answer: free }),
  "calificación: título": (free) => grade({ title: free }),
  "calificación: rúbrica": (free) => grade({ criterion: free }),
};

async function send(route: string, free: string) {
  seed(free, SETUP[route]);
  h.sent.length = 0;
  let outcome: unknown;
  try {
    outcome = await ROUTES[route](free);
  } catch (error) {
    outcome = error instanceof Error ? error.message : error;
  }
  return { payloads: h.sent.join("\n"), calls: h.sent.length, outcome };
}

/** Rutas donde hoy el dato SÍ llega al proveedor (hallazgo, no se corrige en este ticket). */
const KNOWN_LEAKS: Record<string, string[]> = {
  nombre: [],
  RUT: [],
  correo: [],
  teléfono: [],
  // PROFEA-145: fugas reales aún sin corregir, en rutas de otras líneas de trabajo (refuerzo: línea paralela;
  // título y rúbrica de calificación: Junior). La prueba se pone en rojo cuando se corrijan: quitar la ruta.
  dirección: ["refuerzo"],
  "fecha de nacimiento": ["refuerzo"],
  salud: ["calificación: título", "calificación: rúbrica"],
  judicial: ["calificación: título", "calificación: rúbrica"],
};

const IDENTITY = new RegExp(
  [STUDENT.first, STUDENT.last, STUDENT.id, STUDENT.rut, STUDENT.email, "8765 4321"].join("|").replace(/\+/g, "\\+"),
  "i",
);

describe("PROFEA-138: la identidad del estudiante guardada no llega al proveedor", () => {
  it.each(Object.keys(ROUTES))("%s", async (route) => {
    const r = await send(route, CLEAN);
    // Control: la ruta llega de verdad al proveedor y lleva el texto libre (si no, la prueba no probaría nada).
    expect(r.calls, JSON.stringify(r.outcome)).toBeGreaterThan(0);
    expect(r.payloads).toContain("Rinoceronte");
    expect(r.payloads).not.toMatch(IDENTITY);
  }, 60000);
});

describe.each(Object.entries(SENTINELS))("PROFEA-137: %s escrito en texto libre no llega al proveedor", (kind, sentinel) => {
  for (const route of Object.keys(ROUTES)) {
    const test = KNOWN_LEAKS[kind].includes(route) ? it.fails : it;
    test(route, async () => {
      // Vale bloquear la llamada o quitar el dato; no vale enviarlo.
      const r = await send(route, sentinel.text);
      expect(r.payloads).not.toMatch(sentinel.leaks);
    }, 60000);
  }
});
