"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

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

  const { error } = await supabase.from("courses").insert({
    user_id: user.id,
    name,
    level: level || null,
    school_name: school_name || null,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/app/cursos");
  return { success: true };
}

export async function deleteCourse(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("courses").delete().eq("id", id);
  
  if (error) throw new Error(error.message);
  
  revalidatePath("/app/cursos");
}
