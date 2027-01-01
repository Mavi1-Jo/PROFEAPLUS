"use server";

import { safeErrorInfo } from "@/lib/ai/user-facing-error";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { recordSignupIpCountry, resolveIpCountryFromHeaders } from "@/lib/auth/signup-country";
import { resolveCanonicalAppOrigin } from "@/lib/env";
import { recordAllCanonicalLegalAcceptances } from "@/lib/legal/canonical-legal-writer";

function getOrigin(): string {
  return resolveCanonicalAppOrigin();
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

// Mensaje publico generico: el diagnostico saneado queda solo en logs del operador.
const AUTH_UNAVAILABLE_MESSAGE =
  "El servicio de autenticación no está disponible por ahora. Intenta nuevamente en unos minutos.";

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
    return "El registro o inicio de sesión por correo no está disponible por ahora. Intenta más tarde.";

  if (m.includes("invalid api key") || m.includes("project not found"))
    return AUTH_UNAVAILABLE_MESSAGE;

  if (m.includes("failed to fetch") || m.includes("network") || m.includes("fetch failed"))
    return "No se pudo conectar con el servicio de autenticación. Intenta nuevamente.";

  return "No pudimos completar la solicitud de autenticación. Intenta nuevamente en unos minutos.";
}

// LOGIN

export async function login(formData: FormData) {
  try {
    const email = (formData.get("email") as string)?.trim();
    const password = formData.get("password") as string;
    const preventRedirect = formData.get("preventRedirect") === "true";

    if (!email || !password) {
      return { error: "Email y contraseña son requeridos." };
    }

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      console.error("[AUTH_CONFIG_ERROR] Missing Supabase env vars", {
        hasUrl: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
        hasAnonKey: !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      });
      return { error: AUTH_UNAVAILABLE_MESSAGE };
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
  } catch (err: unknown) {
    if (typeof err === "object" && err !== null && "digest" in err && typeof err.digest === "string" && err.digest.startsWith("NEXT_REDIRECT")) {
      throw err;
    }
    console.error("[AUTH_LOGIN_UNCAUGHT_ERROR]", safeAuthDebug(err));
    return { error: "Ocurrió un error inesperado al iniciar sesión. Intenta nuevamente." };
  }
}

// SIGNUP
// R2: Server independently validates termsAccepted, privacyAccepted,
// teacherResponsibilityAccepted from FormData before writing canonical rows.
// React state is UX only; FormData values are the authoritative server evidence.

export async function signup(formData: FormData) {
  try {
    const email = (formData.get("email") as string)?.trim();
    const password = formData.get("password") as string;
    const confirmPassword = formData.get("confirmPassword") as string;
    const preventRedirect = formData.get("preventRedirect") === "true";

    // R2: Server-side independent validation of explicit legal acceptance values
    // Accepts both canonical and form-connected equivalents
    const termsAccepted =
      formData.get("termsAccepted") === "true" ||
      formData.get("terms") === "true" ||
      formData.get("terms") === "on";
    const privacyAccepted =
      formData.get("privacyAccepted") === "true" ||
      formData.get("privacy") === "true" ||
      formData.get("privacy") === "on";
    const teacherResponsibilityAccepted =
      formData.get("teacherResponsibilityAccepted") === "true" ||
      formData.get("teacherResponsibility") === "true" ||
      formData.get("responsibility") === "true" ||
      formData.get("responsibility") === "on";

    if (!email || !password) {
      return { error: "Email y contraseña son requeridos." };
    }
    if (password.length < 8) {
      return { error: "La contraseña debe tener al menos 8 caracteres." };
    }
    if (password !== confirmPassword) {
      return { error: "Las contraseñas no coinciden." };
    }

    // Server validates all three explicitly -- no reliance on React state
    if (!termsAccepted) {
      return { error: "Debes aceptar los Términos y Condiciones para continuar." };
    }
    if (!privacyAccepted) {
      return { error: "Debes aceptar la Política de Privacidad para continuar." };
    }
    if (!teacherResponsibilityAccepted) {
      return { error: "Debes aceptar la Declaración de Responsabilidad Docente para continuar." };
    }

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      console.error("[AUTH_CONFIG_ERROR] Missing Supabase env vars", {
        hasUrl: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
        hasAnonKey: !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      });
      return { error: AUTH_UNAVAILABLE_MESSAGE };
    }

    const origin = getOrigin();
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${origin}/auth/callback?next=/app`,
      },
    });

    if (error) {
      console.error("[AUTH_SIGNUP_ERROR]", safeAuthDebug(error));
      return { error: mapAuthError(error.message, error.code) };
    }

    // PROFEA-717/718: country from the Vercel IP header, recorded server-side (never via client metadata).
    if (data.user) {
      try {
        await recordSignupIpCountry(data.user.id, resolveIpCountryFromHeaders(await headers()));
      } catch {
        // Never block signup: the country simply stays unconfirmed (fail-closed).
      }
    }

    // R2: Write canonical legal acceptances if user session exists immediately.
    // If email confirmation is required, canonical acceptance will be written
    // via reacceptance flow after the user logs in for the first time.
    if (data.user && data.session) {
      try {
        await recordAllCanonicalLegalAcceptances(data.user.id, "signup");
      } catch (writeErr) {
        console.error("[SIGNUP_CANONICAL_WRITE_FAILED]", safeErrorInfo(writeErr));
        return { info: "confirm_email" as const, canonicalPending: true };
      }
    }

    if (!data.session) {
      return { info: "confirm_email" as const };
    }

    if (preventRedirect) {
      return { success: true };
    }

    redirect("/app");
  } catch (err: unknown) {
    if (typeof err === "object" && err !== null && "digest" in err && typeof err.digest === "string" && err.digest.startsWith("NEXT_REDIRECT")) {
      throw err;
    }
    console.error("[AUTH_SIGNUP_UNCAUGHT_ERROR]", safeAuthDebug(err));
    return { error: "Ocurrió un error inesperado al registrar la cuenta. Intenta nuevamente." };
  }
}

// REENVIO DE CONFIRMACION

export async function resendConfirmation(formData: FormData) {
  const email = (formData.get("email") as string)?.trim();

  if (!email) {
    return { error: "El correo es requerido." };
  }

  const origin = getOrigin();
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

// SOLICITAR RESET DE CONTRASENA

export async function requestPasswordReset(formData: FormData) {
  const email = (formData.get("email") as string)?.trim();

  if (!email) {
    return { error: "El correo es requerido." };
  }

  const origin = getOrigin();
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

// ACTUALIZAR CONTRASENA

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

  const { error: signOutError } = await supabase.auth.signOut();
  if (signOutError) {
    console.error("[AUTH_RESET_SIGNOUT_ERROR]", safeAuthDebug(signOutError));
  }

  redirect("/app?login=1&reset=success");
}

// CERRAR SESION

export async function signout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/app?login=1");
}