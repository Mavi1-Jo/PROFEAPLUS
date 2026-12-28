"use server";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

import { createClient } from "@/lib/supabase/server";
import { requireCurrentLegalAcceptance, isLegalAcceptanceRequiredError } from "@/lib/legal/server-legal-guard";
import { revalidatePath } from "next/cache";
import {
  compileStudentPortfolio,
  createEvidenceItem,
  evaluateProgressAlerts,
} from "@/lib/evidence/evidence-center-service";
import type {
  EvidenceItem,
  EvidenceType,
  EvidencePrivacyLevel,
  StudentPortfolio,
  ProgressAlert,
} from "@/lib/evidence/evidence-center-types";

type ResultSource = "gradebook_entry" | "grading_record" | "assessment_submission";

const RESULT_PREFIX: Record<ResultSource, string> = {
  gradebook_entry: "gb_",
  grading_record: "rec_",
  assessment_submission: "sub_",
};

type ResultRow = {
  id: string;
  evaluation_id: string;
  created_at: string;
  status?: string;
  submission_status?: string;
  grade_numeric?: number | null;
  approved_score?: number | null;
  published_at?: string | null;
  approved_at?: string | null;
  submitted_at?: string | null;
  evaluations?: unknown;
};

export type StudentEvidencePortfolioResult = {
  success: boolean;
  portfolio?: StudentPortfolio;
  alerts?: ProgressAlert[];
  items?: EvidenceItem[];
  error?: string;
  notFound?: boolean;
};

