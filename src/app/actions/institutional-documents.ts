"use server";

import { parseAiObject, requireAiText } from "@/lib/ai/output-validation";
import { evaluateDataAvailability, type DataAvailabilityStatus } from "@/lib/data-availability";

import { createClient } from "@/lib/supabase/server";
import { requireCurrentLegalAcceptance, isLegalAcceptanceRequiredError } from "@/lib/legal/server-legal-guard";
import { revalidatePath } from "next/cache";

import { runWithAiCredits } from "@/lib/ai-credit-guard";
import { assertTextWithinLimit, limitTextWithInfo, buildLimitNoticeMetadata, mergeLimitNotices, DATA_LIMITS } from "@/lib/data-limits";
import { runQualityCheck } from "./quality-checks";
import { buildInstitutionalDocumentAiSafeContext } from "@/lib/ai-safety/institutional-document-safe-context";

import { runAiOperation } from "@/lib/ai-orchestration";

// ─── TYPES ─────────────────────────────────────────────────────────────

export type InstitutionalDocumentType =
  | "utp_report"
  | "course_report"
  | "student_report"
  | "meeting_minutes"
  | "support_plan"
  | "alerts_followup"
  | "weekly_institutional_summary"
  | "evaluation_report"
  | "internal_communication"
  | "custom";

export type InstitutionalDocumentStatus = "draft" | "reviewed" | "approved" | "archived";

export type InstitutionalDocument = {
  id: string;
  user_id: string;
  course_id: string | null;
  student_id: string | null;
  evaluation_id: string | null;
  weekly_summary_id: string | null;
  reinforcement_suggestion_id: string | null;
  quality_check_id: string | null;
  document_type: InstitutionalDocumentType;
  title: string;
  objective: string | null;
  audience: string | null;
  source_context: Record<string, unknown>;
  content_md: string;
  improved_content_md: string | null;
  teacher_notes: string | null;
  status: InstitutionalDocumentStatus;
  risk_level: "low" | "medium" | "high";
  metadata: Record<string, unknown>;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
  courses?: { id: string; name: string } | null;
  students?: { id: string; first_name: string; last_name: string | null } | null;
};

export type InstitutionalDocumentContext = {
  status: DataAvailabilityStatus;
  unavailableSources: string[];
  warning?: string;
  courses: Record<string, unknown>[];
  students: Record<string, unknown>[];
  evaluations: Record<string, unknown>[];
  gradebook: Record<string, unknown>[];
  alerts: Record<string, unknown>[];
  tasks: Record<string, unknown>[];
  weeklySummaries: Record<string, unknown>[];
  reinforcementSuggestions: Record<string, unknown>[];
  resources: Record<string, unknown>[];
  questionBankItems: Record<string, unknown>[];
  qualityChecks: Record<string, unknown>[];
  summary: {
    status?: DataAvailabilityStatus;
    unavailableSources?: string[];
    coursesCount: number;
    studentsCount: number;
    evaluationsCount: number;
    alertsCount: number;
    pendingTasksCount: number;
    weeklySummariesCount: number;
    reinforcementCount: number;
    resourcesCount: number;
    questionsCount: number;
    qualityChecksCount: number;
    lowGradesCount: number;
  };
};

const VALID_STATUS = ["draft", "reviewed", "approved", "archived"] as const;

// ─── GETTERS ───────────────────────────────────────────────────────────

