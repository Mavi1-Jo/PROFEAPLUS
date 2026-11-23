"use server";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

import { evaluateDataAvailability, type DataAvailabilityStatus } from "@/lib/data-availability";

import { createClient } from "@/lib/supabase/server";
import { requireCurrentLegalAcceptance, isLegalAcceptanceRequiredError } from "@/lib/legal/server-legal-guard";
import { revalidatePath } from "next/cache";
import { runAiOperation } from "@/lib/ai-orchestration";
import { runWithAiCredits } from "@/lib/ai-credit-guard";
import { assertTextWithinLimit, compactArray, limitTextWithInfo, buildLimitNoticeMetadata, mergeLimitNotices, DATA_LIMITS } from "@/lib/data-limits";
import { buildStudentAliasMap } from "@/lib/student-privacy/student-alias";
import { buildAiSafePayload, serializeAiSafePayloadForPrompt, assertAiSafePayloadHasNoTeacherOnlyFields } from "@/lib/ai-safety/ai-safe-payload";
import { prepareReinforcementEvidenceForAi } from "@/lib/ai-safety/data-safety-check";
import { compactSafeContext } from "@/lib/ai-safety/compact-safe-context";

export type ReinforcementSuggestion = {
  id: string;
  user_id: string;
  course_id: string | null;
  student_id: string | null;
  evaluation_id: string | null;
  alert_id: string | null;
  teacher_task_id: string | null;
  title: string;
  summary: string;
  subject: string | null;
  level: string | null;
  learning_objective: string | null;
  evidence_json: Record<string, unknown>;
  suggested_actions: unknown[];
  recommended_question_ids: string[];
  recommended_resource_ids: string[];
  teacher_notes: string | null;
  ai_narrative: string | null;
  source_type: string;
  status: string;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  courses?: { id: string; name: string } | null;
  students?: { id: string; first_name: string; last_name: string | null } | null;
  evaluations?: { id: string; title: string } | null;
};

export type ReinforcementEvidence = {
  status?: DataAvailabilityStatus;
  unavailableSources?: string[];
  warning?: string;
  alerts: Array<{
    id: string;
    alert_type: string;
    severity: string;
    status: string;
    title: string;
    description?: string | null;
    created_at: string;
  }>;
  tasks: Array<{
    id: string;
    title: string;
    priority: string;
    status: string;
    due_date?: string | null;
    created_at: string;
  }>;
  gradebook: Array<{
    id: string;
    grade_numeric?: number | null;
    grade_text?: string | null;
    status: string;
    created_at: string;
    evaluations?: { id: string; title: string } | null;
  }>;
  summary: {
    status?: DataAvailabilityStatus;
    unavailableSources?: string[];
    openAlerts: number;
    openTasks: number;
    lowGrades: number;
    pendingGrades: number;
    absences: number;
  };
};

const EMPTY_EVIDENCE: ReinforcementEvidence = {
  status: "UNAVAILABLE",
  unavailableSources: ["auth"],
  alerts: [],
  tasks: [],
  gradebook: [],
  summary: { openAlerts: 0, openTasks: 0, lowGrades: 0, pendingGrades: 0, absences: 0 },
};

// ─── helpers (private) ────────────────────────────────────────────────────────

async function getRelatedQuestionIds(input: {
  userId: string;
  courseId?: string | null;
  subject?: string | null;
  level?: string | null;
  learningObjective?: string | null;
}): Promise<string[]> {
  const supabase = await createClient();

  let query = supabase
    .from("question_bank_items")
    .select("id")
    .eq("user_id", input.userId)
    .eq("status", "active")
    .limit(5);

  if (input.subject) query = query.ilike("subject", `%${input.subject}%`);
  if (input.level) query = query.ilike("level", `%${input.level}%`);
  if (input.learningObjective)
    query = query.ilike("learning_objective", `%${input.learningObjective}%`);

  const { data } = await query;
  return ((data ?? []) as Array<{ id: string }>).map((r) => r.id);
}

