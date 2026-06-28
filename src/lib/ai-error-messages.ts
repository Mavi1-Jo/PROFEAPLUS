export function isAiLimitError(error: unknown): boolean {
  if (error instanceof Error) {
    return error.message.includes("Alcanzaste el límite de IA avanzada por ahora") || 
           error.message.includes("Alcanzaste el límite temporal de IA avanzada");
  }
  return false;
}

export function isAiCooldownError(error: unknown): boolean {
  if (error instanceof Error) {
    return error.message.includes("Esta función usa IA avanzada y estará disponible nuevamente");
  }
  return false;
}

export function isUserNotAuthenticatedError(error: unknown): boolean {
  if (error instanceof Error) {
    return error.message.includes("Usuario no autenticado");
  }
  return false;
}

export function getFriendlyAiErrorMessage(error: unknown): string {
  // Manejo seguro por si no es un Error estándar
  const msg = error instanceof Error ? error.message : String(error);

  if (isUserNotAuthenticatedError(error)) {
    return "Debes iniciar sesión para usar esta función.";
  }

  if (isAiLimitError(error)) {
    return "Alcanzaste el límite temporal de IA avanzada.\nPuedes seguir trabajando con funciones simples, editar materiales y exportar documentos. La IA avanzada volverá a estar disponible más adelante.";
  }

  if (isAiCooldownError(error)) {
    return "Esta función usa IA avanzada y estará disponible nuevamente en unas horas.\nMientras tanto, puedes revisar, editar o exportar tus materiales.";
  }

  // Cuotas de Gemini / Proveedor IA
  if (
    msg.includes("429") || 
    msg.includes("Too Many Requests") || 
    msg.includes("quota exceeded") || 
    msg.includes("RATE_LIMIT_EXCEEDED")
  ) {
    return "La IA alcanzó un límite temporal del proveedor.\nIntenta nuevamente más tarde. Tus materiales guardados no se verán afectados.";
  }

  // Error genérico del proveedor si no podemos clasificarlo
  if (msg.includes("Gemini") || msg.includes("AI") || msg.includes("fetch failed") || msg.includes("model")) {
    return "No pudimos completar esta generación en este momento.\nIntenta nuevamente más tarde o ajusta las instrucciones.";
  }

  // Fallback si es un error general, mantenemos el mensaje original solo si es inofensivo,
  // de lo contrario un error por defecto.
  if (msg.includes("saldo insuficiente") || msg.includes("crédito") || msg.includes("créditos")) {
    return "No se pudo realizar la acción. Revisa tu acceso.";
  }

  // Safety check blocks
  if (
    msg.includes("Detectamos información sensible") ||
    msg.includes("Datos personales detectados") ||
    msg.includes("Información sensible detectada") ||
    msg.includes("Contexto familiar o judicial") ||
    msg.includes("La decisión debe seguir") ||
    msg.includes("Predicción o ranking") ||
    msg.includes("Documento sensible detectado") ||
    msg.includes("Contenido sensible detectado")
  ) {
    return msg; // Pass through the exact friendly copy from safety-block-copy
  }

  return "No pudimos completar esta generación en este momento.\nIntenta nuevamente más tarde o ajusta las instrucciones.";
}

export function getFriendlyAiErrorTitle(error: unknown): string {
  if (isUserNotAuthenticatedError(error)) return "No autenticado";
  if (isAiLimitError(error)) return "Límite temporal alcanzado";
  if (isAiCooldownError(error)) return "Función en espera";
  
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes("429") || msg.includes("Too Many Requests")) {
    return "Límite de servicio temporal";
  }

  return "Error al procesar";
}
