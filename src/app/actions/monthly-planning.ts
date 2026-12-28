"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { runAiOperation } from "@/lib/ai-orchestration";
import { runWithAiCredits } from "@/lib/ai-credit-guard";
import { requireCurrentLegalAcceptance, isLegalAcceptanceRequiredError } from "@/lib/legal/server-legal-guard";
import { assertTextWithinLimit, DATA_LIMITS, limitTextWithInfo, limitText } from "@/lib/data-limits";
import { assertResourceWithinLimit, checkResourceLimit } from "@/lib/entitlement-service";
import { buildCourseEvaluationsBlock } from "@/lib/monthly-planning/course-evaluations-context";
import { buildMonthlyPlanningAiSafeContext } from "@/lib/ai-safety/monthly-planning-safe-context";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

// ─── TYPES ─────────────────────────────────────────────────────────────────────

export type MonthlyPlanStatus =
  | "draft"
  | "map_proposed"
  | "in_progress"
  | "completed"
  | "archived";

export type MonthlyPlanCreditMode = "ahorro" | "standard" | "completo";

export type MonthlyPlanDocumentType =
  | "oa_curriculum"
  | "temario"
  | "pauta_utp"
  | "planificacion"
  | "programa"
  | "otro";

export type MonthlyPlanWeekStatus =
  | "proposed"
  | "approved"
  | "generating"
  | "generated"
  | "in_use"
  | "completed"
  | "archived";

export type MonthlyPlanMaterialType =
  | "week_plan"
  | "objectives"
  | "activities"
  | "printable_resource"
  | "presentation"
  | "guide"
  | "test"
  | "answer_key"
  | "rubric"
  | "reinforcement"
  | "teacher_checklist"
  | "parent_message"
  | "differentiated"
  | "visual_brief"
  | "other";

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string; code?: string; missing?: string[] };

export type MonthlyPlan = {
  id: string;
  user_id: string;
  course_id: string | null;
  subject: string;
  level: string | null;
  country: string;
  month_year: string;
  weeks_count: number;
  hours_per_week: number | null;
  general_objective: string | null;
  teaching_style: string | null;
  inclusive_focus: boolean;
  credit_mode: MonthlyPlanCreditMode;
  status: MonthlyPlanStatus;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
  courses?: { id: string; name: string } | null;
};

export type MonthlyPlanDocument = {
  id: string;
  plan_id: string;
  user_id: string;
  document_name: string;
  document_type: MonthlyPlanDocumentType | null;
  content_text: string | null;
  file_url: string | null;
  created_at: string;
  updated_at: string;
};

export type MonthlyPlanWeek = {
  id: string;
  plan_id: string;
  user_id: string;
  week_number: number;
  week_label: string | null;
  status: MonthlyPlanWeekStatus;
  proposed_objectives: string | null;
  proposed_content: string | null;
  proposed_activities: string | null;
  teacher_notes: string | null;
  approved_at: string | null;
  generated_at: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
};

export type MonthlyPlanMaterial = {
  id: string;
  week_id: string;
  plan_id: string;
  user_id: string;
  material_type: MonthlyPlanMaterialType;
  title: string | null;
  content_text: string | null;
  status: "draft" | "approved" | "archived";
  adjustment_used: boolean;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
};

// ─── INPUT TYPES ───────────────────────────────────────────────────────────────

export type CreateMonthlyPlanInput = {
  course_id?: string | null;
  subject: string;
  level?: string | null;
  country?: string;
  month_year: string;
  weeks_count: number;
  hours_per_week?: number | null;
  general_objective?: string | null;
  teaching_style?: string | null;
  inclusive_focus?: boolean;
  credit_mode?: MonthlyPlanCreditMode;
};

export type UpdateMonthlyPlanInput = {
  course_id?: string | null;
  subject?: string;
  level?: string | null;
  general_objective?: string | null;
  teaching_style?: string | null;
  inclusive_focus?: boolean;
  credit_mode?: MonthlyPlanCreditMode;
  status?: MonthlyPlanStatus;
  hours_per_week?: number | null;
};

export type SaveMonthlyPlanDocumentInput = {
  plan_id: string;
  document_name: string;
  document_type?: MonthlyPlanDocumentType | null;
  content_text?: string | null;
  file_url?: string | null;
};

export type UpdateMonthlyPlanWeekInput = {
  week_label?: string | null;
  proposed_objectives?: string | null;
  proposed_content?: string | null;
  proposed_activities?: string | null;
  teacher_notes?: string | null;
};

// ─── HELPERS ───────────────────────────────────────────────────────────────────

const VALID_PLAN_STATUSES: MonthlyPlanStatus[] = [
  "draft",
  "map_proposed",
  "in_progress",
  "completed",
  "archived",
];

const VALID_WEEK_STATUSES: MonthlyPlanWeekStatus[] = [
  "proposed",
  "approved",
  "generating",
  "generated",
  "in_use",
  "completed",
  "archived",
];

const VALID_CREDIT_MODES: MonthlyPlanCreditMode[] = ["ahorro", "standard", "completo"];

const VALID_DOCUMENT_TYPES: MonthlyPlanDocumentType[] = [
  "oa_curriculum",
  "temario",
  "pauta_utp",
  "planificacion",
  "programa",
  "otro",
];

const MONTH_YEAR_REGEX = /^[0-9]{4}-(0[1-9]|1[0-2])$/;

function isValidMonthYear(value: string): boolean {
  return MONTH_YEAR_REGEX.test(value);
}

function isValidCreditMode(value: unknown): value is MonthlyPlanCreditMode {
  return typeof value === "string" && (VALID_CREDIT_MODES as string[]).includes(value);
}

function isValidDocumentType(value: unknown): value is MonthlyPlanDocumentType {
  return typeof value === "string" && (VALID_DOCUMENT_TYPES as string[]).includes(value);
}

// ─── monthly_plans — CRUD ──────────────────────────────────────────────────────

export async function getMonthlyPlans(filters?: {
  status?: MonthlyPlanStatus;
  courseId?: string;
  monthYear?: string;
}): Promise<MonthlyPlan[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  let query = supabase
    .from("monthly_plans")
    .select("*, courses(id, name)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (filters?.status) {
    query = query.eq("status", filters.status);
  } else {
    query = query.neq("status", "archived");
  }

  if (filters?.courseId) query = query.eq("course_id", filters.courseId);
  if (filters?.monthYear) query = query.eq("month_year", filters.monthYear);

  const { data } = await query;
  return (data ?? []) as unknown as MonthlyPlan[];
}

export async function getMonthlyPlanById(id: string): Promise<ActionResult<MonthlyPlan>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "No autenticado" };

  const { data, error } = await supabase
    .from("monthly_plans")
    .select("*, courses(id, name)")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error || !data) return { ok: false, error: "Planificación no encontrada" };

  return {
    ok: true,
    data: {
      ...data,
      credit_mode: (data as unknown as { credit_mode?: MonthlyPlanCreditMode }).credit_mode ?? "standard",
    } as unknown as MonthlyPlan,
  };
}

// PROFEA-947: el plan Gratis permite una planificación por mes calendario.
// La base lo impone (trg_c07_enforce_monthly_plans_cap); aquí se explica al docente.
const MONTHLY_PLAN_LIMIT_MESSAGE =
  "Ya creaste tu planificación de este mes. El plan Gratis permite 1 planificación mensual al mes; con Profe A+ amplías este límite.";

function monthlyPlanInsertError(error: { message?: string } | null): string {
  return error?.message?.includes("LIMIT_EXCEEDED: monthly_plannings")
    ? MONTHLY_PLAN_LIMIT_MESSAGE
    : "No se pudo crear la planificación";
}

