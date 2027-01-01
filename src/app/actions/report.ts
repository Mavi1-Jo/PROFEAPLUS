"use server";

import { getReportGraph } from "@/lib/ai/graph/report/workflow";
import { FACTS_RULE } from "@/lib/ai/graph/report/nodes";
import {
  requireCurrentLegalAcceptance,
  isLegalAcceptanceRequiredError,
} from "@/lib/legal/server-legal-guard";
import { createClient } from "@/lib/supabase/server";
import { runWithProfeaUsage } from "@/lib/profea-usage";
import { runAiOperation } from "@/lib/ai-orchestration";
import { z } from "zod";
import { buildReportAiSafeContext } from "@/lib/ai-safety/report-safe-context";
import { prepareReportFreeTextForAi } from "@/lib/ai-safety/data-safety-check";
import {
  mapUserFacingError,
  safeErrorInfo,
  isRecoverableInfraError,
} from "@/lib/ai/user-facing-error";
import { GEMINI_FLASH_MODEL } from "@/lib/ai/models";
import {
  getFriendlyAiErrorMessage,
  isAiLimitError,
  isAiCooldownError,
} from "@/lib/ai-error-messages";

const SIMPLE_REPORT_MODEL = GEMINI_FLASH_MODEL;

const STUDENT_NOT_IN_COURSE = "El alumno elegido no pertenece a este curso. Vuelve a seleccionarlo.";

/** PROFEA-955: el limite del plan y el enfriamiento se dicen con su aviso propio. */
function toReportErrorMessage(error: unknown): string {
  return isAiLimitError(error) || isAiCooldownError(error)
    ? getFriendlyAiErrorMessage(error)
    : mapUserFacingError(error);
}

const DOC_TYPES: Record<string, string> = {
  informe_semestral: "Informe semestral de evaluación del alumno",
  informe_conductual: "Informe conductual y de convivencia",
  informe_progreso: "Informe de progreso académico",
  informe_personalidad:
    "Informe de personalidad y habilidades socioemocionales",
  otro: "Informe general",
};

const inputSchema = z.object({
  courseId: z.string().min(1, "Se requiere un curso"),
  studentId: z.string().nullable().optional(),
  docType: z.string().min(1, "Se requiere un tipo de informe"),
  context: z.string().optional().default(""),
});

interface EnrichedReportParams {
  docType: string;
  docTypeLabel: string;
  courseName: string;
  courseLevel: string;
  studentInfo: string;
  styleInstructions: string;
  context: string;
}

interface EnrichedReportParamsWithMode extends EnrichedReportParams {
  creditMode?: "ahorro" | "standard" | "completo";
}

async function generateSimpleStudentReport(
  params: EnrichedReportParamsWithMode,
  userId: string,
  usageCtx: import("@/lib/profea-usage").AiUsageExecutionContext,
): Promise<string> {
  const {
    docTypeLabel,
    courseName,
    courseLevel,
    studentInfo,
    styleInstructions,
    context,
    creditMode,
  } = params;

  const modeSuffix =
    creditMode === "ahorro"
      ? "\n- MODO AHORRO: Escribe en 2 párrafos breves. Solo los puntos más importantes."
      : creditMode === "completo"
        ? "\n- MODO COMPLETO: Desarrolla en 6-8 párrafos. Incluye contexto, análisis detallado de evidencias, fortalezas, aspectos a reforzar, plan de acción y seguimiento sugerido."
        : "";

  const contextLines = [
    `Tipo de informe: ${docTypeLabel}`,
    `Curso: ${courseName} (${courseLevel})`,
    studentInfo || "Sin alumno específico (informe general de curso).",
    context ? `Instrucciones adicionales del profesor: ${context}` : null,
    styleInstructions,
  ]
    .filter(Boolean)
    .join("\n\n");

  const prompt = `Eres Profe A+, un asistente pedagógico para docentes. Genera un borrador de informe individual para revisión del profesor.

Reglas:
- No diagnostiques ni uses lenguaje clínico.
- No culpes al estudiante ni a la familia.
- Usa tono profesional, claro y empático.
- Este texto es un borrador que el docente debe validar antes de usar.
- Basa el informe solo en los datos entregados.
- Si faltan datos, indícalo de forma cuidadosa.
- Redacta en párrafos fluidos (sin encabezados numerados) que cubran: síntesis general, evidencia observada, fortalezas, aspectos a reforzar, acciones sugeridas y seguimiento recomendado.
- Extensión: 3-5 párrafos.
- Escribe en español profesional neutro profesional.${modeSuffix}

${FACTS_RULE}

Datos:
${contextLines}`;

  const response = await runAiOperation({
    operationKey: "reports.generate",
    usageContext: usageCtx,
    prompt: prompt,
    model: SIMPLE_REPORT_MODEL,
    temperature: 0.7,
    safeContext: {
      kind: "ai_safe_context",
      safetyVersion: "1.0",
      sourceModule: "reports",
      teacherReviewRequired: true,
      summary: prompt,
    },
    metadata: {
      userId: userId,
      persistMetrics: false,
    },
  });

  const text = response.text;
  if (!text) throw new Error("Respuesta vacía del modelo de IA.");
  return text;
}

