"use server";

/**
 * PROFE A+ — ARCOP Server Actions (Chile Law 21.719)
 * Per Prompt Maestro v18 §165, §168, REUSE_MAP #14
 *
 * Implements public and authenticated actions to exercise and track
 * statutory privacy rights (Acceso, Rectificación, Cancelación, Oposición,
 * Portabilidad, Bloqueo, Oposición a Perfilamiento Automatizado).
 * Hardened under R5.3:
 * - Public action remains accessible without authentication (unauthenticated citizen).
 * - Direct database RPC EXECUTE is restricted to server-only service_role.
 * - Server action generates composite HMAC fingerprint server-side and uses trusted service client.
 * - Caller cannot choose/supply/rotate fingerprint. Rate-limit bypass closed.
 */

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { createHash, randomBytes } from "crypto";
import { headers } from "next/headers";
import { z } from "zod";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";
import { computeArcopFingerprint, extractClientIp } from "@/lib/arcop/arcop-fingerprint";

const SubmitArcopSchema = z.object({
  requesterEmail: z
    .string()
    .trim()
    .min(5, "Correo electrónico inválido")
    .max(254, "El correo electrónico no puede exceder 254 caracteres")
    .email("Correo electrónico inválido"),
  requesterName: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres")
    .max(100, "El nombre no puede exceder 100 caracteres"),
  requesterType: z.enum(["DOCENTE", "APODERADO", "ESTUDIANTE", "OTRO"]),
  rightExercised: z.enum([
    "ACCESO",
    "RECTIFICACION",
    "CANCELACION",
    "SUPRESION",
    "OPOSICION",
    "PORTABILIDAD",
    "BLOQUEO",
    "OPOSICION_PERFILADO",
  ]),
  details: z
    .string()
    .trim()
    .min(10, "La solicitud debe incluir una descripción detallada (mínimo 10 caracteres)")
    .max(2000, "La descripción no puede exceder 2000 caracteres"),
});

export type SubmitArcopInput = z.infer<typeof SubmitArcopSchema>;

export interface SubmitArcopResult {
  success: boolean;
  trackingToken?: string;
  requestId?: string;
  receivedAt?: string;
  deadlineAt?: string;
  error?: string;
}

export interface ArcopStatusResult {
  success: boolean;
  request?: {
    requestId: string;
    rightExercised: string;
    requesterType: string;
    status: string;
    receivedAt: string;
    deadlineAt: string;
    resolvedAt?: string | null;
    outcome?: string | null;
    actionSummary?: string | null;
  };
  error?: string;
}

/**
 * Submits a new formal ARCOP petition enforcing 30 calendar days statutory deadline (Ley 21.719).
 * Publicly accessible to any unauthenticated data subject under Chile Law 21.719.
 * Server Action performs validation, Vercel IP extraction, HMAC computation,
 * and delegates to trusted server-only service client.
 */
export async function submitArcopRequest(input: SubmitArcopInput): Promise<SubmitArcopResult> {
  const parsed = SubmitArcopSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Datos de solicitud inválidos",
    };
  }

  const { requesterEmail, requesterName, requesterType, rightExercised, details } = parsed.data;

  // Extract client identity and compute non-reversible composite HMAC fingerprint server-side
  let fingerprint: string;
  try {
    const reqHeaders = await headers();
    const clientIp = extractClientIp(reqHeaders);
    fingerprint = computeArcopFingerprint(clientIp, requesterEmail);
  } catch (secErr) {
    // If ARCOP_HMAC_SECRET is missing, fail closed gracefully
    return {
      success: false,
      error: "Servicio de recepción de solicitudes no disponible temporalmente.",
    };
  }

  // Generate high-entropy tracking token (32 bytes = 256 bits)
  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");

  try {
    // Check if user is logged in (optional association)
    let userId: string | undefined;
    try {
      const userClient = await createClient();
      const { data: { user } } = await userClient.auth.getUser();
      if (user?.id) userId = user.id;
    } catch {
      // Unauthenticated citizen access is standard for ARCOP
    }

    // Call trusted server-only RPC using service client (R5.3 Section 4, 5)
    const serviceClient = createServiceClient();
    const rpcPayload: Record<string, unknown> = {
      p_requester_email: requesterEmail,
      p_requester_name: requesterName,
      p_requester_type: requesterType,
      p_right_exercised: rightExercised,
      p_details: details,
      p_token_hash: tokenHash,
      p_fingerprint: fingerprint,
    };
    if (userId) {
      rpcPayload.p_user_id = userId;
    }

    const { data, error } = await serviceClient.rpc("profea_submit_arcop_request", rpcPayload);

    if (error) {
      if (error.message.includes("RATE_LIMIT_EXCEEDED")) {
        return {
          success: false,
          error: "Demasiadas solicitudes. Intenta nuevamente más tarde.",
        };
      }
      if (
        error.message.includes("EXCEEDS_BOUNDS") ||
        error.message.includes("DETAILS_INSUFFICIENT") ||
        error.message.includes("EMAIL_INVALID") ||
        error.message.includes("NAME_REQUIRED")
      ) {
        return {
          success: false,
          error: "Los datos de la solicitud exceden los límites permitidos o son inválidos.",
        };
      }
      return {
        success: false,
        error: "No se pudo registrar la solicitud.",
      };
    }

    if (!data || data.length === 0) {
      return {
        success: false,
        error: "No se pudo registrar la solicitud.",
      };
    }

    const record = data[0];

    // PROFEA-942: la función ignora p_user_id con el cliente de servicio (auth.uid() es nulo);
    // el vínculo con la cuenta de la sesión se guarda aquí, con el id verificado en el servidor.
    if (userId) {
      const { error: linkError } = await serviceClient
        .from("data_subject_requests")
        .update({ user_id: userId })
        .eq("id", record.request_id);
      if (linkError) console.warn("[ARCOP_USER_LINK_FAILED]", safeErrorInfo(linkError));
    }
    return {
      success: true,
      trackingToken: rawToken,
      requestId: record.request_id,
      receivedAt: record.received_at,
      deadlineAt: record.deadline_at,
    };
  } catch {
    return {
      success: false,
      error: "Error interno al procesar la solicitud",
    };
  }
}

/**
 * Checks the status of an existing ARCOP petition using its secret tracking token.
 * Does NOT expose email or name, strictly avoiding PII enumeration.
 */
export async function getArcopStatus(trackingToken: string): Promise<ArcopStatusResult> {
  const trimmed = trackingToken.trim();
  if (trimmed.length !== 64 || !/^[0-9a-f]{64}$/i.test(trimmed)) {
    return {
      success: false,
      error: "Token de seguimiento inválido (debe tener 64 caracteres hexadecimales)",
    };
  }

  const tokenHash = createHash("sha256").update(trimmed.toLowerCase()).digest("hex");

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("profea_get_arcop_status", {
      p_token_hash: tokenHash,
    });

    if (error) {
      return {
        success: false,
        error: "Error al consultar el estado de la solicitud",
      };
    }

    if (!data || data.length === 0) {
      return {
        success: false,
        error: "No se encontró ninguna solicitud con el token proporcionado",
      };
    }

    const row = data[0];
    return {
      success: true,
      request: {
        requestId: row.request_id,
        rightExercised: row.right_exercised,
        requesterType: row.requester_type,
        status: row.status,
        receivedAt: row.received_at,
        deadlineAt: row.deadline_at,
        resolvedAt: row.resolved_at,
        outcome: row.outcome,
        actionSummary: row.action_summary,
      },
    };
  } catch {
    return {
      success: false,
      error: "Error interno al consultar el estado",
    };
  }
}
