"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export interface PedagogicalReport {
  id: string;
  doc_type: string;
  created_at: string;
  output_text: string | null;
  courses?: { name: string } | null;
  students?: { first_name: string; last_name: string } | null;
  status: string;
}

export async function listReports(): Promise<PedagogicalReport[]> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];

  const { data } = await supabase
    .from("pedagogical_reports")
    .select("id, report_type, created_at, teacher_edited_content, draft_content, status, courses(name), students(first_name, last_name)")
    .eq("user_id", user.id)
    .neq("status", "archived")
    .order("created_at", { ascending: false });

  if (!data) return [];

  return data.map((d: any) => ({
    id: d.id,
    doc_type: d.report_type,
    created_at: d.created_at,
    output_text: d.status === "approved" ? d.teacher_edited_content : d.draft_content,
    courses: d.courses ? { name: Array.isArray(d.courses) ? d.courses[0]?.name : d.courses.name } : null,
    students: d.students ? {
      first_name: Array.isArray(d.students) ? d.students[0]?.first_name : d.students.first_name,
      last_name: Array.isArray(d.students) ? d.students[0]?.last_name : d.students.last_name
    } : null,
    status: d.status,
  }));
}

export async function getReport(id: string): Promise<PedagogicalReport | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("pedagogical_reports")
    .select("id, report_type, created_at, teacher_edited_content, draft_content, status, courses(name), students(first_name, last_name)")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (!data) return null;

  const d = data as any;

  return {
    id: d.id,
    doc_type: d.report_type,
    created_at: d.created_at,
    output_text: d.status === "approved" ? d.teacher_edited_content : d.draft_content,
    courses: d.courses ? { name: Array.isArray(d.courses) ? d.courses[0]?.name : d.courses.name } : null,
    students: d.students ? {
      first_name: Array.isArray(d.students) ? d.students[0]?.first_name : d.students.first_name,
      last_name: Array.isArray(d.students) ? d.students[0]?.last_name : d.students.last_name
    } : null,
    status: d.status,
  };
}

export async function saveReportDraft(params: {
  courseId: string;
  studentId: string | null;
  docType: string;
  outputText: string;
}): Promise<{ id: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autorizado.");

  const { data, error } = await supabase.from("pedagogical_reports").insert({
    user_id: user.id,
    course_id: params.courseId,
    student_id: params.studentId || null,
    report_type: params.docType,
    title: `Informe: ${params.docType}`,
    draft_content: params.outputText,
    status: "draft"
  }).select("id").single();

  if (error) {
    throw new Error("No pudimos guardar el borrador del informe.");
  }

  revalidatePath("/app/informes");
  return { id: data.id };
}

export async function updateReportDraft(id: string, newText: string): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autorizado.");

  const { error } = await supabase
    .from("pedagogical_reports")
    .update({ draft_content: newText })
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("status", "draft");

  if (error) throw new Error("Error al actualizar borrador");
  revalidatePath("/app/informes");
}

export async function approveReport(id: string, finalText: string): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autorizado.");

  const { error } = await supabase
    .from("pedagogical_reports")
    .update({
      status: "approved",
      teacher_edited_content: finalText,
      approved_at: new Date().toISOString()
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .neq("status", "archived");

  if (error) throw new Error("No pudimos aprobar el informe. " + error.message);
  revalidatePath("/app/informes");
}

export async function archiveReport(id: string): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autorizado.");

  const { error } = await supabase
    .from("pedagogical_reports")
    .update({ status: "archived", archived_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error("No pudimos archivar el informe.");
  revalidatePath("/app/informes");
}

export async function deleteReportDraft(id: string): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autorizado.");

  const { error } = await supabase
    .from("pedagogical_reports")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("status", "draft");

  if (error) throw new Error("No se pudo eliminar el borrador.");
  revalidatePath("/app/informes");
}

// Facade compatible for older components
export type Document = PedagogicalReport;
export const getDocuments = listReports;

export async function saveDocument(params: {
  courseId: string;
  studentId: string | null;
  docType: string;
  outputText: string;
}): Promise<{ success: true }> {
  // Temporary facade bypassing the two-step flow if legacy consumers are still hitting this
  const { id } = await saveReportDraft(params);
  await approveReport(id, params.outputText);
  return { success: true };
}

export const deleteDocument = archiveReport;

