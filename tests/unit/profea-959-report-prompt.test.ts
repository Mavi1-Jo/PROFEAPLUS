import { describe, it, expect, vi } from "vitest";
import { redactorNode, reviewerNode, correctorNode, finalMasterNode } from "@/lib/ai/graph/report/nodes";
import { runGuardedAiGateway } from "@/lib/ai-orchestration/aulaguard";

vi.mock("@/lib/ai-orchestration/aulaguard", () => ({
  runGuardedAiGateway: vi.fn(async () => ({ text: JSON.stringify({ body: "Texto", status: "BIEN", feedback: "ok" }) })),
}));

const state = {
  docType: "informe_progreso",
  docTypeLabel: "Informe de Progreso",
  courseName: "1° Medio",
  courseLevel: "Media",
  studentInfo: "",
  styleInstructions: "",
  context: "Completó la unidad de números.",
  draftReport: { body: "Borrador" },
  revisorStatus: null,
  revisorFeedback: "",
  humanFeedback: "",
  iterationCount: 0,
};

const config = {
  configurable: {
    userId: "user-1",
    reportSafetyMetadata: {
      safeContextApplied: true,
      dataSafetyCheckApplied: true,
      teacherReviewRequired: true,
      blockedBeforeProvider: false,
    },
  },
};

async function promptOf(node: typeof redactorNode | typeof reviewerNode | typeof correctorNode | typeof finalMasterNode) {
  vi.mocked(runGuardedAiGateway).mockClear();
  await node(state, config);
  return vi.mocked(runGuardedAiGateway).mock.calls[0][0].prompt;
}

describe("PROFEA-959 — informes sin hechos inventados", () => {
  it.each([
    ["redactor", redactorNode],
    ["revisor", reviewerNode],
    ["corrector", correctorNode],
  ] as const)("el %s recibe la regla de veracidad", async (_name, node) => {
    const prompt = await promptOf(node);
    expect(prompt).toContain("REGLA DE VERACIDAD");
    expect(prompt).toContain("No inventes ni supongas actitudes");
  });

  it("el pulido final no agrega afirmaciones", async () => {
    expect(await promptOf(finalMasterNode)).toContain("No agregues afirmaciones nuevas");
  });
});