export async function getInstitutionalDocuments(filters?: {
  courseId?: string;
  studentId?: string;
  documentType?: string;
  status?: string;
}): Promise<InstitutionalDocument[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  let query = supabase
    .from("institutional_documents")
    .select("*, courses(id, name), students(id, first_name, last_name)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (filters?.courseId) query = query.eq("course_id", filters.courseId);
  if (filters?.studentId) query = query.eq("student_id", filters.studentId);
  if (filters?.documentType) query = query.eq("document_type", filters.documentType);
  if (filters?.status) query = query.eq("status", filters.status);
  else query = query.neq("status", "archived"); // Excluir archived por defecto

  const { data } = await query;
  return (data ?? []) as unknown as InstitutionalDocument[];
}

export async function getInstitutionalDocumentContext(input?: {
  courseId?: string | null;
  studentId?: string | null;
}): Promise<InstitutionalDocumentContext> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorized");
  }

  // Base queries
  let coursesQuery = supabase.from("courses").select("*").eq("user_id", user.id);
  let studentsQuery = supabase.from("students").select("*").eq("user_id", user.id);
  let evaluationsQuery = supabase.from("evaluations").select("*").eq("user_id", user.id).order("scheduled_date", { ascending: false }).limit(10);
  let gradebookQuery = supabase.from("gradebook_entries").select("*").eq("user_id", user.id);
  let alertsQuery = supabase.from("alerts").select("*").eq("user_id", user.id).eq("status", "open");
  const tasksQuery = supabase.from("teacher_tasks").select("*").eq("user_id", user.id).neq("status", "done");
  const weeklySummariesQuery = supabase.from("weekly_summaries").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(5);
  const reinforcementQuery = supabase.from("reinforcement_suggestions").select("*").eq("user_id", user.id);
  const resourcesQuery = supabase.from("teaching_resources").select("*").eq("user_id", user.id);
  const questionsQuery = supabase.from("question_bank_items").select("*").eq("user_id", user.id);
  let qualityChecksQuery = supabase.from("quality_checks").select("*").eq("user_id", user.id);

  if (input?.courseId) {
    coursesQuery = coursesQuery.eq("id", input.courseId);
    studentsQuery = studentsQuery.eq("course_id", input.courseId);
    evaluationsQuery = evaluationsQuery.eq("course_id", input.courseId);
    alertsQuery = alertsQuery.eq("course_id", input.courseId);
    // Gradebook entries depend on evaluations, but let's keep it simple and filter by user for counts.
    // If needed we can expand logic, but for now we get overall data or course specific data.
  }

  if (input?.studentId) {
    studentsQuery = studentsQuery.eq("id", input.studentId);
    gradebookQuery = gradebookQuery.eq("student_id", input.studentId);
    alertsQuery = alertsQuery.eq("student_id", input.studentId);
    qualityChecksQuery = qualityChecksQuery.eq("student_id", input.studentId);
  }

  const [
    coursesRes,
    studentsRes,
    evaluationsRes,
    gradebookRes,
    alertsRes,
    tasksRes,
    weeklySummariesRes,
    reinforcementRes,
    resourcesRes,
    questionsRes,
    qualityChecksRes,
  ] = await Promise.allSettled([
    coursesQuery,
    studentsQuery,
    evaluationsQuery,
    gradebookQuery,
    alertsQuery,
    tasksQuery,
    weeklySummariesQuery,
    reinforcementQuery,
    resourcesQuery,
    questionsQuery,
    qualityChecksQuery,
  ]);

  const requiredFailed: string[] = [];
  const optionalFailed: string[] = [];

  type SettledQueryPayload = { data?: Record<string, unknown>[] | null; error?: unknown };

  const inspectSettledQuery = (
    res: PromiseSettledResult<SettledQueryPayload>,
    sourceName: string,
    isRequired: boolean
  ): Record<string, unknown>[] | null => {
    if (res.status === "rejected" || res.value?.error) {
      if (isRequired) requiredFailed.push(sourceName);
      else optionalFailed.push(sourceName);
      return null;
    }
    return (res.value?.data ?? []) as Record<string, unknown>[];
  };

  const isCourseRequired = Boolean(input?.courseId);
  const isStudentRequired = Boolean(input?.studentId);

  const courses = inspectSettledQuery(coursesRes, "courses", isCourseRequired);
  const students = inspectSettledQuery(studentsRes, "students", isStudentRequired);
  const evaluations = inspectSettledQuery(evaluationsRes, "evaluations", false);
  const gradebook = inspectSettledQuery(gradebookRes, "gradebook", false);
  const alerts = inspectSettledQuery(alertsRes, "alerts", false);
  const tasks = inspectSettledQuery(tasksRes, "tasks", false);
  const weeklySummaries = inspectSettledQuery(weeklySummariesRes, "weekly_summaries", false);
  const reinforcementSuggestions = inspectSettledQuery(reinforcementRes, "reinforcement_suggestions", false);
  const resources = inspectSettledQuery(resourcesRes, "resources", false);
  const questionBankItems = inspectSettledQuery(questionsRes, "question_bank", false);
  const qualityChecks = inspectSettledQuery(qualityChecksRes, "quality_checks", false);

  const availability = evaluateDataAvailability({
    data: {
      courses: courses ?? [],
      students: students ?? [],
      evaluations: evaluations ?? [],
      gradebook: gradebook ?? [],
      alerts: alerts ?? [],
      tasks: tasks ?? [],
      weeklySummaries: weeklySummaries ?? [],
      reinforcementSuggestions: reinforcementSuggestions ?? [],
      resources: resources ?? [],
      questionBankItems: questionBankItems ?? [],
      qualityChecks: qualityChecks ?? [],
    },
    requiredFailed,
    optionalFailed,
  });

  const lowGradesCount = gradebook !== null
    ? gradebook.filter((g) => (g as Record<string, unknown>).grade !== null && parseFloat((g as Record<string, unknown>).grade as string) < 4.0).length
    : null;

  return {
    status: availability.status,
    unavailableSources: availability.unavailableSources,
    warning: availability.warning,
    courses: courses ?? [],
    students: students ?? [],
    evaluations: evaluations ?? [],
    gradebook: gradebook ?? [],
    alerts: alerts ?? [],
    tasks: tasks ?? [],
    weeklySummaries: weeklySummaries ?? [],
    reinforcementSuggestions: reinforcementSuggestions ?? [],
    resources: resources ?? [],
    questionBankItems: questionBankItems ?? [],
    qualityChecks: qualityChecks ?? [],
    summary: {
      status: availability.status,
      unavailableSources: availability.unavailableSources,
      coursesCount: courses !== null ? courses.length : 0,
      studentsCount: students !== null ? students.length : 0,
      evaluationsCount: evaluations !== null ? evaluations.length : 0,
      alertsCount: alerts !== null ? alerts.length : 0,
      pendingTasksCount: tasks !== null ? tasks.length : 0,
      weeklySummariesCount: weeklySummaries !== null ? weeklySummaries.length : 0,
      reinforcementCount: reinforcementSuggestions !== null ? reinforcementSuggestions.length : 0,
      resourcesCount: resources !== null ? resources.length : 0,
      questionsCount: questionBankItems !== null ? questionBankItems.length : 0,
      qualityChecksCount: qualityChecks !== null ? qualityChecks.length : 0,
      lowGradesCount: lowGradesCount !== null ? lowGradesCount : 0,
    },
  };
}

