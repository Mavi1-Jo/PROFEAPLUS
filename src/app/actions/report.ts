"use server";

import { reportGraph } from "@/lib/ai/graph/report/workflow";
import { ensureSetup } from "@/lib/ai/graph/report/workflow";
import { createClient } from "@/lib/supabase/server";
import { assertWithinPlanLimit } from "@/lib/usage";
import { z } from "zod";

const inputSchema = z.object({
  courseId: z.string().min(1, "Se requiere un curso"),
  studentId: z.string().nullable().optional(),
  docType: z.string().min(1, "Se requiere un tipo de informe"),
  context: z.string().optional().default(""),
});

const DOC_TYPES: Record<string, string> = {
  "informe_semestral": "Informe semestral de evaluación del alumno",
  "informe_conductual": "Informe conductual y de convivencia",
  "informe_progreso": "Informe de progreso académico",
  "informe_personalidad": "Informe de personalidad y habilidades socioemocionales",
  "otro": "Informe general",
};

/**
 * Server Action con Generador Asíncrono para el módulo de Informes.
 * Mismo patrón que runGradingAgent: Auth + Limits + LangGraph + HITL + Streaming.
 */
export async function* runReportAgent(threadId: string, initialParams: any, humanFeedback?: string) {
  try {
    // 1. Verificar Auth
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      yield { error: "No autorizado. Inicia sesión para generar informes." };
      return;
    }

    // 2. Verificar Límites del Plan
    const canGenerate = await assertWithinPlanLimit(user.id, "generate_report", 1);
    if (!canGenerate) {
      yield { error: "Has alcanzado el límite de informes de tu plan." };
      return;
    }

    // 3. Inicializar PostgresSaver
    await ensureSetup();

    // 4. Configuración del Hilo
    const config = { configurable: { thread_id: threadId } };

    let stateSnapshot = await reportGraph.getState(config);
    let isResuming = false;

    // 5. Preparar datos iniciales (fetch de Supabase)
    if (!stateSnapshot.next || stateSnapshot.next.length === 0) {
      const parsedParams = inputSchema.safeParse(initialParams);
      if (!parsedParams.success) {
        yield { error: "Datos de entrada inválidos. Verifica que el curso y tipo de informe estén seleccionados." };
        return;
      }

      const { courseId, studentId, docType, context } = parsedParams.data;

      // Fetch course info
      const { data: course } = await supabase
        .from("courses")
        .select("name, level")
        .eq("id", courseId)
        .single();

      // Fetch student info
      let studentInfo = "";
      if (studentId) {
        const { data: student } = await supabase
          .from("students")
          .select("first_name, last_name, notes")
          .eq("id", studentId)
          .single();

        if (student) {
          studentInfo = `- Alumno: ${student.first_name} ${student.last_name}\n- Observaciones previas del profesor: ${student.notes || "Sin observaciones registradas."}`;
        }
      }

      // Fetch style profile
      const { data: styleProfile } = await supabase
        .from("style_profiles")
        .select("style_summary")
        .eq("user_id", user.id)
        .eq("status", "active")
        .single();

      const styleInstructions = styleProfile?.style_summary
        ? `ESTILO DEL PROFESOR (debes imitar este estilo):
- Tono: ${styleProfile.style_summary.tone}
- Formalidad: ${styleProfile.style_summary.formality}
- Frases comunes que usa: ${(styleProfile.style_summary.common_phrases || []).join(", ")}
- Reglas de estilo (hacer): ${(styleProfile.style_summary.dos || []).join("; ")}
- Reglas de estilo (evitar): ${(styleProfile.style_summary.donts || []).join("; ")}`
        : "NOTA: El profesor no ha configurado un perfil de estilo. Usa un tono profesional, cálido y empático propio de un profesor chileno.";

      // Construir el state inicial con datos enriquecidos
      initialParams = {
        docType,
        context,
        docTypeLabel: DOC_TYPES[docType] || DOC_TYPES["otro"],
        courseName: course?.name || "No especificado",
        courseLevel: course?.level || "Nivel no especificado",
        studentInfo,
        styleInstructions,
      };
    }

    if (stateSnapshot.next?.length > 0 && humanFeedback !== undefined) {
      isResuming = true;

      if (humanFeedback.trim() !== "") {
        yield { status: "streaming", step: "⚙️ Aplicando correcciones del profesor..." };
        await reportGraph.updateState(
          config,
          { humanFeedback },
          "corrector" as any
        );
      } else {
        yield { status: "streaming", step: "✅ Profesor aprobó. Generando versión final..." };
      }
    } else {
      yield { status: "streaming", step: "📝 Redactor inicial generando borrador del informe..." };
    }

    const events = await reportGraph.stream(
      isResuming ? null : initialParams,
      { ...config, streamMode: "updates" }
    );

    for await (const event of events) {
      if (event.redactor) {
        yield {
          status: "streaming",
          step: "🕵️ Revisor de calidad revisando el borrador...",
          draft: event.redactor.draftReport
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
            step: "✅ Revisor aprobó el informe. Preparando validación final..."
          };
        }
      }
      else if (event.corrector) {
        yield {
          status: "streaming",
          step: "🕵️ Correcciones aplicadas. Enviando a revisar de nuevo...",
          draft: event.corrector.draftReport
        };
      }
      else if (event.finalMaster) {
        yield {
          status: "streaming",
          step: "✨ Maestro final puliendo redacción del informe...",
          draft: event.finalMaster.draftReport
        };
      }
    }

    stateSnapshot = await reportGraph.getState(config);

    if (stateSnapshot.next && stateSnapshot.next.includes("finalMaster")) {
      yield {
        status: "requires_human_approval",
        step: "Pausado. Esperando validación del profesor.",
        draft: stateSnapshot.values.draftReport
      };
    } else {
      // Registro de Consumo
      await supabase.from("usage_events").insert({
        user_id: user.id,
        event_type: "generate_report",
        units: 1
      });

      yield {
        status: "completed",
        step: "Informe terminado.",
        draft: stateSnapshot.values.draftReport
      };
    }

  } catch (e: any) {
    console.error("[Report Server Action Error]", e);
    yield { error: e.message ?? "Error en el grafo de informes." };
  }
}