export async function createMonthlyPlan(
  input: CreateMonthlyPlanInput
): Promise<ActionResult<{ id: string }>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "No autenticado" };

  try {
    const limit = await checkResourceLimit(user.id, "monthly_plannings");
    if (!limit.allowed) return { ok: false, error: MONTHLY_PLAN_LIMIT_MESSAGE };
  } catch (err: unknown) {
    console.error("[monthly-planning] limit check failed", safeErrorInfo(err));
    return { ok: false, error: monthlyPlanInsertError(err instanceof Error ? err : null) };
  }

  if (!input.subject?.trim()) return { ok: false, error: "La asignatura es obligatoria" };
  if (!input.month_year || !isValidMonthYear(input.month_year)) {
    return { ok: false, error: "Formato de mes inválido. Usa YYYY-MM (ej: 2026-06)" };
  }
  if (input.weeks_count < 1 || input.weeks_count > 5) {
    return { ok: false, error: "La cantidad de semanas debe estar entre 1 y 5" };
  }
  if (input.hours_per_week != null && (input.hours_per_week < 1 || input.hours_per_week > 20)) {
    return { ok: false, error: "Las horas por semana deben estar entre 1 y 20" };
  }
  if (input.credit_mode != null && !isValidCreditMode(input.credit_mode)) {
    return { ok: false, error: "Modo de generación inválido." };
  }

  try {
    assertTextWithinLimit(input.general_objective, DATA_LIMITS.monthlyPlanningGeneralObjective);
  } catch {
    return { ok: false, error: "El objetivo general es demasiado extenso" };
  }

  // Normalize and verify course ownership
  const courseId = input.course_id === "" ? null : (input.course_id ?? null);
  if (courseId) {
    const { data: course } = await supabase
      .from("courses")
      .select("id")
      .eq("id", courseId)
      .eq("user_id", user.id)
      .single();
    if (!course) return { ok: false, error: "Curso no encontrado o no autorizado." };
  }

  const { data, error } = await supabase
    .from("monthly_plans")
    .insert({
      user_id: user.id,
      course_id: courseId,
      subject: input.subject.trim(),
      level: input.level ?? null,
      country: input.country ?? "CL",
      month_year: input.month_year,
      weeks_count: input.weeks_count,
      hours_per_week: input.hours_per_week ?? null,
      general_objective: input.general_objective?.trim() || null,
      teaching_style: input.teaching_style?.trim() || null,
      inclusive_focus: input.inclusive_focus ?? false,
      credit_mode: input.credit_mode ?? "standard",
      status: "draft",
    })
    .select("id")
    .single();

  if (error || !data) return { ok: false, error: monthlyPlanInsertError(error) };

  revalidatePath("/app/planificacion-mensual");
  return { ok: true, data: { id: data.id } };
}

export interface CreateMonthlyPlanDocumentDraft {
  document_name: string;
  document_type?: MonthlyPlanDocumentType | null;
  content_text: string;
}

export async function createMonthlyPlanWithDocument(
  planInput: CreateMonthlyPlanInput,
  documentInput: CreateMonthlyPlanDocumentDraft | null
): Promise<ActionResult<{ id: string }>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "No autenticado" };

  if (!planInput.subject?.trim()) return { ok: false, error: "La asignatura es obligatoria" };
  if (!planInput.month_year || !isValidMonthYear(planInput.month_year)) {
    return { ok: false, error: "Formato de mes inválido. Usa YYYY-MM (ej: 2026-06)" };
  }
  if (planInput.weeks_count < 1 || planInput.weeks_count > 5) {
    return { ok: false, error: "La cantidad de semanas debe estar entre 1 y 5" };
  }
  if (planInput.hours_per_week != null && (planInput.hours_per_week < 1 || planInput.hours_per_week > 20)) {
    return { ok: false, error: "Las horas por semana deben estar entre 1 y 20" };
  }
  if (planInput.credit_mode != null && !isValidCreditMode(planInput.credit_mode)) {
    return { ok: false, error: "Modo de generación inválido." };
  }
  try {
    assertTextWithinLimit(planInput.general_objective, DATA_LIMITS.monthlyPlanningGeneralObjective);
  } catch {
    return { ok: false, error: "El objetivo general es demasiado extenso" };
  }

  if (documentInput) {
    if (!documentInput.document_name?.trim()) return { ok: false, error: "El nombre del documento es obligatorio" };
    if (documentInput.document_type != null && !isValidDocumentType(documentInput.document_type)) {
      return { ok: false, error: "Tipo de documento inválido." };
    }
    try {
      assertTextWithinLimit(documentInput.content_text, DATA_LIMITS.monthlyPlanningDocumentText);
    } catch {
      return { ok: false, error: "El texto del documento es demasiado extenso" };
    }
  }

  const courseId = planInput.course_id === "" ? null : (planInput.course_id ?? null);
  if (courseId) {
    const { data: course } = await supabase
      .from("courses")
      .select("id")
      .eq("id", courseId)
      .eq("user_id", user.id)
      .single();
    if (!course) return { ok: false, error: "Curso no encontrado o no autorizado." };
  }

  const { data: plan, error: planError } = await supabase
    .from("monthly_plans")
    .insert({
      user_id: user.id,
      course_id: courseId,
      subject: planInput.subject.trim(),
      level: planInput.level ?? null,
      country: planInput.country ?? "CL",
      month_year: planInput.month_year,
      weeks_count: planInput.weeks_count,
      hours_per_week: planInput.hours_per_week ?? null,
      general_objective: planInput.general_objective?.trim() || null,
      teaching_style: planInput.teaching_style?.trim() || null,
      inclusive_focus: planInput.inclusive_focus ?? false,
      credit_mode: planInput.credit_mode ?? "standard",
      status: "draft",
    })
    .select("id")
    .single();

  if (planError || !plan) return { ok: false, error: monthlyPlanInsertError(planError) };

  if (documentInput && documentInput.content_text?.trim()) {
    const { error: docError } = await supabase
      .from("monthly_plan_documents")
      .insert({
        plan_id: plan.id,
        user_id: user.id,
        document_name: documentInput.document_name.trim(),
        document_type: documentInput.document_type ?? null,
        content_text: documentInput.content_text.trim(),
        file_url: null,
      });

    if (docError) {
      await supabase.from("monthly_plans").delete().eq("id", plan.id).eq("user_id", user.id);
      return { ok: false, error: "No se pudo guardar el documento base. Intenta nuevamente." };
    }
  }

  revalidatePath("/app/planificacion-mensual");
  revalidatePath(`/app/planificacion-mensual/${plan.id}`);
  return { ok: true, data: { id: plan.id } };
}

export interface MonthlyPlanningCourseContext {
  studentCount: number;
  openAlerts: number;
  pendingTasks: number;
}

export async function getMonthlyPlanningCourseContext(
  courseId: string
): Promise<MonthlyPlanningCourseContext | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: course } = await supabase
    .from("courses")
    .select("id")
    .eq("id", courseId)
    .eq("user_id", user.id)
    .single();
  if (!course) return null;

  const [studentsRes, alertsRes, tasksRes] = await Promise.all([
    supabase
      .from("students")
      .select("id", { count: "exact", head: true })
      .eq("course_id", courseId),
    supabase
      .from("alerts")
      .select("id", { count: "exact", head: true })
      .eq("course_id", courseId)
      .eq("status", "open"),
    supabase
      .from("teacher_tasks")
      .select("id", { count: "exact", head: true })
      .eq("course_id", courseId)
      .eq("status", "open"),
  ]);

  return {
    studentCount: studentsRes.count ?? 0,
    openAlerts: alertsRes.count ?? 0,
    pendingTasks: tasksRes.count ?? 0,
  };
}

