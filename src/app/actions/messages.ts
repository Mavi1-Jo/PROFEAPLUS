"use server";
import { parseAiObject, requireAiText } from "@/lib/ai/output-validation";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

import { createClient } from "@/lib/supabase/server";
import { requireCurrentLegalAcceptance, isLegalAcceptanceRequiredError } from "@/lib/legal/server-legal-guard";
import { revalidatePath } from "next/cache";
import { runAiOperation } from "@/lib/ai-orchestration";
import { runWithAiCredits } from "@/lib/ai-credit-guard";
import { assertTextWithinLimit, limitTextWithInfo, DATA_LIMITS } from "@/lib/data-limits";
import { buildMessageAiSafeContext } from "@/lib/ai-safety/message-safe-context";
import { GEMINI_FLASH_MODEL } from "@/lib/ai/models";

export async function generateMessage(params: {
  courseId: string | null;
  studentId: string | null;
  messageType: string;
  tone: string;
  context: string | null;
  idempotencyKey?: string;
}) {
    try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      throw new Error((error as Error).message);
    }
    throw error;
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorized");
  }

  const { courseId, studentId, messageType, tone, context, idempotencyKey } = params;

  if (!messageType || !tone) {
    throw new Error("Se requiere un motivo y tono para el mensaje.");
  }

  // Fetch teacher's style profile for tone consistency
  const { data: styleProfile } = await supabase
    .from("style_profiles")
    .select("style_summary")
    .eq("user_id", user.id)
    .eq("status", "active")
    .single();

  // Fetch course info if provided
  let courseRaw = null;
  if (courseId) {
    const { data: course } = await supabase
      .from("courses")
      .select("id, name, level")
      .eq("id", courseId)
      .single();

    if (course) {
      courseRaw = course;
    }
  }

  // Fetch student info if provided
  let studentRaw = null;
  if (studentId) {
    const { data: student } = await supabase
      .from("students")
      .select("id, first_name, last_name, course_id") // removed notes to avoid leaks
      .eq("id", studentId)
      .single();

    if (student && courseId && student.course_id !== courseId) {
      throw new Error("El alumno elegido no pertenece a este curso. Vuelve a seleccionarlo.");
    }

    if (student) {
      studentRaw = {
        id: student.id,
        name: `${student.first_name}${student.last_name ? ` ${student.last_name}` : ""}`,
      };
    }
  }

  // Message type descriptions
  const MESSAGE_TYPES: Record<string, string> = {
    "felicitacion": "Felicitación por buen rendimiento, actitud positiva o logro académico",
    "aviso": "Información general o aviso sobre evaluaciones, materiales o actividades",
    "atraso": "Comunicación sobre inasistencias o atrasos frecuentes",
    "refuerzo": "Sugerencia de refuerzo o apoyo pedagógico para el/la estudiante",
    "reunion": "Citación o invitación a reunión de apoderados",
    "conducta": "Observación sobre la conducta del estudiante que requiere atención",
  };

  const TONE_LABELS: Record<string, string> = {
    "formal": "Formal y profesional. Usa usted, lenguaje institucional.",
    "neutral": "Neutro, profesional pero cercano. Respetuoso sin ser frío ni demasiado informal.",
    "cercano": "Cercano y cálido. Usa un tono amigable y empático, como un profesor que se preocupa.",
  };

  const typeLabel = MESSAGE_TYPES[messageType] || MESSAGE_TYPES["aviso"];
  const toneLabel = TONE_LABELS[tone] || TONE_LABELS["neutral"];

  // Style instructions if available
  const styleInstructions = styleProfile?.style_summary
    ? `\nESTILO DEL PROFESOR (adapta el mensaje para que suene natural al profesor):\n- Tono habitual: ${styleProfile.style_summary.tone}\n- Formalidad habitual: ${styleProfile.style_summary.formality}\n- Frases típicas: ${(styleProfile.style_summary.common_phrases || []).join(", ")}\n`
    : "";

  const { safePromptContext } = buildMessageAiSafeContext(
    studentRaw,
    courseRaw,
    context,
    typeLabel,
    toneLabel,
    styleInstructions
  );

  const prompt = `${safePromptContext}

Debes responder usando el esquema JSON proporcionado.`;

  const { result: messageData } = await runWithAiCredits({
    userId: user.id,
    operationType: "generate_message_short",
    legacyEventType: "generate_message",
    mode: "standard",
    idempotencyKey,
    metadata: { model: GEMINI_FLASH_MODEL, message_type: messageType, tone },
    execute: async (usageCtx) => {
      const response = await runAiOperation({
        operationKey: "messages.generate",
        usageContext: usageCtx,
        prompt: prompt,
        temperature: 0.7,
        responseSchema: {
          type: "OBJECT",
          properties: {
            subject: {
              type: "STRING",
              description: "El asunto del mensaje, ideal para correos electrónicos.",
            },
            body: {
              type: "STRING",
              description: "El cuerpo principal del mensaje, incluyendo el saludo y cierre.",
            },
            call_to_action: {
              type: "STRING",
              description: "El llamado a la acción final, ej. 'Por favor, confirmar recepción' o 'Agendar reunión'.",
            },
          },
          required: ["subject", "body", "call_to_action"],
        },
        safeContext: {
          kind: "ai_safe_context",
          safetyVersion: "1.0",
          sourceModule: "messages",
          teacherReviewRequired: true,
          summary: prompt,
        },
        metadata: {
          userId: user.id,
          persistMetrics: true,
        },
      });
      const responseText = response.text;
      if (!responseText) throw new Error("Empty response from AI");
      const output = parseAiObject(responseText);
      requireAiText(output, "body");
      return output as { subject: string; body: string; call_to_action: string };
    },
  });

  return messageData;
}