export async function getStudentEvidencePortfolio(
  studentId: string
): Promise<StudentEvidencePortfolioResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "No autenticado." };
  }

  // Verify student ownership and get course details
  const { data: student, error: studentError } = await supabase
    .from("students")
    .select("id, course_id, user_id, first_name, last_name")
    .eq("id", studentId)
    .eq("user_id", user.id)
    .single();

  if (studentError || !student) {
    return { success: false, error: "Estudiante no encontrado.", notFound: true };
  }

  const { data: course } = await supabase
    .from("courses")
    .select("id, name, level")
    .eq("id", student.course_id)
    .eq("user_id", user.id)
    .single();

  // 1. Fetch persistent evidence items
  const { data: rawEvidenceItems, error: evidenceErr } = await supabase
    .from("evidence_items")
    .select("*")
    .eq("student_id", studentId)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (evidenceErr) {
    return { success: false, error: evidenceErr.message };
  }

  // 2. Resultados de evaluaciones: libro de notas, correcciones aprobadas y entregas.
  const resultRows = (table: string, columns: string) =>
    supabase
      .from(table)
      .select(`id, evaluation_id, created_at, ${columns}, evaluations(id, title, oa_codes, max_score)`)
      .eq("student_id", studentId)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

  const [{ data: gradebookEntries }, { data: gradingRecords }, { data: submissions }] = await Promise.all([
    resultRows("gradebook_entries", "grade_numeric, status, published_at"),
    resultRows("grading_records", "approved_score, status, approved_at"),
    resultRows("assessment_submissions", "grade_numeric, submission_status, submitted_at"),
  ]);

  // 4. Fetch pedagogical reports
  const { data: reports } = await supabase
    .from("pedagogical_reports")
    .select("id, title, report_type, status, created_at, updated_at")
    .eq("student_id", studentId)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  // Transform and combine into EvidenceItem objects
  const combinedItems: EvidenceItem[] = [];

  // A. Stored explicit evidence items
  if (rawEvidenceItems) {
    for (const r of rawEvidenceItems) {
      combinedItems.push({
        evidence_id: r.id,
        tenant_id: r.user_id,
        student_id: r.student_id,
        course_id: r.course_id,
        teacher_id: r.user_id,
        evidence_type: r.evidence_type as EvidenceType,
        title: r.title,
        content: r.content || {},
        curriculum_alignment: r.curriculum_alignment || { oa_ids: [], skill_ids: [], indicator_ids: [] },
        privacy_level: r.privacy_level as EvidencePrivacyLevel,
        visibility: r.visibility || { teacher: true, utp: true, family: false, student: false, leadership: false },
        attachments: r.attachments || [],
        created_at: r.created_at,
        updated_at: r.updated_at,
      });
    }
  }

  // B. Un resultado por evaluación (PROFEA-276): manda la nota publicada en el libro,
  // luego la corrección aprobada por el docente y por último la entrega con nota.
  const counted = new Set<string>();

  function addResult(row: ResultRow, score: unknown, source: ResultSource, narrative: string, date: string | null) {
    if (score === null || score === undefined || counted.has(row.evaluation_id)) return;
    counted.add(row.evaluation_id);

    const evaluation = row.evaluations as unknown as
      | { title?: string; oa_codes?: string[]; max_score?: number | null }
      | null;
    const value = Number(score);
    const maxScore = Number(evaluation?.max_score) || undefined;
    const isSubmission = source === "assessment_submission";

    combinedItems.push({
      evidence_id: `${RESULT_PREFIX[source]}${row.id}`,
      tenant_id: user!.id,
      student_id: studentId,
      course_id: student!.course_id,
      teacher_id: user!.id,
      evidence_type: isSubmission ? "STUDENT_WORK" : "ASSESSMENT_RESULT",
      title: evaluation?.title
        ? `${isSubmission ? "Entrega" : "Evaluación"}: ${evaluation.title}`
        : "Registro de Calificación",
      content: {
        score: value,
        max_score: maxScore,
        // Sin nota máxima registrada no se calcula porcentaje.
        percentage: maxScore ? Math.round((value / maxScore) * 100) : undefined,
        narrative,
      },
      curriculum_alignment: {
        oa_ids: Array.isArray(evaluation?.oa_codes) ? evaluation.oa_codes : [],
        skill_ids: [],
        indicator_ids: [],
      },
      source_ref: { source_type: source, source_id: row.id },
      privacy_level: "STANDARD",
      visibility: { teacher: true, utp: true, family: !isSubmission, student: !isSubmission, leadership: !isSubmission },
      attachments: [],
      created_at: date || row.created_at,
      updated_at: row.created_at,
    });
  }

  for (const entry of (gradebookEntries ?? []) as unknown as ResultRow[]) {
    if (entry.status !== "published") continue;
    addResult(entry, entry.grade_numeric, "gradebook_entry", "Nota publicada en el libro de notas", entry.published_at ?? null);
  }
  for (const record of (gradingRecords ?? []) as unknown as ResultRow[]) {
    if (record.status !== "approved") continue;
    addResult(record, record.approved_score, "grading_record", "Corrección aprobada por el docente", record.approved_at ?? null);
  }
  for (const submission of (submissions ?? []) as unknown as ResultRow[]) {
    addResult(
      submission,
      submission.grade_numeric,
      "assessment_submission",
      `Estado de entrega: ${submission.submission_status}`,
      submission.submitted_at ?? null
    );
  }

  // D. Pedagogical Reports
  if (reports) {
    for (const rep of reports) {
      combinedItems.push({
        evidence_id: `rep_${rep.id}`,
        tenant_id: user.id,
        student_id: studentId,
        course_id: student.course_id,
        teacher_id: user.id,
        evidence_type: "FORMATIVE_OBSERVATION",
        title: `Informe: ${rep.title}`,
        content: {
          narrative: `Tipo: ${rep.report_type} • Estado: ${rep.status}`,
        },
        privacy_level: "SENSITIVE",
        visibility: { teacher: true, utp: true, family: false, student: false, leadership: false },
        attachments: [],
        created_at: rep.created_at,
        updated_at: rep.updated_at,
      });
    }
  }

  // Sort chronological descending
  combinedItems.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  // Compile using canonical Evidence Center service
  const portfolio = compileStudentPortfolio({
    tenant_id: user.id,
    student_id: studentId,
    course_id: student.course_id,
    academic_year: new Date().getFullYear(),
    items: combinedItems,
  });

  const alerts = evaluateProgressAlerts(portfolio, combinedItems);

  return {
    success: true,
    portfolio,
    alerts,
    items: combinedItems,
  };
}