async function getRelatedResourceIds(input: {
  userId: string;
  courseId?: string | null;
  subject?: string | null;
  level?: string | null;
  learningObjective?: string | null;
}): Promise<string[]> {
  const supabase = await createClient();

  let query = supabase
    .from("teaching_resources")
    .select("id")
    .eq("user_id", input.userId)
    .eq("status", "active")
    .limit(5);

  if (input.subject) query = query.ilike("subject", `%${input.subject}%`);
  if (input.level) query = query.ilike("level", `%${input.level}%`);
  if (input.learningObjective)
    query = query.ilike("learning_objective", `%${input.learningObjective}%`);

  const { data } = await query;
  return ((data ?? []) as Array<{ id: string }>).map((r) => r.id);
}

// ─── public actions ───────────────────────────────────────────────────────────

export async function getReinforcementSuggestions(filters?: {
  courseId?: string;
  studentId?: string;
  evaluationId?: string;
  subject?: string;
  status?: string;
}): Promise<ReinforcementSuggestion[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  let query = supabase
    .from("reinforcement_suggestions")
    .select(
      "*, courses(id, name), students(id, first_name, last_name), evaluations(id, title)"
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (filters?.courseId) query = query.eq("course_id", filters.courseId);
  if (filters?.studentId) query = query.eq("student_id", filters.studentId);
  if (filters?.evaluationId) query = query.eq("evaluation_id", filters.evaluationId);
  if (filters?.subject) query = query.eq("subject", filters.subject);
  if (filters?.status) query = query.eq("status", filters.status);
  else query = query.neq("status", "archived");

  const { data } = await query;
  return (data ?? []) as ReinforcementSuggestion[];
}

export async function getReinforcementEvidence(input?: {
  courseId?: string | null;
  studentId?: string | null;
  evaluationId?: string | null;
}): Promise<ReinforcementEvidence> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return EMPTY_EVIDENCE;

  const courseId = input?.courseId ?? null;
  const studentId = input?.studentId ?? null;
  const evaluationId = input?.evaluationId ?? null;

  const [alertsRes, tasksRes, gradebookRes] = await Promise.allSettled([
    (() => {
      let q = supabase
        .from("alerts")
        .select("id, alert_type, severity, status, title, description, created_at")
        .eq("user_id", user.id)
        .eq("status", "open")
        .order("created_at", { ascending: false })
        .limit(10);
      if (studentId) q = q.eq("student_id", studentId);
      if (courseId) q = q.eq("course_id", courseId);
      if (evaluationId) q = q.eq("evaluation_id", evaluationId);
      return q;
    })(),
    (() => {
      let q = supabase
        .from("teacher_tasks")
        .select("id, title, priority, status, due_date, created_at")
        .eq("user_id", user.id)
        .in("status", ["open", "in_progress"])
        .order("created_at", { ascending: false })
        .limit(10);
      if (studentId) q = q.eq("student_id", studentId);
      if (courseId) q = q.eq("course_id", courseId);
      return q;
    })(),
    (() => {
      let q = supabase
        .from("gradebook_entries")
        .select("id, grade_numeric, grade_text, status, created_at, evaluations:evaluation_id(id, title)")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(10);
      if (studentId) q = q.eq("student_id", studentId);
      if (courseId) q = q.eq("course_id", courseId);
      if (evaluationId) q = q.eq("evaluation_id", evaluationId);
      return q;
    })(),
  ]);

  const failedSources: string[] = [];
  const alerts =
    alertsRes.status === "fulfilled" && !alertsRes.value.error
      ? ((alertsRes.value.data ?? []) as ReinforcementEvidence["alerts"])
      : null;
  if (alerts === null) failedSources.push("alerts");

  const tasks =
    tasksRes.status === "fulfilled" && !tasksRes.value.error
      ? ((tasksRes.value.data ?? []) as ReinforcementEvidence["tasks"])
      : null;
  if (tasks === null) failedSources.push("tasks");

  const gradebook =
    gradebookRes.status === "fulfilled" && !gradebookRes.value.error
      ? ((gradebookRes.value.data ?? []) as unknown as ReinforcementEvidence["gradebook"])
      : null;
  if (gradebook === null) failedSources.push("gradebook");

  const availability = evaluateDataAvailability({
    data: { alerts: alerts ?? [], tasks: tasks ?? [], gradebook: gradebook ?? [] },
    optionalFailed: failedSources.length < 3 ? failedSources : undefined,
    requiredFailed: failedSources.length === 3 ? failedSources : undefined,
  });

  const openAlerts = alerts !== null ? alerts.length : null;
  const openTasks = tasks !== null ? tasks.length : null;
  const lowGrades = gradebook !== null ? gradebook.filter((g) => g.grade_numeric != null && g.grade_numeric < 4).length : null;
  const pendingGrades = gradebook !== null ? gradebook.filter((g) => g.grade_numeric == null && !g.grade_text).length : null;
  const absences = alerts !== null ? alerts.filter((a) => a.alert_type === "student_absent").length : null;

  return {
    status: availability.status,
    unavailableSources: availability.unavailableSources,
    warning: availability.warning,
    alerts: alerts ?? [],
    tasks: tasks ?? [],
    gradebook: gradebook ?? [],
    summary: {
      status: availability.status,
      unavailableSources: availability.unavailableSources,
      openAlerts: openAlerts !== null ? openAlerts : 0,
      openTasks: openTasks !== null ? openTasks : 0,
      lowGrades: lowGrades !== null ? lowGrades : 0,
      pendingGrades: pendingGrades !== null ? pendingGrades : 0,
      absences: absences !== null ? absences : 0,
    },
  };
}

