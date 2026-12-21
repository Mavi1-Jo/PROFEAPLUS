import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * PROFEA-708 -- convivencia y derivacion (dominio wellbeing).
 * Reglas: solo hechos observables (sin diagnosticos clinicos), sin sanciones automaticas,
 * la derivacion es un borrador del docente que exige aprobacion explicita.
 */
export const WELLBEING_TYPES = ["convivencia", "conducta", "socioemocional", "otro"] as const;
export const WELLBEING_SEVERITIES = ["baja", "media", "alta"] as const;
export const WELLBEING_REFERRAL_TARGETS = ["orientador", "psicologo", "inspectoria", "direccion", "convivencia_escolar"] as const;
export type WellbeingStatus = "registrada" | "derivacion_borrador" | "derivada" | "cerrada";

export const MAX_TEXT = 2000;

const ALLOWED_TRANSITIONS: Record<WellbeingStatus, readonly WellbeingStatus[]> = {
  registrada: ["derivacion_borrador", "cerrada"],
  derivacion_borrador: ["derivacion_borrador", "derivada", "cerrada"],
  derivada: ["cerrada"],
  cerrada: [],
};

export function canTransitionWellbeing(from: WellbeingStatus, to: WellbeingStatus): boolean {
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

// Conservador: bloquea rotulos clinicos/diagnosticos y sanciones; pide describir hechos observables.
const CLINICAL_OR_SANCTION = /\b(diagn[oó]stic\w*|trastorn\w*|t\.?d\.?a\.?h?\b|tdah|autis\w*|depresi[oó]n|ansiedad cl[ií]nica|psic[oó]pata|esquizofren\w*|bipolar\w*|sanci[oó]n\w*|suspendid\w*|expuls\w*)\b/i;

export function containsClinicalOrSanctionLabel(text: string): boolean {
  return CLINICAL_OR_SANCTION.test(text);
}

export type ValidationResult = { ok: true } | { ok: false; error: string };

export function validateObservationText(text: string, label = "La descripción"): ValidationResult {
  const t = text.trim();
  if (!t) return { ok: false, error: `${label} es obligatoria.` };
  if (t.length > MAX_TEXT) return { ok: false, error: `${label} supera ${MAX_TEXT} caracteres.` };
  if (containsClinicalOrSanctionLabel(t)) {
    return { ok: false, error: `${label} debe describir hechos observables, sin diagnósticos clínicos ni sanciones.` };
  }
  return { ok: true };
}

type Db = SupabaseClient;

export interface WellbeingObservation {
  id: string;
  student_id: string;
  course_id: string | null;
  observation_type: string;
  severity: string;
  description: string;
  occurred_on: string;
  status: WellbeingStatus;
  referral_to: string | null;
  referral_draft: string | null;
  referral_approved_at: string | null;
  created_at: string;
}

export async function assertStudentOwned(db: Db, userId: string, studentId: string): Promise<{ courseId: string | null }> {
  const { data, error } = await db.from("students").select("id, course_id").eq("id", studentId).eq("user_id", userId).single();
  if (error || !data) throw new Error("Estudiante no encontrado o no autorizado");
  return { courseId: (data as { course_id: string | null }).course_id ?? null };
}

export async function createObservationService(
  db: Db,
  userId: string,
  input: { studentId: string; type: string; severity: string; description: string; occurredOn?: string },
): Promise<WellbeingObservation> {
  if (!(WELLBEING_TYPES as readonly string[]).includes(input.type)) throw new Error("Tipo de registro inválido");
  if (!(WELLBEING_SEVERITIES as readonly string[]).includes(input.severity)) throw new Error("Severidad inválida");
  const v = validateObservationText(input.description);
  if (!v.ok) throw new Error(v.error);
  const { courseId } = await assertStudentOwned(db, userId, input.studentId);
  const { data, error } = await db
    .from("wellbeing_observations")
    .insert({
      user_id: userId,
      student_id: input.studentId,
      course_id: courseId,
      observation_type: input.type,
      severity: input.severity,
      description: input.description.trim(),
      occurred_on: input.occurredOn || undefined,
    })
    .select()
    .single();
  if (error || !data) throw new Error("No se pudo guardar el registro.");
  return data as WellbeingObservation;
}

async function loadOwned(db: Db, userId: string, id: string): Promise<WellbeingObservation> {
  const { data, error } = await db.from("wellbeing_observations").select("*").eq("id", id).eq("user_id", userId).single();
  if (error || !data) throw new Error("Registro no encontrado o no autorizado");
  return data as WellbeingObservation;
}

export async function saveReferralDraftService(
  db: Db,
  userId: string,
  id: string,
  input: { referralTo: string; draft: string },
): Promise<void> {
  if (!(WELLBEING_REFERRAL_TARGETS as readonly string[]).includes(input.referralTo)) throw new Error("Destino de derivación inválido");
  const v = validateObservationText(input.draft, "El borrador de derivación");
  if (!v.ok) throw new Error(v.error);
  const current = await loadOwned(db, userId, id);
  if (!canTransitionWellbeing(current.status, "derivacion_borrador")) throw new Error("El registro no admite un borrador de derivación en su estado actual.");
  const { error } = await db
    .from("wellbeing_observations")
    .update({ status: "derivacion_borrador", referral_to: input.referralTo, referral_draft: input.draft.trim(), updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", userId);
  if (error) throw new Error("No se pudo guardar el borrador.");
}

/** Aprobacion docente explicita: unica via a `derivada`. */
export async function approveReferralService(db: Db, userId: string, id: string, teacherApproved: boolean): Promise<void> {
  if (teacherApproved !== true) throw new Error("La derivación requiere aprobación explícita del docente.");
  const current = await loadOwned(db, userId, id);
  if (!canTransitionWellbeing(current.status, "derivada") || current.status !== "derivacion_borrador") {
    throw new Error("Solo un borrador de derivación puede aprobarse.");
  }
  if (!current.referral_to || !current.referral_draft) throw new Error("Falta destino o borrador de derivación.");
  const now = new Date().toISOString();
  const { error } = await db
    .from("wellbeing_observations")
    .update({ status: "derivada", referral_approved_at: now, updated_at: now })
    .eq("id", id)
    .eq("user_id", userId)
    .eq("status", "derivacion_borrador");
  if (error) throw new Error("No se pudo registrar la derivación.");
}

export async function closeObservationService(db: Db, userId: string, id: string): Promise<void> {
  const current = await loadOwned(db, userId, id);
  if (!canTransitionWellbeing(current.status, "cerrada")) throw new Error("El registro ya está cerrado.");
  const now = new Date().toISOString();
  const { error } = await db.from("wellbeing_observations").update({ status: "cerrada", closed_at: now, updated_at: now }).eq("id", id).eq("user_id", userId);
  if (error) throw new Error("No se pudo cerrar el registro.");
}

export async function listObservationsService(db: Db, userId: string, studentId?: string): Promise<WellbeingObservation[]> {
  let q = db.from("wellbeing_observations").select("*").eq("user_id", userId).order("occurred_on", { ascending: false }).limit(100);
  if (studentId) q = q.eq("student_id", studentId);
  const { data, error } = await q;
  if (error) throw new Error("No se pudieron cargar los registros.");
  return (data ?? []) as WellbeingObservation[];
}
