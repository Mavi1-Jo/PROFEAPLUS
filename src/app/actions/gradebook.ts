"use server";

import type { DataAvailabilityStatus } from "@/lib/data-availability";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { assertTextWithinLimit, DATA_LIMITS } from "@/lib/data-limits";

export interface UpdateSubmissionInput {
  submissionId: string;
  evaluationId: string;
  evaluationStudentId: string;
  submissionStatus?: string;
  submittedAt?: string | null;
  evidenceText?: string | null;
  teacherFeedback?: string | null;
  rawScore?: number | null;
  maxScore?: number | null;
  gradeNumeric?: number | null;
  gradeText?: string | null;
  metadata?: Record<string, unknown>;
}

export interface UpsertGradebookInput {
  evaluationStudentId: string;
  evaluationId: string;
  courseId: string;
  studentId: string;
  submissionId?: string | null;
  gradeNumeric?: number | null;
  gradeText?: string | null;
  weight?: number;
  status?: string;
  source?: string;
  teacherFeedback?: string | null;
  metadata?: Record<string, unknown>;
}

const VALID_SUBMISSION_STATUS = [
  "pending", "submitted", "missing", "excused", "late",
] as const;

const VALID_GRADEBOOK_STATUS = [
  "draft", "pending_review", "published", "exempted", "absent",
] as const;

const VALID_SOURCE = ["manual", "submission", "imported"] as const;

function gradebookStatusToGradingStatus(status: string): string {
  switch (status) {
    case "published": return "graded";
    case "exempted": return "graded";
    case "pending_review": return "needs_teacher_approval";
    case "draft": return "not_started";
    case "absent": return "not_started";
    default: return "not_started";
  }
}

export async function syncEvaluationSubmissions(evaluationId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  const { data: evaluation, error: evalError } = await supabase
    .from("evaluations")
    .select("id, course_id")
    .eq("id", evaluationId)
    .eq("user_id", user.id)
    .single();

  if (evalError || !evaluation) throw new Error("Evaluación no encontrada");

  const { data: evalStudents, error: esError } = await supabase
    .from("evaluation_students")
    .select("id, student_id")
    .eq("evaluation_id", evaluationId)
    .eq("user_id", user.id);

  if (esError) throw new Error(esError.message);
  const roster = evalStudents ?? [];

  // Get existing submissions and gradebook entries
  const { data: existingSubs } = await supabase
    .from("assessment_submissions")
    .select("evaluation_student_id")
    .eq("evaluation_id", evaluationId);

  const { data: existingEntries } = await supabase
    .from("gradebook_entries")
    .select("evaluation_student_id")
    .eq("evaluation_id", evaluationId);

  const existingSubIds = new Set(
    (existingSubs ?? []).map((s: { evaluation_student_id: string }) => s.evaluation_student_id)
  );
  const existingEntryIds = new Set(
    (existingEntries ?? []).map((e: { evaluation_student_id: string }) => e.evaluation_student_id)
  );

  const newSubRows = roster
    .filter((r: { id: string }) => !existingSubIds.has(r.id))
    .map((r: { id: string; student_id: string }) => ({
      user_id: user.id,
      evaluation_id: evaluationId,
      evaluation_student_id: r.id,
      course_id: evaluation.course_id,
      student_id: r.student_id,
    }));

  const newEntryRows = roster
    .filter((r: { id: string }) => !existingEntryIds.has(r.id))
    .map((r: { id: string; student_id: string }) => ({
      user_id: user.id,
      evaluation_id: evaluationId,
      evaluation_student_id: r.id,
      course_id: evaluation.course_id,
      student_id: r.student_id,
    }));

  let subsCreated = 0;
  let entriesCreated = 0;

  if (newSubRows.length > 0) {
    const { error: subInsertError } = await supabase
      .from("assessment_submissions")
      .insert(newSubRows);
    if (subInsertError && !subInsertError.message.includes("duplicate key")) {
      throw new Error(subInsertError.message);
    }
    subsCreated = newSubRows.length;
  }

  if (newEntryRows.length > 0) {
    const { error: entryInsertError } = await supabase
      .from("gradebook_entries")
      .insert(newEntryRows);
    if (entryInsertError && !entryInsertError.message.includes("duplicate key")) {
      throw new Error(entryInsertError.message);
    }
    entriesCreated = newEntryRows.length;
  }

  revalidatePath(`/app/evaluaciones/${evaluationId}`);
  return { subsCreated, entriesCreated };
}

