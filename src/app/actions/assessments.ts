"use server";

import { createGradingRecord, listGradingRecords } from "./grading-persistence";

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
  const result = await listGradingRecords();
  if (!result.ok) {
    throw new Error(result.error.message);
  }

  // Mapear de GradingRecord a Assessment para la UI
  return result.data.map((g) => ({
    id: g.id,
    title: g.input_type || "Evaluación",
    final_grade: g.suggested_score?.toString() || "-",
    created_at: g.created_at || new Date().toISOString(),
    courses: null,
    students: null,
    rubrics: null,
  }));
}

export async function saveAssessment(params: {
  courseId: string;
  studentId: string | null;
  evaluationId: string;
  rubricId: string | null;
  title: string;
  inputText: string;
  aiSuggestionJson: Record<string, unknown>;
  finalGrade: string;
}): Promise<{ success: true; id?: string }> {
  if (!params.studentId) throw new Error("Un alumno es requerido para guardar");

  const numericScore = parseFloat(params.finalGrade);

  const result = await createGradingRecord({
    courseId: params.courseId,
    studentId: params.studentId,
    evaluationId: params.evaluationId,
    rubricId: params.rubricId,
    inputType: params.title || "Evaluación general",
    teacherInstructions: params.inputText,
    aiDraftFeedback: JSON.stringify(params.aiSuggestionJson),
    suggestedScore: isNaN(numericScore) ? null : numericScore,
  });

  if (!result.ok) {
    throw new Error(result.error.message);
  }

  return { success: true, id: result.data.id };
}
