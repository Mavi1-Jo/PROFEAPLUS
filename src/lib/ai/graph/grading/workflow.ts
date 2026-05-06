import { StateGraph, END, START } from "@langchain/langgraph";
import { getActiveCheckpointer, ensureSetup } from "../checkpointer";
import { GradingStateAnnotation } from "./state";
import { evaluatorNode, reviewerNode, correctorNode, finalMasterNode } from "./nodes";

export { ensureSetup };

// ─── Definición del grafo ──────────────────────────────────────────────────

const workflowBuilder = new StateGraph(GradingStateAnnotation)
  .addNode("evaluator", evaluatorNode)
  .addNode("reviewer", reviewerNode)
  .addNode("corrector", correctorNode)
  .addNode("finalMaster", finalMasterNode)

  .addEdge(START, "evaluator")
  .addEdge("evaluator", "reviewer");

const MAX_AUTO_CORRECTIONS = 2;

function reviewCondition(state: typeof GradingStateAnnotation.State) {
  if (state.revisorStatus === "MAL" && (state.iterationCount ?? 0) >= MAX_AUTO_CORRECTIONS) {
    console.log(`[Workflow] Límite de ${MAX_AUTO_CORRECTIONS} correcciones alcanzado. Forzando aprobación.`);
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

type GradingGraphInstance = ReturnType<typeof workflowBuilder.compile>;

let _gradingGraph: GradingGraphInstance | null = null;

export async function getGradingGraph(): Promise<GradingGraphInstance> {
  if (!_gradingGraph) {
    await ensureSetup();
    _gradingGraph = workflowBuilder.compile({
      checkpointer: getActiveCheckpointer(),
      interruptBefore: ["finalMaster"],
    });
  }
  return _gradingGraph;
}
