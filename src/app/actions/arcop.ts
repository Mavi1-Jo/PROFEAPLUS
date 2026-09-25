"use server";

/**
 * PROFE A+ — ARCOP Server Actions (Chile Law 21.719)
 * Per Prompt Maestro v18 §165, §168, REUSE_MAP #14
 *
 * Implements public and authenticated actions to exercise and track
 * statutory privacy rights (Acceso, Rectificación, Cancelación, Oposición,
 * Portabilidad, Bloqueo, Oposición a Perfilamiento Automatizado).
 */

import { createClient } from "@/lib/supabase/server";
import { createHash, randomBytes } from "crypto";
import { z } from "zod";

const SubmitArcopSchema = z.object({
  requesterEmail: z.string().email("Correo electrónico inválido"),
  requesterName: z.string().min(2, "El nombre debe tener al menos 2 caracteres"),
  requesterType: z.enum(["DOCENTE", "APODERADO", "ESTUDIANTE", "OTRO"]),
  rightExercised: z.enum([
    "ACCESO",
    "RECTIFICACION",
    "CANCELACION",
    "OPOSICION",
    "PORTABILIDAD",
    "BLOQUEO",
    "OPOSICION_PERFILADO",
  ]),
  details: z.string().min(10, "La solicitud debe incluir una descripción detallada (mínimo 10 caracteres)"),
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
 * Publicly accessible to any data subject under Chile Law 21.719.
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

  // Generate high-entropy tracking token (32 bytes = 256 bits)
  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");

  try {
    const supabase = await createClient();
    
    // Check if user is logged in
    const { data: { user } } = await supabase.auth.getUser();

    const rpcPayload: Record<string, unknown> = {
      p_requester_email: requesterEmail,
      p_requester_name: requesterName,
      p_requester_type: requesterType,
      p_right_exercised: rightExercised,
      p_details: details,
      p_token_hash: tokenHash,
    };
    if (user?.id) {
      rpcPayload.p_user_id = user.id;
    }

    const { data, error } = await supabase.rpc("profea_submit_arcop_request", rpcPayload);

    if (error || !data || data.length === 0) {
      console.error("[ARCOP] RPC error submitting petition:", error);
      return {
        success: false,
        error: error?.message || "No se pudo registrar la solicitud",
      };
    }

    const record = data[0];
    return {
      success: true,
      trackingToken: rawToken,
      requestId: record.request_id,
      receivedAt: record.received_at,
      deadlineAt: record.deadline_at,
    };
  } catch (err: unknown) {
    console.error("[ARCOP] Unexpected error submitting petition:", err);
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
  if (trimmed.length !== 64) {
    return {
      success: false,
      error: "Token de seguimiento inválido (debe tener 64 caracteres hexadecimales)",
    };
  }

  const tokenHash = createHash("sha256").update(trimmed).digest("hex");

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("profea_get_arcop_status", {
      p_token_hash: tokenHash,
    });

    if (error) {
      console.error("[ARCOP] RPC error fetching petition status:", error);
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
  } catch (err: unknown) {
    console.error("[ARCOP] Unexpected error checking status:", err);
    return {
      success: false,
      error: "Error interno al consultar el estado",
    };
  }
}
