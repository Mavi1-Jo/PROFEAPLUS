"use server";

import { parseAiObject, requireAiText } from "@/lib/ai/output-validation";
import { createClient } from "@/lib/supabase/server";
import { requireCurrentLegalAcceptance, isLegalAcceptanceRequiredError } from "@/lib/legal/server-legal-guard";
import { revalidatePath } from "next/cache";

import { runWithAiCredits } from "@/lib/ai-credit-guard";
import { limitTextWithInfo, DATA_LIMITS } from "@/lib/data-limits";
import { getCurrentWeekRange, getPreviousWeekRange, type WeekRange } from "@/lib/week-range";
import { buildWeeklySummaryAiSafeContext } from "@/lib/ai-safety/weekly-summary-safe-context";
import { runAiOperation } from "@/lib/ai-orchestration";

export type WeeklyCounts = {
  evaluations_total: number;
  evaluations_closed: number;
  evaluations_incomplete: number;
  students_absent: number;
  submissions_missing: number;
  grades_pending: number;
  alerts_open: number;
  alerts_resolved: number;
  tasks_open: number;
  tasks_done: number;
  messages_drafted: number;
  messages_approved: number;
};

export type WeeklySummaryRow = {
  id: string;
  user_id: string;
  week_start: string;
  week_end: string;
  status: string;
  // Scalar counters (kept for backward compat)
  alerts_open: number;
  alerts_resolved: number;
  alerts_dismissed: number;
  tasks_open: number;
  tasks_done: number;
  tasks_dismissed: number;
  evaluations_active: number;
  evaluations_closed: number;
  messages_sent: number;
  // Narrative (AI on-demand)
  narrative_text: string | null;
  narrative_generated_at: string | null;
  // Snapshot arrays (legacy)
  top_open_alerts: unknown;
  top_open_tasks: unknown;
  // New structured fields
  summary_text: string | null;
  counts: WeeklyCounts | Record<string, never>;
  highlights: string[];
  risks: string[];
  recommended_actions: string[];
  source_snapshot: {
    evaluation_ids: string[];
    alert_ids: string[];
    task_ids: string[];
    message_ids: string[];
  } | Record<string, never>;
  reviewed_at: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

export async function generateWeeklySummary(input?: { weekStart?: string; weekEnd?: string }): Promise<{
  summaryId: string | null;
  isExisting: boolean;
  weekStart: string;
  weekEnd: string;
  counts: WeeklyCounts;
  /** La semana no tuvo actividad: no hay nada que resumir. */
  noActivity?: boolean;
}> {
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

  const range =
    input?.weekStart && input?.weekEnd
      ? { weekStart: input.weekStart, weekEnd: input.weekEnd }
      : getCurrentWeekRange();

  const { weekStart, weekEnd } = range;
  const weekEndTs = weekEnd + "T23:59:59";

  // Check existence before upsert
  const { data: existing } = await supabase
    .from("weekly_summaries")
    .select("id")
    .eq("user_id", user.id)
    .eq("week_start", weekStart)
    .eq("week_end", weekEnd)
    .maybeSingle();
  const isExisting = !!existing;

  // --- Base queries ---
  const [alertsRes, tasksRes, evaluationsRes, messagesRes] = await Promise.all([
    supabase
      .from("alerts")
      .select("id, status, alert_type, title, severity")
      .eq("user_id", user.id)
      .gte("created_at", weekStart)
      .lte("created_at", weekEndTs),

    supabase
      .from("teacher_tasks")
      .select("id, status, task_type, title, priority")
      .eq("user_id", user.id)
      .gte("created_at", weekStart)
      .lte("created_at", weekEndTs),

    supabase
      .from("evaluations")
      .select("id, status, title")
      .eq("user_id", user.id)
      .gte("created_at", weekStart)
      .lte("created_at", weekEndTs),

    supabase
      .from("messages")
      .select("id, draft_status")
      .eq("user_id", user.id)
      .gte("created_at", weekStart)
      .lte("created_at", weekEndTs),
  ]);

  const alerts = alertsRes.data ?? [];
  const tasks = tasksRes.data ?? [];
  const evaluations = evaluationsRes.data ?? [];
  const messages = messagesRes.data ?? [];

  const evalIds = evaluations.map((e) => e.id);

  // --- Linked queries (only if there are evals this week) ---
  const [evalStudentsRes, submissionsRes, gradebookRes] = await Promise.all([
    evalIds.length > 0
      ? supabase
          .from("evaluation_students")
          .select("id, attendance_status, submission_status, grading_status")
          .eq("user_id", user.id)
          .in("evaluation_id", evalIds)
      : Promise.resolve({ data: [] as Array<{ id: string; attendance_status: string; submission_status: string; grading_status: string }> }),
    evalIds.length > 0
      ? supabase
          .from("assessment_submissions")
          .select("id, submission_status")
          .eq("user_id", user.id)
          .in("evaluation_id", evalIds)
      : Promise.resolve({ data: [] as Array<{ id: string; submission_status: string }> }),
    evalIds.length > 0
      ? supabase
          .from("gradebook_entries")
          .select("id, status")
          .eq("user_id", user.id)
          .in("evaluation_id", evalIds)
      : Promise.resolve({ data: [] as Array<{ id: string; status: string }> }),
  ]);

  const evalStudents = evalStudentsRes.data ?? [];
  const submissions = submissionsRes.data ?? [];
  const gradebook = gradebookRes.data ?? [];

  // --- Scalar counters (legacy) ---
  const alertsOpen = alerts.filter((a) => a.status === "open" || a.status === "in_progress").length;
  const alertsResolved = alerts.filter((a) => a.status === "resolved").length;
  const alertsDismissed = alerts.filter((a) => a.status === "dismissed").length;
  const tasksOpen = tasks.filter((t) => t.status === "open" || t.status === "in_progress").length;
  const tasksDone = tasks.filter((t) => t.status === "done").length;
  const tasksDismissed = tasks.filter((t) => t.status === "dismissed").length;
  const evaluationsActive = evaluations.filter((e) =>
    ["scheduled", "in_progress", "grading"].includes(e.status)
  ).length;
  const evaluationsClosed = evaluations.filter((e) =>
    ["closed", "archived"].includes(e.status)
  ).length;

  // --- Enriched counts ---
  const counts: WeeklyCounts = {
    evaluations_total: evaluations.length,
    evaluations_closed: evaluationsClosed,
    evaluations_incomplete: evaluations.filter((e) => e.status === "incomplete").length,
    students_absent: evalStudents.filter((es) => es.attendance_status === "absent").length,
    submissions_missing: submissions.filter((s) => s.submission_status === "missing").length,
    grades_pending: gradebook.filter((g) => ["draft", "pending_review"].includes(g.status)).length,
    alerts_open: alertsOpen,
    alerts_resolved: alertsResolved,
    tasks_open: tasksOpen,
    tasks_done: tasksDone,
    messages_drafted: messages.filter(
      (m) => (m.draft_status ?? "draft") === "draft"
    ).length,
    messages_approved: messages.filter((m) =>
      ["approved", "copied"].includes(m.draft_status ?? "")
    ).length,
  };

  // Sin actividad no hay nada que resumir. Si una lectura falló, no se puede afirmar.
  const noActivity =
    [alertsRes, tasksRes, evaluationsRes, messagesRes].every((r) => !("error" in r) || !r.error) &&
    alerts.length + tasks.length + evaluations.length + messages.length === 0;
  if (noActivity && !isExisting) {
    return { summaryId: null, isExisting, weekStart, weekEnd, counts, noActivity };
  }

  // --- Highlights ---
  const highlights: string[] = [];
  if (counts.evaluations_closed > 0)
    highlights.push(`${counts.evaluations_closed} evaluación(es) cerrada(s) esta semana`);
  if (tasksDone > 0) highlights.push(`${tasksDone} tarea(s) completada(s)`);
  if (alertsResolved > 0) highlights.push(`${alertsResolved} alerta(s) resuelta(s)`);
  if (counts.messages_approved > 0)
    highlights.push(`${counts.messages_approved} comunicación(es) aprobada(s) o copiada(s)`);

  // --- Risks ---
  const risks: string[] = [];
  const criticalAlerts = alerts.filter(
    (a) => (a.status === "open" || a.status === "in_progress") && a.severity === "critical"
  ).length;
  if (criticalAlerts > 0) risks.push(`${criticalAlerts} alerta(s) crítica(s) sin resolver`);
  const warningAlerts = alerts.filter(
    (a) => (a.status === "open" || a.status === "in_progress") && a.severity === "warning"
  ).length;
  if (warningAlerts > 0) risks.push(`${warningAlerts} alerta(s) de advertencia abiertas`);
  if (counts.submissions_missing > 0)
    risks.push(`${counts.submissions_missing} entrega(s) faltante(s)`);
  if (counts.grades_pending > 0)
    risks.push(`${counts.grades_pending} nota(s) pendiente(s) de registrar`);
  const urgentHighTasks = tasks.filter(
    (t) =>
      (t.status === "open" || t.status === "in_progress") &&
      (t.priority === "urgent" || t.priority === "high")
  ).length;
  if (urgentHighTasks > 0)
    risks.push(`${urgentHighTasks} tarea(s) urgente(s) o de alta prioridad pendientes`);
  if (counts.evaluations_incomplete > 0)
    risks.push(`${counts.evaluations_incomplete} evaluación(es) marcada(s) como incompleta`);

  // --- Recommended actions ---
  const recommended_actions: string[] = [];
  if (alertsOpen > 0) recommended_actions.push("Revisar y resolver alertas abiertas en Alertas");
  const urgentOpen = tasks.filter((t) => t.status === "open" && t.priority === "urgent").length;
  if (urgentOpen > 0) recommended_actions.push("Completar tareas urgentes en Pendientes");
  if (counts.evaluations_incomplete > 0)
    recommended_actions.push("Cerrar evaluaciones incompletas en Evaluaciones");
  if (counts.messages_drafted > 0)
    recommended_actions.push("Aprobar o copiar comunicaciones en borrador en Comunicaciones");

  // --- Source snapshot ---
  const source_snapshot = {
    evaluation_ids: evalIds,
    alert_ids: alerts.map((a) => a.id),
    task_ids: tasks.map((t) => t.id),
    message_ids: messages.map((m) => m.id),
  };

  // --- Top snapshots (legacy display) ---
  const topOpenAlerts = alerts
    .filter((a) => a.status === "open" || a.status === "in_progress")
    .slice(0, 5)
    .map((a) => ({ id: a.id, title: a.title, severity: a.severity, alert_type: a.alert_type }));

  const topOpenTasks = tasks
    .filter((t) => t.status === "open" || t.status === "in_progress")
    .slice(0, 5)
    .map((t) => ({ id: t.id, title: t.title, priority: t.priority, task_type: t.task_type }));

  // --- Deterministic summary text (no AI) ---
  const textParts: string[] = [];
  if (evaluations.length > 0)
    textParts.push(
      `${evaluations.length} evaluación(es)${evaluationsClosed > 0 ? `, ${evaluationsClosed} cerrada(s)` : ""}`
    );
  if (alertsOpen > 0) textParts.push(`${alertsOpen} alerta(s) abierta(s)`);
  if (tasksOpen > 0) textParts.push(`${tasksOpen} tarea(s) pendiente(s)`);
  if (messages.length > 0) textParts.push(`${messages.length} comunicación(es) generada(s)`);

  let summary_text =
    textParts.length > 0
      ? textParts.join("; ") + "."
      : "Sin actividad registrada esta semana.";

  if (recommended_actions.length > 0) {
    summary_text += ` Se recomienda priorizar: ${recommended_actions[0].toLowerCase()}.`;
  }

  // --- Upsert ---
  const { data: upserted, error } = await supabase
    .from("weekly_summaries")
    .upsert(
      {
        user_id: user.id,
        week_start: weekStart,
        week_end: weekEnd,
        // Scalars (legacy)
        alerts_open: alertsOpen,
        alerts_resolved: alertsResolved,
        alerts_dismissed: alertsDismissed,
        tasks_open: tasksOpen,
        tasks_done: tasksDone,
        tasks_dismissed: tasksDismissed,
        evaluations_active: evaluationsActive,
        evaluations_closed: evaluationsClosed,
        messages_sent: messages.length,
        top_open_alerts: topOpenAlerts,
        top_open_tasks: topOpenTasks,
        // New structured fields
        summary_text,
        counts,
        highlights,
        risks,
        recommended_actions,
        source_snapshot,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,week_start,week_end" }
    )
    .select("id")
    .single();

  if (error) throw new Error(error.message);

  revalidatePath("/app/resumen-semanal");

  return { summaryId: upserted.id, isExisting, weekStart, weekEnd, counts, noActivity };
}

export async function generateWeeklySummaryNarrative(
  summaryId: string,
  creditMode?: "ahorro" | "standard" | "completo",
  options?: { idempotencyKey?: string }
) {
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

  const { data: summary, error } = await supabase
    .from("weekly_summaries")
    .select("*")
    .eq("id", summaryId)
    .eq("user_id", user.id)
    .single();

  if (error || !summary) throw new Error("Resumen no encontrado");

  // Una semana sin actividad no se envía a la IA ni consume cupo.
  const stored = (summary.counts ?? {}) as Partial<WeeklyCounts>;
  const activity = [
    stored.evaluations_total ?? summary.evaluations_active,
    stored.evaluations_closed ?? summary.evaluations_closed,
    stored.alerts_open ?? summary.alerts_open,
    stored.alerts_resolved ?? summary.alerts_resolved,
    stored.tasks_open ?? summary.tasks_open,
    stored.tasks_done ?? summary.tasks_done,
    summary.alerts_dismissed,
    summary.tasks_dismissed,
    summary.messages_sent,
  ];
  if (activity.every((value) => value === 0)) {
    return { narrativeText: null, noActivity: true };
  }

  // Style profile and prompt construction are read-only — outside the credit cycle.
  const { data: styleProfile } = await supabase
    .from("style_profiles")
    .select("style_summary")
    .eq("user_id", user.id)
    .eq("status", "active")
    .single();

  const styleTone =
    (styleProfile?.style_summary as { tone?: string } | null)?.tone ?? "profesional y empático";

  const counts = (summary.counts ?? {}) as Partial<WeeklyCounts>;
  const risks = (summary.risks ?? []) as string[];
  const highlights = (summary.highlights ?? []) as string[];
  const topAlerts =
    (summary.top_open_alerts as Array<{ title: string; severity: string }>) ?? [];
  const topTasks =
    (summary.top_open_tasks as Array<{ title: string; priority: string }>) ?? [];

  const mode = creditMode ?? "standard";

  const modeInstructions =
    mode === "ahorro"
      ? "\n\nMODO AHORRO: Escribe en 2 párrafos breves. Menciona solo los puntos más urgentes. Máximo 150 palabras."
      : mode === "completo"
      ? "\n\nMODO COMPLETO: Escribe en 5-6 párrafos. Incluye análisis de tendencias, contexto de cada riesgo y acciones concretas con responsables sugeridos. Máximo 500 palabras."
      : "";

  const { safePromptContext } = buildWeeklySummaryAiSafeContext({
    weekStart: summary.week_start,
    weekEnd: summary.week_end,
    styleTone,
    modeInstructions,
    counts: {
      evaluationsTotal: counts.evaluations_total ?? summary.evaluations_active,
      evaluationsClosed: counts.evaluations_closed ?? summary.evaluations_closed,
      alertsOpen: counts.alerts_open ?? summary.alerts_open,
      alertsResolved: counts.alerts_resolved ?? summary.alerts_resolved,
      tasksOpen: counts.tasks_open ?? summary.tasks_open,
      tasksDone: counts.tasks_done ?? summary.tasks_done,
      messagesSent: summary.messages_sent,
    },
    logros: highlights,
    riesgos: risks,
    topAlerts,
    topTasks,
  });

  const { result: narrativeText } = await runWithAiCredits({
    userId: user.id,
    operationType: "generate_weekly_summary",
    legacyEventType: "generate_weekly_summary",
    mode,
    idempotencyKey: options?.idempotencyKey,
    metadata: {
      module: "Seguimiento",
      section: "Resumen semanal",
      action: "weekly_summary",
    },
    execute: async (usageCtx) => {
      const aiResult = await runAiOperation({
        operationKey: "weekly_summary.generate",
        usageContext: usageCtx,
        prompt: safePromptContext,
        responseSchema: {
          type: "OBJECT",
          properties: { narrative: { type: "STRING" } },
          required: ["narrative"],
        },
        safeContext: {
          kind: "ai_safe_context",
          safetyVersion: "1.0",
          sourceModule: "weekly_summary",
          teacherReviewRequired: true,
          summary: safePromptContext,
        },
        metadata: {
          userId: user.id,
          persistMetrics: true,
        },
      });

      const output = parseAiObject(aiResult.text);
      requireAiText(output, "narrative");
      const text = limitTextWithInfo(output.narrative as string, DATA_LIMITS.weeklySummaryNarrative).value;

      const { error: updateError } = await supabase
        .from("weekly_summaries")
        .update({
          narrative_text: text,
          narrative_generated_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", summaryId)
        .eq("user_id", user.id);

      if (updateError) throw new Error(updateError.message);

      return text;
    },
  });

  revalidatePath("/app/resumen-semanal");

  return { narrativeText };
}

export async function getWeeklySummaries(): Promise<WeeklySummaryRow[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const { data } = await supabase
    .from("weekly_summaries")
    .select("*")
    .eq("user_id", user.id)
    .order("week_start", { ascending: false })
    .limit(12);

  return (data ?? []) as unknown as WeeklySummaryRow[];
}

export async function getWeeklySummaryById(summaryId: string): Promise<WeeklySummaryRow | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("weekly_summaries")
    .select("*")
    .eq("id", summaryId)
    .eq("user_id", user.id)
    .single();

  return data as unknown as WeeklySummaryRow | null;
}

export async function updateWeeklySummaryStatus(summaryId: string, status: string) {
  if (!["draft", "reviewed", "archived"].includes(status)) {
    throw new Error("Estado inválido");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const now = new Date().toISOString();
  const updatePayload: Record<string, string | null> = {
    status,
    updated_at: now,
  };

  if (status === "reviewed") {
    updatePayload.reviewed_at = now;
  } else if (status === "archived") {
    updatePayload.archived_at = now;
  } else if (status === "draft") {
    updatePayload.reviewed_at = null;
    updatePayload.archived_at = null;
  }

  const { error } = await supabase
    .from("weekly_summaries")
    .update(updatePayload)
    .eq("id", summaryId)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/resumen-semanal");
}

export type ProactiveWeeklySummaryPrompt = {
  showPrompt: boolean;
  mode: "PROACTIVE_IN_APP_PROMPT";
  previousWeekRange: WeekRange;
  summaryId?: string;
  status?: string;
  title: string;
  message: string;
  reviewUrl: string;
  hasPreviousWeekActivity: boolean;
};

/**
 * P1-04: Resumen Semanal Proactivo In-App.
 * Strictly in-app prompt; no background daemons, no automated external delivery.
 */
export async function getProactiveWeeklySummaryPrompt(customRefDate?: string): Promise<ProactiveWeeklySummaryPrompt> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const refDate = customRefDate ? new Date(customRefDate) : new Date();
  const prevRange = getPreviousWeekRange(refDate);

  const emptyResult: ProactiveWeeklySummaryPrompt = {
    showPrompt: false,
    mode: "PROACTIVE_IN_APP_PROMPT",
    previousWeekRange: prevRange,
    title: "Tu resumen pedagógico de la semana anterior está listo para revisar",
    message: "Revisa las evaluaciones y el avance de la semana anterior.",
    reviewUrl: "/app/resumen-semanal",
    hasPreviousWeekActivity: false,
  };

  if (!user) return emptyResult;

  // 1. Check if summary for previous week already exists
  const { data: existingSummary } = await supabase
    .from("weekly_summaries")
    .select("id, status, week_start, week_end")
    .eq("user_id", user.id)
    .eq("week_start", prevRange.weekStart)
    .eq("week_end", prevRange.weekEnd)
    .maybeSingle();

  if (existingSummary) {
    if (existingSummary.status === "reviewed" || existingSummary.status === "archived") {
      // Teacher already reviewed/archived it -> no prompt
      return {
        ...emptyResult,
        showPrompt: false,
        summaryId: existingSummary.id,
        status: existingSummary.status,
      };
    }
    // Existing unreviewed summary -> show prompt!
    return {
      showPrompt: true,
      mode: "PROACTIVE_IN_APP_PROMPT",
      previousWeekRange: prevRange,
      summaryId: existingSummary.id,
      status: existingSummary.status,
      title: "Tu resumen pedagógico de la semana anterior está listo para revisar",
      message: `Semana del ${prevRange.weekStart} al ${prevRange.weekEnd}. Revisa el panorama de evaluaciones, alertas y avances pedagógicos.`,
      reviewUrl: "/app/resumen-semanal",
      hasPreviousWeekActivity: true,
    };
  }

  // 2. If no summary exists yet, check if teacher has courses
  const { count: courseCount } = await supabase
    .from("courses")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);

  if (!courseCount || courseCount === 0) {
    return emptyResult;
  }

  return {
    showPrompt: true,
    mode: "PROACTIVE_IN_APP_PROMPT",
    previousWeekRange: prevRange,
    status: "not_generated",
    title: "Puedes preparar el resumen de la semana anterior",
    message: `Semana del ${prevRange.weekStart} al ${prevRange.weekEnd}. Consolida las evaluaciones, alertas y aprendizajes del periodo anterior.`,
    reviewUrl: "/app/resumen-semanal",
    hasPreviousWeekActivity: true,
  };
}