export async function* runReportAgent(
  threadId: string,
  initialParams: unknown,
  humanFeedback?: string,
  creditMode?: "ahorro" | "standard" | "completo",
  options?: { idempotencyKey?: string },
) {
  try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      yield { type: "error", data: (error as Error).message };
      return;
    }
    throw error;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    yield { error: "No autorizado. Inicia sesión para generar informes." };
    return;
  }

  const isNewReportGeneration = humanFeedback === undefined;
  const resolvedMode = creditMode ?? "standard";

  let enrichedParams: EnrichedReportParamsWithMode | null = null;
  let infraErrorOnNewGen = false;

  try {
    const graph = await getReportGraph();
    const config = { configurable: { thread_id: threadId } };

    let stateSnapshot = await graph.getState(config);
    let isResuming = false;

    if (
      humanFeedback !== undefined &&
      (!stateSnapshot.next || stateSnapshot.next.length === 0)
    ) {
      console.warn(
        "[REPORT_SESSION_LOST] Resume attempted but thread state not found.",
      );
      yield {
        error:
          "La sesión de generación expiró (el servidor se reinició). Por favor inicia un nuevo informe desde el paso 1.",
      };
      return;
    }

    if (!stateSnapshot.next || stateSnapshot.next.length === 0) {
      const parsedParams = inputSchema.safeParse(initialParams);
      if (!parsedParams.success) {
        yield {
          error:
            "Datos de entrada inválidos. Verifica que el curso y tipo de informe estén seleccionados.",
        };
        return;
      }

      const { courseId, studentId, docType, context } = parsedParams.data;

      const { data: course } = await supabase
        .from("courses")
        .select("id, name, level")
        .eq("id", courseId)
        .single();

      let studentRaw = null;
      if (studentId) {
        const { data: student } = await supabase
          .from("students")
          .select("id, first_name, last_name, notes, course_id")
          .eq("id", studentId)
          .single();

        if (student && student.course_id !== courseId) {
          yield { error: STUDENT_NOT_IN_COURSE };
          return;
        }

        if (student) {
          studentRaw = {
            id: student.id,
            name: `${student.first_name} ${student.last_name || ""}`.trim(),
            notes: student.notes,
          };
        }
      }

      const docTypeLabel = DOC_TYPES[docType] || DOC_TYPES["otro"];

      let safePromptContext = "";
      try {
        const result = buildReportAiSafeContext(
          studentRaw,
          course,
          context,
          docTypeLabel,
        );
        safePromptContext = result.safePromptContext;
      } catch (safeError) {
        yield { error: (safeError as Error).message };
        return;
      }

      const { data: styleProfile } = await supabase
        .from("style_profiles")
        .select("style_summary")
        .eq("user_id", user.id)
        .eq("status", "active")
        .single();

      const styleInstructions = styleProfile?.style_summary
        ? `ESTILO DEL PROFESOR (debes imitar este estilo):\n- Tono: ${styleProfile.style_summary.tone}\n- Formalidad: ${
            styleProfile.style_summary.formality
          }\n- Frases comunes que usa: ${(
            styleProfile.style_summary.common_phrases || []
          ).join(", ")}\n- Reglas de estilo (hacer): ${(
            styleProfile.style_summary.dos || []
          ).join(
            "; ",
          )}\n- Reglas de estilo (evitar): ${(styleProfile.style_summary.donts || []).join("; ")}`
        : "NOTA: El profesor no ha configurado un perfil de estilo. Usa un tono profesional, cálido y empático propio de un profesor.";

      enrichedParams = {
        docType,
        docTypeLabel,
        courseName: course?.name || "No especificado",
        courseLevel: course?.level || "Nivel no especificado",
        studentInfo: safePromptContext,
        styleInstructions,
        context: "",
        creditMode: resolvedMode,
      } as EnrichedReportParamsWithMode;

      initialParams = enrichedParams;
    }

    let runConfig: Record<string, unknown> = config;

    if (stateSnapshot.next?.length > 0 && humanFeedback !== undefined) {
      isResuming = true;
      let safeHumanFeedback = humanFeedback;

      if (humanFeedback.trim() !== "") {
        const feedbackCheck = prepareReportFreeTextForAi(humanFeedback);
        if (feedbackCheck.safetyResult.shouldBlock) {
          yield {
            error:
              feedbackCheck.safetyResult.teacherMessage ||
              "Feedback contiene contenido sensible o prohibido.",
          };
          return;
        }
        safeHumanFeedback = feedbackCheck.safeText ?? "";
      }

      runConfig = {
        configurable: {
          thread_id: threadId,
          userId: user.id,
          reportSafetyMetadata: {
            safeContextApplied: true,
            dataSafetyCheckApplied: true,
            teacherReviewRequired: true,
            blockedBeforeProvider: false,
          },
        },
      };

      if (safeHumanFeedback.trim() !== "") {
        yield {
          status: "streaming",
          step: "Aplicando correcciones del profesor...",
        };
        await graph.updateState(
          runConfig,
          { humanFeedback: safeHumanFeedback },
          "corrector",
        );
      } else {
        yield {
          status: "streaming",
          step: "Profesor aprobó. Generando versión final...",
        };
      }
    } else {
      yield {
        status: "streaming",
        step: "Redactor inicial generando borrador del informe...",
      };
      runConfig = {
        configurable: {
          thread_id: threadId,
          userId: user.id,
          reportSafetyMetadata: {
            safeContextApplied: true,
            dataSafetyCheckApplied: true,
            teacherReviewRequired: true,
            blockedBeforeProvider: false,
          },
        },
      };
    }

    const { result: events } = await runWithProfeaUsage({
      userId: user.id,
      operationType: "reports",
      legacyEventType: "generate_report",
      mode: resolvedMode,
      idempotencyKey: options?.idempotencyKey,
      execute: async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return await graph.stream(isResuming ? null : (initialParams as Parameters<typeof graph.stream>[0]), {
          ...runConfig,
          streamMode: "updates",
        });
      },
    });

    for await (const event of events) {
      if (event.redactor) {
        yield {
          status: "streaming",
          step: "Revisor de calidad revisando el borrador...",
          draft: event.redactor.draftReport,
        };
      } else if (event.reviewer) {
        if (event.reviewer.revisorStatus === "MAL") {
          yield {
            status: "streaming",
            step: `Revisor encontró problema: "${event.reviewer.revisorFeedback}". Corrector procesando...`,
          };
        } else {
          yield {
            status: "streaming",
            step: "Revisor aprobó el informe. Preparando validación final...",
          };
        }
      } else if (event.corrector) {
        yield {
          status: "streaming",
          step: "Correcciones aplicadas. Enviando a revisar de nuevo...",
          draft: event.corrector.draftReport,
        };
      } else if (event.finalMaster) {
        yield {
          status: "streaming",
          step: "Maestro final puliendo redacción del informe...",
          draft: event.finalMaster.draftReport,
        };
      }
    }

    stateSnapshot = await graph.getState(config);

    if (stateSnapshot.next && stateSnapshot.next.includes("finalMaster")) {
      yield {
        status: "requires_human_approval",
        step: "Pausado. Esperando validación del profesor.",
        draft: stateSnapshot.values.draftReport,
      };
    } else {
      yield {
        status: "completed",
        step: "Informe terminado.",
        draft: stateSnapshot.values.draftReport,
      };
    }

    return;
  } catch (e) {
    const errInfo = safeErrorInfo(e);

    if (isRecoverableInfraError(e) && isNewReportGeneration && enrichedParams) {
      infraErrorOnNewGen = true;
      console.warn("[REPORT_ADVANCED_FALLBACK]", errInfo);
      yield {
        status: "streaming",
        step: "Usando modo de generación estable...",
      };
    } else {
      console.error("[REPORT_GENERATION_ERROR]", errInfo);
      yield { error: toReportErrorMessage(e) };
      return;
    }
  }

  if (!infraErrorOnNewGen || !enrichedParams) return;

  try {
    const res = await runWithProfeaUsage({
      userId: user.id,
      operationType: "reports",
      legacyEventType: "generate_report",
      mode: resolvedMode,
      execute: async (usageCtx) =>
        generateSimpleStudentReport(enrichedParams!, user.id, usageCtx),
    });
    const text = res.result;

    yield {
      status: "completed",
      step: "Informe generado en modo estable.",
      draft: { body: text },
    };
  } catch (simpleErr) {
    console.error("[REPORT_GENERATION_ERROR_SIMPLE]", safeErrorInfo(simpleErr));
    yield { error: toReportErrorMessage(simpleErr) };
  }
}
