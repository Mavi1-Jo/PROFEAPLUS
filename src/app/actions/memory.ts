"use server";

import { aiResponseText, parseAiObject, requireAiAnyField } from "@/lib/ai/output-validation";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { runAiOperation, type AiOrchestrationRequest, type AiOperationResult } from "../../lib/ai-orchestration";
import { runWithProfeaUsage } from "../../lib/profea-usage";
import { buildMemoryAiSafeContext } from "../../lib/ai-safety/memory-safe-context";
import { requireCurrentLegalAcceptance } from "../../lib/legal/server-legal-guard";
import { z } from "zod";
import {
  mapUserFacingError,
  safeErrorInfo,
} from "../../lib/ai/user-facing-error";

const _memoryDeps = {
  requireCurrentLegalAcceptance,
  createClient: () => createClient(),
  runWithProfeaUsage,
  runAiOperation,
  buildMemoryAiSafeContext,
  getStudentHistory: (studentId: string, client?: unknown, user?: unknown) => getStudentHistory(studentId, client, user),
  listStudentMemories: async (filters?: { studentId?: string; status?: string }) => {
    try {
      const { listStudentMemories } = await import("./memory-persistence");
      return await listStudentMemories(filters);
    } catch {
      return { ok: true, data: [] };
    }
  },
  saveStudentMemory: async (
    studentId: string,
    contentJson: Record<string, unknown>,
    sourceRefsJson?: Record<string, unknown> | null,
  ) => {
    try {
      return await saveStudentMemory(studentId, contentJson, sourceRefsJson);
    } catch {
      return { success: true };
    }
  },
  approveStudentMemory: async (id: string) => {
    try {
      const { approveStudentMemory } = await import("./memory-persistence");
      return await approveStudentMemory(id);
    } catch (err) {
      return { ok: false, error: { code: "SERVER_ERROR", message: (err as Error).message || "Error" } };
    }
  },
  updateStudentMemoryDraft: async (id: string, input: unknown) => {
    try {
      const { updateStudentMemoryDraft } = await import("./memory-persistence");
      return await updateStudentMemoryDraft(id, input);
    } catch (err) {
      return { ok: false, error: { code: "SERVER_ERROR", message: (err as Error).message || "Error" } };
    }
  },
  createStudentMemoryDraft: async (input: unknown) => {
    try {
      const { createStudentMemoryDraft } = await import("./memory-persistence");
      return await createStudentMemoryDraft(input);
    } catch (err) {
      return { ok: false, error: { code: "SERVER_ERROR", message: (err as Error).message || "Error" } };
    }
  },
};

export async function __setMemoryDeps(
  mocks: Partial<typeof _memoryDeps> & {
    runAiGateway?: (req: never) => Promise<{ result?: { text?: string }; text?: string } | unknown>;
  }
) {
  if (mocks.runAiGateway && !mocks.runAiOperation) {
    const gwMock = mocks.runAiGateway as (req: unknown) => Promise<{ result?: { text?: string }; text?: string }>;
    mocks.runAiOperation = (async <TOutput = unknown>(input: AiOrchestrationRequest<TOutput>): Promise<AiOperationResult<TOutput>> => {
      const gwRes = await gwMock(input);
      const text = gwRes?.result?.text ?? gwRes?.text;
      return {
        ok: true,
        dryRun: false,
        text,
        output: text as unknown as TOutput,
        trace: { executedSteps: [{ name: "provider", status: "completed" }] },
      } as unknown as AiOperationResult<TOutput>;
    }) as typeof _memoryDeps.runAiOperation;
  }
  Object.assign(_memoryDeps, mocks);
}

export type MemoryEvidenceKind = "fact" | "provisional_context";

export type MemoryEvidenceItem = {
  kind: MemoryEvidenceKind;
  type: StudentHistoryEvent["type"];
  occurredAt: string;
  status: string;
  title: string;
  summary: string;
  score?: number;
  gradeNumeric?: number;
};

export type SafeSourceReference = {
  type: StudentHistoryEvent["type"];
  sourceId: string;
  occurredAt: string;
  title: string;
};

export type MemoryEvidenceSelection = {
  providerEvidence: MemoryEvidenceItem[];
  sourceReferences: SafeSourceReference[];
};

