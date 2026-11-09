"use server";

import { createClient } from "@/lib/supabase/server";
import { requireCurrentLegalAcceptance, isLegalAcceptanceRequiredError } from "@/lib/legal/server-legal-guard";
import { assertResourceWithinLimit } from "@/lib/entitlement-service";
import { revalidatePath } from "next/cache";

export async function getStudentsByCourse(courseId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("students")
    .select("*")
    .eq("course_id", courseId)
    .order("last_name", { ascending: true });

  if (error) throw new Error("No se pudo obtener la lista de estudiantes.");
  return data;
}

export async function createStudent(courseId: string, formData: FormData) {
  const first_name = formData.get("first_name") as string;
  const last_name = formData.get("last_name") as string;
  const notes = formData.get("notes") as string;
  const guardian_name = (formData.get("guardian_name") as string)?.trim() || null;
  const raw_guardian_phone = (formData.get("guardian_phone") as string)?.trim() || null;
  const guardian_relationship = (formData.get("guardian_relationship") as string)?.trim() || "apoderado";
  const requestedConsent = (formData.get("guardian_consent_status") as string)?.trim();

  try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      return { error: (error as Error).message };
    }
    throw error;
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  try {
    await assertResourceWithinLimit(user.id, "students");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Límite del plan Gratis alcanzado." };
  }

  // 1. Initial student row creation with safe DB default PENDING (R5.2/R5.3 Section 3, 4)
  const { data: newStudent, error } = await supabase.from("students").insert({
    user_id: user.id,
    course_id: courseId,
    first_name,
    last_name: last_name || null,
    notes: notes || null,
    guardian_name,
    guardian_phone: raw_guardian_phone,
    guardian_relationship,
    guardian_consent_status: "PENDING",
  }).select("id").single();

  if (error) {
    return { error: "No se pudo registrar al estudiante. Intenta nuevamente." };
  }

  // 2. If an explicit affirmative/negative decision was requested (GRANTED / REVOKED),
  // invoke canonical atomic teacher-attestation RPC (CREATE_STUDENT_NON_PENDING_CONSENT_USES_ATOMIC_RPC=true)
  if (newStudent && (requestedConsent === "GRANTED" || requestedConsent === "REVOKED")) {
    const { error: attestError } = await supabase.rpc("profea_attest_student_consent", {
      p_student_id: newStudent.id,
      p_decision: requestedConsent,
      p_notes: "Registro de consentimiento al crear estudiante",
    });
    if (attestError) {
      // Student exists in initial safe PENDING state. No false GRANTED/REVOKED exists.
      // Controlled error message without exposing raw database/RPC exceptions (R5.3 Section 14)
      return {
        error: "Estudiante creado en estado PENDIENTE, pero no se pudo registrar el consentimiento. Intenta nuevamente.",
      };
    }
  }

  revalidatePath(`/app/cursos/${courseId}`);
  return { success: true };
}

export async function updateStudent(
  studentId: string,
  formData: FormData
): Promise<{ success?: true; error?: string }> {
  const first_name = (formData.get("first_name") as string)?.trim();
  const last_name = (formData.get("last_name") as string)?.trim() || null;
  const notes = (formData.get("notes") as string)?.trim() || null;
  const guardian_name = formData.has("guardian_name") ? ((formData.get("guardian_name") as string)?.trim() || null) : undefined;
  const guardian_phone = formData.has("guardian_phone") ? ((formData.get("guardian_phone") as string)?.trim() || null) : undefined;
  const guardian_relationship = formData.has("guardian_relationship") ? ((formData.get("guardian_relationship") as string)?.trim() || null) : undefined;
  const guardian_consent_status = formData.has("guardian_consent_status") ? ((formData.get("guardian_consent_status") as string)?.trim() || null) : undefined;

  if (!first_name) return { error: "El nombre del estudiante es obligatorio." };

  try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      return { error: (error as Error).message };
    }
    throw error;
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "No autenticado." };

  const { data: student, error: fetchError } = await supabase
    .from("students")
    .select("course_id, guardian_consent_status")
    .eq("id", studentId)
    .eq("user_id", user.id)
    .single();

  if (fetchError || !student) return { error: "Estudiante no encontrado." };

  // 1. Generic update excludes consent status (UPDATE_STUDENT_CONSENT_STATE_DIRECT_DB_WRITE=false)
  const updatePayload: Record<string, unknown> = { first_name, last_name, notes };
  if (guardian_name !== undefined) updatePayload.guardian_name = guardian_name;
  if (guardian_phone !== undefined) updatePayload.guardian_phone = guardian_phone;
  if (guardian_relationship !== undefined) updatePayload.guardian_relationship = guardian_relationship;

  const { error } = await supabase
    .from("students")
    .update(updatePayload)
    .eq("id", studentId)
    .eq("user_id", user.id);

  if (error) return { error: "No se pudo actualizar la información del estudiante." };

  // 2. If guardian_consent_status is present and represents an actual status transition,
  // route through canonical atomic RPC (UPDATE_STUDENT_CONSENT_USES_ATOMIC_RPC=true)
  if (guardian_consent_status && guardian_consent_status !== student.guardian_consent_status) {
    const { error: attestError } = await supabase.rpc("profea_attest_student_consent", {
      p_student_id: studentId,
      p_decision: guardian_consent_status,
      p_notes: "Actualización de consentimiento desde ficha de estudiante",
    });
    if (attestError) {
      // Controlled error message without exposing raw database/RPC exceptions (R5.3 Section 14)
      return { error: "No se pudo registrar el consentimiento. Intenta nuevamente." };
    }
  }

  revalidatePath(`/app/cursos/${student.course_id}`);
  revalidatePath(`/app/cursos/${student.course_id}/alumno/${studentId}`);
  revalidatePath("/app/estudiantes");
  revalidatePath("/app");
  return { success: true };
}

