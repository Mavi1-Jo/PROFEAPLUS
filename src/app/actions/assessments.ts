"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export async function getAssessments() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assessments")
    .select("*, courses(name), students(first_name, last_name), rubrics(name)")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return data;
}

export async function saveAssessment(params: {
  courseId: string;
  studentId: string | null;
  rubricId: string | null;
  title: string;
  inputText: string;
  aiSuggestionJson: Record<string, unknown>;
  finalGrade: string;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const { error } = await supabase.from("assessments").insert({
    user_id: user.id,
    course_id: params.courseId,
    student_id: params.studentId || null,
    rubric_id: params.rubricId || null,
    title: params.title,
    input_text: params.inputText,
    ai_suggestion_json: params.aiSuggestionJson,
    final_grade: params.finalGrade,
  });

  if (error) throw new Error(error.message);

  revalidatePath("/app/evaluar");
  return { success: true };
}
