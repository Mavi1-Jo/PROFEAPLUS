"use server";

import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { LEGAL_TERMS_VERSION, LEGAL_PRIVACY_VERSION, LEGAL_TEACHER_RESPONSIBILITY_VERSION } from "@/lib/legal/legal-versions";

async function getOrigin(): Promise<string> {
  const headersList = await headers();
  const forwardedProto = headersList.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const host = headersList.get("host") ?? "localhost:3000";
  const protocol = forwardedProto ?? (host.includes("localhost") ? "http" : "https");
  return `${protocol}://${host}`;
}

function safeAuthDebug(error: unknown) {
  if (!error || typeof error !== "object") {
    return { message: String(error) };
  }

  const e = error as {
    name?: string;
    message?: string;
    code?: string;
    status?: number;
  };

  return {
    name: e.name,
    message: e.message,
    code: e.code,
    status: e.status,
  };
}

function mapAuthError(msg?: string, code?: string): string {
  const m = msg?.toLowerCase() || "";
  const c = code?.toLowerCase() || "";

  if (m.includes("invalid login credentials") || m.includes("invalid_credentials") || c === "invalid_credentials")
    return "Correo o contraseña incorrectos. Verifica los datos e intenta nuevamente.";
  
  if (m.includes("email not confirmed") || m.includes("email_not_confirmed"))
    return "Debes confirmar tu correo antes de iniciar sesión. Revisa tu bandeja de entrada o reenvía el correo de confirmación.";
  
  if (m.includes("user already registered") || m.includes("already registered") || c === "user_already_exists")
    return "Ya existe una cuenta con este correo.";
  
  if (m.includes("password should be at least") || m.includes("weak_password") || c === "weak_password")
    return "La contraseña debe tener al menos 8 caracteres.";
  
  if (m.includes("unable to validate email address") || m.includes("invalid email") || c === "invalid_email")
    return "El formato del correo no es válido.";
  
  if (m.includes("over_email_send_rate_limit") || m.includes("rate limit") || m.includes("too many requests") || c === "over_email_send_rate_limit" || m.includes("rate_limit"))
    return "Se alcanzó el límite de intentos o envíos. Espera unos minutos e intenta nuevamente.";
  
  if (m.includes("token has expired") || m.includes("token_expired") || m.includes("invalid token") || c === "token_expired")
    return "El enlace expiró o no es válido. Solicita un nuevo enlace.";
  
  if (m.includes("auth session missing") || m.includes("session_not_found"))
    return "No hay sesión activa. Por favor inicia sesión.";

  if (m.includes("signup disabled") || m.includes("provider disabled"))
    return "El inicio de sesión por correo no está habilitado en Supabase.";

  if (m.includes("invalid api key") || m.includes("project not found"))
    return "Hay un problema de configuración de autenticación. Revisa las variables de Supabase en Vercel.";

  if (m.includes("failed to fetch") || m.includes("network") || m.includes("fetch failed"))
    return "No se pudo conectar con el servicio de autenticación. Intenta nuevamente.";

  return `Error de autenticación: ${m.substring(0, 80)}... Revisa Vercel Logs con la etiqueta [AUTH_ERROR].`;
}

// ─── LOGIN ────────────────────────────────────────────────────────────────────

