"use server";

import {
  createTeacherRubric,
  listTeacherRubrics,
  deleteTeacherRubricDraft,
  updateTeacherRubric,
  archiveTeacherRubric,
  activateTeacherRubric,
  getTeacherRubric,
} from "./rubrics-persistence";

export interface RubricCriterion {
  name: string;
  description: string;
  maxPoints: number;
}

export interface Rubric {
  id: string;
  name: string;
  criteria_json: RubricCriterion[];
  status?: "draft" | "active" | "archived";
}

export async function getRubrics(): Promise<Rubric[]> {
  const result = await listTeacherRubrics();
  if (!result.ok) {
    throw new Error(result.error.message);
  }

  return result.data.map((r) => ({
    id: r.id,
    name: r.title,
    criteria_json: r.criteria as RubricCriterion[],
    status: r.status,
  }));
}

export async function createRubric(
  name: string,
  criteria: RubricCriterion[],
): Promise<{ success?: true; error?: string; id?: string }> {
  const totalScore = criteria.reduce((sum, c) => sum + (c.maxPoints || 0), 0);
  const result = await createTeacherRubric({
    title: name,
    criteria: criteria,
    totalScore: totalScore,
  });

  if (!result.ok) {
    return { error: result.error.message };
  }

  return { success: true, id: result.data.id };
}

export async function deleteRubric(id: string): Promise<void> {
  const result = await deleteTeacherRubricDraft(id);
  if (!result.ok) {
    throw new Error(result.error.message);
  }
}

export async function updateRubric(
  id: string,
  name: string,
  criteria: RubricCriterion[],
): Promise<{ success: true }> {
  const totalScore = criteria.reduce((sum, c) => sum + (c.maxPoints || 0), 0);
  const result = await updateTeacherRubric(id, {
    title: name,
    criteria,
    totalScore,
  });
  if (!result.ok) throw new Error(result.error.message);
  return { success: true };
}

export async function archiveRubric(id: string): Promise<{ success: true }> {
  const result = await archiveTeacherRubric(id);
  if (!result.ok) throw new Error(result.error.message);
  return { success: true };
}

export async function changeRubricStatus(
  id: string,
  target: "active" | "archived",
): Promise<{ success: true } | { success: false; error: string }> {
  if (target !== "active" && target !== "archived") return { success: false, error: "Estado no permitido." };

  const current = await getTeacherRubric(id);
  if (!current.ok) return { success: false, error: current.error.message };
  if (target === "active" && current.data.status !== "draft") {
    return { success: false, error: "Solo se pueden activar borradores." };
  }
  if (target === "archived" && current.data.status !== "active") {
    return { success: false, error: "Solo se pueden archivar rúbricas activas." };
  }

  const result = target === "active" ? await activateTeacherRubric(id) : await archiveTeacherRubric(id);
  return result.ok ? { success: true } : { success: false, error: result.error.message };
}

export async function getRubricStatus(id: string): Promise<Rubric["status"]> {
  const result = await getTeacherRubric(id);
  return result.ok ? result.data.status : undefined;
}

export type GetRubricResult =
  | { success: true; rubric: Rubric }
  | { success: false; error: string; notFound?: boolean };

export async function getRubric(id: string): Promise<GetRubricResult> {
  if (!id || typeof id !== "string" || !id.trim()) {
    return { success: false, error: "ID de rúbrica inválido", notFound: true };
  }

  try {
    const result = await getTeacherRubric(id.trim());
    if (!result.ok) {
      if (result.error.code === "NOT_FOUND" || result.error.code === "VALIDATION_ERROR") {
        return { success: false, error: "Rúbrica no encontrada", notFound: true };
      }
      return { success: false, error: "No se pudo cargar la rúbrica" };
    }

    return {
      success: true,
      rubric: {
        id: result.data.id,
        name: result.data.title,
        criteria_json: result.data.criteria as RubricCriterion[],
      },
    };
  } catch {
    return { success: false, error: "No se pudo cargar la rúbrica" };
  }
}

export type RubricDeleteEligibilityResult =
  | { success: true; canDelete: boolean }
  | { success: false; error: string; notFound?: boolean };

export async function getRubricDeleteEligibility(
  id: string,
): Promise<RubricDeleteEligibilityResult> {
  if (!id || typeof id !== "string" || !id.trim()) {
    return { success: false, error: "ID de rúbrica inválido", notFound: true };
  }

  try {
    const result = await getTeacherRubric(id.trim());
    if (!result.ok) {
      if (result.error.code === "NOT_FOUND" || result.error.code === "VALIDATION_ERROR") {
        return { success: false, error: "Rúbrica no encontrada", notFound: true };
      }
      return { success: false, error: "No se pudo verificar la rúbrica" };
    }

    return {
      success: true,
      canDelete: result.data.status === "draft",
    };
  } catch {
    return { success: false, error: "No se pudo verificar la rúbrica" };
  }
}
