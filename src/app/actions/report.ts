"use server";

import { getReportGraph } from "@/lib/ai/graph/report/workflow";
import { requireCurrentLegalAcceptance, isLegalAcceptanceRequiredError } from "@/lib/legal/server-legal-guard";
import { createClient } from "@/lib/supabase/server";
import { assertWithinPlanLimit, recordUsageEvent } from "@/lib/usage";
import {
  estimateCredits,
  reserveCredits,
  commitCredits,
  refundCredits,
  CreditError,
} from "@/lib/credits";
import { isAiCreditsEnforcementEnabled } from "@/lib/ai-credits-rollout";
import { ensureMonthlyCreditsForUser } from "@/lib/ai-credits-plan-bridge";
import { runGuardedAiGateway as runAiGateway } from "@/lib/ai-orchestration/aulaguard";
import { z } from "zod";
import { buildReportAiSafeContext } from "@/lib/ai-safety/report-safe-context";
import { prepareReportFreeTextForAi } from "@/lib/ai-safety/data-safety-check";

const SIMPLE_REPORT_MODEL = "gemini-2.5-flash";

const DOC_TYPES: Record<string, string> = {
  "informe_semestral": "Informe semestral de evaluación del alumno",
  "informe_conductual": "Informe conductual y de convivencia",
  "informe_progreso": "Informe de progreso académico",
  "informe_personalidad": "Informe de personalidad y habilidades socioemocionales",
  "otro": "Informe general",
};

const inputSchema = z.object({
  courseId: z.string().min(1, "Se requiere un curso"),
  studentId: z.string().nullable().optional(),
  docType: z.string().min(1, "Se requiere un tipo de informe"),
  context: z.string().optional().default(""),
});

// ─── Error helpers ─────────────────────────────────────────────────────────

function safeErrorInfo(error: unknown): { name: string; message: string } {
  return {
    name: error instanceof Error ? error.name : "UnknownError",
    message: error instanceof Error ? error.message : String(error),
  };
}

function isRecoverableReportInfraError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return [
    "enotfound",
    "econnrefused",
    "timeout",
    "password authentication failed",
    "database_url",
    "postgressaver",
    "checkpointer",
    "pooler",
    "pgbouncer",
    "connection terminated",
    "connection string",
    "memorysaver",
    "thread",
  ].some((term) => msg.includes(term));
}

function mapReportUserError(error: unknown): string {
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();

  if (msg.includes("429") || msg.includes("quota") || msg.includes("too many requests")) {
    return "Se alcanzó el límite temporal de IA. Intenta nuevamente en unos minutos o revisa la cuota de Gemini.";
  }
  if (msg.includes("api key") || msg.includes("gemini_api_key") || msg.includes("apikey")) {
    return "La clave de IA no está configurada correctamente. Revisa GEMINI_API_KEY.";
  }
  if (msg.includes("404") || msg.includes("not found") || msg.includes("models/")) {
    return "El modelo de IA configurado no está disponible. Revisa la configuración del modelo Gemini.";
  }
  if (msg.includes("límite") || msg.includes("alcanzado") || msg.includes("plan")) {
    return error instanceof Error ? error.message : String(error);
  }
  return "No se pudo generar el informe en este momento. Intenta nuevamente.";
}

// ─── Enriched params ───────────────────────────────────────────────────────

interface EnrichedReportParams {
  docType: string;
  docTypeLabel: string;
  courseName: string;
  courseLevel: string;
  studentInfo: string;
  styleInstructions: string;
  context: string;
}

// ─── Credit helpers ────────────────────────────────────────────────────────
// runWithAiCredits cannot wrap async generators. The credit cycle is managed
// inline using the same primitives from @/lib/credits.

const REPORT_OPERATION = "generate_report_full";
const REPORT_LEGACY_EVENT = "generate_report";
const REPORT_CREDIT_METADATA = {
  module: "Comunicaciones",
  section: "Informes de estudiantes",
  action: "student_report",
};

async function commitReportCredits(
  userId: string,
  reservationId: string | undefined,
  usingLegacy: boolean,
  mode: string
): Promise<void> {
  if (usingLegacy) {
    await recordUsageEvent(userId, REPORT_LEGACY_EVENT, 1, { mode, model: SIMPLE_REPORT_MODEL });
    return;
  }
  if (!reservationId) return;
  try {
    await commitCredits({ reservationId, metadata: REPORT_CREDIT_METADATA });
  } catch (commitErr) {
    console.error("[REPORT_CREDITS] Commit failed:", commitErr);
    try {
      await refundCredits({ reservationId, reason: "commit_failed", metadata: REPORT_CREDIT_METADATA });
    } catch (refundErr) {
      console.error("[REPORT_CREDITS] Refund after commit failure also failed:", refundErr);
    }
  }
}

async function refundReportCredits(
  reservationId: string | undefined,
  usingLegacy: boolean,
  reason: string
): Promise<void> {
  if (usingLegacy || !reservationId) return;
  try {
    await refundCredits({ reservationId, reason, metadata: REPORT_CREDIT_METADATA });
  } catch (err) {
    console.warn("[REPORT_CREDITS] Refund failed:", reason, err);
  }
}

