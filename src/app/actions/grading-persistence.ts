"use server";

import { createClient } from "@/lib/supabase/server";
import { createPersistenceRepository } from "@/lib/supabase/repositories/persistence";
import { ActionResult, success, failure, mapDatabaseError } from "./persistence-types";
import { z } from "zod";
import type { GradingRecord } from "@/lib/supabase/repositories/persistence-types";
import { approveAndSyncGradingService } from "@/lib/domains/evaluations/grading-service";

const createGradingSchema = z.object({
  courseId: z.string().uuid("Invalid courseId"),
  studentId: z.string().uuid("Invalid studentId"),
  evaluationId: z.string().uuid("Invalid evaluationId"),
  submissionId: z.string().uuid().nullable().optional(),
  rubricId: z.string().uuid().nullable().optional(),
  inputType: z.string().trim().min(1).max(50),
  teacherInstructions: z.string().nullable().optional(),
  aiDraftFeedback: z.string().nullable().optional(),
  suggestedScore: z.number().min(0).nullable().optional(),
});

const updateGradingReviewSchema = z.object({
  teacherEditedFeedback: z.string().nullable().optional(),
});

const approveGradingSchema = z.object({
  approvedScore: z.number().min(0, "Score cannot be negative"),
});

export async function createGradingRecord(input: unknown): Promise<ActionResult<GradingRecord>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    const parsed = createGradingSchema.safeParse(input);
    if (!parsed.success) return failure("VALIDATION_ERROR", "Datos inválidos", parsed.error.flatten().fieldErrors);

    const repo = createPersistenceRepository(supabase);
    const grading = await repo.grading.create({
      user_id: user.id,
      course_id: parsed.data.courseId,
      student_id: parsed.data.studentId,
      evaluation_id: parsed.data.evaluationId,
      submission_id: parsed.data.submissionId || null,
      rubric_id: parsed.data.rubricId || null,
      input_type: parsed.data.inputType,
      teacher_instructions: parsed.data.teacherInstructions || null,
      ai_draft_feedback: parsed.data.aiDraftFeedback || null,
      suggested_score: parsed.data.suggestedScore !== undefined ? parsed.data.suggestedScore : null,
      status: "draft"
    });

    return success(grading);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function getGradingRecord(id: string): Promise<ActionResult<GradingRecord>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");
    
    if (!z.string().uuid().safeParse(id).success) return failure("VALIDATION_ERROR", "ID inválido");

    const repo = createPersistenceRepository(supabase);
    const grading = await repo.grading.get(id);
    return success(grading);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function listGradingRecords(filters?: { courseId?: string; studentId?: string; evaluationId?: string; status?: string }): Promise<ActionResult<GradingRecord[]>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (filters?.courseId && !z.string().uuid().safeParse(filters.courseId).success) return failure("VALIDATION_ERROR", "CourseID inválido");
    if (filters?.studentId && !z.string().uuid().safeParse(filters.studentId).success) return failure("VALIDATION_ERROR", "StudentID inválido");
    if (filters?.evaluationId && !z.string().uuid().safeParse(filters.evaluationId).success) return failure("VALIDATION_ERROR", "EvaluationID inválido");

    const repo = createPersistenceRepository(supabase);
    const gradings = await repo.grading.list(filters || {});
    return success(gradings);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function updateGradingReview(id: string, input: unknown): Promise<ActionResult<GradingRecord>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (!z.string().uuid().safeParse(id).success) return failure("VALIDATION_ERROR", "ID inválido");

    const parsed = updateGradingReviewSchema.safeParse(input);
    if (!parsed.success) return failure("VALIDATION_ERROR", "Datos inválidos", parsed.error.flatten().fieldErrors);

    const repo = createPersistenceRepository(supabase);
    const current = await repo.grading.get(id);
    if (current.status === "approved" || current.status === "archived") {
      return failure("CONFLICT", "No se puede editar una evaluación aprobada o archivada");
    }

    const grading = await repo.grading.update(id, {
      teacher_edited_feedback: parsed.data.teacherEditedFeedback,
      status: "reviewed"
    });

    return success(grading);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function approveGradingRecord(id: string, input: unknown): Promise<ActionResult<GradingRecord>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (!z.string().uuid().safeParse(id).success) return failure("VALIDATION_ERROR", "ID inválido");

    const parsed = approveGradingSchema.safeParse(input);
    if (!parsed.success) return failure("VALIDATION_ERROR", "Datos inválidos", parsed.error.flatten().fieldErrors);

    const repo = createPersistenceRepository(supabase);
    await repo.grading.approve(id, parsed.data.approvedScore);

    const updated = await repo.grading.get(id);
    return success(updated);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function archiveGradingRecord(id: string): Promise<ActionResult<GradingRecord>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (!z.string().uuid().safeParse(id).success) return failure("VALIDATION_ERROR", "ID inválido");

    const repo = createPersistenceRepository(supabase);
    const current = await repo.grading.get(id);
    if (current.status === "archived") return success(current);

    const grading = await repo.grading.update(id, {
      status: "archived",
      archived_at: new Date().toISOString()
    });

    return success(grading);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function deleteGradingRecordDraft(id: string): Promise<ActionResult<void>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (!z.string().uuid().safeParse(id).success) return failure("VALIDATION_ERROR", "ID inválido");

    const repo = createPersistenceRepository(supabase);
    const current = await repo.grading.get(id);
    if (current.status === "approved" || current.status === "archived") {
      return failure("CONFLICT", "No se puede borrar una evaluación aprobada o archivada");
    }

    await repo.grading.delete(id);
    return success(undefined);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export interface ApproveAndSyncGradingResult {
  grading_record_id: string;
  assessment_submission_id: string;
  evaluation_student_id: string;
  gradebook_entry_id: string;
  status: string;
  grade_numeric: number;
}

export async function approveAndSyncGrading(
  gradingRecordId: string,
  input: { approvedScore: number }
): Promise<ActionResult<ApproveAndSyncGradingResult>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (!z.string().uuid().safeParse(gradingRecordId).success) {
      return failure("VALIDATION_ERROR", "ID inválido");
    }

    const parsed = approveGradingSchema.safeParse(input);
    if (!parsed.success) {
      return failure("VALIDATION_ERROR", "Datos inválidos", parsed.error.flatten().fieldErrors);
    }

    const res = await approveAndSyncGradingService(supabase, {
      gradingRecordId,
      approvedScore: parsed.data.approvedScore,
    });

    if (!res.ok) {
      return failure(res.error.code, res.error.message);
    }

    return success(res.data as ApproveAndSyncGradingResult);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

