// @vitest-environment jsdom
/**
 * PROFEA-277 — al cambiar de curso no se arrastra el alumno del curso anterior, ni en los
 * asistentes (informes, mensajes, corrección) ni en la generación en el servidor.
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

type Row = Record<string, unknown>;
const state = vi.hoisted(() => ({
  tables: {} as Record<string, Array<Record<string, unknown>>>,
  reportCalls: [] as Array<Record<string, unknown>>,
  messageCalls: [] as Array<Record<string, unknown>>,
  gradingCalls: [] as Array<Record<string, unknown>>,
  aiCalls: 0,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    from(table: string) {
      let rows: Row[] = [...(state.tables[table] ?? [])];
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => {
          rows = rows.filter((r) => r[column] === value);
          return query;
        },
        single: async () => ({ data: rows[0] ?? null, error: rows[0] ? null : { message: "not found" } }),
        maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
      };
      return query;
    },
  }),
}));
vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: async () => undefined,
  isLegalAcceptanceRequiredError: () => false,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/ai/graph/report/workflow", () => ({
  getReportGraph: async () => ({
    getState: async () => ({ next: [], values: {} }),
    stream: async () => {
      state.aiCalls += 1;
      return (async function* () {})();
    },
  }),
}));
vi.mock("@/lib/ai-credit-guard", () => ({
  runWithAiCredits: async () => {
    state.aiCalls += 1;
    return { result: { subject: "s", body: "b", call_to_action: "c" } };
  },
}));
vi.mock("@/lib/ai-orchestration", () => ({ runAiOperation: vi.fn() }));
vi.mock("@/lib/profea-usage", () => ({ runWithProfeaUsage: vi.fn() }));

vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ isAuthenticated: true, isLoading: false }) }));
vi.mock("@/components/auth/auth-required-dialog", () => ({ AuthRequiredDialog: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }));
vi.mock("@/app/actions/documents", () => ({ saveDocument: vi.fn() }));
vi.mock("@/app/actions/assessments", () => ({ saveAssessment: vi.fn() }));
vi.mock("@/app/actions/grading-persistence", () => ({ createGradingRecord: vi.fn(), updateGradingReview: vi.fn() }));
vi.mock("@/app/actions/ai-credits-ui", () => ({ getAiOperationEstimateForUi: async () => ({ ok: false }), getAiCreditEstimateWithBalance: async () => ({ ok: false }) }));
vi.mock("@/app/actions/grading", () => ({
  approveAndSyncGradingAction: vi.fn(),
  runGradingAgent: async (_thread: string, params: Record<string, unknown>) => {
    state.gradingCalls.push(params);
    return (async function* () {})();
  },
}));
vi.mock("@/app/actions/report", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/report")>();
  return {
    ...actual,
    runReportAgent: (...args: Parameters<typeof actual.runReportAgent>) => {
      state.reportCalls.push(args[1] as Record<string, unknown>);
      return actual.runReportAgent(...args);
    },
  };
});
vi.mock("@/app/actions/messages", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/messages")>();
  return {
    ...actual,
    saveMessage: vi.fn(),
    generateMessage: (params: Parameters<typeof actual.generateMessage>[0]) => {
      state.messageCalls.push(params);
      return actual.generateMessage(params);
    },
  };
});

import { ReportWizard } from "@/components/reports/report-wizard";
import { MessageWizard } from "@/components/messages/message-wizard";
import { AssessmentWizard } from "@/components/grading/assessment-wizard";
import { generateMessage } from "@/app/actions/messages";
import { runReportAgent } from "@/app/actions/report";

const COURSES = [
  { id: "curso-a", name: "Curso A", level: "5° básico" },
  { id: "curso-b", name: "Curso B", level: "6° básico" },
];
const STUDENTS: Record<string, Array<{ id: string; first_name: string; last_name: string }>> = {
  "curso-a": [{ id: "alumno-a", first_name: "Ana", last_name: "Alfa" }],
  "curso-b": [{ id: "alumno-b", first_name: "Beto", last_name: "Beta" }],
};

function answerStudents(url: string) {
  const courseId = new URL(url, "http://test").searchParams.get("courseId") ?? "";
  return { json: async () => STUDENTS[courseId] ?? [] };
}

const select = (label: RegExp) => screen.getByLabelText(label) as HTMLSelectElement;
const choose = (label: RegExp, value: string) => fireEvent.change(select(label), { target: { value } });
const click = (name: RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const offered = (label: RegExp) => Array.from(select(label).options).map((o) => o.value).filter(Boolean);

async function pickStudentThenSwitchCourse() {
  choose(/^Curso/, "curso-a");
  await waitFor(() => expect(offered(/^Alumno/)).toEqual(["alumno-a"]));
  choose(/^Alumno/, "alumno-a");
  choose(/^Curso/, "curso-b");
  await waitFor(() => expect(offered(/^Alumno/)).toEqual(["alumno-b"]));
}

beforeEach(() => {
  state.tables = {
    courses: COURSES,
    students: [
      { id: "alumno-a", course_id: "curso-a", first_name: "Ana", last_name: "Alfa" },
      { id: "alumno-b", course_id: "curso-b", first_name: "Beto", last_name: "Beta" },
    ],
  };
  state.reportCalls = [];
  state.messageCalls = [];
  state.gradingCalls = [];
  state.aiCalls = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string) => answerStudents(url)));
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PROFEA-277 — cambiar de curso en los asistentes", () => {
  it("informes: no envía al alumno del curso anterior", async () => {
    render(<ReportWizard courses={COURSES} />);
    await pickStudentThenSwitchCourse();
    click(/Siguiente/);
    click(/Generar Informe/);
    await waitFor(() => expect(state.reportCalls).toHaveLength(1));
    expect(state.reportCalls[0]).toMatchObject({ courseId: "curso-b", studentId: null });
  });

  it("mensajes: no envía al alumno del curso anterior", async () => {
    render(<MessageWizard courses={COURSES} />);
    await pickStudentThenSwitchCourse();
    click(/Siguiente/);
    click(/Generar Mensaje/);
    await waitFor(() => expect(state.messageCalls).toHaveLength(1));
    expect(state.messageCalls[0]).toMatchObject({ courseId: "curso-b", studentId: null });
  });

  it("corrección: no envía al alumno del curso anterior", async () => {
    render(<AssessmentWizard courses={COURSES} rubrics={[]} evaluations={[]} />);
    await pickStudentThenSwitchCourse();
    fireEvent.change(screen.getByLabelText(/Título/), { target: { value: "Prueba 1" } });
    click(/Siguiente/);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Una respuesta suficientemente larga" } });
    click(/Evaluar|Analizar|Corregir/);
    await waitFor(() => expect(state.gradingCalls).toHaveLength(1));
    expect(state.gradingCalls[0].courseId).toBe("curso-b");
    expect(state.gradingCalls[0].studentId || null).toBeNull();
  });

  it("una respuesta atrasada del curso anterior no vuelve a ofrecer sus alumnos", async () => {
    let releaseA: () => void = () => undefined;
    const slowA = new Promise<void>((resolve) => (releaseA = resolve));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("curso-a")) await slowA;
        return answerStudents(url);
      }),
    );
    for (const wizard of [
      <ReportWizard key="r" courses={COURSES} />,
      <MessageWizard key="m" courses={COURSES} />,
      <AssessmentWizard key="g" courses={COURSES} rubrics={[]} evaluations={[]} />,
    ]) {
      render(wizard);
      choose(/^Curso/, "curso-a");
      choose(/^Curso/, "curso-b");
      await waitFor(() => expect(offered(/^Alumno/)).toEqual(["alumno-b"]));
      releaseA();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(offered(/^Alumno/)).toEqual(["alumno-b"]);
      cleanup();
    }
  });

  it("mensajes: un alumno preseleccionado se mantiene en su curso", async () => {
    render(<MessageWizard courses={COURSES} initialCourseId="curso-a" initialStudentId="alumno-a" />);
    await waitFor(() => expect(select(/^Alumno/).value).toBe("alumno-a"));
  });
});

describe("PROFEA-277 — el servidor no mezcla alumno y curso", () => {
  it("rechaza un informe con un alumno de otro curso sin llamar a la IA", async () => {
    const events: Array<Record<string, unknown>> = [];
    const stream = runReportAgent("hilo", { courseId: "curso-b", studentId: "alumno-a", docType: "informe_semestral", context: "" });
    for await (const event of stream) events.push(event as Record<string, unknown>);
    expect(events[0]?.error).toBe("El alumno elegido no pertenece a este curso. Vuelve a seleccionarlo.");
    expect(state.aiCalls).toBe(0);
  });

  it("rechaza un mensaje con un alumno de otro curso sin llamar a la IA", async () => {
    await expect(
      generateMessage({ courseId: "curso-b", studentId: "alumno-a", messageType: "aviso", tone: "neutral", context: null }),
    ).rejects.toThrow("El alumno elegido no pertenece a este curso. Vuelve a seleccionarlo.");
    expect(state.aiCalls).toBe(0);
  });
});
