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

/**
 * Server Action utilizando Generadores Asíncronos (Soportado nativamente en React 19 / Next.js 15)
 * para realizar streaming del estado de los agentes hacia el frontend.
 * Esta versión incluye Auth, Tracking de Límites, Validación Zod multimodal y setup optimizado de PostgresSaver.
 */
export async function* runGradingAgent(threadId: string, initialParams: any, humanFeedback?: string) {
  try {
    // 1. Verificar Auth
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      yield { error: "No autorizado. Inicia sesión para evaluar." };
      return;
    }

    // 2. Verificar Límites del Plan
    const canGenerate = await assertWithinPlanLimit(user.id, "generate_grading", 1);
    if (!canGenerate) {
      yield { error: "Has alcanzado el límite de evaluaciones de tu plan." };
      return;
    }

    // 3. Inicializar Tablas del PostgresSaver solo si es necesario (Cold Start)
    await ensureSetup();

    // 4. Configuración del Hilo
    const config = { configurable: { thread_id: threadId } };
    
    let stateSnapshot = await gradingGraph.getState(config);
    let isResuming = false;

    // 5. Validar Input Inicial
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
        // Redirigir explícitamente al corrector para que asimile el feedback
        yield { status: "streaming", step: "⚙️ Aplicando correcciones del profesor..." };
        await gradingGraph.updateState(
          config, 
          { humanFeedback },
          "corrector" as any 
        );
      } else {
        yield { status: "streaming", step: "✅ Profesor aprobó. Generando versión final..." };
      }
    } else {
      yield { status: "streaming", step: "🤖 Evaluador Inicial analizando rúbrica..." };
    }

    const events = await gradingGraph.stream(
      isResuming ? null : initialParams, 
      { ...config, streamMode: "updates" }
    );

    for await (const event of events) {
      if (event.evaluator) {
         yield { 
           status: "streaming", 
           step: "🕵️ Revisor de calidad revisando el borrador...",
           draft: event.evaluator.draftEvaluation 
         };
      }
      else if (event.reviewer) {
         if (event.reviewer.revisorStatus === "MAL") {
            yield { 
              status: "streaming", 
              step: `✍️ Revisor encontró problema: "${event.reviewer.revisorFeedback}". Corrector procesando...` 
            };
         } else {
           yield { 
              status: "streaming", 
              step: `✅ Revisor aprobó el material. Preparando validación final...` 
           };
         }
      }
      else if (event.corrector) {
         yield { 
           status: "streaming", 
           step: "🕵️ Correcciones aplicadas. Enviando a revisar de nuevo...",
           draft: event.corrector.draftEvaluation 
         };
      }
      else if (event.finalMaster) {
         yield { 
           status: "streaming", 
           step: "✨ Maestro final puliendo redacción general...",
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
       // 6. Registro de Consumo (Usage Tracking)
       // Solo registramos el evento si la evaluación ya terminó (se creó el output final validado)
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

  } catch (e: any) {
    console.error("[Grading Server Action Error]", e);
    yield { error: e.message ?? "Error en el grafo de evaluación." };
  }
}
