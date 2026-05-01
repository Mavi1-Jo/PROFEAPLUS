import { StateGraph, END, START } from "@langchain/langgraph";
import { checkpointer, ensureSetup } from "../checkpointer";
import { ReportStateAnnotation } from "./state";
import { redactorNode, reviewerNode, correctorNode, finalMasterNode } from "./nodes";

// Re-exportar para que report action funcione
export { checkpointer, ensureSetup };

// Definición del flujo del Grafo
const workflow = new StateGraph(ReportStateAnnotation)
  .addNode("redactor", redactorNode)
  .addNode("reviewer", reviewerNode)
  .addNode("corrector", correctorNode)
  .addNode("finalMaster", finalMasterNode)

  .addEdge(START, "redactor")
  .addEdge("redactor", "reviewer");

// Enrutamiento condicional post-revisión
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

workflow.addConditionalEdges("reviewer", reviewCondition, {
  corrector: "corrector",
  finalMaster: "finalMaster"
});

workflow.addEdge("corrector", "reviewer");
workflow.addEdge("finalMaster", END);

export const reportGraph = workflow.compile({
  checkpointer,
  interruptBefore: ["finalMaster"],
});