export async function updateMonthlyPlan(
  id: string,
  input: UpdateMonthlyPlanInput
): Promise<ActionResult<void>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "No autenticado" };

  if (input.status && !VALID_PLAN_STATUSES.includes(input.status)) {
    return { ok: false, error: "Estado inválido" };
  }

  if (input.subject !== undefined && !input.subject.trim()) {
    return { ok: false, error: "La asignatura es obligatoria." };
  }

  if (input.hours_per_week != null && (input.hours_per_week < 1 || input.hours_per_week > 20)) {
    return { ok: false, error: "Las horas por semana deben estar entre 1 y 20" };
  }

  if (input.credit_mode != null && !isValidCreditMode(input.credit_mode)) {
    return { ok: false, error: "Modo de generación inválido." };
  }

  try {
    assertTextWithinLimit(input.general_objective, DATA_LIMITS.monthlyPlanningGeneralObjective);
  } catch {
    return { ok: false, error: "El objetivo general es demasiado extenso" };
  }

  // Normalize and verify course ownership
  const updates: Record<string, unknown> = {};
  if (input.course_id !== undefined) {
    const courseId = input.course_id === "" ? null : input.course_id;
    if (courseId) {
      const { data: course } = await supabase
        .from("courses")
        .select("id")
        .eq("id", courseId)
        .eq("user_id", user.id)
        .single();
      if (!course) return { ok: false, error: "Curso no encontrado o no autorizado." };
    }
    updates.course_id = courseId;
  }
  if (input.subject !== undefined) updates.subject = input.subject.trim();
  if (input.level !== undefined) updates.level = input.level;
  if (input.general_objective !== undefined)
    updates.general_objective = input.general_objective?.trim() || null;
  if (input.teaching_style !== undefined)
    updates.teaching_style = input.teaching_style?.trim() || null;
  if (input.inclusive_focus !== undefined) updates.inclusive_focus = input.inclusive_focus;
  if (input.credit_mode !== undefined) updates.credit_mode = input.credit_mode;
  if (input.status !== undefined) updates.status = input.status;
  if (input.hours_per_week !== undefined) updates.hours_per_week = input.hours_per_week;

  if (Object.keys(updates).length === 0) return { ok: true, data: undefined };

  const { error } = await supabase
    .from("monthly_plans")
    .update(updates)
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { ok: false, error: "No se pudo actualizar la planificación" };

  revalidatePath("/app/planificacion-mensual");
  return { ok: true, data: undefined };
}

export async function archiveMonthlyPlan(id: string): Promise<ActionResult<void>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "No autenticado" };

  const { error } = await supabase
    .from("monthly_plans")
    .update({ status: "archived" })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { ok: false, error: "No se pudo archivar la planificación" };

  revalidatePath("/app/planificacion-mensual");
  return { ok: true, data: undefined };
}

export async function deleteMonthlyPlan(id: string): Promise<ActionResult<void>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "No autenticado" };

  const { error } = await supabase
    .from("monthly_plans")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { ok: false, error: "No se pudo eliminar la planificación" };

  revalidatePath("/app/planificacion-mensual");
  return { ok: true, data: undefined };
}

// ─── monthly_plan_documents ────────────────────────────────────────────────────

export async function saveMonthlyPlanDocument(
  input: SaveMonthlyPlanDocumentInput
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      return { ok: false, error: error.message, code: error.code, missing: error.missing };
    }
    throw error;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "No autenticado" };

  if (!input.document_name?.trim()) return { ok: false, error: "El nombre del documento es obligatorio" };

  // null/undefined permitido; valor presente debe ser uno de los tipos válidos
  if (input.document_type != null && !isValidDocumentType(input.document_type)) {
    return { ok: false, error: "Tipo de documento inválido." };
  }

  try {
    assertTextWithinLimit(input.content_text, DATA_LIMITS.monthlyPlanningDocumentText);
  } catch {
    return { ok: false, error: "El texto del documento es demasiado extenso" };
  }

  // Verify plan ownership before inserting
  const { data: plan } = await supabase
    .from("monthly_plans")
    .select("id")
    .eq("id", input.plan_id)
    .eq("user_id", user.id)
    .single();

  if (!plan) return { ok: false, error: "Planificación no encontrada" };

  const { data, error } = await supabase
    .from("monthly_plan_documents")
    .insert({
      plan_id: input.plan_id,
      user_id: user.id,
      document_name: input.document_name.trim(),
      document_type: input.document_type ?? null,
      content_text: input.content_text?.trim() || null,
      file_url: input.file_url ?? null,
    })
    .select("id")
    .single();

  if (error || !data) return { ok: false, error: "No se pudo guardar el documento" };

  revalidatePath("/app/planificacion-mensual");
  return { ok: true, data: { id: data.id } };
}

export async function getMonthlyPlanDocuments(planId: string): Promise<MonthlyPlanDocument[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data } = await supabase
    .from("monthly_plan_documents")
    .select("*")
    .eq("plan_id", planId)
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  return (data ?? []) as MonthlyPlanDocument[];
}

export async function deleteMonthlyPlanDocument(id: string): Promise<ActionResult<void>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "No autenticado" };

  const { error } = await supabase
    .from("monthly_plan_documents")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { ok: false, error: "No se pudo eliminar el documento" };

  revalidatePath("/app/planificacion-mensual");
  return { ok: true, data: undefined };
}

// ─── monthly_plan_weeks ────────────────────────────────────────────────────────

export async function getMonthlyPlanWeeks(planId: string): Promise<MonthlyPlanWeek[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data } = await supabase
    .from("monthly_plan_weeks")
    .select("*")
    .eq("plan_id", planId)
    .eq("user_id", user.id)
    .order("week_number", { ascending: true });

  return (data ?? []) as MonthlyPlanWeek[];
}

export async function updateMonthlyPlanWeek(
  id: string,
  input: UpdateMonthlyPlanWeekInput
): Promise<ActionResult<void>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "No autenticado" };

  try {
    assertTextWithinLimit(input.proposed_objectives, DATA_LIMITS.monthlyPlanningWeekField);
    assertTextWithinLimit(input.proposed_content, DATA_LIMITS.monthlyPlanningWeekField);
    assertTextWithinLimit(input.proposed_activities, DATA_LIMITS.monthlyPlanningWeekField);
    assertTextWithinLimit(input.teacher_notes, DATA_LIMITS.monthlyPlanningTeacherNotes);
  } catch {
    return { ok: false, error: "Uno o más campos superan el límite de texto permitido" };
  }

  // Verificar ownership y estado antes de editar
  const { data: week } = await supabase
    .from("monthly_plan_weeks")
    .select("id, status, plan_id")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (!week) return { ok: false, error: "Semana no encontrada o no autorizada." };

  const EDITABLE_STATUSES: MonthlyPlanWeekStatus[] = ["proposed", "approved"];
  if (!EDITABLE_STATUSES.includes(week.status as MonthlyPlanWeekStatus)) {
    return { ok: false, error: "Esta semana ya no se puede editar en su estado actual." };
  }

  const updates: Record<string, unknown> = {};
  if (input.week_label !== undefined) updates.week_label = input.week_label?.trim() || null;
  if (input.proposed_objectives !== undefined)
    updates.proposed_objectives = input.proposed_objectives?.trim() || null;
  if (input.proposed_content !== undefined)
    updates.proposed_content = input.proposed_content?.trim() || null;
  if (input.proposed_activities !== undefined)
    updates.proposed_activities = input.proposed_activities?.trim() || null;
  if (input.teacher_notes !== undefined)
    updates.teacher_notes = input.teacher_notes?.trim() || null;

  if (Object.keys(updates).length === 0) return { ok: true, data: undefined };

  const { error } = await supabase
    .from("monthly_plan_weeks")
    .update(updates)
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { ok: false, error: "No se pudieron guardar los cambios de la semana." };

  revalidatePath("/app/planificacion-mensual");
  revalidatePath(`/app/planificacion-mensual/${week.plan_id}`);
  return { ok: true, data: undefined };
}