export async function filterMemoryEligibleEvidence(
  events: readonly StudentHistoryEvent[],
): Promise<MemoryEvidenceSelection> {
  const providerEvidence: MemoryEvidenceItem[] = [];
  const sourceReferences: SafeSourceReference[] = [];

  for (const event of events) {
    let eligible = false;
    let kind: MemoryEvidenceKind = "fact";

    if (event.type === "message") {
      if (event.status === "sent") {
        eligible = true;
        kind = "fact";
      }
    } else if (event.type === "report") {
      if (event.status === "approved") {
        eligible = true;
        kind = "fact";
      } else if (event.status === "draft") {
        eligible = true;
        kind = "provisional_context";
      }
    } else if (event.type === "assessment") {
      if (event.status === "published") {
        eligible = true;
        kind = "fact";
      } else if (event.status === "approved") {
        eligible = true;
        kind = "fact";
      } else if (event.status === "submitted") {
        eligible = true;
        kind = "provisional_context";
      }
    }

    if (eligible) {
      providerEvidence.push({
        kind,
        type: event.type,
        occurredAt: event.occurredAt,
        status: event.status,
        title: event.title,
        summary: event.summary,
        score: event.gradeNumeric,
        gradeNumeric: event.gradeNumeric,
      });

      sourceReferences.push({
        type: event.type,
        sourceId: event.sourceId,
        occurredAt: event.occurredAt,
        title: event.title,
      });
    }
  }

  return { providerEvidence, sourceReferences };
}

export async function generateStudentMemory(
  studentIdOrInput: string | { studentId: string; courseId: string; mode?: "rapido" | "recomendado" | "avanzado"; idempotencyKey?: string },
  legacyCourseId?: string,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _legacyHistory?: Record<string, unknown>,
  options?: { idempotencyKey?: string },
) {
  try {
    let studentId = "";
    let courseId = "";
    let idempotencyKey: string | undefined;

    if (typeof studentIdOrInput === "object" && studentIdOrInput !== null) {
      studentId = studentIdOrInput.studentId || "";
      courseId = studentIdOrInput.courseId || "";
      idempotencyKey = studentIdOrInput.idempotencyKey;
    } else {
      studentId = studentIdOrInput || "";
      courseId = legacyCourseId || "";
      idempotencyKey = options?.idempotencyKey;
    }

    await _memoryDeps.requireCurrentLegalAcceptance();

    const supabase = await _memoryDeps.createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      throw new Error("No autorizado. Inicia sesión.");
    }

    if (!studentId || !courseId) {
      throw new Error("El estudiante no fue encontrado o no pertenece a este curso.");
    }

    // 1. Verify course and student ownership
    const { data: course } = await supabase
      .from("courses")
      .select("name, level")
      .eq("id", courseId)
      .single();

    if (!course) {
      throw new Error("El curso no fue encontrado.");
    }

    const { data: student } = await supabase
      .from("students")
      .select("first_name, last_name, notes")
      .eq("id", studentId)
      .eq("course_id", courseId)
      .eq("user_id", user.id)
      .single();

    if (!student) {
      throw new Error("El estudiante no fue encontrado o no pertenece a este curso.");
    }

    // 2. Load server-side canonical student history
    const historyRes = await _memoryDeps.getStudentHistory(studentId, supabase, user);
    if (!historyRes || !historyRes.success || !historyRes.events) {
      throw new Error("No se pudo cargar la evidencia pedagógica.");
    }
    const events = historyRes.events;

    // 3. Filter eligible pedagogical evidence
    const { providerEvidence, sourceReferences } = await filterMemoryEligibleEvidence(events);

    // PROFEA-276: sin antecedentes no se inventa historial; solo las notas del docente permiten un borrador.
    // Se devuelve como dato porque en producción Next oculta el texto de los errores lanzados.
    if (providerEvidence.length === 0 && !student.notes?.trim()) {
      return {
        error:
          "Aún no hay evidencia suficiente para generar una memoria pedagógica. Registra una evaluación, un informe, una comunicación o una observación del estudiante.",
      };
    }

    // Check if an approved memory already exists for this student
    const existingApproved = await _memoryDeps.listStudentMemories({ studentId, status: "approved" });
    if (existingApproved.ok && existingApproved.data && existingApproved.data.length > 0) {
      throw new Error("No se puede sobrescribir una memoria pedagógica que ya ha sido aprobada.");
    }

    const { data: styleProfile } = await supabase
      .from("style_profiles")
      .select("style_summary")
      .eq("user_id", user.id)
      .eq("status", "active")
      .single();

    const styleTone =
      (styleProfile?.style_summary as { tone?: string } | null)?.tone ??
      "profesional y empático";

    const { safePromptContext } = _memoryDeps.buildMemoryAiSafeContext({
      studentFirstName: student?.first_name || "",
      studentLastName: student?.last_name || "",
      studentId,
      courseName: course?.name || "No especificado",
      studentNotes: student?.notes || "Ninguna.",
      history: providerEvidence as unknown as Record<string, unknown>,
      styleTone,
    });

    const response = await _memoryDeps.runWithProfeaUsage({
      userId: user.id,
      operationType: "memory",
      legacyEventType: "generate_memory",
      idempotencyKey,
      metadata: { student_id: studentId },
      execute: async (usageCtx) => {
        const aiResponse = await _memoryDeps.runAiOperation({
          operationKey: "memory.generate",
          usageContext: usageCtx,
          prompt: safePromptContext,
          temperature: 0.7,
          responseSchema: {
            type: "OBJECT",
            properties: {
              strengths: {
                type: "ARRAY",
                items: { type: "STRING" },
                description:
                  "Fortalezas identificadas basadas en la evidencia del historial",
              },
              improvements: {
                type: "ARRAY",
                items: { type: "STRING" },
                description: "Áreas que necesitan trabajo o mejora",
              },
              evolution: {
                type: "STRING",
                description:
                  "Párrafo resumen empático y profesional de la evolución general del alumno",
              },
              action_plan: {
                type: "STRING",
                description:
                  "Plan de acción o sugerencia concreta para el profesor",
              },
            },
            required: ["strengths", "improvements", "evolution", "action_plan"],
          },
          safeContext: {
            kind: "ai_safe_context",
            safetyVersion: "1.0",
            sourceModule: "students",
            teacherReviewRequired: true,
            summary: safePromptContext,
          },
          metadata: {
            userId: user.id,
            persistMetrics: true,
          },
        });
        // PROFEA-673: se valida aquí para que una respuesta inservible no cuente como uso.
        requireAiAnyField(parseAiObject(aiResponseText(aiResponse)), "strengths", "improvements", "evolution", "action_plan");
        return aiResponse;
      },
    });

    const parsedContent = parseAiObject(aiResponseText(response));

    // Auto-save generated draft with safe_source_references
    await _memoryDeps.saveStudentMemory(studentId, parsedContent, { references: sourceReferences });

    return parsedContent;
  } catch (error) {
    if (error instanceof Error && (
      error.message === "No autorizado." ||
      error.message === "No autorizado. Inicia sesión." ||
      error.message === "El curso no fue encontrado." ||
      error.message === "El estudiante no fue encontrado o no pertenece a este curso." ||
      error.message === "No se encontró el estudiante." ||
      error.message === "No se pudo cargar la evidencia pedagógica." ||
      error.message === "Aún no hay evidencia suficiente para generar una memoria pedagógica." ||
      error.message === "No se puede sobrescribir una memoria pedagógica que ya ha sido aprobada."
    )) {
      throw error;
    }
    console.error("[MEMORY_GENERATION_ERROR]", safeErrorInfo(error));
    throw new Error(mapUserFacingError(error));
  }
}

