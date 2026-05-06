"use server";

import { getReportGraph } from "@/lib/ai/graph/report/workflow";
import { createClient } from "@/lib/supabase/server";
import { assertWithinPlanLimit, recordUsageEvent } from "@/lib/usage";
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

export async function* runReportAgent(threadId: string, initialParams: unknown, humanFeedback?: string) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      yield { error: "No autorizado. Inicia sesión para generar informes." };
      return;
    }

    const canGenerate = await assertWithinPlanLimit(user.id, "generate_report", 1);
    if (!canGenerate) {
      yield { error: "Has alcanzado el límite de informes de tu plan." };
      return;
    }

    const config = { configurable: { thread_id: threadId } };
    const graph = await getReportGraph();

    let stateSnapshot = await graph.getState(config);
    let isResuming = false;

    if (!stateSnapshot.next || stateSnapshot.next.length === 0) {
      const parsedParams = inputSchema.safeParse(initialParams);
      if (!parsedParams.success) {
        yield { error: "Datos de entrada inválidos. Verifica que el curso y tipo de informe estén seleccionados." };
        return;
      }

      const { courseId, studentId, docType, context } = parsedParams.data;

      const { data: course } = await supabase
        .from("courses")
        .select("name, level")
        .eq("id", courseId)
        .single();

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
      yield { status: "streaming", step: "Redactor inicial generando borrador del informe..." };
    }

    const events = await graph.stream(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      isResuming ? null : initialParams as any,
      { ...config, streamMode: "updates" }
    );

    for await (const event of events) {
      if (event.redactor) {
        yield {
          status: "streaming",
          step: "Revisor de calidad revisando el borrador...",
          draft: event.redactor.draftReport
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
            step: "Revisor aprobó el informe. Preparando validación final..."
          };
        }
      }
      else if (event.corrector) {
        yield {
          status: "streaming",
          step: "Correcciones aplicadas. Enviando a revisar de nuevo...",
          draft: event.corrector.draftReport
        };
      }
      else if (event.finalMaster) {
        yield {
          status: "streaming",
          step: "Maestro final puliendo redacción del informe...",
          draft: event.finalMaster.draftReport
        };
      }
    }

    stateSnapshot = await graph.getState(config);

    if (stateSnapshot.next && stateSnapshot.next.includes("finalMaster")) {
      yield {
        status: "requires_human_approval",
        step: "Pausado. Esperando validación del profesor.",
        draft: stateSnapshot.values.draftReport
      };
    } else {
      await recordUsageEvent(user.id, "generate_report");

      yield {
        status: "completed",
        step: "Informe terminado.",
        draft: stateSnapshot.values.draftReport
      };
    }

  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[REPORT_GENERATION_ERROR]", msg);

    if (
      msg.includes("ENOTFOUND") ||
      msg.includes("ECONNREFUSED") ||
      msg.includes("password authentication failed") ||
      msg.includes("connection") ||
      msg.includes("timeout") ||
      msg.includes("pooler") ||
      msg.includes("almacenamiento")
    ) {
      yield {
        error:
          "No se pudo generar el informe por un problema de conexión con el almacenamiento temporal. " +
          "Verifica que DATABASE_URL en Vercel apunte al Transaction Pooler de Supabase " +
          "(host: *.pooler.supabase.com, puerto: 6543, usuario: postgres.PROJECT_REF) e intenta nuevamente.",
      };
    } else if (
      msg.includes("404") ||
      msg.includes("Not Found") ||
      msg.includes("is not found") ||
      msg.includes("generateContent") ||
      msg.includes("models/")
    ) {
      yield {
        error:
          "No se pudo generar el informe porque el modelo de IA configurado no está disponible. " +
          "Revisa la configuración del modelo Gemini en el servidor.",
      };
    } else if (msg.includes("GEMINI_API_KEY") || msg.includes("API key") || msg.includes("apiKey")) {
      yield {
        error:
          "No se pudo contactar el servicio de IA. Verifica que GEMINI_API_KEY esté configurada correctamente en Vercel.",
      };
    } else if (msg.includes("límite") || msg.includes("plan")) {
      yield { error: msg };
    } else {
      yield {
        error:
          "Ocurrió un error al generar el informe. Por favor intenta nuevamente. Si el problema persiste, revisa la configuración del servicio.",
      };
    }
  }
}