// ─── GENERATE WITH AI ──────────────────────────────────────────────────

export async function generateInstitutionalDocument(input: {
  documentType: InstitutionalDocumentType;
  courseId?: string | null;
  studentId?: string | null;
  objective?: string;
  audience?: string;
  additionalContext?: string;
  creditMode?: "ahorro" | "standard" | "completo";
  idempotencyKey?: string;
}) {
    try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      return { ok: false, error: (error as Error).message };
    }
    throw error;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  // Multi-tenant relational isolation checks
  if (input.courseId) {
    const { data: course, error: courseErr } = await supabase
      .from("courses")
      .select("id")
      .eq("id", input.courseId)
      .eq("user_id", user.id)
      .single();

    if (courseErr) {
      return {
        ok: false,
        error: "La información del curso no está disponible temporalmente.",
      };
    }

    if (!course) {
      throw new Error("El curso especificado no existe o no pertenece al usuario.");
    }
  }
  if (input.studentId) {
    const { data: student, error: studentErr } = await supabase
      .from("students")
      .select("id, course_id")
      .eq("id", input.studentId)
      .eq("user_id", user.id)
      .single();

    if (studentErr) {
      return {
        ok: false,
        error: "La información del estudiante no está disponible temporalmente.",
      };
    }

    if (!student) {
      throw new Error("El estudiante especificado no existe o no pertenece al usuario.");
    }
    if (input.courseId && student.course_id !== input.courseId) {
      throw new Error("El estudiante no pertenece al curso especificado.");
    }
  }

  // Context collection is read-only — runs before credit reservation so failures here cost nothing.
  const context = await getInstitutionalDocumentContext({
    courseId: input.courseId,
    studentId: input.studentId,
  });

  if (context.status === "UNAVAILABLE") {
    return {
      ok: false,
      error: "La información institucional requerida no está disponible temporalmente. Intente nuevamente más tarde.",
    };
  }

  const creditMode = input.creditMode ?? "standard";

  const modeSuffix =
    creditMode === "ahorro"
      ? "\n\nMODO AHORRO: Sé conciso. Redacta el documento de forma breve y directa, incluyendo solo los puntos esenciales."
      : creditMode === "completo"
      ? "\n\nMODO COMPLETO: Desarrolla el documento con exhaustividad. Incluye antecedentes, análisis detallado, conclusiones, recomendaciones y anexos si aplica."
      : "";

  const safeContext = buildInstitutionalDocumentAiSafeContext({
    documentType: input.documentType,
    objective: input.objective,
    audience: input.audience,
    additionalContext: input.additionalContext,
    courseSummary: context.summary,
  });

  if (safeContext.blocked) {
    return { ok: false, error: safeContext.teacherMessage || "Datos sensibles detectados." };
  }

  const prompt = `Eres un asistente experto para docentes e instituciones escolares (UTP, directivos, profesores).
Tu tarea es generar un documento institucional formal, profesional y claro, utilizando el contexto proporcionado.

${safeContext.safePromptContext}

CONTEXTO REAL DEL SISTEMA (Datos del curso/alumno, solo números agregados):
${JSON.stringify(context.summary, null, 2)}
(Usa estos números de forma general para justificar tus puntos si es relevante).${
  context.status === "PARTIAL"
    ? `\n\nAVISO DE DISPONIBILIDAD DE DATOS:\nFuentes de datos no disponibles: ${context.unavailableSources.join(
        ", "
      )}. Algunas fuentes de información no estuvieron disponibles; no afirmes ni infieras ausencia de antecedentes o dificultades a partir de datos no disponibles.`
    : ""
}

INSTRUCCIONES ADICIONALES:
1. Redacta el contenido en formato Markdown (\`content_md\`).
2. Elige un \`title\` adecuado y formal.
3. Agrega breves \`teacher_notes\` con sugerencias para el docente sobre cómo usar o presentar este documento.
4. Evalúa el \`risk_level\` ('low', 'medium', 'high') dependiendo de la sensibilidad del documento.

REGLAS ESTRICTAS:
- No reemplaces el criterio del docente.
- Lenguaje formal, profesional, empático y pedagógico profesional.
- No diagnostiques clínicamente a estudiantes.
- No incluyas nombres completos reales si no se te dan explícitamente; usa placeholders si es necesario.
- Del sistema solo recibes cantidades: no conoces nombres, fechas, estados ni resultados de evaluaciones, reforzamientos u otros registros. No los inventes ni los supongas. Si el documento los necesita y el docente no los escribió, deja un espacio para completar, como [nombre de la evaluación] o [fecha].
- Tampoco agregues hechos a lo que escribió el docente: asistentes, actividades realizadas, temas conversados, acuerdos, compromisos, próximos pasos ni responsables. Si el documento los pide, deja un espacio para completar entre corchetes; tus sugerencias van solo en \`teacher_notes\`.
- En un documento sobre algo que ya ocurrió (un acta o un informe), no escribas como tratado, presentado o acordado nada que el docente no haya escrito: tampoco en el temario, la tabla, el objetivo, la introducción ni el cierre. Usa espacios como [tema 1], [desarrollo del tema 1] o [acuerdo], y no agregues saludos ni calificativos como "ordinaria".

Devuelve estrictamente un JSON válido con esta estructura:
{
  "title": "string",
  "objective": "string",
  "audience": "string",
  "content_md": "string (markdown content)",
  "teacher_notes": "string",
  "risk_level": "low|medium|high"
}${modeSuffix}`;

  let blocked = false;
  const run = runWithAiCredits({
    userId: user.id,
    operationType: "generate_institutional_document",
    legacyEventType: "generate_institutional_document",
    mode: creditMode,
    idempotencyKey: input.idempotencyKey,
    metadata: {
      module: "Materiales",
      section: "Documentos escolares",
      action: "institutional_document",
    },
    execute: async (usageCtx) => {
      const aiResult = await runAiOperation({
        operationKey: "institutional_documents.generate",
        usageContext: usageCtx,
        prompt: prompt,
        responseSchema: {
          type: "OBJECT",
          properties: {
            title: { type: "STRING" },
            objective: { type: "STRING" },
            audience: { type: "STRING" },
            content_md: { type: "STRING" },
            teacher_notes: { type: "STRING" },
            risk_level: { type: "STRING" },
          },
          required: ["title", "objective", "audience", "content_md", "teacher_notes", "risk_level"],
        },
        safeContext: {
          kind: "ai_safe_context",
          safetyVersion: "1.0",
          sourceModule: "institutional_documents",
          teacherReviewRequired: true,
          summary: prompt,
        },
        metadata: {
          userId: user.id,
          persistMetrics: true,
        },
      });

      // Sin respuesta utilizable (política o proveedor): no hay nada que guardar.
      if (!aiResult.ok && !aiResult.text) {
        blocked = true;
        throw new Error("AI_OPERATION_UNAVAILABLE");
      }

      let parsed;
      try {
        const output = parseAiObject(aiResult.text);
        requireAiText(output, "title", "content_md");
        parsed = output as Record<string, string>;
      } catch (error) {
        // Mismo aviso que cuando la IA no responde: no hay nada que guardar.
        blocked = true;
        throw error;
      }

      const validRiskLevels = ["low", "medium", "high"];
      const riskLevel = validRiskLevels.includes(parsed.risk_level) ? parsed.risk_level : "medium";

      const contentInfo = limitTextWithInfo(parsed.content_md, DATA_LIMITS.institutionalDocumentContent);
      const notesInfo = limitTextWithInfo(parsed.teacher_notes, DATA_LIMITS.institutionalDocumentTeacherNotes);

      const { data: saved, error: insertError } = await supabase
        .from("institutional_documents")
        .insert({
          user_id: user.id,
          document_type: input.documentType,
          course_id: input.courseId ?? null,
          student_id: input.studentId ?? null,
          title: parsed.title,
          objective: parsed.objective,
          audience: parsed.audience,
          content_md: contentInfo.value,
          teacher_notes: notesInfo.value || null,
          risk_level: riskLevel,
          source_context: { summary: context.summary, additional: input.additionalContext },
          metadata: mergeLimitNotices(null, [
            buildLimitNoticeMetadata(contentInfo, "content_md"),
            buildLimitNoticeMetadata(notesInfo, "teacher_notes"),
          ]),
          status: "draft",
        })
        .select("id")
        .single();

      if (insertError) throw new Error(insertError.message);

      return saved;
    },
  });

  let inserted;
  try {
    ({ result: inserted } = await run);
  } catch (error) {
    if (!blocked) throw error;
    return {
      ok: false,
      error: "No se pudo generar el documento con IA. Intenta de nuevo o usa \"Redactar Manualmente\".",
    };
  }

  revalidatePath("/app/documentos-institucionales");

  return { document: inserted };
}

