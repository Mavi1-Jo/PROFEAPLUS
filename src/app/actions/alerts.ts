"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

const VALID_ALERT_STATUS = ["open", "in_progress", "resolved", "dismissed"] as const;

export interface GetAlertsInput {
  status?: string;
  courseId?: string;
  evaluationId?: string;
  studentId?: string;
  alertType?: string;
}

export interface AlertSummary {
  open: number;
  critical: number;
  warning: number;
  byType: Record<string, number>;
}


// ─── helpers ────────────────────────────────────────────────────────────────

function processStaleAlert(
  userId: string,
  dedupeKey: string,
  existingAlertsMap: Map<string, { id: string; status: string; alertType?: string }>,
  alertIdsToResolve: string[]
) {
  const existing = existingAlertsMap.get(dedupeKey);
  if (existing && (existing.status === "open" || existing.status === "in_progress")) {
    alertIdsToResolve.push(existing.id);
    // update state so we don't resolve it again
    existing.status = "resolved";
    return true;
  }
  return false;
}

interface UpsertAlertInput {
  userId: string;
  dedupeKey: string;
  alertType: string;
  severity: string;
  title: string;
  description?: string;
  recommendedAction?: string;
  courseId?: string | null;
  studentId?: string | null;
  evaluationId?: string | null;
  evaluationStudentId?: string | null;
  assessmentSubmissionId?: string | null;
  gradebookEntryId?: string | null;
  systemEventId?: string | null;
}

function processUpsertAlert(
  input: UpsertAlertInput,
  existingAlertsMap: Map<string, { id: string; status: string; alertType?: string }>,
  alertsToInsert: Record<string, unknown>[],
  alertIdsToUpdate: string[]
): "created" | "active" {
  const existing = existingAlertsMap.get(input.dedupeKey);

  if (existing) {
    if (existing.status === "open" || existing.status === "in_progress") {
      return "active";
    }
    alertIdsToUpdate.push(existing.id);
    existing.status = "open"; // local map update
    return "created";
  }

  alertsToInsert.push({
    user_id: input.userId,
    dedupe_key: input.dedupeKey,
    alert_type: input.alertType,
    severity: input.severity,
    status: "open",
    title: input.title,
    description: input.description ?? null,
    recommended_action: input.recommendedAction ?? null,
    course_id: input.courseId ?? null,
    student_id: input.studentId ?? null,
    evaluation_id: input.evaluationId ?? null,
    evaluation_student_id: input.evaluationStudentId ?? null,
    assessment_submission_id: input.assessmentSubmissionId ?? null,
    gradebook_entry_id: input.gradebookEntryId ?? null,
    system_event_id: input.systemEventId ?? null,
  });

  // To avoid duplicate insertions in the same run if the same dedupe key is hit twice
  existingAlertsMap.set(input.dedupeKey, { id: "temp-" + input.dedupeKey, status: "open", alertType: input.alertType });

  return "created";
}

function processInsertSystemEvent(
  input: {
    userId: string;
    eventType: string;
    severity: string;
    title: string;
    description?: string;
    courseId?: string | null;
    studentId?: string | null;
    evaluationId?: string | null;
    evaluationStudentId?: string | null;
    assessmentSubmissionId?: string | null;
    gradebookEntryId?: string | null;
  },
  eventsToInsert: Record<string, unknown>[]
) {
  eventsToInsert.push({
    user_id: input.userId,
    event_type: input.eventType,
    severity: input.severity,
    title: input.title,
    description: input.description ?? null,
    course_id: input.courseId ?? null,
    student_id: input.studentId ?? null,
    evaluation_id: input.evaluationId ?? null,
    evaluation_student_id: input.evaluationStudentId ?? null,
    assessment_submission_id: input.assessmentSubmissionId ?? null,
    gradebook_entry_id: input.gradebookEntryId ?? null,
  });
  return true;
}

// ─── main engine ────────────────────────────────────────────────────────────


