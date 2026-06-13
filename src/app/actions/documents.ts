"use server";

import { createClient } from "@/lib/supabase/server";

export interface Document {
  id: string;
  doc_type: string;
  created_at: string;
  output_text: string | null;
  courses?: { name: string } | null;
  students?: { first_name: string; last_name: string } | null;
}

export async function getDocuments(): Promise<Document[]> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");
  return [];
}

export async function saveDocument(_params: {
  courseId: string;
  studentId: string | null;
  docType: string;
  outputText: string;
}): Promise<{ success: true }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");
  return { success: true };
}

export async function deleteDocument(_id: string): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");
  return;
}
