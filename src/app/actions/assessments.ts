"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export interface GradingRecord {
  id: string;
  course_id: string;
  student_id: string;
  evaluation_id: string;
  status: string;
  ai_draft_feedback: string | null;
  teacher_edited_feedback: string | null;
  suggested_score: number | null;
  approved_score: number | null;
  created_at: string;
  approved_at: string | null;
}

export async function listGradingRecords(courseId: string, studentId?: string): Promise<GradingRecord[]> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];

  let query = supabase
    .from("grading_records")
    .select("*")
    .eq("user_id", user.id)
    .eq("course_id", courseId)
    .neq("status", "archived")
    .order("created_at", { ascending: false });

  if (studentId) {
    query = query.eq("student_id", studentId);
  }

  const { data } = await query;
  return data || [];
}

export async function getGradingRecord(id: string): Promise<GradingRecord | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("grading_records")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  return data;
}

export async function saveGradingDraft(params: {
  courseId: string;
  studentId: string;
  evaluationId: string;
  submissionId?: string;
  rubricId?: string;
  inputType: string;
  teacherInstructions?: string;
  aiDraftFeedback: string;
  suggestedScore?: number;
}): Promise<{ id: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autorizado");

  const { data, error } = await supabase
    .from("grading_records")
    .insert({
      user_id: user.id,
      course_id: params.courseId,
      student_id: params.studentId,
      evaluation_id: params.evaluationId,
      submission_id: params.submissionId || null,
      rubric_id: params.rubricId || null,
      input_type: params.inputType,
      teacher_instructions: params.teacherInstructions || null,
      ai_draft_feedback: params.aiDraftFeedback,
      suggested_score: params.suggestedScore || null,
      status: "draft"
    })
    .select("id")
    .single();

  if (error) throw new Error(error.message);
  revalidatePath(`/app/evaluar`);
  return { id: data.id };
}

export async function updateTeacherReview(id: string, feedback: string, score: number): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autorizado");

  const { error } = await supabase
    .from("grading_records")
    .update({
      teacher_edited_feedback: feedback,
      approved_score: score,
      status: "reviewed"
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
  revalidatePath(`/app/evaluar`);
}

export async function approveGradingRecord(id: string): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autorizado");

  // Load the record
  const record = await getGradingRecord(id);
  if (!record) throw new Error("Registro no encontrado");
  if (record.status === "approved") return; // Idempotent

  // Update status to approved
  const { error: updateError } = await supabase
    .from("grading_records")
    .update({
      status: "approved",
      approved_at: new Date().toISOString()
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (updateError) throw new Error(updateError.message);

  // Write to gradebook_entries (upsert)
  const { error: gbError } = await supabase
    .from("gradebook_entries")
    .upsert({
      user_id: user.id,
      student_id: record.student_id,
      evaluation_id: record.evaluation_id,
      course_id: record.course_id,
      grade_numeric: record.approved_score || record.suggested_score || 0,
      published_at: new Date().toISOString()
    }, { onConflict: "evaluation_id,student_id" });

  if (gbError) throw new Error(gbError.message);

  revalidatePath(`/app/cursos/${record.course_id}`);
}

export async function archiveGradingRecord(id: string): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autorizado");

  const { error } = await supabase
    .from("grading_records")
    .update({ status: "archived", archived_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
}

// Facade compatible for UI history reader
export interface Assessment {
  id: string;
  title: string;
  final_grade: string;
  created_at: string;
  courses?: { name: string } | null;
  students?: { first_name: string; last_name: string } | null;
  rubrics?: { name: string } | null;
}

export async function getAssessments(): Promise<Assessment[]> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];

  const { data } = await supabase
    .from("gradebook_entries")
    .select(`
      id,
      grade_numeric,
      published_at,
      evaluations ( title ),
      courses ( name ),
      students ( first_name, last_name )
    `)
    .eq("user_id", user.id)
    .order("published_at", { ascending: false })
    .limit(50);

  if (!data) return [];

  return data.map((entry: any) => ({
    id: entry.id,
    title: entry.evaluations?.title || "Evaluación",
    final_grade: entry.grade_numeric ? entry.grade_numeric.toFixed(1) : "-",
    created_at: entry.published_at || new Date().toISOString(),
    courses: entry.courses ? { name: entry.courses.name } : null,
    students: entry.students ? { first_name: entry.students.first_name, last_name: entry.students.last_name } : null,
    rubrics: null,
  }));
}

export async function saveAssessment(_params: any): Promise<{ success: true }> {
  throw new Error("Por favor utiliza el flujo de evaluación (grading) actualizado.");
}

