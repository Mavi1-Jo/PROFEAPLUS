"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { GoogleGenAI, Type } from "@google/genai";
import { runWithAiCredits } from "@/lib/ai-credit-guard";
import { assertTextWithinLimit, DATA_LIMITS, limitTextWithInfo, limitText } from "@/lib/data-limits";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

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

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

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

  return { ok: true, data: data as unknown as MonthlyPlan };
}

export async function createMonthlyPlan(
  input: CreateMonthlyPlanInput
): Promise<ActionResult<{ id: string }>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "No autenticado" };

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

  if (error || !data) return { ok: false, error: "No se pudo crear la planificación" };

  revalidatePath("/app/planificacion-mensual");
  return { ok: true, data: { id: data.id } };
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

  const { error } = await supabase
    .from("monthly_plan_weeks")
    .update({ status: "approved", approved_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { ok: false, error: "No se pudo aprobar la semana." };

  revalidatePath("/app/planificacion-mensual");
  revalidatePath(`/app/planificacion-mensual/${week.plan_id}`);
  return { ok: true, data: undefined };
}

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

  const updates: Record<string, unknown> = { status };
  if (status === "approved") updates.approved_at = new Date().toISOString();
  if (status === "generated") updates.generated_at = new Date().toISOString();

  const { error } = await supabase
    .from("monthly_plan_weeks")
    .update(updates)
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { ok: false, error: "No se pudo cambiar el estado de la semana" };

  revalidatePath("/app/planificacion-mensual");
  return { ok: true, data: undefined };
}

// ─── monthly_plan_weeks — AI análisis ─────────────────────────────────────────

