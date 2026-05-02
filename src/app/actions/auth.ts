"use server";

import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

function mapAuthError(msg: string): string {
  if (msg.includes("Invalid login credentials") || msg.includes("invalid_credentials"))
    return "Email o contraseña incorrectos.";
  if (msg.includes("Email not confirmed"))
    return "Debes confirmar tu correo antes de iniciar sesión. Revisa tu bandeja de entrada.";
  if (msg.includes("User already registered") || msg.includes("already registered"))
    return "Ya existe una cuenta con este correo.";
  if (msg.includes("Password should be at least") || msg.includes("weak_password"))
    return "La contraseña debe tener al menos 6 caracteres.";
  if (msg.includes("Unable to validate email address"))
    return "El formato del correo no es válido.";
  if (msg.includes("over_email_send_rate_limit") || msg.includes("rate limit"))
    return "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.";
  return msg;
}

export async function login(formData: FormData) {
  const email = formData.get("email") as string;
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

export async function signup(formData: FormData) {
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;

  if (!email || !password) {
    return { error: "Email y contraseña son requeridos." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({ email, password });

  if (error) {
    return { error: mapAuthError(error.message) };
  }

  // Email confirmation required — session is null until user confirms
  if (!data.session) {
    return { info: "confirm_email" as const };
  }

  redirect("/app");
}

export async function signout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