export async function createManualReinforcementSuggestion(formData: FormData) {
    try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      return { error: (error as Error).message };
    }
    throw error;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const summaryRaw = formData.get("summary") as string;
  assertTextWithinLimit(summaryRaw, DATA_LIMITS.reinforcementSummary);

  const actionsRaw = (formData.get("suggested_actions") as string | null) ?? "";
  const suggestedActions = actionsRaw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, DATA_LIMITS.reinforcementActionsCount)
    .map((line) => ({ action: line, description: "" }));

  const { error } = await supabase.from("reinforcement_suggestions").insert({
    user_id: user.id,
    course_id: (formData.get("course_id") as string) || null,
    student_id: (formData.get("student_id") as string) || null,
    evaluation_id: (formData.get("evaluation_id") as string) || null,
    title: formData.get("title") as string,
    summary: summaryRaw,
    subject: (formData.get("subject") as string) || null,
    level: (formData.get("level") as string) || null,
    learning_objective: (formData.get("learning_objective") as string) || null,
    teacher_notes: (formData.get("teacher_notes") as string) || null,
    suggested_actions: suggestedActions,
    source_type: "manual",
    status: "draft",
  });

  if (error) {
    console.error("[REINFORCEMENT_CREATE_ERROR]", safeErrorInfo(error));
    return { error: "No se pudo crear la sugerencia de reforzamiento." };
  }

  revalidatePath("/app/reforzamiento");
  return { success: true };
}

