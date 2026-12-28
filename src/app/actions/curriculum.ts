"use server";

import { createClient } from "@/lib/supabase/server";
import { requireCurrentLegalAcceptance, isLegalAcceptanceRequiredError } from "@/lib/legal/server-legal-guard";
import {
  CANONICAL_BASELINE_OAS,
  lookupLearningObjectives,
  normalizeSubject,
  normalizeEducationLevel,
} from "@/lib/curriculum/curriculum-engine-service";
import { extractOaCodes } from "@/lib/curriculum/oa-codes";
import type { LearningObjective } from "@/lib/curriculum/curriculum-engine-types";
import { revalidatePath } from "next/cache";

export interface CourseObjectiveView {
  id: string;
  code: string;
  description: string;
  subject?: string;
  axis?: string;
  isManual: boolean;
  isCovered: boolean;
  coveredSources: string[];
}

export interface CourseCurriculumCoverageData {
  courseId: string;
  courseName: string;
  courseLevel?: string;
  detectedSubject?: string;
  detectedLevel?: string;
  hasCatalog: boolean;
  totalConfiguredOas: number;
  coveredOasCount: number;
  coveragePercent: number;
  canonicalBaselineTotal: number;
  objectives: CourseObjectiveView[];
  disclaimer: string;
  statusLabel: string;
}

export async function getCourseCurriculumCoverage(
  courseId: string
): Promise<{ success: boolean; data?: CourseCurriculumCoverageData; error?: string }> {
  try {
    await requireCurrentLegalAcceptance();
  } catch (err) {
    if (isLegalAcceptanceRequiredError(err)) {
      return { success: false, error: (err as Error).message };
    }
    throw err;
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "No autenticado." };
  }

  // Fetch course
  const { data: course, error: courseErr } = await supabase
    .from("courses")
    .select("id, name, level, school_name")
    .eq("id", courseId)
    .eq("user_id", user.id)
    .single();

  if (courseErr || !course) {
    return { success: false, error: "Curso no encontrado o no pertenece al usuario." };
  }

  // Infer subject and level
  const normSubject = normalizeSubject(course.name) || normalizeSubject(course.level || "");
  const normLevel = normalizeEducationLevel(course.level || "") || normalizeEducationLevel(course.name);

  // 1. Baseline Catalog Objectives
  let catalogOas: readonly LearningObjective[] = [];
  if (normSubject && normLevel) {
    catalogOas = lookupLearningObjectives({
      subject: normSubject,
      level: normLevel,
      activeOnly: true,
    });
  }

  // If specific filters didn't match, check by subject only
  if (catalogOas.length === 0 && normSubject) {
    catalogOas = lookupLearningObjectives({
      subject: normSubject,
      activeOnly: true,
    });
  }

  // 2. Fetch Real Runtime Coverage Data from DB
  // a) Evaluations with oa_codes
  const { data: evals } = await supabase
    .from("evaluations")
    .select("id, title, oa_codes")
    .eq("course_id", courseId)
    .eq("user_id", user.id);

  // b) Monthly plan weeks
  const { data: plans } = await supabase
    .from("monthly_plans")
    .select("id, monthly_plan_weeks(week_number, status, proposed_objectives)")
    .eq("course_id", courseId)
    .eq("user_id", user.id);

  // c) Teaching resources for this course (activities & manual OAs)
  const { data: resources } = await supabase
    .from("teaching_resources")
    .select("id, title, description, learning_objective, metadata")
    .eq("course_id", courseId)
    .eq("user_id", user.id)
    .eq("status", "active");

  // Track covered codes and where they were covered
  const coveredMap = new Map<string, string[]>();

  function recordCovered(code: string, source: string) {
    const clean = code.trim().toUpperCase();
    const existing = coveredMap.get(clean) || [];
    if (!existing.includes(source)) {
      existing.push(source);
    }
    coveredMap.set(clean, existing);
  }

  // Scan evaluations
  if (evals) {
    for (const ev of evals) {
      if (Array.isArray(ev.oa_codes)) {
        for (const c of ev.oa_codes) {
          if (typeof c === "string" && c.trim()) {
            recordCovered(c, `Evaluación: ${ev.title}`);
          }
        }
      }
    }
  }

  // Scan monthly plans
  if (plans) {
    for (const p of plans) {
      const weeks = (p as unknown as { monthly_plan_weeks?: Array<{ week_number: number; status?: string; proposed_objectives: string | null }> }).monthly_plan_weeks;
      if (Array.isArray(weeks)) {
        for (const w of weeks) {
          // Solo lo que el docente aprobó: una semana propuesta por la IA o archivada no cuenta.
          if (w.status === "proposed" || w.status === "archived") continue;
          if (w.proposed_objectives) {
            // "OA 4", "OA04" y "OA 04" son el mismo objetivo.
            for (const code of extractOaCodes([], w.proposed_objectives)) {
              recordCovered(code, `Plan Semanal Sem ${w.week_number}`);
            }
          }
        }
      }
    }
  }

  // Scan teaching resources (both manual OAs and covered items)
  const manualOas: CourseObjectiveView[] = [];
  if (resources) {
    for (const r of resources) {
      const isManual = (r.metadata as Record<string, unknown>)?.is_manual_oa === true;
      if (isManual && r.learning_objective) {
        const code = r.learning_objective.trim().toUpperCase();
        const isCovered = (r.metadata as Record<string, unknown>)?.is_covered === true || coveredMap.has(code);
        manualOas.push({
          id: r.id,
          code,
          description: r.description || r.title,
          isManual: true,
          isCovered,
          coveredSources: coveredMap.get(code) || (isCovered ? ["Registro docente"] : []),
        });
      } else if (r.learning_objective) {
        // Los registros de seguimiento solo cuentan mientras el docente los deje marcados.
        const meta = r.metadata as Record<string, unknown> | null;
        if (meta?.is_manual_oa === false && "is_covered" in meta) {
          if (meta.is_covered === true) recordCovered(r.learning_objective, "Marcado por docente");
        } else {
          recordCovered(r.learning_objective, `Recurso: ${r.title}`);
        }
      }
    }
  }

  // Build full objective list
  const objectives: CourseObjectiveView[] = [];

  for (const oa of catalogOas) {
    const codeUpper = oa.code.toUpperCase();
    const isCovered = coveredMap.has(codeUpper);
    objectives.push({
      id: oa.oa_id,
      code: oa.code,
      description: oa.description,
      subject: oa.subject,
      axis: oa.axis,
      isManual: false,
      isCovered,
      coveredSources: coveredMap.get(codeUpper) || [],
    });
  }

  // Append manual OAs
  for (const mo of manualOas) {
    // Avoid duplicates if manual has same code
    if (!objectives.some((o) => o.code === mo.code)) {
      objectives.push(mo);
    }
  }

  const hasCatalog = catalogOas.length > 0;
  const totalConfiguredOas = objectives.length;
  const coveredOasCount = objectives.filter((o) => o.isCovered).length;
  const coveragePercent =
    totalConfiguredOas > 0 ? Math.round((coveredOasCount / totalConfiguredOas) * 100) : 0;

  let statusLabel = "Sin objetivos configurados";
  if (totalConfiguredOas > 0) {
    if (coveredOasCount === 0) {
      statusLabel = "Sin avance registrado (0%)";
    } else if (coveredOasCount === totalConfiguredOas) {
      statusLabel = "Completado para OAs configurados (100%)";
    } else {
      statusLabel = `En progreso (${coveragePercent}%)`;
    }
  }

  return {
    success: true,
    data: {
      courseId,
      courseName: course.name,
      courseLevel: course.level || undefined,
      detectedSubject: normSubject,
      detectedLevel: normLevel,
      hasCatalog,
      totalConfiguredOas,
      coveredOasCount,
      coveragePercent,
      canonicalBaselineTotal: CANONICAL_BASELINE_OAS.length, // strictly 6
      objectives,
      disclaimer:
        "Cobertura referencial de OAs base configurados. No representa la totalidad del currículum nacional.",
      statusLabel,
    },
  };
}

