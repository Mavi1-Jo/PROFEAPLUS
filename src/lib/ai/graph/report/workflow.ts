import { StateGraph, END, START } from "@langchain/langgraph";
import { getActiveCheckpointer, ensureSetup } from "../checkpointer";
import { ReportStateAnnotation } from "./state";
import { redactorNode, reviewerNode, correctorNode, finalMasterNode } from "./nodes";

export { ensureSetup };

// ─── Definición del grafo ──────────────────────────────────────────────────

const workflowBuilder = new StateGraph(ReportStateAnnotation)
  .addNode("redactor", redactorNode)
  .addNode("reviewer", reviewerNode)
  .addNode("corrector", correctorNode)
  .addNode("finalMaster", finalMasterNode)

  .addEdge(START, "redactor")
  .addEdge("redactor", "reviewer");

const MAX_AUTO_CORRECTIONS = 2;

function reviewCondition(state: typeof ReportStateAnnotation.State) {
  if (state.revisorStatus === "MAL" && (state.iterationCount ?? 0) >= MAX_AUTO_CORRECTIONS) {
    return "finalMaster";
  }
  if (state.revisorStatus === "MAL") {
    return "corrector";
  }
  return "finalMaster";
}

workflowBuilder.addConditionalEdges("reviewer", reviewCondition, {
  corrector: "corrector",
  finalMaster: "finalMaster",
});

workflowBuilder.addEdge("corrector", "reviewer");
workflowBuilder.addEdge("finalMaster", END);

// ─── Compilación lazy ─────────────────────────────────────────────────────
// El grafo se compila DESPUÉS de ensureSetup() para capturar el checkpointer
// activo (PostgresSaver si funciona, MemorySaver si hubo fallback).

type ReportGraphInstance = ReturnType<typeof workflowBuilder.compile>;

let _reportGraph: ReportGraphInstance | null = null;

export async function getReportGraph(): Promise<ReportGraphInstance> {
  if (!_reportGraph) {
    await ensureSetup();
    _reportGraph = workflowBuilder.compile({
      checkpointer: getActiveCheckpointer(),
      interruptBefore: ["finalMaster"],
    });
  }
  return _reportGraph;
}