export async function approveMonthlyPlanWeek(id: string): Promise<ActionResult<void>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "No autenticado" };

  // Verificar ownership y estado antes de aprobar
  const { data: week } = await supabase
    .from("monthly_plan_weeks")
    .select("id, status, plan_id")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (!week) return { ok: false, error: "Semana no encontrada o no autorizada." };

  // Idempotente: ya aprobada → OK sin error
  if (week.status === "approved") return { ok: true, data: undefined };

  if (week.status !== "proposed") {
    return { ok: false, error: "Esta semana no puede aprobarse en su estado actual." };
  }

  const { data: rows, error } = await supabase
    .from("monthly_plan_weeks")
    .update({ status: "approved", approved_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("status", week.status)
    .select("id");

  if (error) return { ok: false, error: "No se pudo aprobar la semana." };
  if (!rows?.length) return { ok: false, error: "La semana cambió mientras tanto. Actualiza la página e intenta de nuevo." };

  revalidatePath("/app/planificacion-mensual");
  revalidatePath(`/app/planificacion-mensual/${week.plan_id}`);
  return { ok: true, data: undefined };
}

// PROFEA-939: ninguna semana llega a generarse, usarse o completarse sin haber sido aprobada.
const WEEK_TRANSITIONS: Record<MonthlyPlanWeekStatus, readonly MonthlyPlanWeekStatus[]> = {
  proposed: ["approved", "archived"],
  approved: ["generating", "generated", "archived"],
  generating: ["approved", "generated", "archived"],
  generated: ["approved", "in_use", "completed", "archived"],
  in_use: ["completed", "archived"],
  completed: ["archived"],
  archived: [],
};

export async function setMonthlyPlanWeekStatus(
  id: string,
  status: MonthlyPlanWeekStatus
): Promise<ActionResult<void>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "No autenticado" };

  if (!VALID_WEEK_STATUSES.includes(status)) {
    return { ok: false, error: "Estado de semana inválido" };
  }

  const { data: week } = await supabase
    .from("monthly_plan_weeks")
    .select("id, status, plan_id")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (!week) return { ok: false, error: "Semana no encontrada o no autorizada." };
  if (week.status === status) return { ok: true, data: undefined };
  if (!WEEK_TRANSITIONS[week.status as MonthlyPlanWeekStatus]?.includes(status)) {
    return { ok: false, error: "Esta semana no puede pasar a ese estado desde su estado actual." };
  }

  const updates: Record<string, unknown> = { status };
  if (status === "approved") updates.approved_at = new Date().toISOString();
  if (status === "generated") updates.generated_at = new Date().toISOString();

  const { data: rows, error } = await supabase
    .from("monthly_plan_weeks")
    .update(updates)
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("status", week.status)
    .select("id");

  if (error) return { ok: false, error: "No se pudo cambiar el estado de la semana" };
  if (!rows?.length) return { ok: false, error: "La semana cambió mientras tanto. Actualiza la página e intenta de nuevo." };

  revalidatePath("/app/planificacion-mensual");
  return { ok: true, data: undefined };
}

export async function advanceMonthlyPlanWeekStatus(
  weekId: string,
  targetStatus: "in_use" | "completed"
): Promise<ActionResult<void>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "No autenticado" };

  if (targetStatus !== "in_use" && targetStatus !== "completed") {
    return { ok: false, error: "Transición no permitida." };
  }

  const { data: week } = await supabase
    .from("monthly_plan_weeks")
    .select("id, status, plan_id")
    .eq("id", weekId)
    .eq("user_id", user.id)
    .single();

  if (!week) return { ok: false, error: "Semana no encontrada o no autorizada." };

  const ALLOWED_TRANSITIONS: Partial<Record<MonthlyPlanWeekStatus, MonthlyPlanWeekStatus>> = {
    generated: "in_use",
    in_use: "completed",
  };

  if (ALLOWED_TRANSITIONS[week.status as MonthlyPlanWeekStatus] !== targetStatus) {
    return { ok: false, error: "Esta semana no puede avanzar a ese estado desde su estado actual." };
  }

  const { data: rows, error } = await supabase
    .from("monthly_plan_weeks")
    .update({ status: targetStatus })
    .eq("id", weekId)
    .eq("user_id", user.id)
    .eq("status", week.status)
    .select("id");

  if (error) return { ok: false, error: "No se pudo actualizar el estado de la semana." };
  if (!rows?.length) return { ok: false, error: "La semana cambió mientras tanto. Actualiza la página e intenta de nuevo." };

  revalidatePath("/app/planificacion-mensual");
  revalidatePath(`/app/planificacion-mensual/${week.plan_id}`);
  return { ok: true, data: undefined };
}

// ─── monthly_plan_weeks — AI análisis ─────────────────────────────────────────