export async function login(formData: FormData) {
  const email = (formData.get("email") as string)?.trim();
  const password = formData.get("password") as string;
  const preventRedirect = formData.get("preventRedirect") === "true";

  if (!email || !password) {
    return { error: "Email y contraseña son requeridos." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    console.error("[AUTH_LOGIN_ERROR]", safeAuthDebug(error));
    return { error: mapAuthError(error.message, error.code) };
  }

  if (preventRedirect) {
    return { success: true };
  }

  redirect("/app");
}

// ─── SIGNUP ───────────────────────────────────────────────────────────────────

export async function signup(formData: FormData) {
  const email = (formData.get("email") as string)?.trim();
  const password = formData.get("password") as string;
  const confirmPassword = formData.get("confirmPassword") as string;
  const preventRedirect = formData.get("preventRedirect") === "true";

  if (!email || !password) {
    return { error: "Email y contraseña son requeridos." };
  }
  if (password.length < 8) {
    return { error: "La contraseña debe tener al menos 8 caracteres." };
  }
  if (password !== confirmPassword) {
    return { error: "Las contraseñas no coinciden." };
  }

  const origin = await getOrigin();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=/app`,
      data: {
        termsAccepted: true,
        termsAcceptedAt: new Date().toISOString(),
        termsVersion: LEGAL_TERMS_VERSION,
        privacyAccepted: true,
        privacyAcceptedAt: new Date().toISOString(),
        privacyVersion: LEGAL_PRIVACY_VERSION,
        teacherResponsibilityAccepted: true,
        teacherResponsibilityAcceptedAt: new Date().toISOString(),
        teacherResponsibilityVersion: LEGAL_TEACHER_RESPONSIBILITY_VERSION,
      },
    },
  });

  if (error) {
    console.error("[AUTH_SIGNUP_ERROR]", safeAuthDebug(error));
    return { error: mapAuthError(error.message, error.code) };
  }

  if (!data.session) {
    return { info: "confirm_email" as const };
  }

  if (preventRedirect) {
    return { success: true };
  }

  redirect("/app");
}

// ─── REENVÍO DE CONFIRMACIÓN ──────────────────────────────────────────────────

export async function resendConfirmation(formData: FormData) {
  const email = (formData.get("email") as string)?.trim();

  if (!email) {
    return { error: "El correo es requerido." };
  }

  const origin = await getOrigin();
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=/app`,
    },
  });

  if (error) {
    console.error("[AUTH_RESEND_ERROR]", safeAuthDebug(error));
    return { error: mapAuthError(error.message, error.code) };
  }

  return {
    info: "Si el correo está registrado y pendiente de confirmación, enviaremos un nuevo enlace." as const,
  };
}

// ─── SOLICITAR RESET DE CONTRASEÑA ───────────────────────────────────────────

export async function requestPasswordReset(formData: FormData) {
  const email = (formData.get("email") as string)?.trim();

  if (!email) {
    return { error: "El correo es requerido." };
  }

  const origin = await getOrigin();
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });

  if (error) {
    console.error("[AUTH_PASSWORD_RESET_ERROR]", safeAuthDebug(error));
    return { error: mapAuthError(error.message, error.code) };
  }

  return {
    info: "Si el correo existe en nuestro sistema, enviaremos un enlace para restablecer la contraseña." as const,
  };
}

// ─── ACTUALIZAR CONTRASEÑA ────────────────────────────────────────────────────

export async function updatePassword(formData: FormData) {
  const password = formData.get("password") as string;
  const confirmPassword = formData.get("confirmPassword") as string;

  if (!password || !confirmPassword) {
    return { error: "Ambos campos son requeridos." };
  }
  if (password.length < 8) {
    return { error: "La contraseña debe tener al menos 8 caracteres." };
  }
  if (password !== confirmPassword) {
    return { error: "Las contraseñas no coinciden." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    console.error("[AUTH_UPDATE_PASSWORD_ERROR]", safeAuthDebug(error));
    return { error: mapAuthError(error.message, error.code) };
  }

  // IMPORTANTE:
  // Supabase deja una sesión temporal activa durante password recovery.
  // Cerrarla evita que middleware redirija automáticamente a /app.
  const { error: signOutError } = await supabase.auth.signOut();
  if (signOutError) {
    console.error("[AUTH_RESET_SIGNOUT_ERROR]", safeAuthDebug(signOutError));
  }

  redirect("/app?login=1&reset=success");
}

// ─── CERRAR SESIÓN ────────────────────────────────────────────────────────────

export async function signout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/app?login=1");
}

