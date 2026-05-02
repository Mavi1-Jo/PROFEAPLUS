"use server";

import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";

async function getOrigin(): Promise<string> {
  const headersList = await headers();
  const host = headersList.get("host") ?? "localhost:3000";
  const proto = headersList.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

function mapAuthError(msg: string): string {
  if (msg.includes("Invalid login credentials") || msg.includes("invalid_credentials"))
    return "Email o contraseña incorrectos.";
  if (msg.includes("Email not confirmed"))
    return "Debes confirmar tu correo antes de iniciar sesión. Revisa tu bandeja de entrada o reenvía el correo de confirmación.";
  if (msg.includes("User already registered") || msg.includes("already registered"))
    return "Ya existe una cuenta con este correo.";
  if (msg.includes("Password should be at least") || msg.includes("weak_password"))
    return "La contraseña debe tener al menos 8 caracteres.";
  if (msg.includes("Unable to validate email address") || msg.includes("invalid email"))
    return "El formato del correo no es válido.";
  if (msg.includes("over_email_send_rate_limit") || msg.includes("rate limit") || msg.includes("too many"))
    return "Demasiados intentos. Espera unos minutos. Si ya registraste tu correo, revisa tu bandeja de entrada.";
  if (msg.includes("Token has expired") || msg.includes("token_expired") || msg.includes("invalid token"))
    return "El enlace expiró o no es válido. Solicita un nuevo enlace.";
  if (msg.includes("Auth session missing") || msg.includes("session_not_found"))
    return "No hay sesión activa. Por favor inicia sesión.";
  return "Ocurrió un error inesperado. Por favor intenta de nuevo.";
}

// ─── LOGIN ────────────────────────────────────────────────────────────────────

export async function login(formData: FormData) {
  const email = (formData.get("email") as string)?.trim();
  const password = formData.get("password") as string;

  if (!email || !password) {
    return { error: "Email y contraseña son requeridos." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: mapAuthError(error.message) };
  }

  redirect("/app");
}

// ─── SIGNUP ───────────────────────────────────────────────────────────────────

export async function signup(formData: FormData) {
  const email = (formData.get("email") as string)?.trim();
  const password = formData.get("password") as string;
  const confirmPassword = formData.get("confirmPassword") as string;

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
    },
  });

  if (error) {
    return { error: mapAuthError(error.message) };
  }

  if (!data.session) {
    return { info: "confirm_email" as const };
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
  await supabase.auth.resend({
    type: "signup",
    email,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=/app`,
    },
  });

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
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });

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
    return { error: mapAuthError(error.message) };
  }

  redirect("/login?reset=success");
}

// ─── CERRAR SESIÓN ────────────────────────────────────────────────────────────

export async function signout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
