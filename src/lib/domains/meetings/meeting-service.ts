import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * PROFEA-707 -- ciclo de reunion de apoderados despues de la convocatoria.
 * convocada -> realizada (con respuestas, minuta y acuerdos). La minuta es redactada o validada
 * por el docente: el sistema nunca inventa acuerdos y la minuta exige aprobacion explicita.
 */
export type MeetingStatus = "convocada" | "realizada" | "cancelada";
export const MEETING_RESPONSES = ["asistira", "no_asistira", "sin_respuesta"] as const;
export type MeetingResponse = (typeof MEETING_RESPONSES)[number];

const MAX_SUMMARY = 4000;
const MAX_AGREEMENTS = 20;
const MAX_AGREEMENT_TEXT = 300;

export interface Agreement {
  text: string;
  responsible?: string;
  dueDate?: string;
}

export interface MeetingMinutes {
  id: string;
  meeting_id: string;
  summary: string;
  agreements: Agreement[];
  approved_at: string | null;
}

const TRANSITIONS: Record<MeetingStatus, readonly MeetingStatus[]> = {
  convocada: ["realizada", "cancelada"],
  realizada: [],
  cancelada: [],
};

export function canTransitionMeeting(from: MeetingStatus, to: MeetingStatus): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function normalizeAgreements(raw: unknown): Agreement[] {
  if (!Array.isArray(raw)) throw new Error("Los acuerdos deben ser una lista.");
  if (raw.length > MAX_AGREEMENTS) throw new Error(`Máximo ${MAX_AGREEMENTS} acuerdos.`);
  const out: Agreement[] = [];
  for (const item of raw) {
    const text = typeof item === "object" && item !== null && "text" in item ? String((item as { text: unknown }).text ?? "").trim() : "";
    if (!text) throw new Error("Cada acuerdo debe tener texto.");
    if (text.length > MAX_AGREEMENT_TEXT) throw new Error(`Un acuerdo supera ${MAX_AGREEMENT_TEXT} caracteres.`);
    const rec = item as { responsible?: unknown; dueDate?: unknown };
    const responsible = typeof rec.responsible === "string" && rec.responsible.trim() ? rec.responsible.trim().slice(0, 100) : undefined;
    const dueDate = typeof rec.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rec.dueDate) ? rec.dueDate : undefined;
    out.push({ text, ...(responsible ? { responsible } : {}), ...(dueDate ? { dueDate } : {}) });
  }
  return out;
}

type Db = SupabaseClient;

async function loadMeeting(db: Db, userId: string, meetingId: string): Promise<{ id: string; course_id: string; status: MeetingStatus }> {
  const { data, error } = await db.from("parent_meetings").select("id, course_id, status").eq("id", meetingId).eq("user_id", userId).single();
  if (error || !data) throw new Error("Reunión no encontrada o no autorizada");
  return data as { id: string; course_id: string; status: MeetingStatus };
}

export async function createMeetingService(db: Db, userId: string, input: { courseId: string; title: string; scheduledAt: string }) {
  const title = input.title.trim();
  if (!title || title.length > 200) throw new Error("El título es obligatorio (máx. 200 caracteres).");
  const when = new Date(input.scheduledAt);
  if (Number.isNaN(when.getTime())) throw new Error("Fecha inválida.");
  const { data: course } = await db.from("courses").select("id").eq("id", input.courseId).eq("user_id", userId).single();
  if (!course) throw new Error("Curso no encontrado o no autorizado");
  const { data, error } = await db
    .from("parent_meetings")
    .insert({ user_id: userId, course_id: input.courseId, title, scheduled_at: when.toISOString() })
    .select()
    .single();
  if (error || !data) throw new Error("No se pudo crear la reunión.");
  return data as { id: string };
}

export async function recordResponseService(
  db: Db,
  userId: string,
  input: { meetingId: string; studentId: string; response: MeetingResponse; note?: string },
): Promise<void> {
  if (!(MEETING_RESPONSES as readonly string[]).includes(input.response)) throw new Error("Respuesta inválida");
  if (input.note && input.note.length > 500) throw new Error("La nota supera 500 caracteres.");
  const meeting = await loadMeeting(db, userId, input.meetingId);
  if (meeting.status !== "convocada") throw new Error("Solo se registran respuestas en reuniones convocadas.");
  const { data: student } = await db.from("students").select("id").eq("id", input.studentId).eq("user_id", userId).eq("course_id", meeting.course_id).single();
  if (!student) throw new Error("El estudiante no pertenece al curso de la reunión.");
  const { error } = await db.from("parent_meeting_responses").upsert(
    {
      user_id: userId,
      meeting_id: input.meetingId,
      student_id: input.studentId,
      response: input.response,
      note: input.note?.trim() || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "meeting_id,student_id" },
  );
  if (error) throw new Error("No se pudo registrar la respuesta.");
}

