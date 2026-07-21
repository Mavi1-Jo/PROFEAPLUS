"use server";

import { createClient } from "@/lib/supabase/server";
import { createPersistenceRepository } from "@/lib/supabase/repositories/persistence";
import { ActionResult, success, failure, mapDatabaseError } from "./persistence-types";
import { z } from "zod";
import type { PedagogicalReport } from "@/lib/supabase/repositories/persistence-types";

const createReportSchema = z.object({
  courseId: z.string().uuid("Invalid courseId"),
  studentId: z.string().uuid("Invalid studentId").nullable().optional(),
  reportType: z.string().trim().min(1, "Type is required").max(100),
  title: z.string().trim().min(1, "Title is required").max(200),
  period: z.string().trim().max(100).nullable().optional(),
  sourceSummary: z.unknown().optional(),
  aiDraftContent: z.string().nullable().optional(),
});

const updateReportDraftSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  teacherEditedContent: z.string().nullable().optional(),
});

const approveReportSchema = z.object({
  teacherEditedContent: z.string().trim().min(1, "El contenido no puede estar vacío"),
});

export async function createPedagogicalReport(input: unknown): Promise<ActionResult<PedagogicalReport>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    const parsed = createReportSchema.safeParse(input);
    if (!parsed.success) return failure("VALIDATION_ERROR", "Datos inválidos", parsed.error.flatten().fieldErrors);

    const repo = createPersistenceRepository(supabase);
    const report = await repo.reports.create({
      user_id: user.id,
      course_id: parsed.data.courseId,
      student_id: parsed.data.studentId || null,
      report_type: parsed.data.reportType,
      title: parsed.data.title,
      period: parsed.data.period || null,
      source_summary: parsed.data.sourceSummary || {},
      ai_draft_content: parsed.data.aiDraftContent || null,
      status: "draft"
    });

    return success(report);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function getPedagogicalReport(id: string): Promise<ActionResult<PedagogicalReport>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");
    
    if (!z.string().uuid().safeParse(id).success) return failure("VALIDATION_ERROR", "ID inválido");

    const repo = createPersistenceRepository(supabase);
    const report = await repo.reports.get(id);
    return success(report);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function listPedagogicalReports(courseId?: string, studentId?: string, status?: string): Promise<ActionResult<PedagogicalReport[]>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (courseId && !z.string().uuid().safeParse(courseId).success) return failure("VALIDATION_ERROR", "CourseID inválido");
    if (studentId && !z.string().uuid().safeParse(studentId).success) return failure("VALIDATION_ERROR", "StudentID inválido");

    const repo = createPersistenceRepository(supabase);
    const reports = await repo.reports.list({ courseId, studentId, status });
    return success(reports);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function updatePedagogicalReportDraft(id: string, input: unknown): Promise<ActionResult<PedagogicalReport>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (!z.string().uuid().safeParse(id).success) return failure("VALIDATION_ERROR", "ID inválido");

    const parsed = updateReportDraftSchema.safeParse(input);
    if (!parsed.success) return failure("VALIDATION_ERROR", "Datos inválidos", parsed.error.flatten().fieldErrors);

    const repo = createPersistenceRepository(supabase);
    const current = await repo.reports.get(id);
    if (current.status !== "draft") return failure("CONFLICT", "Solo se pueden editar borradores");

    const report = await repo.reports.update(id, {
      title: parsed.data.title,
      teacher_edited_content: parsed.data.teacherEditedContent
    });

    return success(report);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function approvePedagogicalReport(id: string, input: unknown): Promise<ActionResult<PedagogicalReport>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (!z.string().uuid().safeParse(id).success) return failure("VALIDATION_ERROR", "ID inválido");

    const parsed = approveReportSchema.safeParse(input);
    if (!parsed.success) return failure("VALIDATION_ERROR", "Datos inválidos", parsed.error.flatten().fieldErrors);

    const repo = createPersistenceRepository(supabase);
    const current = await repo.reports.get(id);
    if (current.status === "archived") return failure("CONFLICT", "No se puede aprobar un informe archivado");
    
    const report = await repo.reports.update(id, {
      teacher_edited_content: parsed.data.teacherEditedContent,
      status: "approved",
      approved_at: current.status === "approved" ? current.approved_at : new Date().toISOString()
    });

    return success(report);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function archivePedagogicalReport(id: string): Promise<ActionResult<PedagogicalReport>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (!z.string().uuid().safeParse(id).success) return failure("VALIDATION_ERROR", "ID inválido");

    const repo = createPersistenceRepository(supabase);
    const current = await repo.reports.get(id);
    if (current.status === "archived") return success(current);

    const report = await repo.reports.update(id, {
      status: "archived",
      archived_at: new Date().toISOString()
    });

    return success(report);
  } catch (err) {
    return mapDatabaseError(err);
  }
}

export async function deletePedagogicalReportDraft(id: string): Promise<ActionResult<void>> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return failure("UNAUTHENTICATED", "No autorizado");

    if (!z.string().uuid().safeParse(id).success) return failure("VALIDATION_ERROR", "ID inválido");

    const repo = createPersistenceRepository(supabase);
    const current = await repo.reports.get(id);
    if (current.status !== "draft") return failure("CONFLICT", "Solo se pueden borrar borradores");

    await repo.reports.delete(id);
    return success(undefined);
  } catch (err) {
    return mapDatabaseError(err);
  }
}
