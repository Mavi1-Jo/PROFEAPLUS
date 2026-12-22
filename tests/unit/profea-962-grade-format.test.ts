import { describe, it, expect, vi, beforeEach } from "vitest";

// PROFEA-962: guardado sin lecturas parciales y formato de nota pedido a la IA.
const createRecord = vi.fn(async (_p: unknown) => ({ ok: true as const, data: { id: "rec-1" } }));
const gateway = vi.fn(async (_req: { prompt: string }) => ({
  text: JSON.stringify({
    suggested_grade: "5.5",
    justification: "j",
    strengths: ["a"],
    improvements: ["b"],
    feedback_for_student: "f",
  }),
}));

vi.mock("@/app/actions/grading-persistence", () => ({
  createGradingRecord: (p: unknown) => createRecord(p),
  listGradingRecords: vi.fn(),
}));
vi.mock("@/lib/ai-orchestration/aulaguard", () => ({
  runGuardedAiGateway: (req: { prompt: string }) => gateway(req),
}));

import { saveAssessment } from "@/app/actions/assessments";
import { evaluatorNode, correctorNode } from "@/lib/ai/graph/grading/nodes";

const params = {
  courseId: "c1",
  studentId: "s1",
  evaluationId: "e1",
  rubricId: null,
  title: "Prueba",
  inputText: "respuesta",
  aiSuggestionJson: {},
};

describe("PROFEA-962 saveAssessment", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ["3,5", 3.5],
    ["6.5", 6.5],
    ["7/10 (Nota 4.9)", null],
    ["", null],
  ])("guarda %j como %j", async (finalGrade, expected) => {
    await saveAssessment({ ...params, finalGrade });
    expect(createRecord).toHaveBeenCalledWith(expect.objectContaining({ suggestedScore: expected }));
  });
});

describe("PROFEA-962 instrucción de formato", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ["evaluador", evaluatorNode],
    ["corrector", correctorNode],
  ])("el %s pide solo el número en escala 1.0 a 7.0", async (_name, node) => {
    await node({ title: "Prueba", rubricCriteria: [], studentResponse: "r", iterationCount: 0 } as never);
    expect(gateway.mock.calls[0][0].prompt).toContain(
      'En "suggested_grade" escribe solo la nota en escala chilena de 1.0 a 7.0',
    );
  });
});