export async function saveMinutesDraftService(
  db: Db,
  userId: string,
  input: { meetingId: string; summary: string; agreements: unknown },
): Promise<void> {
  const summary = input.summary.trim();
  if (summary.length > MAX_SUMMARY) throw new Error(`La minuta supera ${MAX_SUMMARY} caracteres.`);
  const agreements = normalizeAgreements(input.agreements);
  const meeting = await loadMeeting(db, userId, input.meetingId);
  if (meeting.status === "cancelada") throw new Error("No se redacta minuta de una reunión cancelada.");
  const { data: existing } = await db.from("parent_meeting_minutes").select("id, approved_at").eq("meeting_id", input.meetingId).eq("user_id", userId).maybeSingle();
  if (existing && (existing as { approved_at: string | null }).approved_at) throw new Error("La minuta ya fue aprobada y no puede modificarse.");
  const { error } = await db.from("parent_meeting_minutes").upsert(
    { user_id: userId, meeting_id: input.meetingId, summary, agreements, updated_at: new Date().toISOString() },
    { onConflict: "meeting_id" },
  );
  if (error) throw new Error("No se pudo guardar la minuta.");
}

/** Aprobacion docente explicita: marca la reunion como realizada y congela la minuta. */
export async function approveMinutesService(db: Db, userId: string, meetingId: string, teacherApproved: boolean) {
  if (teacherApproved !== true) throw new Error("La minuta requiere aprobación explícita del docente.");
  const meeting = await loadMeeting(db, userId, meetingId);
  if (meeting.status === "cancelada") throw new Error("No se aprueba la minuta de una reunión cancelada.");
  const { data: minutes } = await db.from("parent_meeting_minutes").select("id, summary, agreements, approved_at").eq("meeting_id", meetingId).eq("user_id", userId).maybeSingle();
  const m = minutes as { summary: string; agreements: unknown[]; approved_at: string | null } | null;
  if (!m) throw new Error("No hay minuta para aprobar.");
  if (m.approved_at) throw new Error("La minuta ya fue aprobada.");
  if (!m.summary.trim() && (m.agreements?.length ?? 0) === 0) throw new Error("La minuta está vacía.");
  if (meeting.status === "convocada" && !canTransitionMeeting("convocada", "realizada")) throw new Error("Transición inválida.");
  const now = new Date().toISOString();
  const { error } = await db.from("parent_meeting_minutes").update({ approved_at: now, updated_at: now }).eq("meeting_id", meetingId).eq("user_id", userId).is("approved_at", null);
  if (error) throw new Error("No se pudo aprobar la minuta.");
  if (meeting.status === "convocada") {
    const { error: e2 } = await db.from("parent_meetings").update({ status: "realizada", updated_at: now }).eq("id", meetingId).eq("user_id", userId).eq("status", "convocada");
    if (e2) throw new Error("No se pudo actualizar la reunión.");
  }
  return { approvedAt: now, agreements: (m.agreements ?? []) as Agreement[] };
}

export async function cancelMeetingService(db: Db, userId: string, meetingId: string): Promise<void> {
  const meeting = await loadMeeting(db, userId, meetingId);
  if (!canTransitionMeeting(meeting.status, "cancelada")) throw new Error("La reunión no puede cancelarse en su estado actual.");
  const { error } = await db.from("parent_meetings").update({ status: "cancelada", updated_at: new Date().toISOString() }).eq("id", meetingId).eq("user_id", userId);
  if (error) throw new Error("No se pudo cancelar la reunión.");
}

export async function listMeetingsService(db: Db, userId: string) {
  const { data, error } = await db.from("parent_meetings").select("id, course_id, title, scheduled_at, status").eq("user_id", userId).order("scheduled_at", { ascending: false }).limit(50);
  if (error) throw new Error("No se pudieron cargar las reuniones.");
  return (data ?? []) as Array<{ id: string; course_id: string; title: string; scheduled_at: string; status: MeetingStatus }>;
}

export async function getMeetingDetailService(db: Db, userId: string, meetingId: string) {
  const meeting = await loadMeeting(db, userId, meetingId);
  const [{ data: responses }, { data: minutes }] = await Promise.all([
    db.from("parent_meeting_responses").select("student_id, response, note").eq("meeting_id", meetingId).eq("user_id", userId),
    db.from("parent_meeting_minutes").select("id, meeting_id, summary, agreements, approved_at").eq("meeting_id", meetingId).eq("user_id", userId).maybeSingle(),
  ]);
  return { meeting, responses: (responses ?? []) as Array<{ student_id: string; response: MeetingResponse; note: string | null }>, minutes: (minutes ?? null) as MeetingMinutes | null };
}