export async function analyzeMonthlyPlanDocument(
  planId: string,
  options?: {
    documentId?: string;
    creditMode?: MonthlyPlanCreditMode;
    idempotencyKey?: string;
  }
): Promise<ActionResult<{ weeksCreated: number }>> {
  try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      return { ok: false, error: error.message, code: error.code, missing: error.missing };
    }
    throw error;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "No autenticado" };

  const creditMode = options?.creditMode ?? "standard";
  if (!isValidCreditMode(creditMode)) return { ok: false, error: "Modo de generación inválido." };

  // Obtener plan con ownership check
  const { data: plan } = await supabase
    .from("monthly_plans")
    .select("id, subject, level, month_year, weeks_count, general_objective, inclusive_focus, course_id, hours_per_week, teaching_style")
    .eq("id", planId)
    .eq("user_id", user.id)
    .single();

  if (!plan) return { ok: false, error: "Planificación no encontrada o no autorizada." };

  // Obtener documento base (el especificado, o el más reciente)
  let docQuery = supabase
    .from("monthly_plan_documents")
    .select("id, content_text, document_name")
    .eq("plan_id", planId)
    .eq("user_id", user.id);

  if (options?.documentId) {
    docQuery = docQuery.eq("id", options.documentId);
  } else {
    docQuery = docQuery.order("created_at", { ascending: false }).limit(1);
  }

  const { data: docs } = await docQuery;
  const doc = docs?.[0] ?? null;

  // Documento es opcional — si no existe se usa fallback con datos del plan
  const rawDocText = doc?.content_text?.trim() ?? "";
  const docIsShort = rawDocText.length > 0 && rawDocText.length < 80;
  const docText = rawDocText.length > 0 ? rawDocText.slice(0, 6000) : null;

  // Contexto del curso — carga paralela segura si hay course_id
  let courseContextBlock = "";
  if (plan.course_id) {
    try {
      const [studentsRes, alertsRes, tasksRes] = await Promise.all([
        supabase
          .from("students")
          .select("id", { count: "exact", head: true })
          .eq("course_id", plan.course_id),
        supabase
          .from("alerts")
          .select("id", { count: "exact", head: true })
          .eq("course_id", plan.course_id)
          .eq("status", "open"),
        supabase
          .from("teacher_tasks")
          .select("id", { count: "exact", head: true })
          .eq("course_id", plan.course_id)
          .eq("status", "open"),
      ]);

      const studentCount = studentsRes.count ?? 0;
      const openAlerts = alertsRes.count ?? 0;
      const pendingTasks = tasksRes.count ?? 0;

      if (studentCount > 0 || openAlerts > 0 || pendingTasks > 0) {
        courseContextBlock = `\nContexto resumido del curso:
- Estudiantes registrados: ${studentCount}
- Alertas abiertas: ${openAlerts}
- Tareas pendientes del docente: ${pendingTasks}

Instrucciones pedagógicas sobre el contexto del curso:
Usa este contexto para proponer una progresión realista del mes. Si hay alertas abiertas o tareas pendientes, considera incluir momentos de revisión, práctica guiada y evaluación formativa. Mantén altas expectativas curriculares y evita diagnósticos o etiquetas sobre los estudiantes. El resultado siempre es una propuesta editable y validada por el docente.`;
      }
    } catch {
      // Si falla el contexto del curso, continúa sin él — no bloquea el análisis
      console.error("[monthly-planning] course context load failed");
    }
  }

  // PROFEA-980: evaluaciones propias del curso elegido; si no se pueden leer, se sigue sin ellas.
  if (plan.course_id) {
    try {
      const { data: evaluations, error } = await supabase
        .from("evaluations")
        .select("title, subject, scheduled_date, status, oa_codes, objective_text")
        .eq("course_id", plan.course_id)
        .eq("user_id", user.id);
      if (error) throw error;
      courseContextBlock += buildCourseEvaluationsBlock(evaluations ?? [], plan.month_year, plan.subject);
    } catch {
      console.error("[monthly-planning] course evaluations load failed");
    }
  }

  const modeSuffix =
    creditMode === "ahorro"
      ? "\n\nMODO AHORRO: Propuestas breves. Prioriza lo esencial, sé conciso en cada semana."
      : creditMode === "completo"
      ? "\n\nMODO COMPLETO: Desarrolla cada semana con detalle. Incluye variaciones pedagógicas y fundamentos curriculares."
      : "";

  const { safePromptContext, blocked, teacherMessage } = buildMonthlyPlanningAiSafeContext({
    action: "analyze_document",
    plan: {
      subject: plan.subject,
      level: plan.level,
      monthYear: plan.month_year,
      weeksCount: plan.weeks_count,
      generalObjective: plan.general_objective,
      inclusiveFocus: plan.inclusive_focus,
      hoursPerWeek: plan.hours_per_week,
      teachingStyle: plan.teaching_style,
    },
    courseContextBlock,
    docText,
    docIsShort,
    modeInstructions: modeSuffix,
  });

  if (blocked) {
    return {
      ok: false,
      error: teacherMessage || "Detectamos información sensible. Por favor, revisa el documento y elimina nombres o diagnósticos.",
    };
  }

  // Pre-flight: bloquear si hay semanas en estados no reversibles
  const { count: lockedCount } = await supabase
    .from("monthly_plan_weeks")
    .select("id", { count: "exact", head: true })
    .eq("plan_id", planId)
    .eq("user_id", user.id)
    .in("status", ["approved", "generated", "in_use", "completed"]);

  if (lockedCount && lockedCount > 0) {
    return {
      ok: false,
      error: "No es posible regenerar el mapa: ya tienes semanas aprobadas o generadas. Archiva o ajusta las semanas actuales antes de volver a analizar.",
    };
  }

  try {
    const { result: weeksCreated } = await runWithAiCredits({
      userId: user.id,
      operationType: "monthly_planning_analyze_document",
      legacyEventType: "monthly_planning_analyze_document",
      mode: creditMode,
      idempotencyKey: options?.idempotencyKey,
      metadata: {
        module: "Planificación mensual",
        section: "Mapa mensual",
        action: "analyze_document",
        planId,
      },
      execute: async (usageCtx) => {
        // Llamada IA con manejo de error controlado
        let aiText: string;
        try {
          const aiResult = await runAiOperation({
            operationKey: "monthly_planning.analyze_document",
            usageContext: usageCtx,
            prompt: safePromptContext,
            responseSchema: {
              type: "OBJECT",
              properties: {
                weeks: {
                  type: "ARRAY",
                  items: {
                    type: "OBJECT",
                    properties: {
                      week_number: { type: "NUMBER" },
                      week_label: { type: "STRING" },
                      proposed_objectives: { type: "STRING" },
                      proposed_content: { type: "STRING" },
                      proposed_activities: { type: "STRING" },
                    },
                    required: [
                      "week_number",
                      "week_label",
                      "proposed_objectives",
                      "proposed_content",
                      "proposed_activities",
                    ],
                  },
                },
              },
              required: ["weeks"],
            },
            safeContext: {
              kind: "ai_safe_context",
              safetyVersion: "1.0",
              sourceModule: "monthly_planning",
              teacherReviewRequired: true,
              summary: safePromptContext,
            },
            metadata: {
              userId: user.id,
              persistMetrics: true,
            },
          });
          aiText = aiResult.text ?? "{}";
        } catch (err) {
          const isQuotaError =
            err instanceof Error &&
            /429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(err.message);
          console.error("[monthly-planning] AI call failed", {
            code: "MONTHLY_ANALYZE_AI_CALL_FAILED",
            errorName: err instanceof Error ? err.name : "Unknown",
            isQuotaError,
          });
          if (isQuotaError) {
            throw new Error("La IA alcanzó un límite temporal. Intenta nuevamente más tarde.");
          }
          throw new Error("La IA no pudo procesar el documento en este momento. Intenta nuevamente.");
        }

        // Parse JSON con error controlado
        let parsed: {
          weeks: Array<{
            week_number: number;
            week_label: string;
            proposed_objectives: string;
            proposed_content: string;
            proposed_activities: string;
          }>;
        };
        try {
          parsed = JSON.parse(aiText);
        } catch {
          throw new Error("La IA devolvió una respuesta inválida. Intenta nuevamente.");
        }

        const rawWeeks = parsed.weeks ?? [];

        if (rawWeeks.length === 0) {
          throw new Error("La IA no generó semanas para este documento. Intenta nuevamente o cambia a modo Avanzado.");
        }

        // Respetar weeks_count del plan: cap si la IA devuelve más
        const weeksToUse = rawWeeks.slice(0, plan.weeks_count);

        const weekRows = weeksToUse.map((w, idx) => ({
          plan_id: planId,
          user_id: user.id,
          week_number: Math.min(Math.max(Math.round(Number(w.week_number) || idx + 1), 1), 5),
          week_label: limitText(w.week_label ?? "", 500) || null,
          proposed_objectives: limitTextWithInfo(w.proposed_objectives, DATA_LIMITS.monthlyPlanningWeekField).value || null,
          proposed_content: limitTextWithInfo(w.proposed_content, DATA_LIMITS.monthlyPlanningWeekField).value || null,
          proposed_activities: limitTextWithInfo(w.proposed_activities, DATA_LIMITS.monthlyPlanningWeekField).value || null,
          status: "proposed" as const,
        }));

        // Reemplazar semanas de forma atómica vía RPC transaccional DB (M06)
        const { data: rpcRes, error: rpcErr } = await supabase.rpc("replace_monthly_plan_weeks_atomic", {
          p_plan_id: planId,
          p_weeks: weekRows,
        });

        if (rpcErr || !rpcRes || !(rpcRes as { ok?: boolean }).ok) {
          throw new Error("No pudimos guardar el mapa mensual. Intenta nuevamente.");
        }

        return weekRows.length;
      },
    });

    revalidatePath("/app/planificacion-mensual");
    revalidatePath(`/app/planificacion-mensual/${planId}`);

    return { ok: true, data: { weeksCreated } };
  } catch (err) {
    // Todos los throws internos usan mensajes controlados; los errores de créditos
    // de runWithAiCredits también son user-friendly por diseño.
    console.error("[monthly-planning] analyze failed", safeErrorInfo(err));
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo analizar el documento. Intenta nuevamente.",
    };
  }
}

// ─── monthly_plan_materials — generación ───────────────────────────────────────

const ALLOWED_MATERIAL_TYPES: MonthlyPlanMaterialType[] = [
  "week_plan",
  "guide",
  "test",
  "teacher_checklist",
];

const MAX_MATERIALS_BY_MODE: Record<MonthlyPlanCreditMode, number> = {
  ahorro: 2,
  standard: 4,
  completo: 4,
};