// ─── MANUAL CREATION ───────────────────────────────────────────────────

export async function createManualInstitutionalDocument(formData: FormData) {
    try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      return { ok: false, error: (error as Error).message };
    }
    throw error;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const documentType = formData.get("document_type") as InstitutionalDocumentType;
  const title = formData.get("title") as string;
  const objective = formData.get("objective") as string;
  const audience = formData.get("audience") as string;
  const contentMd = formData.get("content_md") as string;
  const teacherNotes = formData.get("teacher_notes") as string;
  const courseId = formData.get("course_id") as string;

  if (!documentType || !title || !contentMd) {
    throw new Error("Faltan campos obligatorios");
  }
  assertTextWithinLimit(contentMd, DATA_LIMITS.institutionalDocumentContent);
  assertTextWithinLimit(teacherNotes || null, DATA_LIMITS.institutionalDocumentTeacherNotes);

  const { error } = await supabase.from("institutional_documents").insert({
    user_id: user.id,
    document_type: documentType,
    title,
    objective: objective || null,
    audience: audience || null,
    content_md: contentMd,
    teacher_notes: teacherNotes || null,
    course_id: courseId || null,
    status: "draft",
    risk_level: "medium", // default
  });

  if (error) throw new Error(error.message);

  revalidatePath("/app/documentos-institucionales");
  return { success: true };
}