export async function updateStudentGuardianContact(
  studentId: string,
  contact: {
    guardian_name?: string | null;
    guardian_phone: string;
    guardian_relationship?: string | null;
    consent_status?: 'GRANTED' | 'PENDING' | 'REVOKED';
  }
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      return { success: false, error: (error as Error).message };
    }
    throw error;
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: "No autenticado." };

  const { data: student, error: fetchError } = await supabase
    .from("students")
    .select("course_id, guardian_consent_status")
    .eq("id", studentId)
    .eq("user_id", user.id)
    .single();

  if (fetchError || !student) {
    return { success: false, error: "Estudiante no encontrado o no pertenece al usuario." };
  }

  // 1. Update contact fields only without manufacturing consent events (CONTACT_ONLY_UPDATE_CREATES_CONSENT_EVENT=false)
  const contactUpdate: Record<string, unknown> = {
    guardian_name: contact.guardian_name ?? null,
    guardian_phone: contact.guardian_phone,
    guardian_relationship: contact.guardian_relationship ?? "apoderado",
  };

  const { error } = await supabase
    .from("students")
    .update(contactUpdate)
    .eq("id", studentId)
    .eq("user_id", user.id);

  if (error) return { success: false, error: "No se pudo actualizar el contacto del apoderado." };

  // 2. Only if consent_status explicitly changed, route through atomic RPC (CONTACT_CONSENT_CHANGE_USES_ATOMIC_RPC=true)
  if (contact.consent_status && contact.consent_status !== student.guardian_consent_status) {
    const { error: attestError } = await supabase.rpc("profea_attest_student_consent", {
      p_student_id: studentId,
      p_decision: contact.consent_status,
      p_notes: "Actualización de consentimiento en contacto de apoderado",
    });
    if (attestError) {
      // Controlled error message without exposing raw database/RPC exceptions (R5.3 Section 14)
      return { success: false, error: "No se pudo registrar el consentimiento. Intenta nuevamente." };
    }
  }

  revalidatePath(`/app/cursos/${student.course_id}`);
  revalidatePath("/app/comunicaciones");
  return { success: true };
}

export async function getStudentDeletionImpact(studentId: string): Promise<{
  evaluations: number;
  documents: number;
  alerts: number;
  tasks: number;
  canDelete: boolean;
  reason?: string;
}> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { evaluations: 0, documents: 0, alerts: 0, tasks: 0, canDelete: false, reason: "No autenticado." };
  }

  const [evaluationsRes, alertsRes, tasksRes] = await Promise.all([
    supabase.from("evaluation_students").select("id", { count: "exact", head: true }).eq("student_id", studentId).eq("user_id", user.id),
    supabase.from("alerts").select("id", { count: "exact", head: true }).eq("student_id", studentId).eq("user_id", user.id),
    supabase.from("teacher_tasks").select("id", { count: "exact", head: true }).eq("student_id", studentId).eq("user_id", user.id),
  ]);

  const evaluations = evaluationsRes.count ?? 0;
  const alerts = alertsRes.count ?? 0;
  const tasks = tasksRes.count ?? 0;

  const canDelete = evaluations === 0;

  let reason: string | undefined;
  if (!canDelete) {
    reason = `Este estudiante tiene ${evaluations} ${evaluations === 1 ? "evaluación" : "evaluaciones"} asociadas. Por seguridad, no se puede eliminar desde aquí.`;
  }

  return { evaluations, documents: 0, alerts, tasks, canDelete, reason };
}

export async function deleteStudent(studentId: string): Promise<{ success?: true; error?: string }> {
  try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      return { error: (error as Error).message };
    }
    throw error;
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "No autenticado." };

  const { data: student, error: fetchError } = await supabase
    .from("students")
    .select("course_id")
    .eq("id", studentId)
    .eq("user_id", user.id)
    .single();

  if (fetchError || !student) return { error: "Estudiante no encontrado." };

  const impact = await getStudentDeletionImpact(studentId);
  if (!impact.canDelete) {
    return { error: impact.reason ?? "No se puede eliminar el estudiante." };
  }

  const { error } = await supabase
    .from("students")
    .delete()
    .eq("id", studentId)
    .eq("user_id", user.id);

  if (error) return { error: "Error al eliminar el estudiante." };

  revalidatePath(`/app/cursos/${student.course_id}`);
  revalidatePath("/app/estudiantes");
  revalidatePath("/app");
  return { success: true };
}
