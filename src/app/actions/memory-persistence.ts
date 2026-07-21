"use server";

import { createClient } from "@/lib/supabase/server";
import { createPersistenceRepository } from "@/lib/supabase/repositories/persistence";
import { ActionResult, success, failure, mapDatabaseError } from "./persistence-types";
import { z } from "zod";
import type { StudentMemory, JsonValue, StudentMemoryInsert } from "@/lib/supabase/repositories/persistence-types";

const isNoUndefined = (obj: unknown): boolean => {
  if (obj === undefined) return false;
  if (obj === null) return true;
  if (typeof obj === "object") {
    for (const key in obj) {
      if (!isNoUndefined((obj as Record<string, unknown>)[key])) return false;
    }
  }
  return true;
};

const jsonSchema = z.unknown().refine(
  (val): val is JsonValue => {
    try {
      JSON.stringify(val);
      return isNoUndefined(val);
    } catch {
      return false;
    }
  },
  { message: "Invalid JSON" }
);

const createMemorySchema = z.object({
  studentId: z.string().uuid("Invalid studentId"),
  sourceWindowStart: z.string().nullable().optional(),
  sourceWindowEnd: z.string().nullable().optional(),
  sourceRefsJson: jsonSchema.nullable().optional(),
  contentJson: jsonSchema,
  teacherEditedContent: z.string().nullable().optional(),
});

const updateMemoryDraftSchema = z.object({
  teacherEditedContent: z.string().nullable().optional(),
});

export async function createStudentMemoryDraft(input: unknown): Promise<ActionResult<StudentMemory>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    const parsed = createMemorySchema.safeParse(input);
    if (!parsed.success) return failure("VALIDATION_ERROR", "Datos inválidos", parsed.error.flatten().fieldErrors);

    const repo = createPersistenceRepository(supabase);
    const payload: StudentMemoryInsert = {
      user_id: user.id,
      student_id: parsed.data.studentId,
      source_window_start: parsed.data.sourceWindowStart ?? null,
      source_window_end: parsed.data.sourceWindowEnd ?? null,
      safe_source_references: parsed.data.sourceRefsJson ?? null,
      content_json: parsed.data.contentJson,
      teacher_edited_content: parsed.data.teacherEditedContent?.trim() || null,
      status: "draft"
    };

    const memory = await repo.memories.create(payload);

    return success(memory);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function getStudentMemory(id: string): Promise<ActionResult<StudentMemory>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");
    
    if (!z.string().uuid().safeParse(id).success) return failure("VALIDATION_ERROR", "ID inválido");

    const repo = createPersistenceRepository(supabase);
    const memory = await repo.memories.get(id);
    return success(memory);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function listStudentMemories(filters?: { studentId?: string; status?: string }): Promise<ActionResult<StudentMemory[]>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (filters?.studentId && !z.string().uuid().safeParse(filters.studentId).success) return failure("VALIDATION_ERROR", "StudentID inválido");

    const repo = createPersistenceRepository(supabase);
    const memories = await repo.memories.list(filters || {});
    return success(memories);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function updateStudentMemoryDraft(id: string, input: unknown): Promise<ActionResult<StudentMemory>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (!z.string().uuid().safeParse(id).success) return failure("VALIDATION_ERROR", "ID inválido");

    const parsed = updateMemoryDraftSchema.safeParse(input);
    if (!parsed.success) return failure("VALIDATION_ERROR", "Datos inválidos", parsed.error.flatten().fieldErrors);

    const repo = createPersistenceRepository(supabase);
    const current = await repo.memories.get(id);
    if (current.status !== "draft") {
      return failure("CONFLICT", "Solo se puede editar un borrador");
    }

    const memory = await repo.memories.update(id, {
      teacher_edited_content: parsed.data.teacherEditedContent
    });

    return success(memory);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function approveStudentMemory(id: string): Promise<ActionResult<StudentMemory>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (!z.string().uuid().safeParse(id).success) return failure("VALIDATION_ERROR", "ID inválido");

    const repo = createPersistenceRepository(supabase);
    await repo.memories.approve(id);

    const updated = await repo.memories.get(id);
    return success(updated);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function archiveStudentMemory(id: string): Promise<ActionResult<StudentMemory>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (!z.string().uuid().safeParse(id).success) return failure("VALIDATION_ERROR", "ID inválido");

    const repo = createPersistenceRepository(supabase);
    const current = await repo.memories.get(id);
    if (current.status === "archived") return success(current);

    const memory = await repo.memories.update(id, {
      status: "archived",
      archived_at: new Date().toISOString()
    });

    return success(memory);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function deleteStudentMemoryDraft(id: string): Promise<ActionResult<void>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (!z.string().uuid().safeParse(id).success) return failure("VALIDATION_ERROR", "ID inválido");

    const repo = createPersistenceRepository(supabase);
    const current = await repo.memories.get(id);
    if (current.status !== "draft") {
      return failure("CONFLICT", "Solo se pueden borrar borradores");
    }

    await repo.memories.delete(id);
    return success(undefined);
  } catch (err) {
    return mapDatabaseError(err);
  }
}