export async function analyzeMonthlyPlanDocument(
  planId: string,
  options?: {
    documentId?: string;
    creditMode?: MonthlyPlanCreditMode;
  }
): Promise<ActionResult<{ weeksCreated: number }>> {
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
    .select("id, subject, level, month_year, weeks_count, general_objective, inclusive_focus")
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

  if (!doc || !doc.content_text?.trim()) {
    return { ok: false, error: "No hay documento base guardado. Agrega un documento antes de analizar." };
  }

  const docText = doc.content_text.slice(0, 6000);

  const modeSuffix =
    creditMode === "ahorro"
      ? "\n\nMODO AHORRO: Propuestas breves. Prioriza lo esencial, sé conciso en cada semana."
      : creditMode === "completo"
      ? "\n\nMODO COMPLETO: Desarrolla cada semana con detalle. Incluye variaciones pedagógicas y fundamentos curriculares."
      : "";

  const prompt = `Eres un asistente pedagógico de PROFEA. Tu tarea es analizar el documento curricular de un docente chileno y proponer un mapa mensual de semanas de clases.

Datos de la planificación:
- Asignatura: ${plan.subject}
- Nivel: ${plan.level ?? "no especificado"}
- Mes/año: ${plan.month_year}
- Cantidad de semanas: ${plan.weeks_count}
- Objetivo general: ${plan.general_objective ?? "no especificado"}
- Enfoque inclusivo: ${plan.inclusive_focus ? "Sí" : "No"}

Documento curricular del docente (fragmento):
"""
${docText}
"""

Instrucciones:
- Propón exactamente ${plan.weeks_count} semana(s) de clases basadas en el documento.
- Cada semana debe tener: número de semana (1 a ${plan.weeks_count}), etiqueta descriptiva corta, objetivos propuestos, contenidos propuestos y actividades propuestas.
- Basa la propuesta en el documento entregado; no inventes contenidos ajenos.
- Lenguaje claro, útil y orientado al docente chileno.
- No incluir datos de estudiantes ni información sensible.
- Responde con JSON válido según el esquema exacto.${modeSuffix}`;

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
      metadata: {
        module: "Planificación mensual",
        section: "Mapa mensual",
        action: "analyze_document",
        planId,
      },
      execute: async () => {
        // Llamada IA con manejo de error controlado
        let aiText: string;
        try {
          const aiResult = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  weeks: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        week_number: { type: Type.NUMBER },
                        week_label: { type: Type.STRING },
                        proposed_objectives: { type: Type.STRING },
                        proposed_content: { type: Type.STRING },
                        proposed_activities: { type: Type.STRING },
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
            },
          });
          aiText = aiResult.text ?? "{}";
        } catch {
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
          throw new Error("La IA no generó semanas para este documento. Intenta nuevamente o cambia a modo Completo.");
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

        // Reemplazar semanas existentes (clean slate)
        // Riesgo documentado: si delete pasa pero insert falla, el plan queda sin semanas.
        // Mitigación: el throw provoca refund de créditos y el status del plan no se actualiza.
        // Futura mejora: mover a RPC transaccional en Postgres cuando se aplique la migración remota.
        await supabase
          .from("monthly_plan_weeks")
          .delete()
          .eq("plan_id", planId)
          .eq("user_id", user.id);

        const { error: insertError } = await supabase
          .from("monthly_plan_weeks")
          .insert(weekRows);

        if (insertError) throw new Error("No pudimos guardar el mapa mensual. Intenta nuevamente.");

        // Actualizar estado del plan
        await supabase
          .from("monthly_plans")
          .update({ status: "map_proposed" })
          .eq("id", planId)
          .eq("user_id", user.id);

        return weekRows.length;
      },
    });

    revalidatePath("/app/planificacion-mensual");
    revalidatePath(`/app/planificacion-mensual/${planId}`);

    return { ok: true, data: { weeksCreated } };
  } catch (err) {
    // Todos los throws internos usan mensajes controlados; los errores de créditos
    // de runWithAiCredits también son user-friendly por diseño.
    console.error("[monthly-planning] analyze failed", err);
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

export async function generateMonthlyPlanWeekMaterial(
  weekId: string,
  input: { materialType: MonthlyPlanMaterialType; creditMode?: MonthlyPlanCreditMode }
): Promise<ActionResult<{ materialId: string }>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "No autenticado" };

  const creditMode = input.creditMode ?? "standard";
  if (!isValidCreditMode(creditMode)) return { ok: false, error: "Modo de generación inválido." };

  const materialType = input.materialType;
  if (!ALLOWED_MATERIAL_TYPES.includes(materialType)) {
    return { ok: false, error: "Tipo de material no válido." };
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
      "Elabora un plan de clase detallado para la semana indicada. Incluye objetivos, actividades de inicio, desarrollo y cierre, recursos necesarios y criterios de evaluación formativa.",
    guide:
      "Elabora una guía completa para el docente: propósito de la semana, secuencia de actividades paso a paso, estrategias pedagógicas, posibles dificultades y cómo abordarlas, y recursos recomendados.",
    test:
      "Elabora una evaluación para los estudiantes al finalizar esta semana. Incluye instrucciones claras, preguntas o ítems de distintos niveles cognitivos (recordar, aplicar, analizar) y criterios de puntuación.",
    teacher_checklist:
      "Elabora una lista de cotejo para que el docente evalúe el logro de aprendizajes durante esta semana. Incluye indicadores observables, escala de valoración y espacio para observaciones.",
  };

  const modeSuffix =
    creditMode === "ahorro"
      ? "\n\nMODO AHORRO: Respuesta concisa. Prioriza lo esencial sin sacrificar utilidad pedagógica."
      : creditMode === "completo"
      ? "\n\nMODO COMPLETO: Respuesta detallada y completa. Incluye fundamentos pedagógicos, variaciones y ejemplos concretos."
      : "";

  const prompt = `Eres un asistente pedagógico de PROFEA para docentes chilenos. Tu tarea es generar un ${MATERIAL_TYPE_LABELS[materialType] ?? materialType} para la semana de clases indicada.

Datos de la planificación:
- Asignatura: ${plan.subject}
- Nivel: ${plan.level ?? "no especificado"}
- Mes/año: ${plan.month_year}
- Objetivo general del mes: ${plan.general_objective ?? "no especificado"}
- Enfoque inclusivo: ${plan.inclusive_focus ? "Sí — considera adaptaciones para diversidad" : "No"}

Datos de la semana:
- Semana N°: ${week.week_number}
- Etiqueta: ${week.week_label ?? "sin etiqueta"}
- Objetivos propuestos: ${week.proposed_objectives ?? "no especificados"}
- Contenidos: ${week.proposed_content ?? "no especificados"}
- Actividades sugeridas: ${week.proposed_activities ?? "no especificadas"}
${docText ? `\nFragmento del documento curricular de referencia:\n"""\n${docText}\n"""` : ""}
Instrucciones:
- ${MATERIAL_INSTRUCTIONS[materialType] ?? "Genera el material solicitado."}
- Lenguaje claro, práctico y orientado al docente chileno.
- No incluir datos de estudiantes ni información sensible.
- El campo "title" debe ser un título descriptivo corto para el material (máx. 120 caracteres).
- El campo "content_text" debe contener el desarrollo completo del material.
- Responde con JSON válido según el esquema exacto.${modeSuffix}`;

  try {
    const { result: materialId } = await runWithAiCredits({
      userId: user.id,
      operationType: "monthly_planning_generate_week_materials",
      legacyEventType: "monthly_planning_generate_week_materials",
      mode: creditMode,
      metadata: {
        module: "Planificación mensual",
        section: "Materiales de semana",
        action: "generate_material",
        weekId,
        planId: week.plan_id,
        materialType,
      },
      execute: async () => {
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
            const aiResult = await ai.models.generateContent({
              model: "gemini-2.5-flash",
              contents: [{ role: "user", parts: [{ text: prompt }] }],
              config: {
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    content_text: { type: Type.STRING },
                  },
                  required: ["title", "content_text"],
                },
              },
            });
            aiText = aiResult.text ?? "{}";
          } catch {
            throw new Error("La IA no pudo generar el material en este momento. Intenta nuevamente.");
          }

          // Parse JSON con error controlado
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
            throw new Error("La IA no generó contenido para el material. Intenta nuevamente.");
          }

          // Insertar material
          const { data: mat, error: insertError } = await supabase
            .from("monthly_plan_materials")
            .insert({
              plan_id: week.plan_id,
              week_id: weekId,
              user_id: user.id,
              material_type: materialType,
              title,
              content_text: contentText,
              status: "draft",
              adjustment_used: false,
            })
            .select("id")
            .single();

          if (insertError || !mat) {
            throw new Error("No pudimos guardar el material. Intenta nuevamente.");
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

          return mat.id;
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

    return { ok: true, data: { materialId } };
  } catch (err) {
    console.error("[monthly-planning] generate material failed", err);
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo generar el material. Intenta nuevamente.",
    };
  }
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
    .neq("status", "archived")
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
    .neq("status", "archived")
    .order("material_type", { ascending: true });

  return (data ?? []) as MonthlyPlanMaterial[];
}
