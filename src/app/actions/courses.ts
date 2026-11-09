"use server";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

import { assertResourceWithinLimit } from "@/lib/entitlement-service";

export async function getCourses() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("courses")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return data;
}

export async function createCourse(formData: FormData) {
  const name = formData.get("name") as string;
  const level = formData.get("level") as string;
  const school_name = formData.get("school_name") as string;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  try {
    await assertResourceWithinLimit(user.id, "courses");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Límite del plan Gratis alcanzado." };
  }

  const { error } = await supabase.from("courses").insert({
    user_id: user.id,
    name,
    level: level || null,
    school_name: school_name || null,
  });

  if (error) {
    console.error("[COURSES_CREATE_ERROR]", safeErrorInfo(error));
    return { error: "No se pudo crear el curso. Intenta nuevamente." };
  }

  revalidatePath("/app/cursos");
  return { success: true };
}

export async function updateCourse(
  courseId: string,
  formData: FormData
): Promise<{ success?: true; error?: string }> {
  const name = (formData.get("name") as string)?.trim();
  const level = (formData.get("level") as string)?.trim() || null;
  const school_name = (formData.get("school_name") as string)?.trim() || null;

  if (!name) return { error: "El nombre del curso es obligatorio." };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "No autenticado." };

  const { error } = await supabase
    .from("courses")
    .update({ name, level, school_name })
    .eq("id", courseId)
    .eq("user_id", user.id);

  if (error) return { error: "Error al actualizar el curso." };

  revalidatePath("/app/cursos");
  revalidatePath(`/app/cursos/${courseId}`);
  revalidatePath("/app");
  return { success: true };
}

export async function getCourseDeletionImpact(courseId: string): Promise<{
  students: number;
  evaluations: number;
  documents: number;
  alerts: number;
  tasks: number;
  canDelete: boolean;
  reason?: string;
}> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { students: 0, evaluations: 0, documents: 0, alerts: 0, tasks: 0, canDelete: false, reason: "No autenticado." };
  }

  const [studentsRes, evaluationsRes, alertsRes, tasksRes] = await Promise.all([
    supabase.from("students").select("id", { count: "exact", head: true }).eq("course_id", courseId).eq("user_id", user.id),
    supabase.from("evaluations").select("id", { count: "exact", head: true }).eq("course_id", courseId).eq("user_id", user.id),
    supabase.from("alerts").select("id", { count: "exact", head: true }).eq("course_id", courseId).eq("user_id", user.id),
    supabase.from("teacher_tasks").select("id", { count: "exact", head: true }).eq("course_id", courseId).eq("user_id", user.id),
  ]);

  const students = studentsRes.count ?? 0;
  const evaluations = evaluationsRes.count ?? 0;
  const alerts = alertsRes.count ?? 0;
  const tasks = tasksRes.count ?? 0;

  const canDelete = students === 0 && evaluations === 0;

  let reason: string | undefined;
  if (!canDelete) {
    const parts: string[] = [];
    if (students > 0) parts.push(`${students} ${students === 1 ? "alumno" : "alumnos"}`);
    if (evaluations > 0) parts.push(`${evaluations} ${evaluations === 1 ? "evaluación" : "evaluaciones"}`);
    reason = `Este curso tiene ${parts.join(", ")} asociados. Por seguridad, no se puede eliminar desde aquí.`;
  }

  return { students, evaluations, documents: 0, alerts, tasks, canDelete, reason };
}

export async function deleteCourse(courseId: string): Promise<{ success?: true; error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "No autenticado." };

  const impact = await getCourseDeletionImpact(courseId);
  if (!impact.canDelete) {
    return { error: impact.reason ?? "No se puede eliminar el curso." };
  }

  const { error } = await supabase
    .from("courses")
    .delete()
    .eq("id", courseId)
    .eq("user_id", user.id);

  if (error) return { error: "Error al eliminar el curso." };

  revalidatePath("/app/cursos");
  revalidatePath("/app/estudiantes");
  revalidatePath("/app");
  return { success: true };
}
