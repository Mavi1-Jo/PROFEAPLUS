"use server";

import { createClient } from "@/lib/supabase/server";
import { requireCurrentLegalAcceptance, isLegalAcceptanceRequiredError } from "@/lib/legal/server-legal-guard";
import { revalidatePath } from "next/cache";
import crypto from "crypto";
import { hashConsentToken } from "@/lib/consent/consent-crypto";

export interface CreateConsentLinkResult {
  success: boolean;
  token?: string;
  sharePath?: string;
  expiresAt?: string;
  error?: string;
}

export interface ConsentLinkData {
  link_id: string;
  student_first_name: string;
  student_last_name: string;
  course_name: string;
  guardian_name: string | null;
  guardian_phone: string | null;
  guardian_relationship: string | null;
  expires_at: string;
  is_expired: boolean;
  is_revoked: boolean;
  is_resolved: boolean;
  current_decision: "GRANTED" | "REVOKED" | null;
}

export async function createGuardianConsentLink(
  studentId: string,
  expiresInDays: number = 7
): Promise<CreateConsentLinkResult> {
  try {
    await requireCurrentLegalAcceptance();
  } catch (err) {
    if (isLegalAcceptanceRequiredError(err)) {
      return { success: false, error: (err as Error).message };
    }
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "No autenticado." };
  }

  // Verify student belongs to this teacher
  const { data: student, error: studentError } = await supabase
    .from("students")
    .select("id, course_id, first_name, guardian_consent_status")
    .eq("id", studentId)
    .eq("user_id", user.id)
    .single();

  if (studentError || !student) {
    return { success: false, error: "Estudiante no encontrado o no pertenece al docente." };
  }

  // Generate 32 bytes cryptographically secure random token (64 hex chars)
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashConsentToken(rawToken);

  const expiresDate = new Date(Date.now() + Math.max(1, expiresInDays) * 24 * 60 * 60 * 1000);
  const expiresAt = expiresDate.toISOString();

  // Revoke any previous active, unresolved consent links for this student
  await supabase
    .from("guardian_consent_links")
    .update({ revoked_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .eq("student_id", studentId)
    .is("resolved_at", null)
    .is("revoked_at", null);

  // Insert new link
  const { error: insertError } = await supabase
    .from("guardian_consent_links")
    .insert({
      user_id: user.id,
      student_id: studentId,
      token_hash: tokenHash,
      expires_at: expiresAt,
    });

  if (insertError) {
    return { success: false, error: `Error al crear enlace: ${insertError.message}` };
  }

  // Update student status to PENDING if currently not granted or if regenerating
  if (student.guardian_consent_status !== "PENDING") {
    await supabase
      .from("students")
      .update({ guardian_consent_status: "PENDING" })
      .eq("id", studentId)
      .eq("user_id", user.id);
  }

  revalidatePath(`/app/cursos/${student.course_id}`);
  revalidatePath(`/app/cursos/${student.course_id}/alumno/${studentId}`);

  return {
    success: true,
    token: rawToken,
    sharePath: `/consentimiento/${rawToken}`,
    expiresAt,
  };
}

export async function revokeGuardianConsentLink(
  linkId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireCurrentLegalAcceptance();
  } catch (err) {
    if (isLegalAcceptanceRequiredError(err)) {
      return { success: false, error: (err as Error).message };
    }
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "No autenticado." };
  }

  const { data: link, error: fetchErr } = await supabase
    .from("guardian_consent_links")
    .select("id, student_id, students(course_id)")
    .eq("id", linkId)
    .eq("user_id", user.id)
    .single();

  if (fetchErr || !link) {
    return { success: false, error: "Enlace no encontrado o no pertenece al docente." };
  }

  const { error: updateErr } = await supabase
    .from("guardian_consent_links")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", linkId)
    .eq("user_id", user.id);

  if (updateErr) {
    return { success: false, error: updateErr.message };
  }

  // Revalidate student paths
  const courseId = (link.students as unknown as { course_id?: string })?.course_id;
  if (courseId) {
    revalidatePath(`/app/cursos/${courseId}`);
    revalidatePath(`/app/cursos/${courseId}/alumno/${link.student_id}`);
  }

  return { success: true };
}

export async function getStudentConsentInfo(studentId: string): Promise<{
  success: boolean;
  status?: string;
  activeLink?: {
    id: string;
    expires_at: string;
    created_at: string;
    resolved_at: string | null;
    decision: string | null;
  } | null;
  error?: string;
}> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "No autenticado." };
  }

  const { data: student, error: stErr } = await supabase
    .from("students")
    .select("guardian_consent_status")
    .eq("id", studentId)
    .eq("user_id", user.id)
    .single();

  if (stErr || !student) {
    return { success: false, error: "Estudiante no encontrado." };
  }

  // Query latest link
  const { data: links } = await supabase
    .from("guardian_consent_links")
    .select("id, expires_at, created_at, resolved_at, decision, revoked_at")
    .eq("student_id", studentId)
    .eq("user_id", user.id)
    .is("revoked_at", null)
    .order("created_at", { ascending: false })
    .limit(1);

  const activeLink = links && links.length > 0 ? links[0] : null;

  return {
    success: true,
    status: student.guardian_consent_status,
    activeLink,
  };
}

export async function resolvePublicConsentLink(rawToken: string): Promise<{
  success: boolean;
  data?: ConsentLinkData;
  error?: string;
}> {
  if (!rawToken || rawToken.trim().length < 32) {
    return { success: false, error: "Token de consentimiento inválido." };
  }

  const tokenHash = hashConsentToken(rawToken);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("profea_resolve_consent_link", {
    p_token_hash: tokenHash,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  if (!data || data.length === 0) {
    return { success: false, error: "Enlace no encontrado o no disponible." };
  }

  return {
    success: true,
    data: data[0] as ConsentLinkData,
  };
}

export async function submitPublicConsentDecision(
  rawToken: string,
  decision: "GRANTED" | "REVOKED",
  guardianName?: string,
  guardianPhone?: string
): Promise<{
  success: boolean;
  decision?: string;
  resolvedAt?: string;
  error?: string;
}> {
  if (!rawToken || rawToken.trim().length < 32) {
    return { success: false, error: "Token de consentimiento inválido." };
  }

  if (decision !== "GRANTED" && decision !== "REVOKED") {
    return { success: false, error: "Decisión no válida." };
  }

  const tokenHash = hashConsentToken(rawToken);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("profea_submit_consent_decision", {
    p_token_hash: tokenHash,
    p_decision: decision,
    p_guardian_name: guardianName?.trim() || null,
    p_guardian_phone: guardianPhone?.trim() || null,
  });

  if (error) {
    if (error.message.includes("LINK_EXPIRED")) {
      return { success: false, error: "El enlace de consentimiento ha expirado." };
    }
    if (error.message.includes("LINK_REVOKED")) {
      return { success: false, error: "El enlace ha sido revocado por el docente." };
    }
    if (error.message.includes("LINK_ALREADY_RESOLVED")) {
      return { success: false, error: "El consentimiento ya fue registrado previamente." };
    }
    return { success: false, error: error.message };
  }

  if (!data || data.length === 0) {
    return { success: false, error: "No se pudo registrar la respuesta." };
  }

  const result = data[0];
  return {
    success: result.success,
    decision: result.decision,
    resolvedAt: result.resolved_at,
  };
}