export async function generateMonthlyPlanWeekMaterials(
  weekId: string,
  input: { materialTypes: MonthlyPlanMaterialType[]; creditMode?: MonthlyPlanCreditMode; idempotencyKey?: string }
): Promise<ActionResult<{ materialIds: string[] }>> {
  try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      return { ok: false, error: error.message, code: error.code, missing: error.missing };
    }
    throw error;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "No autenticado" };

  const creditMode = input.creditMode ?? "standard";
  if (!isValidCreditMode(creditMode)) return { ok: false, error: "Modo de generación inválido." };

  // Deduplicar y validar tipos
  const materialTypes = [...new Set(input.materialTypes)];
  if (materialTypes.length === 0) {
    return { ok: false, error: "Selecciona al menos un material para generar." };
  }
  if (materialTypes.some((t) => !ALLOWED_MATERIAL_TYPES.includes(t))) {
    return { ok: false, error: "Uno o más tipos de material no son válidos." };
  }
  const maxAllowed = MAX_MATERIALS_BY_MODE[creditMode];
  if (materialTypes.length > maxAllowed) {
    const modeName =
      creditMode === "ahorro" ? "Rápido" : creditMode === "completo" ? "Avanzado" : "Recomendado";
    return {
      ok: false,
      error: `El modo ${modeName} permite hasta ${maxAllowed} materiales por paquete.`,
    };
  }

  // Obtener semana con ownership check
  const { data: week } = await supabase
    .from("monthly_plan_weeks")
    .select("id, status, plan_id, week_number, week_label, proposed_objectives, proposed_content, proposed_activities")
    .eq("id", weekId)
    .eq("user_id", user.id)
    .single();

  if (!week) return { ok: false, error: "Semana no encontrada o no autorizada." };

  const weekStatus = week.status as MonthlyPlanWeekStatus;

  if (weekStatus === "proposed") {
    return { ok: false, error: "Esta semana aún no está aprobada. Apruébala antes de generar materiales." };
  }
  if (weekStatus === "generating") {
    return { ok: false, error: "Esta semana ya está generando materiales. Espera a que finalice." };
  }
  if (weekStatus !== "approved" && weekStatus !== "generated") {
    return { ok: false, error: "Esta semana no está disponible para generar materiales." };
  }

  if (weekStatus !== "generated") {
    try {
      await assertResourceWithinLimit(user.id, "weekly_plannings");
    } catch (err: unknown) {
      return { ok: false, error: err instanceof Error ? err.message : "Límite del plan Gratis alcanzado." };
    }
  }

  // Obtener plan con ownership check
  const { data: plan } = await supabase
    .from("monthly_plans")
    .select("id, subject, level, general_objective, inclusive_focus, month_year")
    .eq("id", week.plan_id)
    .eq("user_id", user.id)
    .single();

  if (!plan) return { ok: false, error: "Planificación no encontrada." };

  // Documento de referencia (opcional, sin bloquear si no existe)
  const { data: docs } = await supabase
    .from("monthly_plan_documents")
    .select("content_text")
    .eq("plan_id", week.plan_id)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1);

  const docText = docs?.[0]?.content_text?.slice(0, 3000) ?? null;

  const MATERIAL_TYPE_LABELS: Partial<Record<MonthlyPlanMaterialType, string>> = {
    week_plan: "plan de clase semanal",
    guide: "guía del docente",
    test: "evaluación",
    teacher_checklist: "lista de cotejo docente",
  };

  const MATERIAL_INSTRUCTIONS: Partial<Record<MonthlyPlanMaterialType, string>> = {
    week_plan:
      "Plan de clase detallado: objetivos, actividades de inicio, desarrollo y cierre, recursos necesarios, evaluación formativa.",
    guide:
      "Guía del docente: propósito de la semana, secuencia de actividades paso a paso, estrategias pedagógicas, posibles dificultades y recursos recomendados.",
    test:
      "Evaluación para estudiantes: instrucciones claras, preguntas de distintos niveles cognitivos (recordar, aplicar, analizar) e incluye las respuestas o pauta de corrección.",
    teacher_checklist:
      "Lista de cotejo docente: indicadores de logro observables, escala de valoración y espacio para observaciones.",
  };

  const requestedLabels = materialTypes.map((t) => MATERIAL_TYPE_LABELS[t] ?? t).join(", ");
  const materialInstructionsList = materialTypes
    .map((t, i) => `${i + 1}. material_type="${t}": ${MATERIAL_INSTRUCTIONS[t] ?? "Genera el material solicitado."}`)
    .join("\n");

  const modeSuffix =
    creditMode === "ahorro"
      ? "\n\nMODO AHORRO: Cada material debe ser conciso y directo. Prioriza lo esencial sin exceso de detalle."
      : creditMode === "completo"
      ? "\n\nMODO COMPLETO: Cada material debe ser detallado y completo. Incluye fundamentos pedagógicos, variaciones, ejemplos concretos y orientaciones adicionales."
      : "\n\nMODO ESTÁNDAR: Materiales completos y listos para usar, con equilibrio entre detalle y practicidad.";

  const { safePromptContext, blocked, teacherMessage } = buildMonthlyPlanningAiSafeContext({
    action: "generate_materials",
    plan: {
      subject: plan.subject,
      level: plan.level,
      monthYear: plan.month_year,
      generalObjective: plan.general_objective,
      inclusiveFocus: plan.inclusive_focus,
    },
    week: {
      weekNumber: week.week_number,
      weekLabel: week.week_label,
      proposedObjectives: week.proposed_objectives,
      proposedContent: week.proposed_content,
      proposedActivities: week.proposed_activities,
    },
    docText,
    material: {
      requestedLabels,
      materialInstructionsList,
    },
    modeInstructions: modeSuffix,
  });

  if (blocked) {
    return {
      ok: false,
      error: teacherMessage || "Detectamos información sensible. Por favor, elimina nombres o diagnósticos y vuelve a intentarlo.",
    };
  }

  try {
    const { result: materialIds } = await runWithAiCredits({
      userId: user.id,
      operationType: "monthly_planning_generate_week_materials",
      legacyEventType: "monthly_planning_generate_week_materials",
      mode: creditMode,
      idempotencyKey: input.idempotencyKey,
      metadata: {
        module: "Planificación mensual",
        section: "Materiales de semana",
        action: "generate_materials_bundle",
        weekId,
        planId: week.plan_id,
        materialCount: materialTypes.length,
        materialTypes: materialTypes.join(","),
      },
      execute: async (usageCtx) => {
        const originalStatus = weekStatus;

        // Marcar semana como generando
        await supabase
          .from("monthly_plan_weeks")
          .update({ status: "generating" })
          .eq("id", weekId)
          .eq("user_id", user.id);

        try {
          // Llamada IA con error controlado
          let aiText: string;
          try {
            const aiResult = await runAiOperation({
              operationKey: "monthly_planning.generate_materials",
              usageContext: usageCtx,
              requestedMode: "reviewed",
              prompt: safePromptContext,
              responseSchema: {
                type: "OBJECT",
                properties: {
                  materials: {
                    type: "ARRAY",
                    items: {
                      type: "OBJECT",
                      properties: {
                        material_type: { type: "STRING" },
                        title: { type: "STRING" },
                        content_text: { type: "STRING" },
                      },
                      required: ["material_type", "title", "content_text"],
                    },
                  },
                },
                required: ["materials"],
              },
              safeContext: {
                kind: "ai_safe_context",
                safetyVersion: "1.0",
                sourceModule: "monthly_planning",
                teacherReviewRequired: true,
                summary: safePromptContext,
              },
              metadata: {
                userId: user.id,
                persistMetrics: true,
              },
            });
            aiText = aiResult.text ?? "{}";
          } catch {
            throw new Error("La IA no pudo generar los materiales en este momento. Intenta nuevamente.");
          }

          // Parse JSON con error controlado
          let parsed: {
            materials: Array<{ material_type: string; title: string; content_text: string }>;
          };
          try {
            parsed = JSON.parse(aiText);
          } catch {
            throw new Error("La IA devolvió una respuesta inválida. Intenta nuevamente.");
          }

          const rawMaterials = parsed.materials ?? [];
          if (rawMaterials.length === 0) {
            throw new Error("La IA no generó materiales para esta semana. Intenta nuevamente.");
          }

          // Verificar que todos los tipos solicitados están presentes
          for (const requestedType of materialTypes) {
            if (!rawMaterials.find((m) => m.material_type === requestedType)) {
              throw new Error("La IA no generó todos los materiales solicitados. Intenta nuevamente.");
            }
          }

          // Construir filas validadas para insert bulk
          const rows = materialTypes.map((requestedType) => {
            const mat = rawMaterials.find((m) => m.material_type === requestedType)!;
            const title = limitText(mat.title ?? "", 200) || null;
            const contentText =
              limitTextWithInfo(mat.content_text ?? "", DATA_LIMITS.monthlyPlanningMaterialText).value || null;

            if (!contentText) {
              throw new Error(
                `La IA no generó contenido para "${MATERIAL_TYPE_LABELS[requestedType] ?? requestedType}". Intenta nuevamente.`
              );
            }

            return {
              plan_id: week.plan_id,
              week_id: weekId,
              user_id: user.id,
              material_type: requestedType as MonthlyPlanMaterialType,
              title,
              content_text: contentText,
              status: "draft" as const,
              adjustment_used: false,
            };
          });

          // Insert bulk — atómico: si falla uno, fallan todos
          const { data: inserted, error: insertError } = await supabase
            .from("monthly_plan_materials")
            .insert(rows)
            .select("id");

          if (insertError || !inserted?.length) {
            throw new Error("No pudimos guardar los materiales. Intenta nuevamente.");
          }

          // Marcar semana como generated
          await supabase
            .from("monthly_plan_weeks")
            .update({ status: "generated", generated_at: new Date().toISOString() })
            .eq("id", weekId)
            .eq("user_id", user.id);

          // Avanzar plan a in_progress (solo si estaba en draft o map_proposed)
          await supabase
            .from("monthly_plans")
            .update({ status: "in_progress" })
            .eq("id", week.plan_id)
            .eq("user_id", user.id)
            .in("status", ["draft", "map_proposed"]);

          return inserted.map((m) => m.id);
        } catch (err) {
          // Rollback al estado original
          await supabase
            .from("monthly_plan_weeks")
            .update({ status: originalStatus })
            .eq("id", weekId)
            .eq("user_id", user.id);
          throw err;
        }
      },
    });

    revalidatePath("/app/planificacion-mensual");
    revalidatePath(`/app/planificacion-mensual/${week.plan_id}`);

    return { ok: true, data: { materialIds } };
  } catch (err) {
    console.error("[monthly-planning] generate materials bundle failed", safeErrorInfo(err));
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo generar el paquete de materiales. Intenta nuevamente.",
    };
  }
}