export async function getMessages() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("messages")
    .select("*, courses(name), students(first_name, last_name)")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return data;
}

export async function saveMessage(params: {
  courseId: string | null;
  studentId: string | null;
  messageType: string;
  tone: string;
  inputContext: string | null;
  outputText: string;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const { data: saved, error } = await supabase.from("messages").insert({
    user_id: user.id,
    course_id: params.courseId || null,
    student_id: params.studentId || null,
    message_type: params.messageType,
    tone: params.tone,
    prompt_version: "v1",
    input_context: params.inputContext || null,
    output_text: limitTextWithInfo(params.outputText, DATA_LIMITS.messageOutputText).value,
  }).select("id").single();

  if (error) throw new Error(error.message);

  revalidatePath("/app/comunicaciones");
  return { success: true, messageId: saved?.id as string | undefined };
}

export async function deleteMessage(id: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  // Defensa en profundidad: RLS (messages_manage_own) ya limita el borrado al
  // dueño, pero se filtra también por user_id para no depender de una sola capa.
  const { error } = await supabase
    .from("messages")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/comunicaciones");
}

// ─── Fase F helpers ──────────────────────────────────────────────────────────

type TaskFull = {
  id: string;
  title: string;
  task_type: string;
  recommended_next_step: string | null;
  student_id: string | null;
  course_id: string | null;
  evaluation_id: string | null;
  alert_id: string | null;
  courses: { name: string } | null;
  students: { first_name: string; last_name: string | null } | null;
  evaluations: { title: string } | null;
  alerts: { title: string; alert_type: string } | null;
};

type AlertFull = {
  id: string;
  alert_type: string;
  title: string;
  student_id: string | null;
  course_id: string | null;
  evaluation_id: string | null;
  courses: { name: string } | null;
  students: { first_name: string; last_name: string | null } | null;
  evaluations: { title: string } | null;
};

const TASK_TYPE_TO_MESSAGE_TYPE: Record<string, string> = {
  contact_guardian: "atraso",
  review_absence: "atraso",
  schedule_makeup: "aviso",
  grade_submission: "aviso",
  review_pending_feedback: "aviso",
  close_evaluation: "aviso",
  manual: "aviso",
};

const ALERT_TYPE_TO_MESSAGE_TYPE: Record<string, string> = {
  student_absent: "atraso",
  missing_submission: "atraso",
  pending_grade: "aviso",
  pending_review: "aviso",
  evaluation_incomplete: "aviso",
};

const SENSITIVE_TASK_TYPES = new Set(["contact_guardian", "review_absence", "schedule_makeup"]);
const SENSITIVE_ALERT_TYPES = new Set(["student_absent", "missing_submission"]);

const TASK_TYPE_DESCRIPTIONS: Record<string, string> = {
  contact_guardian: "gestión de entrega faltante o inasistencia",
  review_absence: "revisión de ausencia en evaluación",
  schedule_makeup: "coordinación de evaluación de recuperación",
  grade_submission: "coordinación sobre calificación pendiente",
  review_pending_feedback: "revisión de corrección pendiente",
  close_evaluation: "coordinación de cierre de evaluación",
  manual: "coordinación general",
};

const ALERT_TYPE_DESCRIPTIONS: Record<string, string> = {
  student_absent: "inasistencia del alumno en evaluación",
  missing_submission: "entrega faltante en evaluación",
  pending_grade: "calificación pendiente de registro",
  pending_review: "corrección pendiente de revisión",
  evaluation_incomplete: "evaluación con situaciones pendientes",
  multi_factor_risk: "señales combinadas de rendimiento y asistencia que sugieren acompañamiento pedagógico",
};

const VALID_DRAFT_STATUSES = ["draft", "edited", "approved", "copied", "discarded"] as const;

// ─── generateMessageFromTask ─────────────────────────────────────────────────

export async function generateMessageFromTask(
  taskId: string,
  options?: { idempotencyKey?: string }
): Promise<{ messageId: string; isExisting: boolean }> {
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
  if (!user) throw new Error("No autenticado");

  const { data: taskRaw, error: taskError } = await supabase
    .from("teacher_tasks")
    .select(
      "id, title, task_type, recommended_next_step, student_id, course_id, evaluation_id, alert_id, courses:course_id(name), students:student_id(first_name, last_name), evaluations:evaluation_id(title), alerts:alert_id(title, alert_type)"
    )
    .eq("id", taskId)
    .eq("user_id", user.id)
    .single();

  if (taskError || !taskRaw) throw new Error("Tarea no encontrada");

  const task = taskRaw as unknown as TaskFull;

  if (!task.student_id) {
    throw new Error("Esta tarea no está asociada a un alumno específico.");
  }

  // Dedupe: return existing non-discarded draft linked to this task
  const { data: existingMsg } = await supabase
    .from("messages")
    .select("id")
    .eq("user_id", user.id)
    .eq("teacher_task_id", taskId)
    .neq("draft_status", "discarded")
    .limit(1);

  const existing = (existingMsg ?? [])[0] ?? null;
  if (existing) {
    return { messageId: (existing as { id: string }).id, isExisting: true };
  }

  const { data: styleProfile } = await supabase
    .from("style_profiles")
    .select("style_summary")
    .eq("user_id", user.id)
    .eq("status", "active")
    .single();

  const studentName = task.students
    ? `${task.students.first_name}${task.students.last_name ? ` ${task.students.last_name}` : ""}`
    : "el/la alumno/a";
  const courseName = task.courses?.name ?? "el curso";
  const evalTitle = task.evaluations?.title ?? null;
  const taskDescription = TASK_TYPE_DESCRIPTIONS[task.task_type] ?? task.task_type;

  const styleInstructions = styleProfile?.style_summary
    ? `\nESTILO DEL PROFESOR (adapta para que suene natural):\n- Tono habitual: ${styleProfile.style_summary.tone}\n- Formalidad: ${styleProfile.style_summary.formality}\n- Frases típicas: ${(styleProfile.style_summary.common_phrases || []).join(", ")}\n`
    : "";

  const { safePromptContext } = buildMessageAiSafeContext(
    { id: task.student_id, name: studentName },
    task.course_id ? { id: task.course_id, name: courseName } : null,
    `${task.title}${task.recommended_next_step ? `. ${task.recommended_next_step}` : ""}`,
    taskDescription,
    SENSITIVE_TASK_TYPES.has(task.task_type) ? "Cercano" : "Neutral",
    styleInstructions
  );

  const prompt = `${safePromptContext}

Responde en el esquema JSON indicado.`;

  const { result: parsed } = await runWithAiCredits({
    userId: user.id,
    operationType: "generate_message_task",
    legacyEventType: "generate_message",
    mode: "standard",
    idempotencyKey: options?.idempotencyKey,
    metadata: { model: GEMINI_FLASH_MODEL, source: "task", task_type: task.task_type },
    execute: async (usageCtx) => {
      const response = await runAiOperation({
        operationKey: "messages.generate",
        usageContext: usageCtx,
        prompt: prompt,
        temperature: 0.6,
        responseSchema: {
          type: "OBJECT",
          properties: {
            subject: { type: "STRING", description: "Asunto del mensaje." },
            body: { type: "STRING", description: "Cuerpo con saludo y cierre." },
            call_to_action: { type: "STRING", description: "Llamado a coordinar." },
          },
          required: ["subject", "body", "call_to_action"],
        },
        safeContext: {
          kind: "ai_safe_context",
          safetyVersion: "1.0",
          sourceModule: "messages",
          teacherReviewRequired: true,
          summary: prompt,
        },
        metadata: {
          userId: user.id,
          persistMetrics: true,
        },
      });
      const responseText = response.text;
      if (!responseText) throw new Error("Respuesta vacía del modelo");
      const output = parseAiObject(responseText);
      requireAiText(output, "body");
      return output as { subject: string; body: string; call_to_action: string };
    },
  });

  const outputText = `Asunto: ${parsed.subject}\n\n${parsed.body}\n\n${parsed.call_to_action}`;

  const messageType = TASK_TYPE_TO_MESSAGE_TYPE[task.task_type] ?? "aviso";
  const tone = SENSITIVE_TASK_TYPES.has(task.task_type) ? "cercano" : "neutral";

  const { data: saved, error: saveError } = await supabase
    .from("messages")
    .insert({
      user_id: user.id,
      course_id: task.course_id,
      student_id: task.student_id,
      message_type: messageType,
      tone,
      prompt_version: "v1",
      input_context: `Tarea: ${task.title}`,
      output_text: outputText,
      teacher_task_id: taskId,
      alert_id: task.alert_id,
      source_type: "task",
      draft_status: "draft",
    })
    .select("id")
    .single();

  if (saveError) throw new Error(saveError.message);

  revalidatePath("/app/comunicaciones");
  revalidatePath("/app/pendientes");

  return { messageId: (saved as { id: string }).id, isExisting: false };
}

// ─── generateMessageFromAlert ────────────────────────────────────────────────

export async function generateMessageFromAlert(
  alertId: string,
  options?: { idempotencyKey?: string }
): Promise<{ messageId: string; isExisting: boolean }> {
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
  if (!user) throw new Error("No autenticado");

  const { data: alertRaw, error: alertError } = await supabase
    .from("alerts")
    .select(
      "id, alert_type, title, student_id, course_id, evaluation_id, courses:course_id(name), students:student_id(first_name, last_name), evaluations:evaluation_id(title)"
    )
    .eq("id", alertId)
    .eq("user_id", user.id)
    .single();

  if (alertError || !alertRaw) throw new Error("Alerta no encontrada");

  const alert = alertRaw as unknown as AlertFull;

  if (!alert.student_id) {
    throw new Error("Esta alerta no está asociada a un alumno específico.");
  }

  // Dedupe: return existing non-discarded draft linked to this alert
  const { data: existingMsg } = await supabase
    .from("messages")
    .select("id")
    .eq("user_id", user.id)
    .eq("alert_id", alertId)
    .neq("draft_status", "discarded")
    .limit(1);

  const existing = (existingMsg ?? [])[0] ?? null;
  if (existing) {
    return { messageId: (existing as { id: string }).id, isExisting: true };
  }

  const { data: styleProfile } = await supabase
    .from("style_profiles")
    .select("style_summary")
    .eq("user_id", user.id)
    .eq("status", "active")
    .single();

  const studentName = alert.students
    ? `${alert.students.first_name}${alert.students.last_name ? ` ${alert.students.last_name}` : ""}`
    : "el/la alumno/a";
  const courseName = alert.courses?.name ?? "el curso";
  const evalTitle = alert.evaluations?.title ?? null;
  const alertDescription = ALERT_TYPE_DESCRIPTIONS[alert.alert_type] ?? alert.alert_type;

  const styleInstructions = styleProfile?.style_summary
    ? `\nESTILO DEL PROFESOR:\n- Tono habitual: ${styleProfile.style_summary.tone}\n- Formalidad: ${styleProfile.style_summary.formality}\n- Frases típicas: ${(styleProfile.style_summary.common_phrases || []).join(", ")}\n`
    : "";

  const { safePromptContext } = buildMessageAiSafeContext(
    { id: alert.student_id, name: studentName },
    alert.course_id ? { id: alert.course_id, name: courseName } : null,
    `${alert.title}${evalTitle ? ` - ${evalTitle}` : ""}`,
    alertDescription,
    SENSITIVE_ALERT_TYPES.has(alert.alert_type) ? "Cercano" : "Neutral",
    styleInstructions
  );

  const prompt = `${safePromptContext}

Responde en el esquema JSON indicado.`;

  const { result: parsed } = await runWithAiCredits({
    userId: user.id,
    operationType: "generate_message_alert",
    legacyEventType: "generate_message",
    mode: "standard",
    idempotencyKey: options?.idempotencyKey,
    metadata: { model: GEMINI_FLASH_MODEL, source: "alert", alert_type: alert.alert_type },
    execute: async (usageCtx) => {
      const response = await runAiOperation({
        operationKey: "messages.generate",
        usageContext: usageCtx,
        prompt: prompt,
        temperature: 0.6,
        responseSchema: {
          type: "OBJECT",
          properties: {
            subject: { type: "STRING", description: "Asunto del mensaje." },
            body: { type: "STRING", description: "Cuerpo con saludo y cierre." },
            call_to_action: { type: "STRING", description: "Llamado a coordinar." },
          },
          required: ["subject", "body", "call_to_action"],
        },
        safeContext: {
          kind: "ai_safe_context",
          safetyVersion: "1.0",
          sourceModule: "messages",
          teacherReviewRequired: true,
          summary: prompt,
        },
        metadata: {
          userId: user.id,
          persistMetrics: true,
        },
      });
      const responseText = response.text;
      if (!responseText) throw new Error("Respuesta vacía del modelo");
      const output = parseAiObject(responseText);
      requireAiText(output, "body");
      return output as { subject: string; body: string; call_to_action: string };
    },
  });

  const outputText = `Asunto: ${parsed.subject}\n\n${parsed.body}\n\n${parsed.call_to_action}`;

  const messageType = ALERT_TYPE_TO_MESSAGE_TYPE[alert.alert_type] ?? "aviso";
  const tone = SENSITIVE_ALERT_TYPES.has(alert.alert_type) ? "cercano" : "neutral";

  const { data: saved, error: saveError } = await supabase
    .from("messages")
    .insert({
      user_id: user.id,
      course_id: alert.course_id,
      student_id: alert.student_id,
      message_type: messageType,
      tone,
      prompt_version: "v1",
      input_context: `Alerta: ${alert.title}`,
      output_text: outputText,
      alert_id: alertId,
      source_type: "alert",
      draft_status: "draft",
    })
    .select("id")
    .single();

  if (saveError) throw new Error(saveError.message);

  revalidatePath("/app/comunicaciones");
  revalidatePath("/app/alertas");

  return { messageId: (saved as { id: string }).id, isExisting: false };
}

// ─── updateMessageDraftStatus ────────────────────────────────────────────────

export async function updateMessageDraftStatus(
  messageId: string,
  status: string,
  editedText?: string
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  if (!(VALID_DRAFT_STATUSES as readonly string[]).includes(status)) {
    throw new Error("Estado de borrador inválido");
  }

  const updates: Record<string, unknown> = {
    draft_status: status,
    updated_at: new Date().toISOString(),
  };

  if (status === "approved") {
    updates.approved_at = new Date().toISOString();
  }

  if (editedText !== undefined) {
    assertTextWithinLimit(editedText, DATA_LIMITS.messageOutputText);
    updates.edited_text = editedText;
    if (status === "draft") updates.draft_status = "edited";
  }

  const { error } = await supabase
    .from("messages")
    .update(updates)
    .eq("id", messageId)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/comunicaciones");
  return { success: true };
}

// ─── getMessagesFromTasksOrAlerts ────────────────────────────────────────────

export async function getMessagesFromTasksOrAlerts() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  const { data, error } = await supabase
    .from("messages")
    .select("*, courses(name), students(first_name, last_name)")
    .eq("user_id", user.id)
    .in("source_type", ["alert", "task"])
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return data ?? [];
}

// ─── recordWhatsAppDeepLinkOpened ──────────────────────────────────────────

export async function recordWhatsAppDeepLinkOpened(
  messageId: string,
  phoneMasked?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      return { success: false, error: (error as Error).message };
    }
    throw error;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: false, error: "No autenticado" };

  const now = new Date().toISOString();
  const { error } = await supabase
    .from("messages")
    .update({
      draft_status: "approved",
      delivery_channel: "whatsapp_deeplink",
      whatsapp_opened_at: now,
      approved_at: now,
      updated_at: now,
    })
    .eq("id", messageId)
    .eq("user_id", user.id);

  if (error) {
    console.error("[MESSAGES_UPDATE_STATUS_ERROR]", safeErrorInfo(error));
    return { success: false, error: "No se pudo actualizar el mensaje." };
  }

  revalidatePath("/app/comunicaciones");
  return { success: true };
}
