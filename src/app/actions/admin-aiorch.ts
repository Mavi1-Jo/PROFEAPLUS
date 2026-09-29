"use server";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-V4)
 * Phase 3: Administrative Control Plane Server Actions
 *
 * Enforces:
 * - Admin-only authorization via requireAdmin()
 * - Hard eligibility pre-write validation before manual override persistence
 * - Atomic write + immutable audit retention
 * - Zero raw prompt, zero raw output, zero student PII, zero secrets
 */

import { requireAdmin } from "@/lib/admin-access";
import { createServiceClient } from "@/lib/supabase/service";
import { resolveTrustedRuntimeEnvironment } from "@/lib/ai-orchestration/runtime-router/activation-policy";
import {
  getAdminAiorchOverviewService,
  loadDynamicPersistedModelCatalog,
  CANONICAL_MODULE_DEFINITIONS,
  type AdminAiorchOverview,
} from "@/lib/ai-orchestration/country-aware/admin-overview";
import type { AiTransportId } from "@/lib/ai-orchestration/types";

export interface SetManualOverrideInput {
  countryCode: string;
  moduleKey: string;
  operation: string;
  modelId: string;
  mode: "MANUAL_TEMPORARY" | "MANUAL_PERMANENT";
  reason: string;
  expiresAt?: string | null;
}

export interface ReturnToAutoInput {
  countryCode: string;
  moduleKey: string;
  operation: string;
  reason?: string;
}

export interface AdminAiorchActionResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  reasonCode?: string;
}

/**
 * Fetches the aggregated AIORCH overview for an active operational country.
 */
export async function getAiorchOverviewAction(
  countryCode = "CL"
): Promise<AdminAiorchActionResponse<AdminAiorchOverview>> {
  try {
    try {
      await requireAdmin();
    } catch {
      return {
        success: false,
        error: "Acceso denegado. Se requieren permisos de administrador.",
        reasonCode: "UNAUTHORIZED",
      };
    }
    const overview = await getAdminAiorchOverviewService(countryCode);
    return { success: true, data: overview };
  } catch (err: unknown) {
    const error = err as Error;
    console.error("[ADMIN_AIORCH_OVERVIEW_ERROR]", safeErrorInfo(err));
    return { success: false, error: "Error al cargar la información de AIORCH." };
  }
}

/**
 * Validates and atomically persists a manual model override.
 * Invariants:
 * - MANUAL_OVERRIDE_SERVER_VALIDATION_REQUIRED = True
 * - MANUAL_OVERRIDE_CAN_BYPASS_PRIVACY = False
 * - MANUAL_OVERRIDE_CAN_BYPASS_SAFETY = False
 * - MANUAL_OVERRIDE_CAN_BYPASS_COUNTRY_DENY = False
 * - MANUAL_OVERRIDE_CAN_BYPASS_DISABLED_MODULE = False
 * - MANUAL_OVERRIDE_CAN_BYPASS_UNAVAILABLE_TRANSPORT = False
 * - MANUAL_OVERRIDE_CAN_BYPASS_CIRCUIT_OPEN = False
 * - OVERRIDE_WRITE_AND_AUDIT_ATOMIC = True
 * - RPC_ONLY_WRITE_PATH = True
 * - DIRECT_DML_FALLBACK_ALLOWED = False
 */