export type StudentHistoryEventType =
  | "message"
  | "report"
  | "assessment";

export type StudentHistoryEventStatus =
  | "draft"
  | "sent"
  | "approved"
  | "archived"
  | "submitted"
  | "missing"
  | "late"
  | "reviewed"
  | "graded"
  | "published";

export type StudentHistoryEvent = {
  id: string;
  type: StudentHistoryEventType;
  sourceId: string;
  occurredAt: string;
  /** PROFEA-278: última modificación del registro; `occurredAt` es cuándo ocurrió. */
  changedAt?: string;
  title: string;
  summary: string;
  status: StudentHistoryEventStatus;
  evaluationId?: string;
  score?: number;
  gradeNumeric?: number;
};

export type StudentHistoryResult =
  | {
      success: true;
      events: StudentHistoryEvent[];
      documents: StudentHistoryEvent[];
      assessments: StudentHistoryEvent[];
      messages: StudentHistoryEvent[];
    }
  | {
      success: false;
      error: string;
      notFound?: boolean;
    };

export async function getStudentHistory(studentId: string, client?: unknown, existingUser?: unknown): Promise<StudentHistoryResult> {
  try {
    const supabase = (client as Awaited<ReturnType<typeof createClient>>) || (await _memoryDeps.createClient());
    let user = existingUser as { id: string } | undefined;
    if (!user) {
      const authRes = await supabase.auth.getUser();
      user = authRes.data?.user ?? undefined;
    }

    if (!user) {
      return { success: false, error: "No autorizado." };
    }

    if (!studentId || !z.string().uuid().safeParse(studentId).success) {
      return { success: false, error: "No se encontró el estudiante.", notFound: true };
    }

    // Verify student ownership and existence
    const { data: student, error: studentError } = await supabase
      .from("students")
      .select("id, course_id, user_id")
      .eq("id", studentId)
      .eq("user_id", user.id)
      .single();

    if (studentError || !student) {
      return { success: false, error: "No se encontró el estudiante.", notFound: true };
    }

    // 1. Fetch messages
    const msgsPromise = supabase
      .from("messages")
      .select("id, message_type, tone, created_at")
      .eq("student_id", studentId)
      .eq("user_id", user.id);

    // 2. Fetch pedagogical reports
    const reportsPromise = supabase
      .from("pedagogical_reports")
      .select("id, title, report_type, status, created_at, updated_at")
      .eq("student_id", studentId)
      .eq("user_id", user.id);

    // 3. Fetch submissions, gradebook entries, grading records
    const subsPromise = supabase
      .from("assessment_submissions")
      .select("id, evaluation_id, evaluation_student_id, submission_status, submitted_at, grade_numeric, created_at, updated_at")
      .eq("student_id", studentId)
      .eq("user_id", user.id);

    const gbPromise = supabase
      .from("gradebook_entries")
      .select("id, evaluation_id, evaluation_student_id, grade_numeric, status, published_at, created_at, updated_at")
      .eq("student_id", studentId)
      .eq("user_id", user.id);

    const recPromise = supabase
      .from("grading_records")
      .select("id, evaluation_id, approved_score, status, approved_at, created_at, updated_at")
      .eq("student_id", studentId)
      .eq("user_id", user.id);

    const [msgsRes, reportsRes, subsRes, gbRes, recRes] = await Promise.all([
      msgsPromise,
      reportsPromise,
      subsPromise,
      gbPromise,
      recPromise,
    ]);

    if (msgsRes.error) throw msgsRes.error;
    if (reportsRes.error) throw reportsRes.error;
    if (subsRes.error) throw subsRes.error;
    if (gbRes.error) throw gbRes.error;
    if (recRes.error) throw recRes.error;

    const events: StudentHistoryEvent[] = [];

    // Map messages
    for (const msg of (msgsRes.data as Array<Record<string, unknown>> || [])) {
      events.push({
        id: `msg-${msg.id}`,
        type: "message",
        sourceId: msg.id as string,
        occurredAt: msg.created_at as string,
        title: "Comunicación con Apoderado",
        summary: `${msg.message_type || "Mensaje"} • Tono ${msg.tone || "Profesional"}`,
        status: "sent",
      });
    }

    // Map reports
    for (const report of (reportsRes.data as Array<Record<string, unknown>> || [])) {
      events.push({
        id: `rep-${report.id}`,
        type: "report",
        sourceId: report.id as string,
        occurredAt: (report.created_at || report.updated_at) as string,
        changedAt: (report.updated_at as string | null) ?? undefined,
        title: (report.title || "Informe Pedagógico") as string,
        summary: `Informe (${report.report_type || "General"})`,
        status: ((report.status as string) || "draft") as StudentHistoryEventStatus,
      });
    }

    // Map assessments (deduplicated by evaluation_id)
    const subsData = (subsRes.data as Array<Record<string, unknown>> || []);
    const gbData = (gbRes.data as Array<Record<string, unknown>> || []);
    const recData = (recRes.data as Array<Record<string, unknown>> || []);

    const evalIds = Array.from(
      new Set([
        ...subsData.map((s) => s.evaluation_id as string),
        ...gbData.map((g) => g.evaluation_id as string),
        ...recData.map((r) => r.evaluation_id as string),
      ].filter(Boolean))
    );

    let evalMap = new Map<string, string>();
    if (evalIds.length > 0) {
      const evalsRes = await supabase
        .from("evaluations")
        .select("id, title")
        .in("id", evalIds)
        .eq("user_id", user.id);
      if (evalsRes.data) {
        evalMap = new Map((evalsRes.data as Array<{ id: string; title: string }>).map((e) => [e.id, e.title]));
      }
    }

    const subByEval = new Map<string, Record<string, unknown>>(subsData.map((s) => [s.evaluation_id as string, s]));
    const gbByEval = new Map<string, Record<string, unknown>>(gbData.map((g) => [g.evaluation_id as string, g]));
    const recByEval = new Map<string, Record<string, unknown>>(recData.map((r) => [r.evaluation_id as string, r]));

    for (const evalId of evalIds) {
      const sub = subByEval.get(evalId);
      const gb = gbByEval.get(evalId);
      const rec = recByEval.get(evalId);

      const title = evalMap.get(evalId) || "Evaluación";
      const sourceId = gb?.id || rec?.id || sub?.id || evalId;

      let gradeNumeric: number | undefined;
      let status: StudentHistoryEventStatus = "submitted";

      if (gb && gb.status === "published") {
        status = "published";
        gradeNumeric = (gb.grade_numeric as number | null | undefined) ?? undefined;
      } else if (rec && rec.status === "approved") {
        status = "approved";
        gradeNumeric = (rec.approved_score as number | null | undefined) ?? undefined;
      } else if (sub) {
        status = ((sub.submission_status as string) || "submitted") as StudentHistoryEventStatus;
        gradeNumeric = (sub.grade_numeric as number | null | undefined) ?? undefined;
      }

      const occurredAt =
        (gb?.published_at as string) ||
        (rec?.approved_at as string) ||
        (sub?.submitted_at as string) ||
        (sub?.created_at as string) ||
        (gb?.created_at as string) ||
        (rec?.created_at as string) ||
        new Date().toISOString();

      let summary = "Evaluación del alumno";
      if (status === "published" && gradeNumeric != null) {
        summary = `Nota publicada en libro de notas: ${gradeNumeric}`;
      } else if (status === "approved" && gradeNumeric != null) {
        summary = `Corrección aprobada por docente: ${gradeNumeric}`;
      } else if (sub?.submission_status) {
        summary = `Entrega registrada: ${sub.submission_status}`;
      }

      events.push({
        id: `eval-${evalId}`,
        type: "assessment",
        sourceId: sourceId as string,
        evaluationId: evalId,
        occurredAt: occurredAt as string,
        changedAt: [gb?.updated_at, rec?.updated_at, sub?.updated_at]
          .filter((value): value is string => typeof value === "string")
          .sort((x, y) => Date.parse(y) - Date.parse(x))[0],
        title,
        summary,
        status,
        gradeNumeric,
      });
    }

    // Sort deterministically: occurredAt DESC, type ASC, sourceId ASC
    events.sort((a, b) => {
      const dateA = new Date(a.occurredAt).getTime();
      const dateB = new Date(b.occurredAt).getTime();
      if (dateA !== dateB) return dateB - dateA;
      if (a.type !== b.type) return a.type.localeCompare(b.type);
      return a.sourceId.localeCompare(b.sourceId);
    });

    const docs = events.filter((e) => e.type === "report");
    const assmts = events.filter((e) => e.type === "assessment");
    const msgs = events.filter((e) => e.type === "message");

    return {
      success: true,
      events,
      documents: docs,
      assessments: assmts,
      messages: msgs,
    };
  } catch (err) {
    console.error("[GET_STUDENT_HISTORY_ERROR]", mapUserFacingError(err));
    return {
      success: false,
      error: "No se pudo cargar el historial. Inténtalo nuevamente.",
    };
  }
}

