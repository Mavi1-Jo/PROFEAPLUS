export type ActionResult<T> =
  | {
      ok: true;
      data: T;
    }
  | {
      ok: false;
      error: {
        code:
          | "UNAUTHENTICATED"
          | "FORBIDDEN"
          | "NOT_FOUND"
          | "VALIDATION_ERROR"
          | "CONFLICT"
          | "DATABASE_ERROR";
        message: string;
        fieldErrors?: Record<string, string[]>;
      };
    };

import { safeErrorInfo } from "@/lib/ai/user-facing-error";

export function success<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function failure(
  code:
    | "UNAUTHENTICATED"
    | "FORBIDDEN"
    | "NOT_FOUND"
    | "VALIDATION_ERROR"
    | "CONFLICT"
    | "DATABASE_ERROR",
  message: string,
  fieldErrors?: Record<string, string[]>
): ActionResult<never> {
  return { ok: false, error: { code, message, fieldErrors } };
}

export function mapDatabaseError(err: unknown): ActionResult<never> {
  // PostgREST `.single()` sin filas (registro inexistente o ajeno) llega como objeto simple.
  if ((err as { code?: unknown } | null)?.code === "PGRST116") {
    return failure("NOT_FOUND", "El registro solicitado no existe.");
  }
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  
  if (msg.includes("unauthorized") || msg.includes("forbidden") || msg.includes("owner mismatch") || msg.includes("does not belong")) {
    return failure("FORBIDDEN", "No tienes permisos para realizar esta acción.");
  }
  if (msg.includes("idx_grading_records_single_approved") || msg.includes("idx_student_memories_single_approved") || msg.includes("unique constraint") || msg.includes("already approved") || msg.includes("archived") || msg.includes("superseded") || msg.includes("invalid transition") || msg.includes("immutable fields") || msg.includes("cannot transition to")) {
    return failure("CONFLICT", "Operación no permitida debido al estado actual del registro (ej. ya aprobado, archivado).");
  }
  if (msg.includes("not found")) {
    return failure("NOT_FOUND", "El registro solicitado no existe.");
  }
  if (msg.includes("cannot approve without") || msg.includes("score cannot be negative") || msg.includes("score exceeds") || msg.includes("invalid input")) {
    return failure("VALIDATION_ERROR", err instanceof Error ? err.message : String(err));
  }
  
  console.error("[PERSISTENCE_ACTION_ERROR]", safeErrorInfo(err));
  return failure("DATABASE_ERROR", "Error interno al procesar la solicitud.");
}