// ─── Simple generation (no LangGraph, no checkpointer) ────────────────────

interface EnrichedReportParamsWithMode extends EnrichedReportParams {
  creditMode?: "ahorro" | "standard" | "completo";
}

async function generateSimpleStudentReport(params: EnrichedReportParamsWithMode, userId: string): Promise<string> {
  const { docTypeLabel, courseName, courseLevel, studentInfo, styleInstructions, context, creditMode } = params;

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

Datos:
${contextLines}`;

  const response = await runAiGateway({
        userId: userId,
        persistMetrics: false,
    operation: "report_generate",
    prompt: prompt,
    model: SIMPLE_REPORT_MODEL,
    temperature: 0.7,
    safetyMetadata: {
      safeContextApplied: true,
      dataSafetyCheckApplied: true,
      teacherReviewRequired: true
    }
  });

  const text = response.text;
  if (!text) throw new Error("Respuesta vacía del modelo de IA.");
  return text;
}

// ─── Main agent ────────────────────────────────────────────────────────────

export async function* runReportAgent(
  threadId: string,
  initialParams: unknown,
  humanFeedback?: string,
  creditMode?: "ahorro" | "standard" | "completo"
) {
    try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      yield { type: "error", data: (error as Error).message };
      return;
    }
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    yield { error: "No autorizado. Inicia sesión para generar informes." };
    return;
  }

  // Resumptions (humanFeedback !== undefined) are part of the same report flow.
  // Credits are only reserved and committed on the initial generation call.
  const isNewReportGeneration = humanFeedback === undefined;
  let reservationId: string | undefined;
  let usingLegacy = false;

  if (isNewReportGeneration) {
    if (!isAiCreditsEnforcementEnabled()) {
      // Feature flag off → legacy directly (safe during pre-activation rollout)
      try {
        const withinLimit = await assertWithinPlanLimit(user.id, REPORT_LEGACY_EVENT, 1);
        if (!withinLimit) {
          yield {
            error:
              "Has alcanzado el límite de uso de IA de tu plan. Puedes esperar al próximo ciclo o mejorar tu plan.",
          };
          return;
        }
        usingLegacy = true;
      } catch (legacyErr) {
        yield { error: mapReportUserError(legacyErr) };
        return;
      }
    } else {
      // Feature flag on → ensure monthly credits, then reserve
      const ensureResult = await ensureMonthlyCreditsForUser(user.id);
      if (!ensureResult.ok) {
        // Free plan, engine unavailable, or grant failure → legacy
        console.info("[REPORT_CREDITS] ensureMonthlyCredits not ok, falling back to legacy:", ensureResult.reason);
        try {
          const withinLimit = await assertWithinPlanLimit(user.id, REPORT_LEGACY_EVENT, 1);
          if (!withinLimit) {
            yield {
              error:
                "Has alcanzado el límite de uso de IA de tu plan. Puedes esperar al próximo ciclo o mejorar tu plan.",
            };
            return;
          }
          usingLegacy = true;
        } catch (legacyErr) {
          yield { error: mapReportUserError(legacyErr) };
          return;
        }
      } else {
        // Credits engine active — reserve credits
        const resolvedMode = creditMode ?? "standard";
        try {
          const estimate = await estimateCredits(REPORT_OPERATION, resolvedMode);
          const reservation = await reserveCredits({
            userId: user.id,
            operationType: REPORT_OPERATION,
            estimatedCredits: estimate.creditsEstimate,
            mode: resolvedMode,
            metadata: REPORT_CREDIT_METADATA,
          });
          reservationId = reservation.reservationId;
        } catch (err) {
          if (err instanceof CreditError && err.code === "INSUFFICIENT_CREDITS") {
            yield {
              error:
                "No tienes Créditos IA suficientes para generar este informe. Revisa tu saldo, usa modo ahorro cuando esté disponible o recarga Créditos IA.",
            };
            return;
          }
          if (err instanceof CreditError && err.code === "CREDIT_ENGINE_UNAVAILABLE") {
            console.warn("[REPORT_CREDITS] Credit engine unavailable, falling back to legacy");
            try {
              const withinLimit = await assertWithinPlanLimit(user.id, REPORT_LEGACY_EVENT, 1);
              if (!withinLimit) {
                yield {
                  error:
                    "Has alcanzado el límite de uso de IA de tu plan. Puedes esperar al próximo ciclo o mejorar tu plan.",
                };
                return;
              }
              usingLegacy = true;
            } catch (legacyErr) {
              yield { error: mapReportUserError(legacyErr) };
              return;
            }
          } else if (err instanceof CreditError) {
            console.error("[REPORT_CREDITS] Credit engine error:", err.code, err.message);
            yield { error: "No pudimos validar tus Créditos IA en este momento. Intenta nuevamente." };
            return;
          } else {
            yield { error: mapReportUserError(err) };
            return;
          }
        }
      }
    }
  }

  let enrichedParams: EnrichedReportParamsWithMode | null = null;
  let infraErrorOnNewGen = false;

  try {
    const graph = await getReportGraph();
    const config = { configurable: { thread_id: threadId } };

    let stateSnapshot = await graph.getState(config);
    let isResuming = false;

    // Detect lost session: resume call but thread state is gone (MemorySaver in serverless)
    if (
      humanFeedback !== undefined &&
      (!stateSnapshot.next || stateSnapshot.next.length === 0)
    ) {
      console.warn("[REPORT_SESSION_LOST] Resume attempted but thread state not found.");
      await refundReportCredits(reservationId, usingLegacy, "session_lost");
      yield {
        error:
          "La sesión de generación expiró (el servidor se reinició). Por favor inicia un nuevo informe desde el paso 1.",
      };
      return;
    }

    if (!stateSnapshot.next || stateSnapshot.next.length === 0) {
      // New generation — parse and enrich params
      const parsedParams = inputSchema.safeParse(initialParams);
      if (!parsedParams.success) {
        await refundReportCredits(reservationId, usingLegacy, "invalid_input");
        yield {
          error: "Datos de entrada inválidos. Verifica que el curso y tipo de informe estén seleccionados.",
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
          .select("id, first_name, last_name, notes")
          .eq("id", studentId)
          .single();

        if (student) {
          studentRaw = {
            id: student.id,
            name: `${student.first_name} ${student.last_name || ""}`.trim(),
            notes: student.notes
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
          docTypeLabel
        );
        safePromptContext = result.safePromptContext;
      } catch (safeError) {
        await refundReportCredits(reservationId, usingLegacy, "safety_blocked");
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
          }\n- Frases comunes que usa: ${(styleProfile.style_summary.common_phrases || []).join(
            ", "
          )}\n- Reglas de estilo (hacer): ${(styleProfile.style_summary.dos || []).join(
            "; "
          )}\n- Reglas de estilo (evitar): ${(styleProfile.style_summary.donts || []).join("; ")}`
        : "NOTA: El profesor no ha configurado un perfil de estilo. Usa un tono profesional, cálido y empático propio de un profesor.";

      enrichedParams = {
        docType,
        docTypeLabel,
        courseName: course?.name || "No especificado",
        courseLevel: course?.level || "Nivel no especificado",
        studentInfo: safePromptContext, // Pasa todo el contexto seguro por acá
        styleInstructions,
        context: "", // Ya incluido y sanitizado en safePromptContext
        creditMode: creditMode ?? "standard",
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
          yield { error: feedbackCheck.safetyResult.teacherMessage || "Feedback contiene contenido sensible o prohibido." };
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
        yield { status: "streaming", step: "Aplicando correcciones del profesor..." };
        await graph.updateState(
          runConfig,
          { humanFeedback: safeHumanFeedback },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          "corrector" as any
        );
      } else {
        yield { status: "streaming", step: "Profesor aprob�. Generando versi�n final..." };
      }
    } else {
      yield { status: "streaming", step: "Redactor inicial generando borrador del informe..." };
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

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const events = await graph.stream(isResuming ? null : (initialParams as any), {
      ...runConfig,
      streamMode: "updates",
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
      // LangGraph paused awaiting teacher approval — draft was delivered, commit credits
      await commitReportCredits(user.id, reservationId, usingLegacy, "advanced_partial");
      yield {
        status: "requires_human_approval",
        step: "Pausado. Esperando validación del profesor.",
        draft: stateSnapshot.values.draftReport,
      };
    } else {
      await commitReportCredits(user.id, reservationId, usingLegacy, "advanced");
      yield {
        status: "completed",
        step: "Informe terminado.",
        draft: stateSnapshot.values.draftReport,
      };
    }

    return; // Advanced path succeeded

  } catch (e) {
    const errInfo = safeErrorInfo(e);

    if (isRecoverableReportInfraError(e) && humanFeedback === undefined && enrichedParams) {
      // Infrastructure failure on a NEW generation — fall through to simple mode
      infraErrorOnNewGen = true;
      console.warn("[REPORT_ADVANCED_FALLBACK]", errInfo);
      yield { status: "streaming", step: "Usando modo de generación estable..." };
    } else {
      console.error("[REPORT_GENERATION_ERROR]", errInfo);
      await refundReportCredits(reservationId, usingLegacy, "generation_failed");
      yield { error: mapReportUserError(e) };
      return;
    }
  }

  // ─── Simple fallback path ─────────────────────────────────────────────────
  // Only reached when LangGraph failed with a recoverable infra error on a NEW generation.

  if (!infraErrorOnNewGen || !enrichedParams) return;

  try {
    const text = await generateSimpleStudentReport(enrichedParams, user.id);
    await commitReportCredits(user.id, reservationId, usingLegacy, "simple");
    yield {
      status: "completed",
      step: "Informe generado en modo estable.",
      draft: { body: text },
    };
  } catch (simpleErr) {
    console.error("[REPORT_GENERATION_ERROR]", safeErrorInfo(simpleErr));
    await refundReportCredits(reservationId, usingLegacy, "generation_failed");
    yield { error: mapReportUserError(simpleErr) };
  }
}
