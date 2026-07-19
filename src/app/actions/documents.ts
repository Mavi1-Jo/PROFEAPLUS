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
  // TODO: Completar modelo de persistencia definitivo (COMPLETION-01)
  return [];
}

export async function saveDocument(_params: {
  courseId: string;
  studentId: string | null;
  docType: string;
  outputText: string;
}): Promise<{ success: true }> {
  throw new Error("No pudimos guardar este contenido todavía. Puedes mantenerlo abierto o copiarlo antes de salir.");
}

export async function deleteDocument(_id: string): Promise<void> {
  throw new Error("No pudimos guardar este contenido todavía. Puedes mantenerlo abierto o copiarlo antes de salir.");
}
