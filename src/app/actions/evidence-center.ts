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

  // 2. Fetch assessments / grading records for this student
  const { data: gradingRecords } = await supabase
    .from("grading_records")
    .select("id, evaluation_id, approved_score, status, approved_at, created_at, evaluations(id, title, oa_codes)")
    .eq("student_id", studentId)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  // 3. Fetch submissions with grades
  const { data: submissions } = await supabase
    .from("assessment_submissions")
    .select("id, evaluation_id, grade_numeric, submission_status, submitted_at, created_at, evaluations(id, title, oa_codes)")
    .eq("student_id", studentId)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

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

  // B. Evaluation & Grading Records (synthesized as ASSESSMENT_RESULT evidence)
  if (gradingRecords) {
    for (const rec of gradingRecords) {
      const evalData = rec.evaluations as unknown as { title?: string; oa_codes?: string[] } | null;
      const oaCodes = Array.isArray(evalData?.oa_codes) ? evalData.oa_codes : [];
      combinedItems.push({
        evidence_id: `rec_${rec.id}`,
        tenant_id: user.id,
        student_id: studentId,
        course_id: student.course_id,
        teacher_id: user.id,
        evidence_type: "ASSESSMENT_RESULT",
        title: evalData?.title ? `Evaluación: ${evalData.title}` : "Registro de Calificación",
        content: {
          score: rec.approved_score ?? undefined,
          percentage: rec.approved_score !== null && rec.approved_score !== undefined ? rec.approved_score * 10 : undefined,
          narrative: `Estado de evaluación: ${rec.status}`,
        },
        curriculum_alignment: {
          oa_ids: oaCodes,
          skill_ids: [],
          indicator_ids: [],
        },
        source_ref: {
          source_type: "grading_record",
          source_id: rec.id,
        },
        privacy_level: "STANDARD",
        visibility: { teacher: true, utp: true, family: true, student: true, leadership: true },
        attachments: [],
        created_at: rec.approved_at || rec.created_at,
        updated_at: rec.created_at,
      });
    }
  }

  // C. Submissions
  if (submissions) {
    for (const sub of submissions) {
      // Avoid duplicate if grading record already exists for this submission
      const evalData = sub.evaluations as unknown as { title?: string; oa_codes?: string[] } | null;
      const oaCodes = Array.isArray(evalData?.oa_codes) ? evalData.oa_codes : [];
      if (sub.grade_numeric !== null && sub.grade_numeric !== undefined) {
        combinedItems.push({
          evidence_id: `sub_${sub.id}`,
          tenant_id: user.id,
          student_id: studentId,
          course_id: student.course_id,
          teacher_id: user.id,
          evidence_type: "STUDENT_WORK",
          title: evalData?.title ? `Entrega: ${evalData.title}` : "Entrega de Evaluación",
          content: {
            score: sub.grade_numeric,
            percentage: sub.grade_numeric * 10,
            narrative: `Estado de entrega: ${sub.submission_status}`,
          },
          curriculum_alignment: {
            oa_ids: oaCodes,
            skill_ids: [],
            indicator_ids: [],
          },
          source_ref: {
            source_type: "assessment_submission",
            source_id: sub.id,
          },
          privacy_level: "STANDARD",
          visibility: { teacher: true, utp: true, family: false, student: false, leadership: false },
          attachments: [],
          created_at: sub.submitted_at || sub.created_at,
          updated_at: sub.created_at,
        });
      }
    }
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
    totalCurriculumOas: 6, // Canonical 6 baseline OAs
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
