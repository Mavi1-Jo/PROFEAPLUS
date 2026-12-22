"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

const VALID_TASK_STATUS = ["open", "in_progress", "done", "dismissed"] as const;

export interface GetTeacherTasksInput {
  status?: string;
  courseId?: string;
  evaluationId?: string;
  studentId?: string;
  taskType?: string;
}

export interface RunTaskEngineInput {
  evaluationId?: string;
  courseId?: string;
}

export interface TaskSummary {
  open: number;
  inProgress: number;
  urgent: number;
  high: number;
  byType: Record<string, number>;
}

// ─── helpers ────────────────────────────────────────────────────────────────

interface UpsertTaskInput {
  userId: string;
  alertId: string;
  dedupeKey: string;
  taskType: string;
  priority: string;
  title: string;
  description?: string;
  recommendedNextStep?: string;
  courseId?: string | null;
  studentId?: string | null;
  evaluationId?: string | null;
  evaluationStudentId?: string | null;
  systemEventId?: string | null;
}

// Maps each alert_type to a task definition.
const ALERT_TASK_MAP: Record<
  string,
  { taskType: string; priority: string; title: string; recommendedNextStep: string }
> = {
  student_absent: {
    taskType: "review_absence",
    priority: "medium",
    title: "Revisar ausencia en evaluación",
    recommendedNextStep: "Verificar si existe justificación o planificar recuperación.",
  },
  missing_submission: {
    taskType: "contact_guardian",
    priority: "high",
    title: "Gestionar entrega faltante",
    recommendedNextStep: "Contactar al apoderado o acordar fecha de recuperación.",
  },
  pending_grade: {
    taskType: "grade_submission",
    priority: "medium",
    title: "Registrar nota pendiente",
    recommendedNextStep: "Revisar evidencia y registrar calificación.",
  },
  pending_review: {
    taskType: "review_pending_feedback",
    priority: "medium",
    title: "Revisar corrección pendiente",
    recommendedNextStep: "Aprobar, ajustar o publicar la corrección.",
  },
  evaluation_incomplete: {
    taskType: "close_evaluation",
    priority: "low",
    title: "Cerrar evaluación incompleta",
    recommendedNextStep: "Revisar alertas pendientes antes de cerrar.",
  },
  multi_factor_risk: {
    taskType: "contact_guardian",
    priority: "high",
    title: "Coordinar acompañamiento pedagógico",
    recommendedNextStep: "Revisar situación de rendimiento y asistencia y acordar apoyo.",
  },
};

// ─── runTaskEngineFromAlerts ─────────────────────────────────────────────────

