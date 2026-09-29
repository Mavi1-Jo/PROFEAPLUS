"use server";

import { createClient } from "@/lib/supabase/server";
import { requireCurrentLegalAcceptance, isLegalAcceptanceRequiredError } from "@/lib/legal/server-legal-guard";
import { revalidatePath } from "next/cache";
import crypto from "crypto";
import { hashConsentToken } from "@/lib/consent/consent-crypto";
import { validateConsentExpiryDays, CONSENT_EXPIRY_DEFAULT_DAYS } from "@/lib/consent/consent-expiry";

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
  expiresInDays: number = CONSENT_EXPIRY_DEFAULT_DAYS
): Promise<CreateConsentLinkResult> {
  // Input validation: studentId must be non-empty string
  if (!studentId || typeof studentId !== "string" || studentId.trim().length === 0) {
    return { success: false, error: "ID de estudiante inválido." };
  }

  // Input validation: expiresInDays contract (P2-04)
  let validDays: number;
  try {
    validDays = validateConsentExpiryDays(expiresInDays);
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Días de expiración inválidos.",
    };
  }

  try {
    await requireCurrentLegalAcceptance();
  } catch (err) {
    if (isLegalAcceptanceRequiredError(err)) {
      return { success: false, error: (err as Error).message };
    }
    throw err;
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "No autenticado." };
  }

  // Verify student belongs to this teacher and obtain course_id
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

  // Safe date calculation guaranteed free of overflow/NaN
  const expiresDate = new Date(Date.now() + validDays * 24 * 60 * 60 * 1000);
  const expiresAt = expiresDate.toISOString();

  // Atomic link regeneration via transactional RPC (Finding P2-17)
  // Guarantees old link is revoked AND new link is inserted atomically.
  // If new link insertion fails, old link remains valid.
  const { data: rpcData, error: rpcError } = await supabase.rpc(
    "profea_regenerate_guardian_consent_link",
    {
      p_student_id: studentId,
      p_token_hash: tokenHash,
      p_expires_at: expiresAt,
    }
  );

  if (rpcError || !rpcData || rpcData.length === 0) {
    return {
      success: false,
      error: rpcError?.message.includes("STUDENT_NOT_FOUND")
        ? "Estudiante no encontrado o no pertenece al docente."
        : "Error al generar enlace de consentimiento.",
    };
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

export async function attestStudentConsent(
  studentId: string,
  decision: "GRANTED" | "REVOKED" | "PENDING",
  notes?: string
): Promise<{ success: boolean; decision?: string; error?: string }> {
  if (!studentId || typeof studentId !== "string" || studentId.trim().length === 0) {
    return { success: false, error: "ID de estudiante inválido." };
  }

  if (decision !== "GRANTED" && decision !== "REVOKED" && decision !== "PENDING") {
    return { success: false, error: "Decisión de consentimiento no válida." };
  }

  if (notes && notes.length > 500) {
    return { success: false, error: "Las observaciones no pueden exceder 500 caracteres." };
  }

  try {
    await requireCurrentLegalAcceptance();
  } catch (err) {
    if (isLegalAcceptanceRequiredError(err)) {
      return { success: false, error: (err as Error).message };
    }
    throw err;
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "No autenticado." };
  }

  const { data, error } = await supabase.rpc("profea_attest_student_consent", {
    p_student_id: studentId,
    p_decision: decision,
    p_notes: notes?.trim() || null,
  });

  if (error) {
    if (error.message.includes("STUDENT_NOT_FOUND")) {
      return { success: false, error: "Estudiante no encontrado o no pertenece al docente." };
    }
    return { success: false, error: "Error al registrar la atestación de consentimiento." };
  }

  if (!data || data.length === 0) {
    return { success: false, error: "No se pudo registrar la atestación." };
  }

  return {
    success: true,
    decision: data[0].decision,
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
    throw err;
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
    return { success: false, error: "Error al revocar el enlace." };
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
  if (!rawToken || rawToken.trim().length !== 64 || !/^[0-9a-f]{64}$/i.test(rawToken.trim())) {
    return { success: false, error: "Token de consentimiento inválido." };
  }

  const tokenHash = hashConsentToken(rawToken);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("profea_resolve_consent_link", {
    p_token_hash: tokenHash,
  });

  if (error) {
    return { success: false, error: "Error al verificar el enlace de consentimiento." };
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
  if (!rawToken || rawToken.trim().length !== 64 || !/^[0-9a-f]{64}$/i.test(rawToken.trim())) {
    return { success: false, error: "Token de consentimiento inválido." };
  }

  if (decision !== "GRANTED" && decision !== "REVOKED") {
    return { success: false, error: "Decisión no válida." };
  }

  const cleanName = guardianName?.trim() || null;
  const cleanPhone = guardianPhone?.trim() || null;

  if (cleanName && cleanName.length > 100) {
    return { success: false, error: "El nombre del apoderado no puede exceder 100 caracteres." };
  }

  if (cleanPhone && cleanPhone.length > 30) {
    return { success: false, error: "El teléfono del apoderado no puede exceder 30 caracteres." };
  }

  const tokenHash = hashConsentToken(rawToken);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("profea_submit_consent_decision", {
    p_token_hash: tokenHash,
    p_decision: decision,
    p_guardian_name: cleanName,
    p_guardian_phone: cleanPhone,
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
    if (error.message.includes("NAME_EXCEEDS_BOUNDS") || error.message.includes("PHONE_EXCEEDS_BOUNDS")) {
      return { success: false, error: "Los datos de contacto exceden los límites permitidos." };
    }
    return { success: false, error: "No se pudo registrar la respuesta." };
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
