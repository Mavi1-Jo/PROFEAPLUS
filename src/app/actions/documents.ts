"use server";

export interface Document {
  id: string;
  doc_type: string;
  created_at: string;
  output_text: string | null;
  courses?: { name: string } | null;
  students?: { first_name: string; last_name: string } | null;
}

export async function getDocuments(): Promise<Document[]> {
  return [];
}

export async function saveDocument(_params: {
  courseId: string;
  studentId: string | null;
  docType: string;
  outputText: string;
}): Promise<{ success: true }> {
  return { success: true };
}

export async function deleteDocument(_id: string): Promise<void> {
  return;
}