export async function runTaskEngineFromAlerts(input?: RunTaskEngineInput): Promise<{
  tasksCreated: number;
  tasksExisting: number;
  alertsScanned: number;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  let query = supabase
    .from("alerts")
    .select(
      "id, alert_type, course_id, student_id, evaluation_id, evaluation_student_id, system_event_id"
    )
    .eq("user_id", user.id)
    .in("status", ["open", "in_progress"]);

  if (input?.evaluationId) query = query.eq("evaluation_id", input.evaluationId);
  if (input?.courseId) query = query.eq("course_id", input.courseId);

  const { data: alerts, error } = await query;
  if (error) throw new Error(error.message);

  type AlertRow = {
    id: string;
    alert_type: string;
    course_id: string | null;
    student_id: string | null;
    evaluation_id: string | null;
    evaluation_student_id: string | null;
    system_event_id: string | null;
  };

  const rows = (alerts ?? []) as AlertRow[];
  let tasksCreated = 0;
  let tasksExisting = 0;

  const plannedTasks: Array<UpsertTaskInput> = [];
  const dedupeKeys: string[] = [];

  for (const alert of rows) {
    const mapping = ALERT_TASK_MAP[alert.alert_type];
    if (!mapping) continue;

    const dedupeKey = `task:${alert.id}:${mapping.taskType}`;
    dedupeKeys.push(dedupeKey);
    plannedTasks.push({
      userId: user.id,
      alertId: alert.id,
      dedupeKey,
      taskType: mapping.taskType,
      priority: mapping.priority,
      title: mapping.title,
      recommendedNextStep: mapping.recommendedNextStep,
      courseId: alert.course_id,
      studentId: alert.student_id,
      evaluationId: alert.evaluation_id,
      evaluationStudentId: alert.evaluation_student_id,
      systemEventId: alert.system_event_id,
    });
  }

  if (plannedTasks.length > 0) {
    // 1. Fetch existing tasks
    const { data: existingTasks, error: selectError } = await supabase
      .from("teacher_tasks")
      .select("dedupe_key, status")
      .eq("user_id", user.id)
      .in("dedupe_key", dedupeKeys);

    if (selectError) throw new Error(selectError.message);

    const existingKeys = new Set(existingTasks?.map((t) => t.dedupe_key) || []);

    const newRows = [];
    for (const task of plannedTasks) {
      if (existingKeys.has(task.dedupeKey)) {
        tasksExisting++;
      } else {
        newRows.push({
          user_id: task.userId,
          alert_id: task.alertId,
          dedupe_key: task.dedupeKey,
          task_type: task.taskType,
          priority: task.priority,
          status: "open",
          title: task.title,
          description: task.description ?? null,
          recommended_next_step: task.recommendedNextStep ?? null,
          course_id: task.courseId ?? null,
          student_id: task.studentId ?? null,
          evaluation_id: task.evaluationId ?? null,
          evaluation_student_id: task.evaluationStudentId ?? null,
          system_event_id: task.systemEventId ?? null,
        });
      }
    }

    if (newRows.length > 0) {
      // 2. Batch upsert new tasks to avoid failing the whole batch on a single conflict
      const { error: insertError } = await supabase
        .from("teacher_tasks")
        .upsert(newRows, { onConflict: "dedupe_key", ignoreDuplicates: true });
      if (insertError) {
        throw new Error(insertError.message);
      }
      tasksCreated += newRows.length;
    }
  }

  revalidatePath("/app/pendientes");
  revalidatePath("/app/alertas");
  if (input?.evaluationId) {
    revalidatePath(`/app/evaluaciones/${input.evaluationId}`);
  }

  return { tasksCreated, tasksExisting, alertsScanned: rows.length };
}

// ─── getTeacherTasks ─────────────────────────────────────────────────────────

const PRIORITY_ORDER: Record<string, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export async function getTeacherTasks(input?: GetTeacherTasksInput) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  let query = supabase
    .from("teacher_tasks")
    .select(
      "id, task_type, priority, status, title, description, recommended_next_step, due_date, dedupe_key, completed_at, dismissed_at, created_at, updated_at, alert_id, course_id, student_id, evaluation_id, evaluation_student_id, courses:course_id(id, name), students:student_id(id, first_name, last_name), evaluations:evaluation_id(id, title), alerts:alert_id(id, title, alert_type, severity)"
    )
    .eq("user_id", user.id);

  if (input?.status) query = query.eq("status", input.status);
  if (input?.courseId) query = query.eq("course_id", input.courseId);
  if (input?.evaluationId) query = query.eq("evaluation_id", input.evaluationId);
  if (input?.studentId) query = query.eq("student_id", input.studentId);
  if (input?.taskType) query = query.eq("task_type", input.taskType);

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  type RawRow = {
    priority: string;
    due_date: string | null;
    created_at: string;
  };

  const rows = (data ?? []) as RawRow[];
  rows.sort((a, b) => {
    const pa = PRIORITY_ORDER[a.priority] ?? 9;
    const pb = PRIORITY_ORDER[b.priority] ?? 9;
    if (pa !== pb) return pa - pb;
    if (a.due_date && b.due_date) {
      const diff = new Date(a.due_date).getTime() - new Date(b.due_date).getTime();
      if (diff !== 0) return diff;
    } else if (a.due_date) return -1;
    else if (b.due_date) return 1;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  return rows;
}

// ─── getTaskSummary ──────────────────────────────────────────────────────────

export async function getTaskSummary(): Promise<TaskSummary> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  const { data, error } = await supabase
    .from("teacher_tasks")
    .select("status, priority, task_type")
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  const rows = (data ?? []) as Array<{ status: string; priority: string; task_type: string }>;
  const active = rows.filter((r) => r.status === "open" || r.status === "in_progress");

  const open = rows.filter((r) => r.status === "open").length;
  const inProgress = rows.filter((r) => r.status === "in_progress").length;
  const urgent = active.filter((r) => r.priority === "urgent").length;
  const high = active.filter((r) => r.priority === "high").length;

  const byType: Record<string, number> = {};
  for (const r of active) {
    byType[r.task_type] = (byType[r.task_type] ?? 0) + 1;
  }

  return { open, inProgress, urgent, high, byType };
}