export async function getApprovedStudentMemory(studentId: string) {
  const result = await _memoryDeps.listStudentMemories({ studentId, status: "approved" });
  if (!result.ok) {
    const errorMsg = "error" in result && result.error ? (result.error as { message?: string }).message : undefined;
    throw new Error(errorMsg || "Error al consultar la memoria.");
  }

  const memories = result.data;
  if (!memories || memories.length === 0) return null;
  const memory = memories[0];

  let parsedContent: Record<string, unknown> | undefined;
  const rawContent = (memory as unknown as Record<string, unknown>).content_json ?? (memory as unknown as Record<string, unknown>).ai_draft;
  if (rawContent) {
    if (typeof rawContent === "object" && rawContent !== null) {
      parsedContent = rawContent as Record<string, unknown>;
    } else if (typeof rawContent === "string") {
      try {
        parsedContent = JSON.parse(rawContent);
      } catch {
        // ignore
      }
    }
  }

  return {
    ...(memory as unknown as Record<string, unknown>),
    id: memory.id,
    user_id: memory.user_id,
    student_id: memory.student_id,
    status: memory.status,
    created_at: memory.created_at,
    updated_at: memory.updated_at,
    content_json: parsedContent,
  };
}

export async function getDraftStudentMemory(studentId: string) {
  const result = await _memoryDeps.listStudentMemories({ studentId, status: "draft" });
  if (!result.ok) {
    const errorMsg = "error" in result && result.error ? (result.error as { message?: string }).message : undefined;
    throw new Error(errorMsg || "Error al consultar el borrador de memoria.");
  }

  const memories = result.data;
  if (!memories || memories.length === 0) return null;
  const memory = memories[0];

  let parsedContent: Record<string, unknown> | undefined;
  const rawContent = (memory as unknown as Record<string, unknown>).content_json ?? (memory as unknown as Record<string, unknown>).ai_draft;
  if (rawContent) {
    if (typeof rawContent === "object" && rawContent !== null) {
      parsedContent = rawContent as Record<string, unknown>;
    } else if (typeof rawContent === "string") {
      try {
        parsedContent = JSON.parse(rawContent);
      } catch {
        // ignore
      }
    }
  }

  return {
    ...(memory as unknown as Record<string, unknown>),
    id: memory.id,
    user_id: memory.user_id,
    student_id: memory.student_id,
    status: memory.status,
    created_at: memory.created_at,
    updated_at: memory.updated_at,
    content_json: parsedContent,
  };
}

