"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export async function getDocuments() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documents")
    .select("*, courses(name), students(first_name, last_name)")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return data;
}

export async function saveDocument(params: {
  courseId: string;
  studentId: string | null;
  docType: string;
  outputText: string;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const { error } = await supabase.from("documents").insert({
    user_id: user.id,
    course_id: params.courseId,
    student_id: params.studentId || null,
    doc_type: params.docType,
    prompt_version: "v1",
    output_text: params.outputText,
  });

  if (error) throw new Error(error.message);

  revalidatePath("/app/informes");
  return { success: true };
}

export async function deleteDocument(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("documents").delete().eq("id", id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/informes");
}