export async function addManualCourseObjective(
  courseId: string,
  code: string,
  description: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireCurrentLegalAcceptance();
  } catch (err) {
    if (isLegalAcceptanceRequiredError(err)) {
      return { success: false, error: (err as Error).message };
    }
    throw err;
  }

  const cleanCode = code.trim().toUpperCase();
  const cleanDesc = description.trim();

  if (!cleanCode) return { success: false, error: "El código del objetivo es obligatorio." };
  if (!cleanDesc) return { success: false, error: "La descripción del objetivo es obligatoria." };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: "No autenticado." };

  // Verify course
  const { data: course, error: cErr } = await supabase
    .from("courses")
    .select("id")
    .eq("id", courseId)
    .eq("user_id", user.id)
    .single();

  if (cErr || !course) return { success: false, error: "Curso no encontrado." };

  // Insert manual OA as teaching_resource
  const { error: insErr } = await supabase
    .from("teaching_resources")
    .insert({
      user_id: user.id,
      course_id: courseId,
      title: `Objetivo Manual: ${cleanCode}`,
      description: cleanDesc,
      learning_objective: cleanCode,
      resource_type: "strategy",
      source_type: "manual",
      status: "active",
      metadata: {
        is_manual_oa: true,
        is_covered: false,
        created_at: new Date().toISOString(),
      },
    });

  if (insErr) {
    return { success: false, error: insErr.message };
  }

  revalidatePath(`/app/cursos/${courseId}`);
  return { success: true };
}

export async function toggleCourseObjectiveCovered(
  courseId: string,
  oaCode: string,
  covered: boolean
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireCurrentLegalAcceptance();
  } catch (err) {
    if (isLegalAcceptanceRequiredError(err)) {
      return { success: false, error: (err as Error).message };
    }
    throw err;
  }

  const cleanCode = oaCode.trim().toUpperCase();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: "No autenticado." };

  // Look for existing resource tracking this OA
  const { data: existing } = await supabase
    .from("teaching_resources")
    .select("id, metadata")
    .eq("course_id", courseId)
    .eq("user_id", user.id)
    .eq("learning_objective", cleanCode)
    .limit(1);

  if (existing && existing.length > 0) {
    const resItem = existing[0];
    const newMeta = { ...(resItem.metadata as Record<string, unknown>), is_covered: covered };
    await supabase
      .from("teaching_resources")
      .update({ metadata: newMeta })
      .eq("id", resItem.id)
      .eq("user_id", user.id);
  } else {
    // Insert tracker
    await supabase
      .from("teaching_resources")
      .insert({
        user_id: user.id,
        course_id: courseId,
        title: `Seguimiento OA: ${cleanCode}`,
        description: `Registro docente de avance pedagógico para ${cleanCode}`,
        learning_objective: cleanCode,
        resource_type: "strategy",
        source_type: "manual",
        status: "active",
        metadata: {
          is_manual_oa: false,
          is_covered: covered,
          updated_at: new Date().toISOString(),
        },
      });
  }

  revalidatePath(`/app/cursos/${courseId}`);
  return { success: true };
}
