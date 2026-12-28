"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { assertResourceWithinLimit } from "@/lib/entitlement-service";
import { MAX_GRADE } from "@/lib/grading/grade-input";

export interface CreateEvaluationInput {
  courseId: string;
  title: string;
  subject?: string;
  assessmentNumber?: string;
  assessmentType?: string;
  scheduledDate?: string;
  oaCodes?: string[];
  /** Objetivo de aprendizaje redactado por el profesor (texto libre, max 2000). */
  objectiveText?: string;
  rubricId?: string;
  /** Preparación de prueba desde la que se crea la evaluación (PROFEA-275). */
  testPrepId?: string;
}

export interface UpdateStudentStatusInput {
  evaluationStudentId: string;
  evaluationId: string;
  attendanceStatus?: string;
  submissionStatus?: string;
  gradingStatus?: string;
  makeupDate?: string | null;
  metadata?: Record<string, unknown>;
}

const VALID_ATTENDANCE = ['expected', 'present', 'absent', 'justified', 'exempted', 'late'] as const;
const VALID_SUBMISSION = ['pending', 'submitted', 'missing', 'excused'] as const;
const VALID_GRADING = ['not_started', 'in_review', 'needs_teacher_approval', 'graded'] as const;
const VALID_STATUS = ['draft', 'scheduled', 'in_progress', 'grading', 'incomplete', 'closed', 'archived'] as const;

export async function createEvaluation(input: CreateEvaluationInput) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  await assertResourceWithinLimit(user.id, "evaluations");

  if (!input.title.trim()) throw new Error("El título es obligatorio");
  if (!input.courseId) throw new Error("El curso es obligatorio");

  const { data: course, error: courseError } = await supabase
    .from("courses")
    .select("id")
    .eq("id", input.courseId)
    .eq("user_id", user.id)
    .single();

  if (courseError || !course) throw new Error("Curso no encontrado o no autorizado");

  const { data, error } = await supabase
    .from("evaluations")
    .insert({
      user_id: user.id,
      course_id: input.courseId,
      title: input.title.trim(),
      subject: input.subject || null,
      assessment_number: input.assessmentNumber || null,
      assessment_type: input.assessmentType || "test",
      scheduled_date: input.scheduledDate || null,
      oa_codes: input.oaCodes ?? [],
      objective_text: input.objectiveText?.trim().slice(0, 2000) || null,
      rubric_id: input.rubricId || null,
      max_score: MAX_GRADE,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  revalidatePath("/app/evaluaciones");
  return data;
}

export async function createEvaluationWithRoster(input: CreateEvaluationInput) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");
  if (!input.title.trim()) throw new Error("El título es obligatorio");
  if (!input.courseId) throw new Error("El curso es obligatorio");

  const { data: course, error: courseError } = await supabase
    .from("courses")
    .select("id")
    .eq("id", input.courseId)
    .eq("user_id", user.id)
    .single();

  if (courseError || !course) throw new Error("Curso no encontrado o no autorizado");

  // PROFEA-275: solo se enlaza una preparación propia.
  if (input.testPrepId) {
    const { data: testPrep } = await supabase
      .from("test_prep_documents")
      .select("id")
      .eq("id", input.testPrepId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!testPrep) throw new Error("La preparación de origen no existe o no está autorizada");
  }

  const { data: evaluation, error: evalError } = await supabase
    .from("evaluations")
    .insert({
      user_id: user.id,
      course_id: input.courseId,
      title: input.title.trim(),
      subject: input.subject || null,
      assessment_number: input.assessmentNumber || null,
      assessment_type: input.assessmentType || "test",
      scheduled_date: input.scheduledDate || null,
      oa_codes: input.oaCodes ?? [],
      objective_text: input.objectiveText?.trim().slice(0, 2000) || null,
      rubric_id: input.rubricId || null,
      max_score: MAX_GRADE,
      ...(input.testPrepId ? { source_test_prep_id: input.testPrepId } : {}),
    })
    .select()
    .single();

  if (evalError) throw new Error(evalError.message);

  const { data: students, error: studentsError } = await supabase
    .from("students")
    .select("id")
    .eq("course_id", input.courseId)
    .eq("user_id", user.id);

  // PROFEA-940: sin nómina la evaluación quedaría a medias; se elimina la recién creada.
  const discard = async () => {
    const { error } = await supabase.from("evaluations").delete().eq("id", evaluation.id).eq("user_id", user.id);
    return new Error(
      error
        ? "La evaluación quedó creada sin estudiantes. Ábrela y sincroniza la nómina."
        : "No se pudo cargar la nómina, así que la evaluación no se creó. Vuelve a intentarlo.",
    );
  };

  if (studentsError) throw await discard();

  const studentList = students ?? [];

  if (studentList.length > 0) {
    const rosterRows = studentList.map((s: { id: string }) => ({
      user_id: user.id,
      evaluation_id: evaluation.id,
      course_id: input.courseId,
      student_id: s.id,
    }));

    const { error: rosterError } = await supabase
      .from("evaluation_students")
      .insert(rosterRows);

    if (rosterError && !rosterError.message.includes("duplicate key")) {
      throw await discard();
    }
  }

  revalidatePath("/app/evaluaciones");
  return { evaluation, studentCount: studentList.length };
}