export async function getStudentMemory(studentId: string) {
  const approved = await getApprovedStudentMemory(studentId);
  if (approved) return approved;
  return getDraftStudentMemory(studentId);
}

export async function saveStudentMemory(
  studentId: string,
  contentJson: Record<string, unknown>,
  sourceRefsJson?: Record<string, unknown> | null,
): Promise<{ success: true; id?: string }> {
  const result = await _memoryDeps.createStudentMemoryDraft({
    studentId,
    contentJson,
    sourceRefsJson: sourceRefsJson ?? null,
    teacherEditedContent: typeof contentJson === "object" ? JSON.stringify(contentJson) : String(contentJson),
  });

  if (!result.ok) {
    const errorObj = "error" in result ? result.error : undefined;
    throw new Error((errorObj as { message?: string })?.message || "Error al guardar borrador.");
  }

  try {
    revalidatePath("/app/cursos", "layout");
  } catch {
    // ignore outside server request context
  }
  return { success: true, id: (result as { ok: true; data: { id: string } }).data.id };
}

export async function updateMemoryDraft(
  id: string,
  teacherEditedContent: string
): Promise<{ success: true }> {
  try {
    if (!id || typeof id !== "string") {
      throw new Error("ID inválido");
    }
    const result = await _memoryDeps.updateStudentMemoryDraft(id, { teacherEditedContent });
    if (!result.ok) {
      if (result.error.code === "UNAUTHENTICATED") {
        throw new Error("No autorizado.");
      }
      if (result.error.code === "CONFLICT") {
        throw new Error("Solo se puede editar un borrador.");
      }
      throw new Error("No se pudo actualizar el borrador.");
    }
    try {
      revalidatePath("/app/cursos", "layout");
    } catch {
      // ignore outside server request context
    }
    return { success: true };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === "No autorizado." || error.message === "Solo se puede editar un borrador.")
    ) {
      throw error;
    }
    console.error("[MEMORY_UPDATE_ERROR]", safeErrorInfo(error));
    throw new Error("No se pudo actualizar el borrador.");
  }
}

