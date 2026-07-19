"use server";

import { getGradingGraph } from "@/lib/ai/graph/grading/workflow";
import { createClient } from "@/lib/supabase/server";
import { assertWithinPlanLimit, recordUsageEvent } from "@/lib/usage";
import { limitTextWithInfo, buildLimitNoticeMetadata, mergeLimitNotices, DATA_LIMITS } from "@/lib/data-limits";
import { requireCurrentLegalAcceptance, isLegalAcceptanceRequiredError } from "@/lib/legal/server-legal-guard";
import { revalidatePath } from "next/cache";
import { runDeterministicReinforcementEngine } from "@/app/actions/reinforcement-engine";
import { z } from "zod";
import { buildEvaluationAiSafeContext } from "@/lib/ai-safety/evaluation-safe-context";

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

export const _gradingDeps = {
  requireCurrentLegalAcceptance,
  createClient,
  assertWithinPlanLimit,
  getGradingGraph
};

export async function* runGradingAgent(threadId: string, initialParams: unknown, humanFeedback?: string) {
  try {
    try {
      await _gradingDeps.requireCurrentLegalAcceptance();
    } catch (error) {
      if (isLegalAcceptanceRequiredError(error)) {
        yield { error: (error as Error).message };
        return;
      }
      throw error;
    }

    const supabase = await _gradingDeps.createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      yield { error: "No autorizado. Inicia sesión para evaluar." };
      return;
    }

    const canGenerate = await _gradingDeps.assertWithinPlanLimit(user.id, "generate_grading", 1);
    if (!canGenerate) {
      yield { error: "Has alcanzado el límite de evaluaciones de tu plan." };
      return;
    }

    const config = { configurable: { thread_id: threadId } };
    const graph = await _gradingDeps.getGradingGraph();

    let stateSnapshot = await graph.getState(config);
    let isResuming = false;

    if (!stateSnapshot.next || stateSnapshot.next.length === 0) {
      const parsedParams = inputSchema.safeParse(initialParams);
      if (!parsedParams.success) {
        yield { error: "Datos de entrada inválidos. Verifica que el título y la respuesta estén completos." };
        return;
      }

      if (parsedParams.data.files && parsedParams.data.files.length > 0) {
        yield { error: "La revisión de archivos estará disponible cuando podamos proteger automáticamente los datos personales contenidos en ellos. Por ahora, puedes pegar el texto de la respuesta." };
        return;
      }
      
      const safeContext = buildEvaluationAiSafeContext({
        purpose: "grade_response",
        studentResponse: parsedParams.data.studentResponse,
      });

      if (safeContext.blocked) {
        yield { error: safeContext.teacherMessage || "Datos sensibles detectados." };
        return;
      }

      // Add the safe context instructions to the prompt implicitly by modifying the input
      initialParams = {
        ...parsedParams.data,
        // Append security context to the title or a special field if the graph supports it
        // Since we can't easily modify the graph's internal prompt here without touching it, 
        // we'll inject the safety instructions into the studentResponse or title as context.
        studentResponse: `[INSTRUCCIONES DE SEGURIDAD APLICADAS:\n${safeContext.safePromptContext}]\n\nRESPUESTA DEL ESTUDIANTE:\n${safeContext.sanitizedStudentResponse}`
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
       await recordUsageEvent(user.id, "generate_grading");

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

export async function approveAiGradingToGradebook(input: {
  evaluationId: string;
  studentId: string;
  gradeNumeric: number | null;
  gradeText: string | null;
  feedback: string | null;
  aiSuggestionJson: unknown;
}): Promise<{ success: true }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autorizado. Inicia sesión para registrar notas.");

  if (!input.evaluationId || !input.studentId) {
    throw new Error("Evaluación y alumno son obligatorios.");
  }

  if (input.gradeNumeric !== null && (isNaN(input.gradeNumeric) || input.gradeNumeric < 1 || input.gradeNumeric > 7)) {
    throw new Error("La nota debe ser un número entre 1.0 y 7.0.");
  }

  // Validate evaluation belongs to this teacher
  const { data: evaluation, error: evalError } = await supabase
    .from("evaluations")
    .select("id, course_id")
    .eq("id", input.evaluationId)
    .eq("user_id", user.id)
    .single();

  if (evalError || !evaluation) throw new Error("Evaluación no encontrada o sin acceso.");

  // Validate student is in the evaluation roster (gives us evaluationStudentId)
  const { data: evalStudent, error: esError } = await supabase
    .from("evaluation_students")
    .select("id")
    .eq("evaluation_id", input.evaluationId)
    .eq("student_id", input.studentId)
    .eq("user_id", user.id)
    .single();

  if (esError || !evalStudent) {
    throw new Error("El alumno no está en el roster de esta evaluación. Sincroniza el roster primero.");
  }

  const evaluationStudentId = evalStudent.id as string;
  const courseId = evaluation.course_id as string;
  const now = new Date().toISOString();
  const aiMeta = { source: "ai_grading", approved_by_teacher: true, approved_at: now };

  const feedbackInfo = limitTextWithInfo(input.feedback, DATA_LIMITS.gradebookTeacherFeedback);
  const feedbackValue = feedbackInfo.value || null;
  const submissionMeta = mergeLimitNotices(aiMeta as Record<string, unknown>, [
    buildLimitNoticeMetadata(feedbackInfo, "teacher_feedback"),
  ]);

  // Look up existing submission
  const { data: existingSub } = await supabase
    .from("assessment_submissions")
    .select("id")
    .eq("evaluation_id", input.evaluationId)
    .eq("student_id", input.studentId)
    .eq("user_id", user.id)
    .maybeSingle();

  let submissionId: string | null = null;

  if (existingSub) {
    submissionId = existingSub.id as string;
    await supabase
      .from("assessment_submissions")
      .update({
        grade_numeric: input.gradeNumeric,
        grade_text: input.gradeText ?? null,
        teacher_feedback: feedbackValue,
        submission_status: "submitted",
        submitted_at: now,
        metadata: submissionMeta,
        updated_at: now,
      })
      .eq("id", submissionId)
      .eq("user_id", user.id);
  } else {
    // Create submission row if it doesn't exist yet
    const { data: newSub, error: subInsertError } = await supabase
      .from("assessment_submissions")
      .insert({
        user_id: user.id,
        evaluation_id: input.evaluationId,
        evaluation_student_id: evaluationStudentId,
        course_id: courseId,
        student_id: input.studentId,
        grade_numeric: input.gradeNumeric,
        grade_text: input.gradeText ?? null,
        teacher_feedback: feedbackValue,
        submission_status: "submitted",
        submitted_at: now,
        metadata: submissionMeta,
      })
      .select("id")
      .single();

    if (!subInsertError && newSub) {
      submissionId = newSub.id as string;
    }
  }

  // Upsert gradebook_entries — source='submission', metadata tracks AI provenance
  const entryData: Record<string, unknown> = {
    user_id: user.id,
    course_id: courseId,
    student_id: input.studentId,
    evaluation_id: input.evaluationId,
    evaluation_student_id: evaluationStudentId,
    assessment_submission_id: submissionId,
    grade_numeric: input.gradeNumeric,
    grade_text: input.gradeText ?? null,
    teacher_feedback: feedbackValue,
    status: "published",
    source: "submission",
    published_at: now,
    metadata: mergeLimitNotices(
      { ...aiMeta, ai_suggestion: input.aiSuggestionJson ?? null },
      [buildLimitNoticeMetadata(feedbackInfo, "teacher_feedback")]
    ),
    updated_at: now,
  };

  const { data: existingEntry } = await supabase
    .from("gradebook_entries")
    .select("id")
    .eq("evaluation_student_id", evaluationStudentId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (existingEntry) {
    const { error } = await supabase
      .from("gradebook_entries")
      .update(entryData)
      .eq("id", existingEntry.id as string)
      .eq("user_id", user.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase
      .from("gradebook_entries")
      .insert(entryData);
    if (error) throw new Error(error.message);
  }

  // Mark student as graded in roster
  await supabase
    .from("evaluation_students")
    .update({ grading_status: "graded", updated_at: now })
    .eq("id", evaluationStudentId)
    .eq("user_id", user.id);

  revalidatePath("/app/evaluar");
  revalidatePath("/app/evaluaciones");
  revalidatePath(`/app/evaluaciones/${input.evaluationId}`);
  revalidatePath("/app/evaluaciones/resultados");

  // Fire deterministic reinforcement engine if grade is below threshold — non-blocking
  if (input.gradeNumeric !== null && input.gradeNumeric < 4.0) {
    try {
      await runDeterministicReinforcementEngine({
        evaluationId: input.evaluationId,
        studentId: input.studentId,
      });
    } catch (err) {
      console.error("[REINFORCEMENT_ENGINE_AFTER_GRADING_ERROR]", err instanceof Error ? err.message : String(err));
    }
  }

  return { success: true };
}