// ─── monthly_plan_materials — generación multi-semana ──────────────────────────

export async function generateMonthlyPlanSelectedWeeksMaterials(
  planId: string,
  input: {
    weekIds: string[];
    materialTypes: MonthlyPlanMaterialType[];
    creditMode?: MonthlyPlanCreditMode;
  }
): Promise<
  ActionResult<{
    generatedWeekIds: string[];
    failedWeekIds: string[];
    materialIds: string[];
    totalWeeksRequested: number;
    totalWeeksGenerated: number;
  }>
> {
  try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      return { ok: false, error: error.message, code: error.code, missing: error.missing };
    }
    throw error;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "No autenticado" };

  const creditMode = input.creditMode ?? "standard";
  if (!isValidCreditMode(creditMode)) return { ok: false, error: "Modo de generación inválido." };

  const weekIds = [...new Set(input.weekIds)];
  if (weekIds.length === 0) return { ok: false, error: "Selecciona al menos una semana." };
  if (weekIds.length > 5) return { ok: false, error: "Puedes seleccionar hasta 5 semanas a la vez." };

  const materialTypes = [...new Set(input.materialTypes)];
  if (materialTypes.length === 0) return { ok: false, error: "Selecciona al menos un tipo de material." };
  if (materialTypes.some((t) => !ALLOWED_MATERIAL_TYPES.includes(t))) {
    return { ok: false, error: "Uno o más tipos de material no son válidos." };
  }
  const maxAllowed = MAX_MATERIALS_BY_MODE[creditMode];
  if (materialTypes.length > maxAllowed) {
    const modeName =
      creditMode === "ahorro" ? "Rápido" : creditMode === "completo" ? "Avanzado" : "Recomendado";
    return { ok: false, error: `El modo ${modeName} permite hasta ${maxAllowed} materiales por semana.` };
  }

  // === PREVALIDACIÓN — antes de cualquier cobro ===

  const { data: plan } = await supabase
    .from("monthly_plans")
    .select("id")
    .eq("id", planId)
    .eq("user_id", user.id)
    .single();

  if (!plan) return { ok: false, error: "Planificación no encontrada o no autorizada." };

  const { data: weeks } = await supabase
    .from("monthly_plan_weeks")
    .select("id, status, week_number")
    .eq("plan_id", planId)
    .eq("user_id", user.id)
    .in("id", weekIds);

  if (!weeks || weeks.length !== weekIds.length) {
    return { ok: false, error: "Una o más semanas no encontradas o no autorizadas." };
  }

  const BLOCKED_STATUSES: MonthlyPlanWeekStatus[] = [
    "proposed",
    "generating",
    "in_use",
    "completed",
    "archived",
  ];
  const blockedWeeks = weeks.filter((w) => BLOCKED_STATUSES.includes(w.status as MonthlyPlanWeekStatus));
  if (blockedWeeks.length > 0) {
    const nums = blockedWeeks.map((w) => `Semana ${w.week_number}`).join(", ");
    return {
      ok: false,
      error: `Las siguientes semanas no están disponibles para generar materiales: ${nums}.`,
    };
  }

  // === GENERACIÓN SECUENCIAL — un cobro por semana, detiene en primer fallo ===
  const generatedWeekIds: string[] = [];
  const failedWeekIds: string[] = [];
  const allMaterialIds: string[] = [];

  for (const weekId of weekIds) {
    const result = await generateMonthlyPlanWeekMaterials(weekId, { materialTypes, creditMode });
    if (result.ok) {
      generatedWeekIds.push(weekId);
      allMaterialIds.push(...result.data.materialIds);
    } else {
      failedWeekIds.push(weekId);
      break;
    }
  }

  revalidatePath("/app/planificacion-mensual");
  revalidatePath(`/app/planificacion-mensual/${planId}`);

  if (generatedWeekIds.length === 0) {
    return { ok: false, error: "No se pudo generar ningún paquete. Intenta nuevamente." };
  }

  return {
    ok: true,
    data: {
      generatedWeekIds,
      failedWeekIds,
      materialIds: allMaterialIds,
      totalWeeksRequested: weekIds.length,
      totalWeeksGenerated: generatedWeekIds.length,
    },
  };
}

// ─── monthly_plan_materials — gestión de estado ─────────────────────────────────

const VALID_MATERIAL_STATUSES = ["draft", "approved", "archived"] as const;
type MonthlyPlanMaterialStatus = (typeof VALID_MATERIAL_STATUSES)[number];