export async function setManualOverrideAction(
  input: SetManualOverrideInput
): Promise<AdminAiorchActionResponse<{ overrideId: string }>> {
  try {
    let admin;
    try {
      admin = await requireAdmin();
    } catch {
      return {
        success: false,
        error: "Acceso denegado. Se requieren permisos de administrador.",
        reasonCode: "UNAUTHORIZED",
      };
    }
    const actorId = admin.email || "admin";

    const { countryCode, moduleKey, operation, modelId, mode, reason, expiresAt } = input;

    // 1. Mandatory input validation
    if (!countryCode || !moduleKey || !operation || !modelId || !mode) {
      return {
        success: false,
        error: "Parámetros incompletos para establecer la anulación manual.",
        reasonCode: "INVALID_INPUT",
      };
    }

    if (!reason || !reason.trim()) {
      return {
        success: false,
        error: "El motivo de la anulación manual es estrictamente obligatorio.",
        reasonCode: "OVERRIDE_REASON_REQUIRED",
      };
    }

    if (mode === "MANUAL_TEMPORARY") {
      if (!expiresAt) {
        return {
          success: false,
          error: "Una anulación temporal requiere una fecha y hora de expiración.",
          reasonCode: "TEMPORARY_OVERRIDE_EXPIRY_REQUIRED",
        };
      }
      const expDate = new Date(expiresAt);
      if (isNaN(expDate.getTime()) || expDate <= new Date()) {
        return {
          success: false,
          error: "La fecha de expiración debe ser válida y estar en el futuro.",
          reasonCode: "INVALID_EXPIRY_DATE",
        };
      }
    }

    // 2. Server-side Country & Module hard checks
    const normalizedCountry = countryCode.toUpperCase();
    if (normalizedCountry !== "CL") {
      // In Phase 3, only CL is certified as ACTIVE
      return {
        success: false,
        error: `El país ${countryCode} no se encuentra en estado ACTIVE para operaciones de inferencia.`,
        reasonCode: "COUNTRY_INACTIVE",
      };
    }

    const moduleDef = CANONICAL_MODULE_DEFINITIONS.find((m) => m.module_key === moduleKey);
    if (!moduleDef) {
      return {
        success: false,
        error: `El módulo ${moduleKey} no es un módulo canónico reconocido en Profe A+.`,
        reasonCode: "MODULE_DISABLED",
      };
    }

    // 3. Model candidate eligibility check from persisted dynamic catalog (fail-closed)
    const dynamicCatalog = await loadDynamicPersistedModelCatalog(normalizedCountry);
    const candidate = dynamicCatalog.find((m) => m.model_id === modelId);
    if (!candidate) {
      return {
        success: false,
        error: `El modelo ${modelId} no existe en el catálogo multi-modelo de Profe A+.`,
        reasonCode: "MODEL_NOT_FOUND",
      };
    }

    // Hard check: Catalog-only / unverified transport cannot be selected
    if (!candidate.is_selectable || !candidate.live_certified) {
      return {
        success: false,
        error: `El modelo ${candidate.display_name} pertenece a catálogo solamente o no cuenta con transporte en vivo certificado. No puede ser seleccionado manualmente.`,
        reasonCode: "TRANSPORT_UNAVAILABLE",
      };
    }

    if (candidate.health_status === "UNHEALTHY") {
      return {
        success: false,
        error: `El modelo ${candidate.display_name} se encuentra fuera de servicio (circuito abierto).`,
        reasonCode: "CIRCUIT_OPEN",
      };
    }

    // 4. Persistence via service_role and apply_routing_manual_override_rpc ONLY (no direct DML fallback)
    const env = resolveTrustedRuntimeEnvironment();
    const serviceClient = createServiceClient();
    const forcedTransport: AiTransportId = (candidate.supported_transports[0] as AiTransportId) || "direct_provider";

    const { data: rpcOverrideId, error: rpcError } = await serviceClient.rpc(
      "apply_routing_manual_override_rpc",
      {
        p_environment: env,
        p_mode: mode,
        p_country_code: normalizedCountry,
        p_module_key: moduleKey,
        p_operation: operation,
        p_forced_provider: candidate.provider,
        p_forced_model_id: candidate.model_id,
        p_forced_transport: forcedTransport,
        p_reason_code: "MANUAL_OVERRIDE_APPLIED",
        p_reason_detail: reason.trim(),
        p_actor_id: actorId,
        p_expires_at: mode === "MANUAL_TEMPORARY" && expiresAt ? new Date(expiresAt).toISOString() : null,
      }
    );

    if (rpcError) {
      return {
        success: false,
        error: `Error al persistir la anulación manual: ${rpcError.message}`,
        reasonCode: "RPC_ERROR",
      };
    }

    return { success: true, data: { overrideId: rpcOverrideId as string } };
  } catch (err: unknown) {
    const error = err as Error;
    console.error("[ADMIN_AIORCH_OVERRIDE_ERROR]", safeErrorInfo(err));
    return { success: false, error: "Error al procesar la anulación manual." };
  }
}

/**
 * Restores automatic optimization routing for a module or operation.
 * Invariants:
 * - RETURN_TO_AUTO_SUPPORTED = True
 * - OVERRIDE_HISTORY_IMMUTABLE = True
 * - RPC_ONLY_WRITE_PATH = True
 * - DIRECT_DML_FALLBACK_ALLOWED = False
 */
export async function returnToAutoAction(
  input: ReturnToAutoInput
): Promise<AdminAiorchActionResponse<{ restored: boolean }>> {
  try {
    let admin;
    try {
      admin = await requireAdmin();
    } catch {
      return {
        success: false,
        error: "Acceso denegado. Se requieren permisos de administrador.",
        reasonCode: "UNAUTHORIZED",
      };
    }
    const actorId = admin.email || "admin";

    const { countryCode, moduleKey, operation, reason } = input;
    const normalizedCountry = countryCode.toUpperCase();
    const env = resolveTrustedRuntimeEnvironment();
    const serviceClient = createServiceClient();

    const { error: rpcError } = await serviceClient.rpc("apply_routing_manual_override_rpc", {
      p_environment: env,
      p_mode: "AUTO",
      p_country_code: normalizedCountry,
      p_module_key: moduleKey,
      p_operation: operation,
      p_forced_provider: null,
      p_forced_model_id: null,
      p_forced_transport: null,
      p_reason_code: "RETURN_TO_AUTO",
      p_reason_detail: reason || "Restauración a optimización automática por administrador.",
      p_actor_id: actorId,
      p_expires_at: null,
    });

    if (rpcError) {
      return {
        success: false,
        error: `Error al restaurar el modo automático: ${rpcError.message}`,
        reasonCode: "RPC_ERROR",
      };
    }

    return { success: true, data: { restored: true } };
  } catch (err: unknown) {
    const error = err as Error;
    console.error("[ADMIN_AIORCH_RESTORE_ERROR]", safeErrorInfo(err));
    return { success: false, error: "Error al restaurar el modo automático." };
  }
}