export async function generateReinforcementSuggestion(input: {
  studentId?: string | null;
  courseId?: string | null;
  evaluationId?: string | null;
  alertId?: string | null;
  subject?: string | null;
  level?: string | null;
  learningObjective?: string | null;
  evidenceContext?: string | null;
  idempotencyKey?: string;
}) {
  const evidenceSafety = prepareReinforcementEvidenceForAi(input.evidenceContext);
  if (evidenceSafety.safetyResult.shouldBlock) {
    throw new Error(evidenceSafety.safetyResult.teacherMessage ?? "Detectamos información sensible en el texto libre.");
  }
  const safeEvidenceContext = evidenceSafety.safeEvidenceContext;

  try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      throw new Error((error as Error).message);
    }
    throw error;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  // Collect evidence before reserving credits — read-only DB queries, no AI cost
  const [evidence, relatedQuestionIds, relatedResourceIds] = await Promise.all([
    getReinforcementEvidence({
      courseId: input.courseId,
      studentId: input.studentId,
      evaluationId: input.evaluationId,
    }),
    getRelatedQuestionIds({
      userId: user.id,
      courseId: input.courseId,
      subject: input.subject,
      level: input.level,
      learningObjective: input.learningObjective,
    }),
    getRelatedResourceIds({
      userId: user.id,
      courseId: input.courseId,
      subject: input.subject,
      level: input.level,
      learningObjective: input.learningObjective,
    }),
  ]);

  if (evidence.status === "UNAVAILABLE") {
    throw new Error("La evidencia pedagógica requerida no está disponible temporalmente. Intente nuevamente más tarde.");
  }

  const { summary } = evidence;

  const evidenceLines: string[] = [];
  if (summary.openAlerts !== null) {
    if (summary.openAlerts > 0) evidenceLines.push(`- ${summary.openAlerts} alerta(s) abierta(s)`);
  } else {
    evidenceLines.push("- Alertas: fuente no disponible temporalmente");
  }

  if (summary.openTasks !== null) {
    if (summary.openTasks > 0) evidenceLines.push(`- ${summary.openTasks} tarea(s) pedagógica(s) pendiente(s)`);
  } else {
    evidenceLines.push("- Tareas: fuente no disponible temporalmente");
  }

  if (summary.lowGrades !== null) {
    if (summary.lowGrades > 0) evidenceLines.push(`- ${summary.lowGrades} nota(s) bajo 4.0`);
  } else {
    evidenceLines.push("- Calificaciones: fuente no disponible temporalmente");
  }

  if (summary.pendingGrades !== null && summary.pendingGrades > 0) {
    evidenceLines.push(`- ${summary.pendingGrades} nota(s) sin registrar`);
  }
  if (summary.absences !== null && summary.absences > 0) {
    evidenceLines.push(`- ${summary.absences} ausencia(s) detectada(s)`);
  }
  if (relatedQuestionIds.length > 0) {
    evidenceLines.push(`- ${relatedQuestionIds.length} pregunta(s) del banco disponible(s)`);
  }
  if (relatedResourceIds.length > 0) {
    evidenceLines.push(`- ${relatedResourceIds.length} recurso(s) pedagógico(s) disponible(s)`);
  }

  const evidenceSummaryText = evidenceLines.length > 0
    ? evidenceLines.join("\n")
    : "- Sin evidencia específica registrada en las fuentes disponibles";

  const alertTitles = evidence.alerts
    .slice(0, 3)
    .map((a) => `  • ${a.title}`)
    .join("\n");

  const taskTitles = evidence.tasks
    .slice(0, 3)
    .map((t) => `  • ${t.title}`)
    .join("\n");

  let studentAliasRecord = null;
  let studentRealName: string | null = null;
  let courseName: string | null = null;

  if (input.studentId || input.courseId) {
    const [studentRes, courseRes] = await Promise.all([
      input.studentId
        ? supabase.from("students").select("first_name, last_name").eq("id", input.studentId).single()
        : Promise.resolve(null),
      input.courseId
        ? supabase.from("courses").select("name").eq("id", input.courseId).single()
        : Promise.resolve(null),
    ]);

    studentRealName = studentRes?.data
      ? `${studentRes.data.first_name} ${studentRes.data.last_name || ""}`.trim()
      : null;
    courseName = courseRes?.data?.name || null;

    if (input.studentId) {
      const aliasMap = buildStudentAliasMap([
        {
          studentId: input.studentId,
          displayName: studentRealName,
          courseId: input.courseId,
          courseName: courseName,
        },
      ]);
      studentAliasRecord = aliasMap.records[0];
    }
  }

  const safePayload = buildAiSafePayload({
    studentAlias: studentAliasRecord,
    courseLabel: courseName,
    gradeLevel: input.level,
    subject: input.subject,
    observedLearningNeed: input.learningObjective,
    pedagogicalGoal: "Generar actividades de reforzamiento pedagógico",
    supportType: "reforzamiento",
    safetyLevel: "yellow",
    extraSafetyInstructions: [
      "No mencionar nombres reales de estudiantes.",
      "No incluir datos personales o familiares que puedan aparecer en la evidencia.",
      "Redacta las sugerencias para el estudiante seleccionado en lenguaje pedagógico."
    ],
  });

  assertAiSafePayloadHasNoTeacherOnlyFields(safePayload);

  const compactedPayload = compactSafeContext(safePayload).compacted;
  const serializedSafeContext = serializeAiSafePayloadForPrompt(compactedPayload);

  if (studentRealName && serializedSafeContext.includes(studentRealName)) {
    throw new Error("No se pudo construir un contexto seguro para IA. (Leak de identidad)");
  }
  if (input.studentId && serializedSafeContext.includes(input.studentId)) {
    throw new Error("No se pudo construir un contexto seguro para IA. (Leak de ID)");
  }

  const prompt = `Eres un asistente pedagógico de Profe A+. Tu tarea es generar una sugerencia de reforzamiento personalizada para un docente.

${serializedSafeContext}

Evidencia del sistema:
${evidenceSummaryText || "- Sin evidencia específica disponible aún"}
${alertTitles ? `\nAlertas detectadas:\n${alertTitles}` : ""}
${taskTitles ? `\nTareas pendientes:\n${taskTitles}` : ""}
${safeEvidenceContext ? `\nContexto adicional del docente:\n${safeEvidenceContext}` : ""}${
  evidence.status === "PARTIAL"
    ? `\n\nAVISO DE DISPONIBILIDAD DE DATOS:\nFuentes de evidencia no disponibles temporalmente: ${evidence.unavailableSources?.join(
        ", "
      )}. Algunas fuentes de datos no estuvieron disponibles; no afirmes ni infieras ausencia de dificultades o antecedentes a partir de fuentes no disponibles.`
    : ""
}

Instrucciones adicionales para este módulo:
- Propón un plan de reforzamiento concreto y realizable, basado en la evidencia disponible.
- Incluye un título descriptivo y un resumen claro.
- Propón entre 2 y 4 acciones específicas (qué debe hacer el docente o el estudiante).
- Si hay banco de preguntas o recursos disponibles, mencionarlo en la narrativa como sugerencia de uso.
- El lenguaje debe ser apropiado para docentes de educación básica/media.
- El output es un borrador editable por el docente.

Responde con un JSON válido siguiendo el esquema exacto.`;

  const { result: inserted } = await runWithAiCredits({
    userId: user.id,
    operationType: "generate_reinforcement_suggestion",
    legacyEventType: "generate_reinforcement_suggestion",
    mode: "standard",
    idempotencyKey: input.idempotencyKey,
    metadata: {
      module: "Seguimiento",
      section: "Apoyo a estudiantes",
      action: "reinforcement_suggestion",
    },
    execute: async (usageCtx) => {
      const aiResult = await runAiOperation({
        operationKey: "reinforcement.generate",
        usageContext: usageCtx,
        prompt: prompt,
        responseSchema: {
          type: "OBJECT",
          properties: {
            title: { type: "STRING" },
            summary: { type: "STRING" },
            ai_narrative: { type: "STRING" },
            suggested_actions: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  action: { type: "STRING" },
                  description: { type: "STRING" },
                },
                required: ["action", "description"],
              },
            },
          },
          required: ["title", "summary", "ai_narrative", "suggested_actions"],
        },
        safeContext: {
          kind: "ai_safe_context",
          safetyVersion: "1.0",
          sourceModule: "reinforcement",
          teacherReviewRequired: true,
          summary: prompt,
        },
        metadata: {
          userId: user.id,
          persistMetrics: true,
        },
      });

      let parsed: {
        title?: string;
        summary?: string;
        ai_narrative?: string;
        suggested_actions?: Array<{ action: string; description: string }>;
      } = {};
      try {
        parsed = JSON.parse(aiResult.text ?? "{}");
      } catch {
        const raw = aiResult.text ?? "";
        const fenceMatch = raw.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
        const candidate = fenceMatch ? fenceMatch[1].trim() : raw;
        const start = candidate.indexOf("{");
        const end = candidate.lastIndexOf("}");
        if (start !== -1 && end !== -1 && end > start) {
          try {
            parsed = JSON.parse(candidate.slice(start, end + 1));
          } catch {
            parsed = {};
          }
        }
      }

      const title =
        typeof parsed.title === "string" && parsed.title.trim() !== ""
          ? parsed.title.trim()
          : `Plan de Reforzamiento: ${input.subject || "General"}`;
      const summaryInfo = limitTextWithInfo(
        parsed.summary || "Actividades de reforzamiento pedagógico propuestas para el estudiante.",
        DATA_LIMITS.reinforcementSummary
      );
      const narrativeInfo = limitTextWithInfo(parsed.ai_narrative || "", DATA_LIMITS.reinforcementNarrative);

      const { data: saved, error: insertError } = await supabase
        .from("reinforcement_suggestions")
        .insert({
          user_id: user.id,
          course_id: input.courseId ?? null,
          student_id: input.studentId ?? null,
          evaluation_id: input.evaluationId ?? null,
          alert_id: input.alertId ?? null,
          title,
          summary: summaryInfo.value,
          ai_narrative: narrativeInfo.value,
          suggested_actions: compactArray(Array.isArray(parsed.suggested_actions) ? parsed.suggested_actions : [], DATA_LIMITS.reinforcementActionsCount),
          evidence_json: {
            summary: evidence.summary,
            alert_ids: evidence.alerts.slice(0, 5).map((a) => a.id),
            task_ids: evidence.tasks.slice(0, 5).map((t) => t.id),
            gradebook_ids: evidence.gradebook.slice(0, 5).map((g) => g.id),
          },
          recommended_question_ids: relatedQuestionIds,
          recommended_resource_ids: relatedResourceIds,
          subject: input.subject ?? null,
          level: input.level ?? null,
          learning_objective: input.learningObjective ?? null,
          source_type: "ai",
          status: "draft",
          metadata: mergeLimitNotices(null, [
            buildLimitNoticeMetadata(summaryInfo, "summary"),
            buildLimitNoticeMetadata(narrativeInfo, "ai_narrative"),
          ]),
        })
        .select("id, title")
        .single();

      if (insertError) throw new Error(insertError.message);
      return saved;
    },
  });

  revalidatePath("/app/reforzamiento");

  return { suggestion: inserted };
}

export async function updateReinforcementSuggestionStatus(id: string, status: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const valid = ["draft", "reviewed", "applied", "archived"];
  if (!valid.includes(status)) throw new Error("Estado inválido");

  const { error } = await supabase
    .from("reinforcement_suggestions")
    .update({ status })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/reforzamiento");
}

export async function updateReinforcementTeacherNotes(id: string, notes: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const { error } = await supabase
    .from("reinforcement_suggestions")
    .update({ teacher_notes: notes })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/reforzamiento");
}

export async function deleteReinforcementSuggestion(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const { error } = await supabase
    .from("reinforcement_suggestions")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/reforzamiento");
}