export async function setMonthlyPlanMaterialStatus(
  materialId: string,
  status: MonthlyPlanMaterialStatus
): Promise<ActionResult<void>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "No autenticado" };

  if (!(VALID_MATERIAL_STATUSES as readonly string[]).includes(status)) {
    return { ok: false, error: "Estado de material inválido." };
  }

  // Verificar ownership antes de actualizar
  const { data: material } = await supabase
    .from("monthly_plan_materials")
    .select("id, plan_id, status")
    .eq("id", materialId)
    .eq("user_id", user.id)
    .single();

  if (!material) return { ok: false, error: "Material no encontrado o no autorizado." };

  const { error } = await supabase
    .from("monthly_plan_materials")
    .update({ status })
    .eq("id", materialId)
    .eq("user_id", user.id);

  if (error) return { ok: false, error: "No se pudo cambiar el estado del material." };

  revalidatePath("/app/planificacion-mensual");
  revalidatePath(`/app/planificacion-mensual/${material.plan_id}`);

  return { ok: true, data: undefined };
}

// ─── monthly_plan_materials — solo lectura ──────────────────────────────────────

export async function getMonthlyPlanMaterials(planId: string): Promise<MonthlyPlanMaterial[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data } = await supabase
    .from("monthly_plan_materials")
    .select("*")
    .eq("plan_id", planId)
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  return (data ?? []) as MonthlyPlanMaterial[];
}

export async function getMonthlyPlanWeekMaterials(weekId: string): Promise<MonthlyPlanMaterial[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data } = await supabase
    .from("monthly_plan_materials")
    .select("*")
    .eq("week_id", weekId)
    .eq("user_id", user.id)
    .order("material_type", { ascending: true });

  return (data ?? []) as MonthlyPlanMaterial[];
}

// ─── monthly_plan_materials — ajuste con IA ────────────────────────────────────

const ADJUST_INSTRUCTION_MIN = 10;
const ADJUST_INSTRUCTION_MAX = 1500;

export async function adjustMonthlyPlanMaterial(
  materialId: string,
  input: { instruction: string; creditMode?: MonthlyPlanCreditMode; idempotencyKey?: string }
): Promise<ActionResult<{ materialId: string }>> {
  try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      return { ok: false, error: error.message, code: error.code, missing: error.missing };
    }
    throw error;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "No autenticado" };

  const creditMode = input.creditMode ?? "standard";
  if (!isValidCreditMode(creditMode)) return { ok: false, error: "Modo de generación inválido." };

  const instruction = input.instruction?.trim() ?? "";
  if (instruction.length < ADJUST_INSTRUCTION_MIN) {
    return { ok: false, error: `La instrucción debe tener al menos ${ADJUST_INSTRUCTION_MIN} caracteres.` };
  }
  if (instruction.length > ADJUST_INSTRUCTION_MAX) {
    return { ok: false, error: `La instrucción no puede superar los ${ADJUST_INSTRUCTION_MAX} caracteres.` };
  }

  // Leer material con ownership check
  const { data: material } = await supabase
    .from("monthly_plan_materials")
    .select("id, week_id, plan_id, material_type, title, content_text, status")
    .eq("id", materialId)
    .eq("user_id", user.id)
    .single();

  if (!material) return { ok: false, error: "Material no encontrado o no autorizado." };
  if (material.status === "archived") return { ok: false, error: "No se puede ajustar un material archivado." };

  // Leer semana y plan para contexto
  const { data: week } = await supabase
    .from("monthly_plan_weeks")
    .select("id, week_number, week_label, proposed_objectives, proposed_content, plan_id")
    .eq("id", material.week_id)
    .eq("user_id", user.id)
    .single();

  if (!week) return { ok: false, error: "Semana no encontrada." };

  const { data: plan } = await supabase
    .from("monthly_plans")
    .select("id, subject, level, general_objective, inclusive_focus, month_year")
    .eq("id", week.plan_id)
    .eq("user_id", user.id)
    .single();

  if (!plan) return { ok: false, error: "Planificación no encontrada." };

  const originalContent = limitText(material.content_text ?? "", 4000);

  const modeSuffix =
    creditMode === "ahorro"
      ? "\n\nMODO AHORRO: La versión ajustada debe ser concisa. Mantén lo esencial del material original."
      : creditMode === "completo"
      ? "\n\nMODO COMPLETO: La versión ajustada debe ser detallada. Desarrolla el material con mayor profundidad, ejemplos y fundamentación pedagógica."
      : "\n\nMODO ESTÁNDAR: Genera una versión ajustada completa y lista para usar.";

  const { safePromptContext, blocked, teacherMessage } = buildMonthlyPlanningAiSafeContext({
    action: "adjust_material",
    plan: {
      subject: plan.subject,
      level: plan.level,
      monthYear: plan.month_year,
      generalObjective: plan.general_objective,
      inclusiveFocus: plan.inclusive_focus,
    },
    week: {
      weekNumber: week.week_number,
      weekLabel: week.week_label,
      proposedObjectives: week.proposed_objectives,
      proposedContent: null,
      proposedActivities: null,
    },
    material: {
      materialType: material.material_type,
      originalContent,
      instruction,
    },
    modeInstructions: modeSuffix,
  });

  if (blocked) {
    return {
      ok: false,
      error: teacherMessage || "Detectamos información sensible. Por favor, revisa tus instrucciones y elimina nombres o diagnósticos.",
    };
  }

  try {
    const { result: newMaterialId } = await runWithAiCredits({
      userId: user.id,
      operationType: "monthly_planning_adjust_material",
      legacyEventType: "monthly_planning_adjust_material",
      mode: creditMode,
      idempotencyKey: input.idempotencyKey,
      metadata: {
        module: "Planificación mensual",
        section: "Materiales",
        action: "adjust_material",
        materialId,
        planId: plan.id,
        weekId: week.id,
      },
      execute: async (usageCtx) => {
        let aiText: string;
        try {
          const aiResult = await runAiOperation({
            operationKey: "monthly_planning.adjust_material",
            usageContext: usageCtx,
            prompt: safePromptContext,
            responseSchema: {
              type: "OBJECT",
              properties: {
                title: { type: "STRING" },
                content_text: { type: "STRING" },
              },
              required: ["title", "content_text"],
            },
            safeContext: {
              kind: "ai_safe_context",
              safetyVersion: "1.0",
              sourceModule: "monthly_planning",
              teacherReviewRequired: true,
              summary: safePromptContext,
            },
            metadata: {
              userId: user.id,
              persistMetrics: true,
            },
          });
          aiText = aiResult.text ?? "{}";
        } catch {
          throw new Error("La IA no pudo generar el ajuste en este momento. Intenta nuevamente.");
        }

        let parsed: { title: string; content_text: string };
        try {
          parsed = JSON.parse(aiText);
        } catch {
          throw new Error("La IA devolvió una respuesta inválida. Intenta nuevamente.");
        }

        const title = limitText(parsed.title ?? "", 200) || null;
        const contentText =
          limitTextWithInfo(parsed.content_text ?? "", DATA_LIMITS.monthlyPlanningMaterialText).value || null;

        if (!contentText) {
          throw new Error("La IA no generó contenido para el ajuste. Intenta nuevamente.");
        }

        const { data: inserted, error: insertError } = await supabase
          .from("monthly_plan_materials")
          .insert({
            week_id: material.week_id,
            plan_id: material.plan_id,
            user_id: user.id,
            material_type: material.material_type,
            title,
            content_text: contentText,
            status: "draft",
            adjustment_used: true,
          })
          .select("id")
          .single();

        if (insertError || !inserted) {
          throw new Error("No pudimos guardar el material ajustado. Intenta nuevamente.");
        }

        return inserted.id;
      },
    });

    revalidatePath("/app/planificacion-mensual");
    revalidatePath(`/app/planificacion-mensual/${plan.id}`);

    return { ok: true, data: { materialId: newMaterialId } };
  } catch (err) {
    console.error("[monthly-planning] adjust material failed", safeErrorInfo(err));
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo ajustar el material. Intenta nuevamente.",
    };
  }
}
