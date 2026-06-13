"use server";

import { createClient } from "@/lib/supabase/server";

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

  if (!user) throw new Error("Unauthorized");

  return [];
}

export async function saveAssessment(_params: {
  courseId: string;
  studentId: string | null;
  rubricId: string | null;
  title: string;
  inputText: string;
  aiSuggestionJson: Record<string, unknown>;
  finalGrade: string;
}): Promise<{ success: true }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  return { success: true };
}
