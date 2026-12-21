import { CreditError } from "@/lib/credits-error";

export function safeErrorInfo(error: unknown): { name: string } {
  return {
    name: error instanceof Error ? error.name : "UnknownError",
  };
}

export function isRecoverableInfraError(error: unknown): boolean {
  const msg = (error instanceof Error && typeof error.message === "string" ? error.message : String(error ?? "")).toLowerCase();
  return [
    "enotfound",
    "econnrefused",
    "timeout",
    "password authentication failed",
    "database_url",
    "postgressaver",
    "checkpointer",
    "pooler",
    "pgbouncer",
    "connection terminated",
    "connection string",
    "memorysaver",
    "thread",
  ].some((term) => msg.includes(term));
}

export function mapUserFacingError(error: unknown): string {
  const msg = (error instanceof Error && typeof error.message === "string" ? error.message : String(error ?? "")).toLowerCase();

  // Country not authoritative / not available (PROFEA-717/718): actionable message, no technical terms.
  if (msg.includes("aiorch_country_blocked") || msg.includes("country is unknown")) {
    return "Para usar la IA necesitamos confirmar tu país. Confírmalo en Configuración > País (/app/configuracion/pais) y vuelve a intentar.";
  }
  if (msg.includes("aiorch_country_inactive") || msg.includes("aiorch_module_disabled_in_country")) {
    return "La IA todavía no está disponible para el país de tu cuenta. Puedes revisar o corregir tu país en Configuración > País (/app/configuracion/pais).";
  }

  // Gateway errors (429, etc)
  if (msg.includes("429") || msg.includes("quota") || msg.includes("too many requests")) {
    return "Se alcanzó el límite temporal de IA. Intenta nuevamente en unos minutos.";
  }
  
  // API Keys / config
  if (msg.includes("api key") || msg.includes("gemini_api_key") || msg.includes("apikey")) {
    return "El servicio de IA no está configurado correctamente en este momento. Intenta más tarde.";
  }
  
  // Models missing
  if (msg.includes("404") || msg.includes("not found") || msg.includes("models/")) {
    return "El modelo de IA requerido no está disponible temporalmente. Intenta nuevamente.";
  }

  // Credit Engine Error mapping (no tech terms)
  if (error instanceof CreditError) {
    if (error.code === "INSUFFICIENT_CREDITS") {
      return "Has alcanzado el límite de uso de tu plan. Intenta nuevamente en tu próximo ciclo.";
    }
  }

  // Known teacher-friendly errors from providers that we WANT to preserve
  if (
    msg.includes("límite de ia avanzada") ||
    msg.includes("límite de uso") ||
    msg.includes("disponible nuevamente en unas horas")
  ) {
    // Return a safe generic translation instead of error.message
    return "Límite de uso alcanzado. Estará disponible nuevamente pronto.";
  }

  if (msg.includes("no tienes créditos") || msg.includes("crédito") || msg.includes("saldo") || msg.includes("recarga")) {
    return "Has alcanzado el límite de uso de tu plan. Intenta nuevamente en tu próximo ciclo.";
  }

  // Transient/Network
  if (isRecoverableInfraError(error)) {
    return "Hubo un problema de conexión temporal. Por favor intenta nuevamente.";
  }

  return "No se pudo completar la operación de IA en este momento. Intenta nuevamente.";
}
