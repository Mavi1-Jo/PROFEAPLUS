"use server";

import { gradingGraph } from "@/lib/ai/graph/grading/workflow";
import { ensureSetup } from "@/lib/ai/graph/grading/workflow";
import { createClient } from "@/lib/supabase/server";
import { assertWithinPlanLimit } from "@/lib/usage";
import { z } from "zod";

const inputSchema = z.object({
  title: z.string().min(1, "El título es obligatorio"),
  courseLevel: z.string().optional(),
  rubricCriteria: z.array(z.object({
    name: z.string(),
    description: z.string(),
    maxPoints: z.number().positive()
  })).optional().default([]),
  studentResponse: z.string().optional().default(""),
  files: z.array(z.object({
    base64: z.string(),
    type: z.string()
  })).optional().default([])
}).refine(
  d => d.studentResponse.length >= 2 || d.files.length > 0,
  { message: "Proporciona texto o al menos un archivo para evaluar." }
);

export async function* runGradingAgent(threadId: string, initialParams: unknown, humanFeedback?: string) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      yield { error: "No autorizado. Inicia sesión para evaluar." };
      return;
    }

    const canGenerate = await assertWithinPlanLimit(user.id, "generate_grading", 1);
    if (!canGenerate) {
      yield { error: "Has alcanzado el límite de evaluaciones de tu plan." };
      return;
    }

    await ensureSetup();

    const config = { configurable: { thread_id: threadId } };

    let stateSnapshot = await gradingGraph.getState(config);
    let isResuming = false;

    if (!stateSnapshot.next || stateSnapshot.next.length === 0) {
      const parsedParams = inputSchema.safeParse(initialParams);
      if (!parsedParams.success) {
        yield { error: "Datos de entrada inválidos. Verifica que el título y la respuesta estén completos." };
        return;
      }
      initialParams = parsedParams.data;
    }

    if (stateSnapshot.next?.length > 0 && humanFeedback !== undefined) {
      isResuming = true;

      if (humanFeedback.trim() !== "") {
        yield { status: "streaming", step: "Aplicando correcciones del profesor..." };
        await gradingGraph.updateState(
          config,
          { humanFeedback },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          "corrector" as any
        );
      } else {
        yield { status: "streaming", step: "Profesor aprobó. Generando versión final..." };
      }
    } else {
      yield { status: "streaming", step: "Evaluador Inicial analizando rúbrica..." };
    }

    const events = await gradingGraph.stream(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      isResuming ? null : initialParams as any,
      { ...config, streamMode: "updates" }
    );

    for await (const event of events) {
      if (event.evaluator) {
         yield {
           status: "streaming",
           step: "Revisor de calidad revisando el borrador...",
           draft: event.evaluator.draftEvaluation
         };
      }
      else if (event.reviewer) {
         if (event.reviewer.revisorStatus === "MAL") {
            yield {
              status: "streaming",
              step: `Revisor encontró problema: "${event.reviewer.revisorFeedback}". Corrector procesando...`
            };
         } else {
           yield {
              status: "streaming",
              step: `Revisor aprobó el material. Preparando validación final...`
           };
         }
      }
      else if (event.corrector) {
         yield {
           status: "streaming",
           step: "Correcciones aplicadas. Enviando a revisar de nuevo...",
           draft: event.corrector.draftEvaluation
         };
      }
      else if (event.finalMaster) {
         yield {
           status: "streaming",
           step: "Maestro final puliendo redacción general...",
           draft: event.finalMaster.draftEvaluation
         };
      }
    }

    stateSnapshot = await gradingGraph.getState(config);

    if (stateSnapshot.next && stateSnapshot.next.includes("finalMaster")) {
       yield {
         status: "requires_human_approval",
         step: "Pausado. Esperando validación del profesor.",
         draft: stateSnapshot.values.draftEvaluation
       };
    } else {
       await supabase.from("usage_events").insert({
         user_id: user.id,
         event_type: "generate_grading",
         units: 1
       });

       yield {
         status: "completed",
         step: "Evaluación terminada.",
         draft: stateSnapshot.values.draftEvaluation
       };
    }

  } catch (e) {
    console.error("[Grading Server Action Error]", e);
    yield { error: e instanceof Error ? e.message : "Error en el grafo de evaluación." };
  }
}