export type CreateEvidenceItemInput = {
  studentId: string;
  courseId: string;
  title: string;
  evidenceType: EvidenceType;
  narrative?: string;
  score?: number;
  maxScore?: number;
  achievementLevel?: "INITIAL" | "DEVELOPING" | "ACHIEVED" | "EXCEEDED";
  oaCodes?: string[];
  privacyLevel?: EvidencePrivacyLevel;
};

export async function createPedagogicalEvidenceItem(
  input: CreateEvidenceItemInput
): Promise<{ success: boolean; evidenceId?: string; error?: string }> {
  try {
    await requireCurrentLegalAcceptance();
  } catch (err) {
    if (isLegalAcceptanceRequiredError(err)) {
      return { success: false, error: (err as Error).message };
    }
    throw err;
  }

  const cleanTitle = input.title?.trim();
  if (!cleanTitle) {
    return { success: false, error: "El título de la evidencia es obligatorio." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "No autenticado." };
  }

  // Verify course and student ownership
  const { data: student, error: sErr } = await supabase
    .from("students")
    .select("id, course_id")
    .eq("id", input.studentId)
    .eq("course_id", input.courseId)
    .eq("user_id", user.id)
    .single();

  if (sErr || !student) {
    return { success: false, error: "Estudiante o curso no válido para este docente." };
  }

  const contentPayload: Record<string, unknown> = {};
  if (input.narrative) contentPayload.narrative = input.narrative.trim();
  if (input.score !== undefined && !Number.isNaN(input.score)) contentPayload.score = input.score;
  if (input.maxScore !== undefined && !Number.isNaN(input.maxScore)) contentPayload.maxScore = input.maxScore;
  if (input.achievementLevel) contentPayload.achievement_level = input.achievementLevel;
  if (input.score !== undefined && input.maxScore && input.maxScore > 0) {
    contentPayload.percentage = Math.round((input.score / input.maxScore) * 100);
  }

  const oaIds = Array.isArray(input.oaCodes)
    ? input.oaCodes.map((code) => code.trim().toUpperCase()).filter(Boolean)
    : [];

  const { data: inserted, error: insErr } = await supabase
    .from("evidence_items")
    .insert({
      user_id: user.id,
      course_id: input.courseId,
      student_id: input.studentId,
      title: cleanTitle,
      evidence_type: input.evidenceType,
      content: contentPayload,
      curriculum_alignment: {
        oa_ids: oaIds,
        skill_ids: [],
        indicator_ids: [],
      },
      privacy_level: input.privacyLevel || "STANDARD",
      visibility: {
        teacher: true,
        utp: true,
        family: false,
        student: false,
        leadership: false,
      },
      attachments: [],
      metadata: {
        created_by_role: "TEACHER",
      },
    })
    .select("id")
    .single();

  if (insErr) {
    return { success: false, error: insErr.message };
  }

  revalidatePath(`/app/cursos/${input.courseId}/alumno/${input.studentId}`);
  return { success: true, evidenceId: inserted.id };
}

export async function deletePedagogicalEvidenceItem(
  evidenceId: string,
  courseId: string,
  studentId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireCurrentLegalAcceptance();
  } catch (err) {
    if (isLegalAcceptanceRequiredError(err)) {
      return { success: false, error: (err as Error).message };
    }
    throw err;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "No autenticado." };
  }

  const { error } = await supabase
    .from("evidence_items")
    .delete()
    .eq("id", evidenceId)
    .eq("user_id", user.id);

  if (error) {
    console.error("[EVIDENCE_DELETE_ERROR]", safeErrorInfo(error));
    return { success: false, error: "No se pudo eliminar la evidencia." };
  }

  revalidatePath(`/app/cursos/${courseId}/alumno/${studentId}`);
  return { success: true };
}
