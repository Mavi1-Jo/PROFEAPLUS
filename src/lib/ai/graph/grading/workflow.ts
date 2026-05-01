import { StateGraph, END, START } from "@langchain/langgraph";
import { checkpointer, ensureSetup } from "../checkpointer";
import { GradingStateAnnotation } from "./state";
import { evaluatorNode, reviewerNode, correctorNode, finalMasterNode } from "./nodes";

// Re-exportar para que grading.ts siga funcionando sin cambios
export { checkpointer, ensureSetup };

// Definición del flujo del Grafo
const workflow = new StateGraph(GradingStateAnnotation)
  .addNode("evaluator", evaluatorNode)
  .addNode("reviewer", reviewerNode)
  .addNode("corrector", correctorNode)
  .addNode("finalMaster", finalMasterNode)

  // El inicio va siempre al evaluador
  .addEdge(START, "evaluator")
  // El evaluador envía su borrador al revisor
  .addEdge("evaluator", "reviewer");

// Enrutamiento condicional post-revisión
// Máximo de correcciones automáticas por la IA para prevenir loops infinitos
const MAX_AUTO_CORRECTIONS = 2;

function reviewCondition(state: typeof GradingStateAnnotation.State) {
  // Si la IA encontró fallas PERO ya superamos el límite de iteraciones, forzar aprobación
  if (state.revisorStatus === "MAL" && (state.iterationCount ?? 0) >= MAX_AUTO_CORRECTIONS) {
    console.log(`[Workflow] Límite de ${MAX_AUTO_CORRECTIONS} correcciones alcanzado. Forzando aprobación.`);
    return "finalMaster";
  }

  // Si la IA encontró fallas y aún quedan intentos
  if (state.revisorStatus === "MAL") {
    return "corrector";
  }
  
  // Si está todo BIEN, pasa a la pausa antes del final
  return "finalMaster";
}

workflow.addConditionalEdges("reviewer", reviewCondition, {
  corrector: "corrector",
  finalMaster: "finalMaster"
});

// Si fue al corrector, de ahí vuelve obligatoriamente a ser revisado
workflow.addEdge("corrector", "reviewer");

// El nodo final termina el proceso
workflow.addEdge("finalMaster", END);

export const gradingGraph = workflow.compile({
  checkpointer,
  // ¡AQUÍ SUCEDE LA MAGIA DEL HUMAN IN THE LOOP!
  interruptBefore: ["finalMaster"], 
});