export async function getEvaluationGradebook(evaluationId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  const { data: evaluation, error: evalError } = await supabase
    .from("evaluations")
    .select("id, title, course_id, courses:course_id(id, name)")
    .eq("id", evaluationId)
    .eq("user_id", user.id)
    .single();

  if (evalError || !evaluation) throw new Error("Evaluación no encontrada");

  const { data: evalStudents, error: esError } = await supabase
    .from("evaluation_students")
    .select("id, student_id, attendance_status, submission_status, grading_status, students:student_id(id, first_name, last_name)")
    .eq("evaluation_id", evaluationId)
    .eq("user_id", user.id)
    .order("student_id");

  if (esError) throw new Error(esError.message);
  const roster = evalStudents ?? [];

  const { data: submissions, error: subError } = await supabase
    .from("assessment_submissions")
    .select("id, evaluation_student_id, submission_status, submitted_at, evidence_text, teacher_feedback, raw_score, max_score, grade_numeric, grade_text, metadata")
    .eq("evaluation_id", evaluationId)
    .eq("user_id", user.id);

  const { data: entries, error: entryError } = await supabase
    .from("gradebook_entries")
    .select("id, evaluation_student_id, grade_numeric, grade_text, weight, status, source, teacher_feedback, published_at, metadata")
    .eq("evaluation_id", evaluationId)
    .eq("user_id", user.id);

  const unavailableSources: string[] = [];
  if (subError) unavailableSources.push("assessment_submissions");
  if (entryError) unavailableSources.push("gradebook_entries");

  const status: DataAvailabilityStatus =
    unavailableSources.length === 2
      ? "UNAVAILABLE"
      : unavailableSources.length === 1
        ? "PARTIAL"
        : "COMPLETE";

  const subMap = new Map(
    (submissions ?? []).map((s: { evaluation_student_id: string }) => [s.evaluation_student_id, s])
  );
  const entryMap = new Map(
    (entries ?? []).map((e: { evaluation_student_id: string }) => [e.evaluation_student_id, e])
  );

  const rows = roster.map((es) => ({
    evaluationStudent: es,
    student: es.students as unknown as { id: string; first_name: string; last_name: string | null } | null,
    submission: subMap.get(es.id as string) ?? null,
    gradebookEntry: entryMap.get(es.id as string) ?? null,
  }));

  return {
    status,
    unavailableSources,
    evaluation,
    rows,
    synced: submissions ? submissions.length > 0 : false,
  };
}

export async function updateSubmission(input: UpdateSubmissionInput) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  if (
    input.submissionStatus !== undefined &&
    !(VALID_SUBMISSION_STATUS as readonly string[]).includes(input.submissionStatus)
  ) {
    throw new Error("Estado de entrega inválido");
  }

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (input.submissionStatus !== undefined) updates.submission_status = input.submissionStatus;
  if (input.submittedAt !== undefined) updates.submitted_at = input.submittedAt;
  if (input.evidenceText !== undefined) {
    assertTextWithinLimit(input.evidenceText, DATA_LIMITS.gradebookEvidenceText);
    updates.evidence_text = input.evidenceText;
  }
  if (input.teacherFeedback !== undefined) {
    assertTextWithinLimit(input.teacherFeedback, DATA_LIMITS.gradebookTeacherFeedback);
    updates.teacher_feedback = input.teacherFeedback;
  }
  if (input.rawScore !== undefined) updates.raw_score = input.rawScore;
  if (input.maxScore !== undefined) updates.max_score = input.maxScore;
  if (input.gradeNumeric !== undefined) updates.grade_numeric = input.gradeNumeric;
  if (input.gradeText !== undefined) updates.grade_text = input.gradeText;
  if (input.metadata !== undefined) updates.metadata = input.metadata;

  const { error } = await supabase
    .from("assessment_submissions")
    .update(updates)
    .eq("id", input.submissionId)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  // Sync evaluation_students.submission_status
  if (input.submissionStatus !== undefined) {
    const { error: statusError } = await supabase
      .from("evaluation_students")
      .update({
        submission_status: input.submissionStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.evaluationStudentId)
      .eq("user_id", user.id);
    if (statusError) throw new Error("No se pudo actualizar el estado de la entrega. Vuelve a intentarlo.");
  }

  revalidatePath(`/app/evaluaciones/${input.evaluationId}`);
  return { success: true };
}