export async function runAlertEngineForEvaluation(evaluationId: string): Promise<{
  eventsCreated: number;
  alertsCreated: number;
  alertsExisting: number;
  alertsResolved: number;
}> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  const { data: evaluation, error: evalError } = await supabase
    .from("evaluations")
    .select("id, course_id, title, status")
    .eq("id", evaluationId)
    .eq("user_id", user.id)
    .single();

  if (evalError || !evaluation) throw new Error("Evaluación no encontrada");

  const courseId = evaluation.course_id as string;

  const { data: evalStudents, error: esError } = await supabase
    .from("evaluation_students")
    .select("id, student_id, attendance_status, submission_status, grading_status")
    .eq("evaluation_id", evaluationId)
    .eq("user_id", user.id);

  if (esError) throw new Error(esError.message);
  const roster = (evalStudents ?? []) as Array<{
    id: string;
    student_id: string;
    attendance_status: string;
    submission_status: string;
    grading_status: string;
  }>;

  const { data: submissions } = await supabase
    .from("assessment_submissions")
    .select("id, evaluation_student_id, submission_status, grade_numeric, grade_text")
    .eq("evaluation_id", evaluationId)
    .eq("user_id", user.id);

  const { data: entries } = await supabase
    .from("gradebook_entries")
    .select("id, evaluation_student_id, grade_numeric, grade_text, status")
    .eq("evaluation_id", evaluationId)
    .eq("user_id", user.id);

  type SubmissionRow = {
    id: string;
    evaluation_student_id: string;
    submission_status: string;
    grade_numeric: number | null;
    grade_text: string | null;
  };
  type EntryRow = {
    id: string;
    evaluation_student_id: string;
    grade_numeric: number | null;
    grade_text: string | null;
    status: string;
  };

  const subMap = new Map<string, SubmissionRow>(
    (submissions ?? []).map((s: SubmissionRow) => [s.evaluation_student_id, s])
  );
  const entryMap = new Map<string, EntryRow>(
    (entries ?? []).map((e: EntryRow) => [e.evaluation_student_id, e])
  );


  const { data: existingAlerts } = await supabase
    .from("alerts")
    .select("id, status, dedupe_key, alert_type")
    .eq("user_id", user.id)
    .eq("evaluation_id", evaluationId);

  const existingAlertsMap = new Map<string, { id: string; status: string; alertType?: string }>(
    (existingAlerts ?? []).map((a: { id: string; status: string; dedupe_key: string; alert_type: string }) => [a.dedupe_key, { id: a.id, status: a.status, alertType: a.alert_type }])
  );

  let eventsCreated = 0;
  let alertsCreated = 0;
  let alertsExisting = 0;
  let alertsResolved = 0;

  const alertsToInsert: Record<string, unknown>[] = [];
  const alertIdsToUpdate: string[] = [];
  const alertIdsToResolve: string[] = [];
  const eventsToInsert: Record<string, unknown>[] = [];


  // Pattern used in every rule:
  //   1. Call upsertAlert first — it checks DB and returns "active" or "created".
  //   2. Only emit a system_event when "created" (new or re-opened condition).
  //   3. "active" → alertsExisting++, no system_event spam.

  // ── Rule 1: student_absent ───────────────────────────────────────────────
  for (const es of roster) {
    const dedupeKey = `student_absent:${es.id}`;
    if (es.attendance_status === "absent") {
      const alertResult = processUpsertAlert( {
        userId: user.id,
        dedupeKey,
        alertType: "student_absent",
        severity: "warning",
        title: "Alumno ausente en evaluación",
        description: "El alumno estaba esperado pero no asistió.",
        recommendedAction: "Revisar justificación o planificar evaluación de recuperación.",
        courseId,
        studentId: es.student_id,
        evaluationId,
        evaluationStudentId: es.id,
      }, existingAlertsMap, alertsToInsert, alertIdsToUpdate);
      if (alertResult === "active") {
        alertsExisting++;
      } else {
        const evtId = processInsertSystemEvent( {
          userId: user.id,
          eventType: "student_absent",
          severity: "warning",
          title: "Alumno ausente en evaluación",
          description: "El alumno estaba esperado pero aparece como ausente.",
          courseId,
          studentId: es.student_id,
          evaluationId,
          evaluationStudentId: es.id,
      }, eventsToInsert);
        if (evtId) eventsCreated++;
        alertsCreated++;
      }
    } else {
      const resolved = processStaleAlert(user.id, dedupeKey, existingAlertsMap, alertIdsToResolve);
      if (resolved) alertsResolved++;
    }
  }

  // ── Rule 2: missing_submission ───────────────────────────────────────────
  for (const es of roster) {
    const sub = subMap.get(es.id);
    if (!sub) continue;

    const dedupeKey = `missing_submission:${sub.id}`;
    if (sub.submission_status === "missing") {
      const alertResult = processUpsertAlert( {
        userId: user.id,
        dedupeKey,
        alertType: "missing_submission",
        severity: "warning",
        title: "Entrega faltante",
        description: "El alumno no entregó la evaluación.",
        recommendedAction: "Contactar al alumno o apoderado y definir plan de recuperación.",
        courseId,
        studentId: es.student_id,
        evaluationId,
        evaluationStudentId: es.id,
        assessmentSubmissionId: sub.id,
      }, existingAlertsMap, alertsToInsert, alertIdsToUpdate);
      if (alertResult === "active") {
        alertsExisting++;
      } else {
        const evtId = processInsertSystemEvent( {
          userId: user.id,
          eventType: "missing_submission",
          severity: "warning",
          title: "Entrega faltante",
          courseId,
          studentId: es.student_id,
          evaluationId,
          evaluationStudentId: es.id,
          assessmentSubmissionId: sub.id,
      }, eventsToInsert);
        if (evtId) eventsCreated++;
        alertsCreated++;
      }
    } else {
      const resolved = processStaleAlert(user.id, dedupeKey, existingAlertsMap, alertIdsToResolve);
      if (resolved) alertsResolved++;
    }
  }

  // ── Rule 3: pending_grade ────────────────────────────────────────────────
  for (const es of roster) {
    const sub = subMap.get(es.id);
    const entry = entryMap.get(es.id);
    const dedupeKey = `pending_grade:${es.id}`;

    const needsGrade =
      sub &&
      sub.submission_status === "submitted" &&
      (!entry || (entry.grade_numeric == null && !entry.grade_text && entry.status !== "published"));

    if (needsGrade) {
      const alertResult = processUpsertAlert( {
        userId: user.id,
        dedupeKey,
        alertType: "pending_grade",
        severity: "warning",
        title: "Nota pendiente",
        description: "El alumno entregó pero aún no tiene nota registrada.",
        recommendedAction: "Revisar la evidencia y registrar la nota en el libro de notas.",
        courseId,
        studentId: es.student_id,
        evaluationId,
        evaluationStudentId: es.id,
        assessmentSubmissionId: sub?.id ?? null,
        gradebookEntryId: entry?.id ?? null,
      }, existingAlertsMap, alertsToInsert, alertIdsToUpdate);
      if (alertResult === "active") {
        alertsExisting++;
      } else {
        const evtId = processInsertSystemEvent( {
          userId: user.id,
          eventType: "pending_grade",
          severity: "warning",
          title: "Nota pendiente",
          courseId,
          studentId: es.student_id,
          evaluationId,
          evaluationStudentId: es.id,
          assessmentSubmissionId: sub?.id ?? null,
          gradebookEntryId: entry?.id ?? null,
      }, eventsToInsert);
        if (evtId) eventsCreated++;
        alertsCreated++;
      }
    } else {
      const resolved = processStaleAlert(user.id, dedupeKey, existingAlertsMap, alertIdsToResolve);
      if (resolved) alertsResolved++;
    }
  }

  // ── Rule 4: pending_review ───────────────────────────────────────────────
  for (const es of roster) {
    const entry = entryMap.get(es.id);
    if (!entry) continue;

    const dedupeKey = `pending_review:${entry.id}`;
    if (entry.status === "pending_review") {
      const alertResult = processUpsertAlert( {
        userId: user.id,
        dedupeKey,
        alertType: "pending_review",
        severity: "info",
        title: "Corrección pendiente de revisión",
        description: "La nota está en estado 'En revisión' y aún no se ha publicado.",
        recommendedAction: "Revisar la corrección y publicar o devolver a borrador.",
        courseId,
        studentId: es.student_id,
        evaluationId,
        evaluationStudentId: es.id,
        gradebookEntryId: entry.id,
      }, existingAlertsMap, alertsToInsert, alertIdsToUpdate);
      if (alertResult === "active") {
        alertsExisting++;
      } else {
        const evtId = processInsertSystemEvent( {
          userId: user.id,
          eventType: "pending_review",
          severity: "info",
          title: "Corrección pendiente de revisión",
          courseId,
          studentId: es.student_id,
          evaluationId,
          evaluationStudentId: es.id,
          gradebookEntryId: entry.id,
      }, eventsToInsert);
        if (evtId) eventsCreated++;
        alertsCreated++;
      }
    } else {
      const resolved = processStaleAlert(user.id, dedupeKey, existingAlertsMap, alertIdsToResolve);
      if (resolved) alertsResolved++;
    }
  }

  // ── Rule 5: evaluation_incomplete ────────────────────────────────────────
  // Include both open and in_progress so that teacher-acknowledged child alerts
  // still keep the parent evaluation_incomplete alert active.

  const dedupeKeyEval = `evaluation_incomplete:${evaluationId}`;

  let hasActiveChildAlerts = false;
  const childAlertTypes = ["student_absent", "missing_submission", "pending_grade", "pending_review"];

  for (const alert of existingAlertsMap.values()) {
    if ((alert.status === "open" || alert.status === "in_progress") && alert.alertType && childAlertTypes.includes(alert.alertType)) {
      hasActiveChildAlerts = true;
      break;
    }
  }


  if (hasActiveChildAlerts) {
    const alertResult = processUpsertAlert( {
      userId: user.id,
      dedupeKey: dedupeKeyEval,
      alertType: "evaluation_incomplete",
      severity: "warning",
      title: "Evaluación incompleta",
      description: "La evaluación tiene alumnos con situaciones pendientes.",
      recommendedAction: "Revisar los alumnos pendientes antes de cerrar la evaluación.",
      courseId,
      evaluationId,
    }, existingAlertsMap, alertsToInsert, alertIdsToUpdate);
    if (alertResult === "active") {
      alertsExisting++;
    } else {
      const evtId = processInsertSystemEvent( {
        userId: user.id,
        eventType: "evaluation_incomplete",
        severity: "warning",
        title: "Evaluación incompleta",
        courseId,
        evaluationId,
      }, eventsToInsert);
      if (evtId) eventsCreated++;
      alertsCreated++;
    }
  } else {
    const resolved = processStaleAlert(user.id, dedupeKeyEval, existingAlertsMap, alertIdsToResolve);
    if (resolved) alertsResolved++;
  }


  if (alertsToInsert.length > 0) {
    const { error } = await supabase.from("alerts").insert(alertsToInsert);
    if (error && !error.message.includes("duplicate key")) {
      throw new Error(error.message);
    }
  }

  if (alertIdsToUpdate.length > 0) {
    // Supabase JS doesn't easily support bulk update with different values, but we are updating them all to the same values
    const { error } = await supabase
      .from("alerts")
      .update({
        status: "open",
        resolved_at: null,
        updated_at: new Date().toISOString(),
      })
      .in("id", alertIdsToUpdate);
    if (error) throw new Error(error.message);
  }

  if (alertIdsToResolve.length > 0) {
    const { error } = await supabase
      .from("alerts")
      .update({
        status: "resolved",
        resolved_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .in("id", alertIdsToResolve);
    if (error) throw new Error(error.message);
  }

  if (eventsToInsert.length > 0) {
    const { error } = await supabase.from("system_events").insert(eventsToInsert);
    if (error) throw new Error(error.message);
  }

  revalidatePath(`/app/evaluaciones/${evaluationId}`);
  revalidatePath("/app/alertas");


  return { eventsCreated, alertsCreated, alertsExisting, alertsResolved };
}

// ─── getAlerts ───────────────────────────────────────────────────────────────

export async function getAlerts(input?: GetAlertsInput) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  let query = supabase
    .from("alerts")
    .select(
      "id, alert_type, severity, status, title, description, recommended_action, dedupe_key, resolved_at, created_at, updated_at, course_id, student_id, evaluation_id, evaluation_student_id, assessment_submission_id, gradebook_entry_id, courses:course_id(id, name), students:student_id(id, first_name, last_name), evaluations:evaluation_id(id, title)"
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (input?.status) query = query.eq("status", input.status);
  if (input?.courseId) query = query.eq("course_id", input.courseId);
  if (input?.evaluationId) query = query.eq("evaluation_id", input.evaluationId);
  if (input?.studentId) query = query.eq("student_id", input.studentId);
  if (input?.alertType) query = query.eq("alert_type", input.alertType);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

// ─── updateAlertStatus ───────────────────────────────────────────────────────

export async function updateAlertStatus(alertId: string, status: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  if (!(VALID_ALERT_STATUS as readonly string[]).includes(status)) {
    throw new Error("Estado de alerta inválido");
  }

  const updates: Record<string, unknown> = {
    status,
    updated_at: new Date().toISOString(),
  };

  if (status === "resolved" || status === "dismissed") {
    updates.resolved_at = new Date().toISOString();
  }

  const { error } = await supabase
    .from("alerts")
    .update(updates)
    .eq("id", alertId)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/alertas");
  return { success: true };
}

// ─── getAlertSummary ─────────────────────────────────────────────────────────

export async function getAlertSummary(): Promise<AlertSummary> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  const { data, error } = await supabase
    .from("alerts")
    .select("alert_type, severity, status")
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  const rows = (data ?? []) as Array<{ alert_type: string; severity: string; status: string }>;

  const open = rows.filter((r) => r.status === "open").length;
  const critical = rows.filter((r) => r.severity === "critical" && r.status === "open").length;
  const warning = rows.filter((r) => r.severity === "warning" && r.status === "open").length;

  const byType: Record<string, number> = {};
  for (const r of rows.filter((r) => r.status === "open")) {
    byType[r.alert_type] = (byType[r.alert_type] ?? 0) + 1;
  }

  return { open, critical, warning, byType };
}
