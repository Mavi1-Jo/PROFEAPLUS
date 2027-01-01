"use server";

import { getGradingGraph } from "@/lib/ai/graph/grading/workflow";
import type { EvaluationResult } from "@/lib/ai/graph/grading/state";
import { createClient } from "@/lib/supabase/server";

import { runWithProfeaUsage } from "@/lib/profea-usage";
import {
  limitTextWithInfo,
  buildLimitNoticeMetadata,
  mergeLimitNotices,
  DATA_LIMITS,
} from "@/lib/data-limits";
import {
  requireCurrentLegalAcceptance,
  isLegalAcceptanceRequiredError,
} from "@/lib/legal/server-legal-guard";
import { mapUserFacingError, safeErrorInfo } from "@/lib/ai/user-facing-error";
import { revalidatePath } from "next/cache";
import { runDeterministicReinforcementEngine } from "@/app/actions/reinforcement-engine";
import { z } from "zod";
import { buildEvaluationAiSafeContext } from "@/lib/ai-safety/evaluation-safe-context";
import { approveAndSyncGrading } from "@/app/actions/grading-persistence";
import { processPrivateAttachments } from "@/lib/multimodal/private-attachment-pipeline";
import { redactPrivatePii } from "@/lib/multimodal/pii-redactor";
import { filterAiOutputPedagogicalSafety } from "@/lib/ai-safety/output-safety-filter";
import { buildStudentAliasMap } from "@/lib/student-privacy/student-alias";
import { prepareEvaluationFreeTextForAi } from "@/lib/ai-safety/data-safety-check";

export type ApproveAndSyncGradingActionResult =
  | { success: true; data?: unknown; gradingRecordId?: string; gradebookEntryId?: string; gradeNumeric?: number }
  | { success: false; error: string; notFound?: boolean };

export async function approveAndSyncGradingAction(params: {
  gradingRecordId: string;
  approvedScore: number;
}): Promise<ApproveAndSyncGradingActionResult> {
  const res = await approveAndSyncGrading(params.gradingRecordId, {
    approvedScore: params.approvedScore,
  });
  if (res.ok) {
    return { success: true, data: res.data };
  }
  return { success: false, error: res.error.message };
}

const inputSchema = z
  .object({
    title: z.string().min(1, "El título es obligatorio"),
    courseLevel: z.string().optional(),
    courseId: z.string().uuid().optional(),
    studentId: z.string().uuid().optional().nullable(),
    evaluationId: z.string().uuid().optional().nullable(),
    rubricCriteria: z
      .array(
        z.object({
          name: z.string(),
          description: z.string(),
          maxPoints: z.number().positive(),
        }),
      )
      .optional()
      .default([]),
    studentResponse: z.string().optional().default(""),
    attachments: z
      .array(
        z.object({
          bytes: z.instanceof(Uint8Array),
          mimeType: z.string().optional(),
          filename: z.string().optional(),
        })
      )
      .optional()
      .default([]),
    attachmentIds: z.array(z.string().uuid()).optional().default([]),
  })
  .refine(
    (d) =>
      d.studentResponse.length >= 2 ||
      (d.attachments && d.attachments.length > 0) ||
      (d.attachmentIds && d.attachmentIds.length > 0),
    {
      message: "Proporciona texto o al menos un archivo para evaluar.",
    }
  );

export async function assertPayloadTerminalSafety(payload: unknown): Promise<void> {
  const forbiddenKeys = new Set([
    "base64",
    "bytes",
    "buffer",
    "filename",
    "storage_path",
    "storagepath",
    "signedurl",
    "signed_url",
    "attachmentids",
    "attachment_ids",
    "studentId",
    "studentid",
    "userId",
    "userid",
    "courseId",
    "courseid",
  ]);

  function check(obj: unknown, depth = 0): void {
    if (depth > 20 || obj === null || obj === undefined) return;

    if (typeof obj === "string") {
      if (/data:(image|application)\/[a-z]+;base64,/i.test(obj) || /\b[A-Za-z0-9+/]{100,}={0,2}\b/.test(obj)) {
        throw new Error("Payload contiene Base64 o Data URL no permitido");
      }
      if (/storage\/v1\/object\/sign/i.test(obj)) {
        throw new Error("Payload contiene URL firmada de Storage no permitida");
      }
      return;
    }

    if (typeof obj === "object") {
      if (Buffer.isBuffer(obj) || obj instanceof Uint8Array || obj instanceof ArrayBuffer) {
        throw new Error("Payload contiene buffer binario no permitido");
      }

      for (const [key, value] of Object.entries(obj)) {
        if (forbiddenKeys.has(key.toLowerCase())) {
          throw new Error(`Payload contiene clave prohibida: ${key}`);
        }
        check(value, depth + 1);
      }
    }
  }

  check(payload);
}

