"use server";

import { createClient } from "@/lib/supabase/server";
import { createPersistenceRepository } from "@/lib/supabase/repositories/persistence";
import { ActionResult, success, failure, mapDatabaseError } from "./persistence-types";
import { z } from "zod";
import type { TeacherRubric } from "@/lib/supabase/repositories/persistence-types";

const createRubricSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200, "Title too long"),
  courseId: z.string().uuid("Invalid courseId").nullable().optional(),
  criteria: z.array(z.unknown()).min(1, "At least one criterion is required"),
  totalScore: z.number().min(0, "Score must be non-negative"),
});

const updateRubricSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200).optional(),
  criteria: z.array(z.unknown()).min(1).optional(),
  totalScore: z.number().min(0).optional(),
  courseId: z.string().uuid().nullable().optional(),
});

export async function createTeacherRubric(input: unknown): Promise<ActionResult<TeacherRubric>> {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return failure("UNAUTHENTICATED", "No autorizado");

    const parsed = createRubricSchema.safeParse(input);
    if (!parsed.success) return failure("VALIDATION_ERROR", "Datos inválidos", parsed.error.flatten().fieldErrors);

    const repo = createPersistenceRepository(supabase);
    const rubric = await repo.rubrics.create({
      user_id: user.id,
      course_id: parsed.data.courseId || null,
      title: parsed.data.title,
      criteria: parsed.data.criteria,
      total_score: parsed.data.totalScore,
      status: "draft"
    });

    return success(rubric);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function getTeacherRubric(id: string): Promise<ActionResult<TeacherRubric>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");
    
    if (!z.string().uuid().safeParse(id).success) return failure("VALIDATION_ERROR", "ID inválido");

    const repo = createPersistenceRepository(supabase);
    const rubric = await repo.rubrics.get(id);
    return success(rubric);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function listTeacherRubrics(courseId?: string, status?: string): Promise<ActionResult<TeacherRubric[]>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (courseId && !z.string().uuid().safeParse(courseId).success) return failure("VALIDATION_ERROR", "CourseID inválido");

    const repo = createPersistenceRepository(supabase);
    const rubrics = await repo.rubrics.list({ courseId, status });
    return success(rubrics);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function updateTeacherRubric(id: string, input: unknown): Promise<ActionResult<TeacherRubric>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (!z.string().uuid().safeParse(id).success) return failure("VALIDATION_ERROR", "ID inválido");

    const parsed = updateRubricSchema.safeParse(input);
    if (!parsed.success) return failure("VALIDATION_ERROR", "Datos inválidos", parsed.error.flatten().fieldErrors);

    const repo = createPersistenceRepository(supabase);
    const current = await repo.rubrics.get(id);
    if (current.status === "archived") return failure("CONFLICT", "No se puede editar una rúbrica archivada");

    const rubric = await repo.rubrics.update(id, {
      title: parsed.data.title,
      criteria: parsed.data.criteria,
      total_score: parsed.data.totalScore,
      course_id: parsed.data.courseId
    });

    return success(rubric);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function activateTeacherRubric(id: string): Promise<ActionResult<TeacherRubric>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (!z.string().uuid().safeParse(id).success) return failure("VALIDATION_ERROR", "ID inválido");

    const repo = createPersistenceRepository(supabase);
    const rubric = await repo.rubrics.update(id, { status: "active" });

    return success(rubric);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function archiveTeacherRubric(id: string): Promise<ActionResult<TeacherRubric>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (!z.string().uuid().safeParse(id).success) return failure("VALIDATION_ERROR", "ID inválido");

    const repo = createPersistenceRepository(supabase);
    const rubric = await repo.rubrics.update(id, {
      status: "archived",
      archived_at: new Date().toISOString()
    });

    return success(rubric);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function deleteTeacherRubricDraft(id: string): Promise<ActionResult<void>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (!z.string().uuid().safeParse(id).success) return failure("VALIDATION_ERROR", "ID inválido");

    const repo = createPersistenceRepository(supabase);
    const current = await repo.rubrics.get(id);
    if (current.status !== "draft") return failure("CONFLICT", "Solo se pueden borrar borradores");

    await repo.rubrics.delete(id);
    return success(undefined);
  } catch (err) {
    return mapDatabaseError(err);
  }
}