// ─── UPDATES & DELETES ─────────────────────────────────────────────────

export async function updateInstitutionalDocumentStatus(id: string, status: InstitutionalDocumentStatus) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  if (!(VALID_STATUS as readonly string[]).includes(status)) {
    throw new Error("Estado inválido");
  }

  const updates: Record<string, unknown> = { status };

  if (status === "approved") {
    updates.approved_at = new Date().toISOString();
  }

  const { error } = await supabase
    .from("institutional_documents")
    .update(updates)
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/documentos-institucionales");
}

export async function updateInstitutionalDocumentContent(id: string, content_md: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");
  assertTextWithinLimit(content_md, DATA_LIMITS.institutionalDocumentContent);

  const { error } = await supabase
    .from("institutional_documents")
    .update({ content_md })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/documentos-institucionales");
}

export async function deleteInstitutionalDocument(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const { error } = await supabase
    .from("institutional_documents")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/documentos-institucionales");
}

// ─── QUALITY CHECK INTEGRATION ─────────────────────────────────────────

export async function runQualityCheckForInstitutionalDocument(
  id: string,
  options?: { idempotencyKey?: string }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  // Leer documento propio
  const { data: doc, error: docError } = await supabase
    .from("institutional_documents")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (docError || !doc) {
    throw new Error("Documento no encontrado o sin acceso");
  }

  // Ejecutar el Quality Check como "custom"
  const qcResult = await runQualityCheck({
    title: `Revisión: ${doc.title}`,
    originalText: doc.content_md,
    contextText: `Documento institucional: ${doc.document_type}`,
    sourceType: "custom",
    sourceId: null, // Lo guardamos en metadata para evitar problemas con la FK (source_id is UUID, but logic wise we avoid strict relation if needed, though here we could put it in sourceId but to be safe and follow prompt we put in metadata)
    courseId: doc.course_id,
    studentId: doc.student_id,
    idempotencyKey: options?.idempotencyKey,
  });

  const qcId = qcResult.check.id;

  // Actualizar el quality_check en su metadata y vincularlo en la tabla institucional
  await supabase
    .from("quality_checks")
    .update({
      metadata: { institutionalDocumentId: id, documentType: doc.document_type },
    })
    .eq("id", qcId);

  const { error: updateError } = await supabase
    .from("institutional_documents")
    .update({ quality_check_id: qcId })
    .eq("id", id)
    .eq("user_id", user.id);

  if (updateError) throw new Error(updateError.message);

  revalidatePath("/app/documentos-institucionales");

  return qcResult;
}
