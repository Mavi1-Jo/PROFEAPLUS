"use server";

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
  // TODO: Completar modelo de persistencia definitivo (COMPLETION-01)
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
  throw new Error("El guardado de evaluaciones estará disponible en la próxima versión. Puedes copiar tu borrador.");
}