export async function getEvaluations(courseId?: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  const baseQuery = supabase
    .from("evaluations")
    .select(`
      id, title, subject, assessment_number, assessment_type,
      scheduled_date, status, created_at, oa_codes, objective_text,
      courses:course_id (id, name),
      evaluation_students (id, attendance_status, submission_status)
    `)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  const { data, error } = courseId
    ? await baseQuery.eq("course_id", courseId)
    : await baseQuery;

  if (error) throw new Error(error.message);

  return (data ?? []).map((ev) => {
    const roster: { attendance_status: string; submission_status: string }[] =
      ev.evaluation_students ?? [];
    const total = roster.length;
    const present = roster.filter((r) => r.attendance_status === "present").length;
    const absent = roster.filter((r) => r.attendance_status === "absent").length;
    const justified = roster.filter((r) => r.attendance_status === "justified").length;
    const pending = roster.filter(
      (r) => r.attendance_status === "expected" && r.submission_status === "pending"
    ).length;
    return {
      id: ev.id as string,
      title: ev.title as string,
      subject: ev.subject as string | null,
      assessment_number: ev.assessment_number as string | null,
      assessment_type: ev.assessment_type as string,
      oa_codes: (Array.isArray(ev.oa_codes) ? (ev.oa_codes as unknown[]).filter((c): c is string => typeof c === "string") : []) as string[],
      objective_text: (ev.objective_text as string | null) ?? null,
      scheduled_date: ev.scheduled_date as string | null,
      status: ev.status as string,
      created_at: ev.created_at as string,
      courses: ev.courses as unknown as { id: string; name: string } | null,
      counts: { total, present, absent, justified, pending },
    };
  });
}

export async function getEvaluationDetail(evaluationId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  const { data, error } = await supabase
    .from("evaluations")
    .select(`
      *,
      courses:course_id (id, name, level),
      evaluation_students (
        id, student_id, expected, attendance_status,
        submission_status, grading_status, due_date, makeup_date, metadata,
        students:student_id (id, first_name, last_name)
      )
    `)
    .eq("id", evaluationId)
    .eq("user_id", user.id)
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function updateEvaluationStudentStatus(input: UpdateStudentStatusInput) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if (input.attendanceStatus !== undefined) {
    if (!(VALID_ATTENDANCE as readonly string[]).includes(input.attendanceStatus)) {
      throw new Error("Estado de asistencia inválido");
    }
    updates.attendance_status = input.attendanceStatus;
  }
  if (input.submissionStatus !== undefined) {
    if (!(VALID_SUBMISSION as readonly string[]).includes(input.submissionStatus)) {
      throw new Error("Estado de entrega inválido");
    }
    updates.submission_status = input.submissionStatus;
  }
  if (input.gradingStatus !== undefined) {
    if (!(VALID_GRADING as readonly string[]).includes(input.gradingStatus)) {
      throw new Error("Estado de corrección inválido");
    }
    updates.grading_status = input.gradingStatus;
  }
  if (input.makeupDate !== undefined) {
    updates.makeup_date = input.makeupDate;
  }
  if (input.metadata !== undefined) {
    updates.metadata = input.metadata;
  }

  const { error } = await supabase
    .from("evaluation_students")
    .update(updates)
    .eq("id", input.evaluationStudentId)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
  revalidatePath(`/app/evaluaciones/${input.evaluationId}`);
  return { success: true };
}

export async function updateEvaluationStatus(evaluationId: string, status: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  if (!(VALID_STATUS as readonly string[]).includes(status)) {
    throw new Error("Estado de evaluación inválido");
  }

  const { error } = await supabase
    .from("evaluations")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", evaluationId)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
  revalidatePath("/app/evaluaciones");
  revalidatePath(`/app/evaluaciones/${evaluationId}`);
  return { success: true };
}

export async function syncEvaluationRoster(evaluationId: string) {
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

  const { data: existing, error: existingError } = await supabase
    .from("evaluation_students")
    .select("student_id")
    .eq("evaluation_id", evaluationId);

  if (existingError) throw new Error(existingError.message);

  const existingIds = new Set((existing ?? []).map((r: { student_id: string }) => r.student_id));

  const { data: students, error: studentsError } = await supabase
    .from("students")
    .select("id")
    .eq("course_id", evaluation.course_id)
    .eq("user_id", user.id);

  if (studentsError) throw new Error(studentsError.message);

  const newStudents = (students ?? []).filter(
    (s: { id: string }) => !existingIds.has(s.id)
  );

  if (newStudents.length > 0) {
    const rows = newStudents.map((s: { id: string }) => ({
      user_id: user.id,
      evaluation_id: evaluationId,
      course_id: evaluation.course_id,
      student_id: s.id,
    }));

    const { error: insertError } = await supabase
      .from("evaluation_students")
      .insert(rows);

    if (insertError && !insertError.message.includes("duplicate key")) {
      throw new Error(insertError.message);
    }
  }

  revalidatePath(`/app/evaluaciones/${evaluationId}`);
  return { added: newStudents.length };
}