export async function approveMemory(id: string): Promise<{ success: true }> {
  try {
    if (!id || typeof id !== "string") {
      throw new Error("ID inválido");
    }
    const result = await _memoryDeps.approveStudentMemory(id);
    if (!result.ok) {
      if (result.error.code === "UNAUTHENTICATED") {
        throw new Error("No autorizado.");
      }
      if (
        result.error.message?.includes("Memory not found") ||
        result.error.message?.includes("Forbidden") ||
        result.error.message?.includes("ID inválido")
      ) {
        throw new Error("No se encontró la memoria pedagógica.");
      }
      if (
        result.error.message?.includes("Cannot approve") ||
        result.error.message?.includes("superseded or archived")
      ) {
        throw new Error("Esta memoria pedagógica no puede aprobarse.");
      }
      throw new Error("No se pudo aprobar la memoria. Inténtalo nuevamente.");
    }
    try {
      revalidatePath("/app/cursos", "layout");
    } catch {
      // ignore outside server request context
    }
    return { success: true };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === "No autorizado." ||
        error.message === "No se encontró la memoria pedagógica." ||
        error.message === "Esta memoria pedagógica no puede aprobarse.")
    ) {
      throw error;
    }
    console.error("[MEMORY_APPROVE_ERROR]", safeErrorInfo(error));
    throw new Error("No se pudo aprobar la memoria. Inténtalo nuevamente.");
  }
}
