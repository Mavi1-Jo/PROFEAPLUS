import { isAuthError } from "@/lib/auth-errors";
import { getFriendlyAiErrorMessage } from "@/lib/ai-error-messages";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";
import { AI_OUTPUT_INVALID_MESSAGE } from "@/lib/ai/output-validation";
import { isLegalAcceptanceRequiredError } from "@/lib/legal/server-legal-guard";

/** PROFEA-955: codigo que indica al cliente que debe abrir el inicio de sesion. */
export const AI_AUTH_REQUIRED_CODE = "AUTH_REQUIRED";
export const AI_SESSION_EXPIRED_MESSAGE = "Tu sesión venció. Inicia sesión nuevamente para continuar.";

/** Mensajes ya redactados para el profesor que deben verse tal cual. */
const TEACHER_FACING_MESSAGES = [
  "El curso especificado no existe o no pertenece al usuario.",
  AI_OUTPUT_INVALID_MESSAGE,
];

/**
 * PROFEA-955: en produccion Next oculta el mensaje de los errores lanzados desde acciones de
 * servidor, asi que el profesor veia un error tecnico ("Minified React error #441") en vez del
 * aviso de limite de IA, de seguridad de datos, etc.
 *
 * Las acciones de generacion con IA envuelven su cuerpo con esta funcion: devuelve el texto
 * amable que debe verse en pantalla, o null cuando el error es de sesion (la accion responde
 * entonces con AI_AUTH_REQUIRED_CODE y el cliente abre el dialogo de inicio de sesion).
 */
export function toAiActionErrorMessage(error: unknown): string | null {
  if (isAuthError(error)) return null;
  console.error("[AI_ACTION_ERROR]", safeErrorInfo(error));
  if (isLegalAcceptanceRequiredError(error) && error instanceof Error) return error.message;
  if (error instanceof Error && TEACHER_FACING_MESSAGES.includes(error.message)) return error.message;
  return getFriendlyAiErrorMessage(error);
}