// ─── updateTeacherTaskStatus ─────────────────────────────────────────────────

export async function updateTeacherTaskStatus(taskId: string, status: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  if (!(VALID_TASK_STATUS as readonly string[]).includes(status)) {
    throw new Error("Estado de tarea inválido");
  }

  const updates: Record<string, unknown> = {
    status,
    updated_at: new Date().toISOString(),
    completed_at: null,
    dismissed_at: null,
  };

  if (status === "done") {
    updates.completed_at = new Date().toISOString();
  } else if (status === "dismissed") {
    updates.dismissed_at = new Date().toISOString();
  }

  const { error } = await supabase
    .from("teacher_tasks")
    .update(updates)
    .eq("id", taskId)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/pendientes");
  revalidatePath("/app/alertas");
  return { success: true };
}

// ─── createManualTask ────────────────────────────────────────────────────────

export interface CreateManualTaskInput {
  title: string;
  description?: string;
  courseId?: string;
  studentId?: string;
  evaluationId?: string;
  priority?: string;
  dueDate?: string;
}

export async function createManualTask(input: CreateManualTaskInput) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  if (!input.title?.trim()) throw new Error("El título es obligatorio");

  const priority = input.priority ?? "medium";
  if (!(["low", "medium", "high", "urgent"] as string[]).includes(priority)) {
    throw new Error("Prioridad inválida");
  }

  const dedupeKey = `manual:${Date.now()}:${Math.random().toString(36).slice(2)}`;

  const row: Record<string, unknown> = {
    user_id: user.id,
    dedupe_key: dedupeKey,
    task_type: "manual",
    priority,
    status: "open",
    title: input.title.trim(),
    description: input.description?.trim() ?? null,
    recommended_next_step: null,
    course_id: input.courseId ?? null,
    student_id: input.studentId ?? null,
    evaluation_id: input.evaluationId ?? null,
    due_date: input.dueDate ?? null,
  };

  const { error } = await supabase.from("teacher_tasks").insert(row);
  if (error) throw new Error(error.message);

  revalidatePath("/app/pendientes");
  return { success: true };
}

// ─── createTaskFromAlert ───────────────────────────────────────────────────

export async function createTaskFromAlert(
  alertId: string
): Promise<{ taskId: string; isExisting: boolean }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  const { data: alert, error: alertErr } = await supabase
    .from("alerts")
    .select(
      "id, alert_type, severity, title, description, recommended_action, course_id, student_id, evaluation_id, evaluation_student_id, system_event_id"
    )
    .eq("id", alertId)
    .eq("user_id", user.id)
    .single();

  if (alertErr || !alert) throw new Error("Alerta no encontrada");

  const mapping = ALERT_TASK_MAP[alert.alert_type] ?? {
    taskType: "manual",
    priority:
      alert.severity === "critical"
        ? "urgent"
        : alert.severity === "warning"
        ? "high"
        : "medium",
    title: `Seguimiento: ${alert.title}`,
    recommendedNextStep:
      alert.recommended_action ??
      "Revisar situación y definir acción formativa.",
  };

  const dedupeKey = `task_from_alert:${alertId}`;
  const result = await upsertTask(supabase, {
    userId: user.id,
    alertId: alert.id,
    dedupeKey,
    taskType: mapping.taskType,
    priority: mapping.priority,
    title: mapping.title,
    description: alert.description ?? undefined,
    recommendedNextStep: mapping.recommendedNextStep,
    courseId: alert.course_id,
    studentId: alert.student_id,
    evaluationId: alert.evaluation_id,
    evaluationStudentId: alert.evaluation_student_id,
    systemEventId: alert.system_event_id,
  });

  const { data: createdTask } = await supabase
    .from("teacher_tasks")
    .select("id")
    .eq("user_id", user.id)
    .eq("dedupe_key", dedupeKey)
    .single();

  revalidatePath("/app/alertas");
  revalidatePath("/app/pendientes");

  return {
    taskId: (createdTask as { id: string } | null)?.id ?? "",
    isExisting: result === "active" || result === "closed",
  };
}

