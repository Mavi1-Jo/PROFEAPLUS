"use server";

import { getGradingGraph } from "@/lib/ai/graph/grading/workflow";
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

    const config = { configurable: { thread_id: threadId } };
    const graph = await getGradingGraph();

    let stateSnapshot = await graph.getState(config);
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
        await graph.updateState(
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

    const events = await graph.stream(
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

    stateSnapshot = await graph.getState(config);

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
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[GRADING_GENERATION_ERROR]", msg);

    if (
      msg.includes("404") ||
      msg.includes("Not Found") ||
      msg.includes("is not found") ||
      msg.includes("generateContent") ||
      msg.includes("models/")
    ) {
      yield {
        error:
          "No se pudo generar la evaluación porque el modelo de IA configurado no está disponible. " +
          "Revisa la configuración del modelo Gemini en el servidor.",
      };
    } else if (msg.includes("GEMINI_API_KEY") || msg.includes("API key") || msg.includes("apiKey")) {
      yield {
        error:
          "No se pudo contactar el servicio de IA. Verifica que GEMINI_API_KEY esté configurada correctamente en Vercel.",
      };
    } else if (msg.includes("ENOTFOUND") || msg.includes("connection") || msg.includes("timeout")) {
      yield {
        error:
          "No se pudo generar la evaluación por un problema de conexión con el almacenamiento temporal. Intenta nuevamente.",
      };
    } else {
      yield { error: "Ocurrió un error al generar la evaluación. Por favor intenta nuevamente." };
    }
  }
}