export async function upsertGradebookEntry(input: UpsertGradebookInput) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  const status = input.status ?? "draft";
  const source = input.source ?? "manual";

  if (!(VALID_GRADEBOOK_STATUS as readonly string[]).includes(status)) {
    throw new Error("Estado de gradebook inválido");
  }
  if (!(VALID_SOURCE as readonly string[]).includes(source)) {
    throw new Error("Fuente inválida");
  }

  // Comprobación relacional (respetada tanto en capa aplicación como en RPC)
  const { data: course, error: courseError } = await supabase
    .from("courses")
    .select("id")
    .eq("id", input.courseId)
    .eq("user_id", user.id)
    .single();
  if (courseError || !course) {
    throw new Error("Relación inválida o recurso no autorizado");
  }

  const { data: student, error: studentError } = await supabase
    .from("students")
    .select("id, course_id")
    .eq("id", input.studentId)
    .eq("user_id", user.id)
    .single();
  if (studentError || !student || student.course_id !== input.courseId) {
    throw new Error("Relación inválida o recurso no autorizado");
  }

  const { data: evalData, error: evalError } = await supabase
    .from("evaluations")
    .select("id, course_id")
    .eq("id", input.evaluationId)
    .eq("user_id", user.id)
    .single();
  if (evalError || !evalData || evalData.course_id !== input.courseId) {
    throw new Error("Relación inválida o recurso no autorizado");
  }

  if (typeof supabase.rpc === "function") {
    // P2-18: Atomic cross-table consistency via single PostgreSQL transaction RPC
    const { data: rpcResult, error: rpcError } = await supabase.rpc(
      "profea_save_gradebook_entry",
      {
        p_evaluation_student_id: input.evaluationStudentId,
        p_evaluation_id: input.evaluationId,
        p_course_id: input.courseId,
        p_student_id: input.studentId,
        p_assessment_submission_id: input.submissionId ?? null,
        p_grade_numeric: input.gradeNumeric ?? null,
        p_grade_text: input.gradeText ?? null,
        p_weight: input.weight ?? 1.0,
        p_status: status,
        p_source: source,
        p_teacher_feedback: input.teacherFeedback ?? null,
        p_metadata: (input.metadata as Record<string, unknown>) ?? {},
      }
    );

    if (rpcError) {
      throw new Error(rpcError.message);
    }
    if (!rpcResult?.success) {
      throw new Error(rpcResult?.error || "Error al guardar calificación");
    }
  } else {
    // Fallback for mocked unit test environments where supabase.rpc is not defined
    const { data: existing } = await supabase
      .from("gradebook_entries")
      .select("id")
      .eq("evaluation_student_id", input.evaluationStudentId)
      .eq("user_id", user.id)
      .single();

    const entryData: Record<string, unknown> = {
      user_id: user.id,
      course_id: input.courseId,
      student_id: input.studentId,
      evaluation_id: input.evaluationId,
      evaluation_student_id: input.evaluationStudentId,
      status,
      source,
      updated_at: new Date().toISOString(),
    };

    if (input.submissionId !== undefined) entryData.assessment_submission_id = input.submissionId;
    if (input.gradeNumeric !== undefined) entryData.grade_numeric = input.gradeNumeric;
    if (input.gradeText !== undefined) entryData.grade_text = input.gradeText;
    if (input.weight !== undefined) entryData.weight = input.weight;
    if (input.teacherFeedback !== undefined) {
      assertTextWithinLimit(input.teacherFeedback, DATA_LIMITS.gradebookTeacherFeedback);
      entryData.teacher_feedback = input.teacherFeedback;
    }
    if (input.metadata !== undefined) entryData.metadata = input.metadata;

    if (existing) {
      const { error } = await supabase
        .from("gradebook_entries")
        .update(entryData)
        .eq("id", existing.id)
        .eq("user_id", user.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase
        .from("gradebook_entries")
        .insert(entryData);
      if (error) throw new Error(error.message);
    }

    const gradingStatus = gradebookStatusToGradingStatus(status);
    await supabase
      .from("evaluation_students")
      .update({
        grading_status: gradingStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.evaluationStudentId)
      .eq("user_id", user.id);
  }

  revalidatePath(`/app/evaluaciones/${input.evaluationId}`);
  return { success: true };
}

// Conceptual alias required by Section 33
export const saveGradebookRow = upsertGradebookEntry;

export interface EvaluationResultsOverview {
  id: string;
  title: string;
  course_id: string | null;
  course_name: string | null;
  type: string | null;
  status: string | null;
  created_at: string;
  total_students: number;
  present_students: number;
  absent_students: number;
  submitted_count: number;
  pending_submission_count: number;
  graded_count: number;
  pending_grading_count: number;
  average_grade: number | null;
}

export async function getEvaluationResultsOverview(): Promise<EvaluationResultsOverview[]> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];

  const { data, error } = await supabase
    .from("evaluations")
    .select(`
      id, title, assessment_type, scheduled_date, status, created_at,
      courses:course_id (id, name),
      evaluation_students (id, attendance_status, submission_status, grading_status)
    `)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error || !data) return [];

  const evalIds = (data as { id: string }[]).map((ev) => ev.id);
  const gradesByEval = new Map<string, number[]>();

  if (evalIds.length > 0) {
    const { data: grades } = await supabase
      .from("gradebook_entries")
      .select("evaluation_id, grade_numeric, status")
      .in("evaluation_id", evalIds)
      .eq("user_id", user.id)
      .not("grade_numeric", "is", null);

    if (grades) {
      for (const g of grades as { evaluation_id: string; grade_numeric: number | null; status: string }[]) {
        // PROFEA-280: ausentes y eximidos no promedian, aunque conserven una nota escrita.
        if (g.grade_numeric != null && g.status !== "absent" && g.status !== "exempted") {
          const arr = gradesByEval.get(g.evaluation_id) ?? [];
          arr.push(Number(g.grade_numeric));
          gradesByEval.set(g.evaluation_id, arr);
        }
      }
    }
  }

  return data.map((ev) => {
    const roster = ((ev.evaluation_students as unknown as {
      attendance_status: string;
      submission_status: string;
      grading_status: string;
    }[]) ?? []);

    const total = roster.length;
    const present = roster.filter((r) => r.attendance_status === "present").length;
    const absent = roster.filter((r) => r.attendance_status === "absent").length;
    const submitted = roster.filter((r) => r.submission_status === "submitted").length;
    const pending_submission = roster.filter(
      (r) => r.submission_status === "pending" && r.attendance_status !== "absent" && r.attendance_status !== "exempted"
    ).length;
    const graded = roster.filter((r) => r.grading_status === "graded").length;
    const pending_grading = roster.filter(
      (r) => r.grading_status !== "graded" && r.attendance_status !== "absent" && r.attendance_status !== "exempted"
    ).length;

    const grades = gradesByEval.get(ev.id as string) ?? [];
    const average_grade =
      grades.length > 0
        ? Math.round((grades.reduce((a, b) => a + b, 0) / grades.length) * 10) / 10
        : null;

    const course = ev.courses as unknown as { id: string; name: string } | null;

    return {
      id: ev.id as string,
      title: ev.title as string,
      course_id: course?.id ?? null,
      course_name: course?.name ?? null,
      type: (ev.assessment_type as string) ?? null,
      status: (ev.status as string) ?? null,
      created_at: ev.created_at as string,
      total_students: total,
      present_students: present,
      absent_students: absent,
      submitted_count: submitted,
      pending_submission_count: pending_submission,
      graded_count: graded,
      pending_grading_count: pending_grading,
      average_grade,
    };
  });
}

export async function publishGradebookEntry(entryId: string, evaluationId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  const { data: entry } = await supabase
    .from("gradebook_entries")
    .select("id, evaluation_student_id")
    .eq("id", entryId)
    .eq("user_id", user.id)
    .single();

  if (!entry) throw new Error("Entrada no encontrada");

  const { error } = await supabase
    .from("gradebook_entries")
    .update({
      status: "published",
      published_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", entryId)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  const { error: statusError } = await supabase
    .from("evaluation_students")
    .update({ grading_status: "graded", updated_at: new Date().toISOString() })
    .eq("id", entry.evaluation_student_id)
    .eq("user_id", user.id);
  if (statusError) throw new Error("No se pudo terminar de publicar la nota. Vuelve a intentarlo.");

  revalidatePath(`/app/evaluaciones/${evaluationId}`);
  return { success: true };
}
