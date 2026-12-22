"use server";

import {
  createPedagogicalReport,
  listPedagogicalReports,
  approvePedagogicalReport,
  deletePedagogicalReportDraft,
} from "./reports-persistence";
import { REPORT_TYPE_LABELS } from "@/lib/report-pdf";

export interface Document {
  id: string;
  doc_type: string;
  created_at: string;
  output_text: string | null;
  courses?: { name: string } | null;
  students?: { first_name: string; last_name: string } | null;
}

export async function getDocuments(): Promise<Document[]> {
  const result = await listPedagogicalReports();
  if (!result.ok) {
    throw new Error(result.error.message);
  }

  return result.data.map((r) => ({
    id: r.id,
    doc_type: r.report_type,
    created_at: r.created_at || new Date().toISOString(),
    output_text: r.ai_draft_content, // O teacher_edited_content
    courses: null,
    students: null,
  }));
}

export async function saveDocument(params: {
  courseId: string;
  studentId: string | null;
  docType: string;
  outputText: string;
}): Promise<{ success: true; id?: string }> {
  // Crear el informe como borrador
  const result = await createPedagogicalReport({
    courseId: params.courseId,
    studentId: params.studentId,
    reportType: params.docType,
    title: REPORT_TYPE_LABELS[params.docType] ?? "Informe Pedagógico",
    aiDraftContent: params.outputText,
  });

  if (!result.ok) {
    throw new Error(result.error.message);
  }

  // Aprobar el informe con el texto editado por el profesor
  const approveResult = await approvePedagogicalReport(result.data.id, {
    teacherEditedContent: params.outputText,
  });

  if (!approveResult.ok) {
    throw new Error(approveResult.error.message);
  }

  return { success: true, id: result.data.id };
}

export async function deleteDocument(id: string): Promise<void> {
  const result = await deletePedagogicalReportDraft(id);
  if (!result.ok) {
    throw new Error(result.error.message);
  }
}