export async function* runGradingAgent(
  threadId: string,
  initialParams: unknown,
  humanFeedback?: string,
  options?: { idempotencyKey?: string },
) {
  try {
    try {
      await requireCurrentLegalAcceptance();
    } catch (error) {
      if (isLegalAcceptanceRequiredError(error)) {
        yield { error: (error as Error).message };
        return;
      }
      throw error;
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      yield { error: "No autorizado. Inicia sesión para evaluar." };
      return;
    }

    // PROFEA-963: el userId de la sesión asocia el costo de cada llamada al docente.
    const config = { configurable: { thread_id: threadId, userId: user.id } };
    const graph = await getGradingGraph();

    let stateSnapshot = await graph.getState(config);
    let isResuming = false;

    if (!stateSnapshot.next || stateSnapshot.next.length === 0) {
      const parsedParams = inputSchema.safeParse(initialParams);
      if (!parsedParams.success) {
        yield {
          error:
            "Datos de entrada inválidos. Verifica que el título y la respuesta estén completos.",
        };
        return;
      }

      const { title, courseLevel, courseId, studentId, evaluationId, rubricCriteria, attachments, attachmentIds } = parsedParams.data;
      let { studentResponse } = parsedParams.data;

      // 1. Mandatory Owner/Context Scope Validation BEFORE processing any bytes or calling Usage/Provider
      const targetCourseId = courseId || undefined;

      if (targetCourseId) {
        const { data: courseRow } = await supabase
          .from("courses")
          .select("id, name")
          .eq("id", targetCourseId)
          .eq("user_id", user.id)
          .maybeSingle();

        if (!courseRow) {
          yield { error: "No pudimos procesar los adjuntos de forma segura." };
          return;
        }
      }

      if (studentId) {
        const { data: stRow } = await supabase
          .from("students")
          .select("id, course_id")
          .eq("id", studentId)
          .eq("user_id", user.id)
          .maybeSingle();

        if (!stRow || (targetCourseId && stRow.course_id !== targetCourseId)) {
          yield { error: "No pudimos procesar los adjuntos de forma segura." };
          return;
        }
      }

      if (evaluationId) {
        const { data: evRow } = await supabase
          .from("evaluations")
          .select("id, course_id")
          .eq("id", evaluationId)
          .eq("user_id", user.id)
          .maybeSingle();

        if (!evRow || (targetCourseId && evRow.course_id !== targetCourseId)) {
          yield { error: "No pudimos procesar los adjuntos de forma segura." };
          return;
        }
      }

      // Roster Student Aliases for PII redaction
      let rosterAliases: { realName: string; safeAlias: string }[] = [];
      if (targetCourseId) {
        const { data: rosterStudents } = await supabase
          .from("students")
          .select("id, first_name, last_name")
          .eq("course_id", targetCourseId)
          .eq("user_id", user.id);

        const rosterInputs = (rosterStudents || []).map((s: { id: string; first_name?: string | null; last_name?: string | null }) => ({
          studentId: s.id,
          displayName: `${s.first_name || ""} ${s.last_name || ""}`.trim(),
          courseName: "Curso",
        }));

        const aliasMap = buildStudentAliasMap(rosterInputs);
        rosterAliases = aliasMap.records
          .map((r) => ({
            realName: r.teacherDisplayName || "",
            safeAlias: r.safeAlias,
          }))
          .filter((r) => r.realName.length > 0);
      }

      // 2. Direct Ephemeral Attachment Processing Flow (In-Memory Bytes)
      if (attachments && attachments.length > 0) {
        if (attachments.length > 5) {
          yield { error: "Máximo 5 adjuntos por evaluación." };
          return;
        }

        try {
          const pipelineRes = await processPrivateAttachments({
            attachments,
            rosterAliases,
          });

          if (!pipelineRes || typeof pipelineRes.sanitizedText !== "string") {
            yield { error: "No pudimos procesar los adjuntos de forma segura." };
            return;
          }

          studentResponse = [studentResponse, pipelineRes.sanitizedText]
            .filter((t) => t && t.trim().length > 0)
            .join("\n\n");
        } catch (err) {
          yield { error: "No pudimos procesar los adjuntos de forma segura." };
          return;
        }
      } else if (attachmentIds && attachmentIds.length > 0) {
        // Obsolete persistent attachmentId flow eliminated per S14 (EPHEMERAL contract)
        // Fail closed safely without querying database or storage
        yield { error: "No pudimos procesar los adjuntos de forma segura." };
        return;
      }

      // Redact PII in student response text before building AI safe context
      const piiRedacted = redactPrivatePii({
        text: studentResponse,
        rosterAliases,
      });
      studentResponse = piiRedacted.sanitizedText;

      // Build AI safe context for combined text
      const safeContext = buildEvaluationAiSafeContext({
        purpose: "grade_response",
        studentResponse,
      });

      if (safeContext.blocked) {
        yield {
          error: safeContext.teacherMessage || "Datos sensibles detectados.",
        };
        return;
      }

      // PROFEA-137: el título y la rúbrica también viajan al proveedor; mismo filtro que la respuesta.
      const redact = (text: string) => (text ? redactPrivatePii({ text, rosterAliases }).sanitizedText : text);

      const terminalPayload = {
        title: redact(title) || "Evaluación",
        courseLevel: redact(courseLevel || ""),
        rubricCriteria: (rubricCriteria || []).map((c) => ({
          ...c,
          name: redact(c.name),
          description: redact(c.description),
        })),
        studentResponse: `[INSTRUCCIONES DE SEGURIDAD APLICADAS:\n${safeContext.safePromptContext}]\n\nRESPUESTA DEL ESTUDIANTE:\n${safeContext.sanitizedStudentResponse}`,
        teacherReviewRequired: true,
      };

      // Assert terminal payload safety before sending to Graph
      await assertPayloadTerminalSafety(terminalPayload);

      initialParams = terminalPayload;
    }

    if (stateSnapshot.next?.length > 0 && humanFeedback !== undefined) {
      isResuming = true;

      const { safeText: safeHumanFeedback, safetyResult } = prepareEvaluationFreeTextForAi(humanFeedback);
      if (safetyResult.shouldBlock) {
        yield { error: safetyResult.teacherMessage || "Contenido no seguro detectado en los comentarios." };
        return;
      }

      if (safeHumanFeedback && safeHumanFeedback.trim() !== "") {
        yield {
          status: "streaming",
          step: "Aplicando correcciones del profesor...",
        };
        await graph.updateState(
          config,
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
        step: "Evaluador Inicial analizando rúbrica...",
      };
    }

    const { result: events } = await runWithProfeaUsage({
      userId: user.id,
      operationType: "evaluations",
      legacyEventType: "generate_grading",
      idempotencyKey: options?.idempotencyKey,
      execute: async () => {
        return await graph.stream(
          isResuming ? null : (initialParams as Parameters<typeof graph.stream>[0]),
          { ...config, streamMode: "updates" },
        );
      },
    });

    const sanitizeDraft = (
      draft: unknown
    ): (EvaluationResult & { safety_blocked?: boolean; safety_message?: string; summary?: string }) | null => {
      if (!draft || typeof draft !== "object") return null;
      const d = draft as Record<string, unknown>;

      let feedback = typeof d.feedback_for_student === "string" ? d.feedback_for_student : "";
      let safetyBlocked: boolean | undefined = undefined;
      let safetyMessage: string | undefined = undefined;
      if (feedback) {
        const res = filterAiOutputPedagogicalSafety(feedback);
        feedback = res.safeText;
        if (res.blocked) {
          safetyBlocked = true;
          safetyMessage = res.teacherMessage;
        }
      }

      let summary: string | undefined = undefined;
      if (typeof d.summary === "string") {
        summary = filterAiOutputPedagogicalSafety(d.summary).safeText;
      }

      const result: EvaluationResult & { safety_blocked?: boolean; safety_message?: string; summary?: string } = {
        suggested_grade: typeof d.suggested_grade === "string" ? d.suggested_grade : "",
        justification: typeof d.justification === "string" ? d.justification : "",
        strengths: Array.isArray(d.strengths) ? d.strengths.filter((s): s is string => typeof s === "string") : [],
        improvements: Array.isArray(d.improvements) ? d.improvements.filter((s): s is string => typeof s === "string") : [],
        feedback_for_student: feedback,
        ...(safetyBlocked !== undefined ? { safety_blocked: safetyBlocked } : {}),
        ...(safetyMessage !== undefined ? { safety_message: safetyMessage } : {}),
        ...(summary !== undefined ? { summary } : {}),
      };

      return result;
    };

    for await (const event of events) {
      if (event.evaluator) {
        yield {
          status: "streaming",
          step: "Revisor de calidad revisando el borrador...",
          draft: sanitizeDraft(event.evaluator.draftEvaluation),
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
            step: `Revisor aprobó el material. Preparando validación final...`,
          };
        }
      } else if (event.corrector) {
        yield {
          status: "streaming",
          step: "Correcciones aplicadas. Enviando a revisar de nuevo...",
          draft: sanitizeDraft(event.corrector.draftEvaluation),
        };
      } else if (event.finalMaster) {
        yield {
          status: "streaming",
          step: "Maestro final puliendo redacción general...",
          draft: sanitizeDraft(event.finalMaster.draftEvaluation),
        };
      }
    }

    stateSnapshot = await graph.getState(config);

    if (stateSnapshot.next && stateSnapshot.next.includes("finalMaster")) {
      yield {
        status: "requires_human_approval",
        step: "Pausado. Esperando validación del profesor.",
        draft: sanitizeDraft(stateSnapshot.values.draftEvaluation),
      };
    } else {
      yield {
        status: "completed",
        step: "Evaluación terminada.",
        draft: sanitizeDraft(stateSnapshot.values.draftEvaluation),
      };
    }
  } catch (e) {
    console.error("[GRADING_GENERATION_ERROR]", safeErrorInfo(e));
    yield { error: mapUserFacingError(e) };
  }
}
