"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export async function getStudentsByCourse(courseId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("students")
    .select("*")
    .eq("course_id", courseId)
    .order("last_name", { ascending: true });

  if (error) throw new Error(error.message);
  return data;
}

export async function createStudent(courseId: string, formData: FormData) {
  const first_name = formData.get("first_name") as string;
  const last_name = formData.get("last_name") as string;
  const notes = formData.get("notes") as string;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const { error } = await supabase.from("students").insert({
    user_id: user.id,
    course_id: courseId,
    first_name,
    last_name: last_name || null,
    notes: notes || null,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/app/cursos/${courseId}`);
  return { success: true };
}

export async function deleteStudent(courseId: string, studentId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("students").delete().eq("id", studentId);
  
  if (error) throw new Error(error.message);
  
  revalidatePath(`/app/cursos/${courseId}`);
}
