import { createServiceClient } from "@/lib/supabase/service";
import { recordUsageEvent as legacyRecordUsageEvent } from "@/lib/usage";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";
import type { CreditMode } from "@/lib/credits";
import { getAiModeWeight, getSuggestedTier } from "@/lib/ai-modes";

type PlanKey = "free" | "profea_plus" | "admin";
type ModelTier = "advanced" | "standard" | "basic";
type TaskClass = 
  | "heavy_planning_monthly" 
  | "heavy_planning_weekly" 
  | "test_prep" 
  | "evaluation" 
  | "report" 
  | "rubric" 
  | "simple_questions" 
  | "rewrite" 
  | "generic";

interface Limits {
  advanced: { daily: number; weekly: number };
  standard: { daily: number; weekly: number };
  basic: { daily: number; weekly: number };
  heavy: { daily: number; weekly: number };
}

const PLAN_LIMITS: Record<PlanKey, Limits> = {
  free: {
    advanced: { daily: 0, weekly: 0 },
    standard: { daily: 5, weekly: 25 },
    basic: { daily: 20, weekly: 80 },
    heavy: { daily: 0, weekly: 0 },
  },
  profea_plus: {
    // PROFEA-661: avanzado y estandar comparten el tope. La regla que se aplica vive en la base.
    advanced: { daily: 50, weekly: 150 },
    standard: { daily: 50, weekly: 150 },
    basic: { daily: 250, weekly: 150 },
    heavy: { daily: 8, weekly: 30 },
  },
  admin: {
    advanced: { daily: 999, weekly: 9999 },
    standard: { daily: 999, weekly: 9999 },
    basic: { daily: 999, weekly: 9999 },
    heavy: { daily: 999, weekly: 9999 },
  },
};

const CANONICAL_TASK_DEFINITIONS: Record<TaskClass, { taskClass: TaskClass; defaultTier: ModelTier; weight: number; isHeavy: boolean }> = {
  heavy_planning_monthly: { taskClass: "heavy_planning_monthly", defaultTier: "advanced", weight: 6, isHeavy: true },
  heavy_planning_weekly: { taskClass: "heavy_planning_weekly", defaultTier: "advanced", weight: 3, isHeavy: true },
  test_prep: { taskClass: "test_prep", defaultTier: "advanced", weight: 4, isHeavy: false },
  evaluation: { taskClass: "evaluation", defaultTier: "advanced", weight: 4, isHeavy: false },
  report: { taskClass: "report", defaultTier: "advanced", weight: 3, isHeavy: false },
  rubric: { taskClass: "rubric", defaultTier: "standard", weight: 2, isHeavy: false },
  simple_questions: { taskClass: "simple_questions", defaultTier: "standard", weight: 1, isHeavy: false },
  rewrite: { taskClass: "rewrite", defaultTier: "basic", weight: 1, isHeavy: false },
  generic: { taskClass: "generic", defaultTier: "standard", weight: 1, isHeavy: false },
};

export const TASK_MAPPING: Record<string, { taskClass: TaskClass; defaultTier: ModelTier; weight: number; isHeavy: boolean }> = {
  // Canonical & historical keys
  "monthly planning": CANONICAL_TASK_DEFINITIONS.heavy_planning_monthly,
  "weekly planning": CANONICAL_TASK_DEFINITIONS.heavy_planning_weekly,
  "test prep document": CANONICAL_TASK_DEFINITIONS.test_prep,
  "evaluations": CANONICAL_TASK_DEFINITIONS.evaluation,
  "reports": CANONICAL_TASK_DEFINITIONS.report,
  "rubric": CANONICAL_TASK_DEFINITIONS.rubric,
  "simple questions": CANONICAL_TASK_DEFINITIONS.simple_questions,
  "rewrite / improve": CANONICAL_TASK_DEFINITIONS.rewrite,
  "generic": CANONICAL_TASK_DEFINITIONS.generic,

  // Explicit Live Product AI mappings (C08)
  "grading": CANONICAL_TASK_DEFINITIONS.evaluation,
  "test prep blueprint": CANONICAL_TASK_DEFINITIONS.test_prep,
  "test prep questions": CANONICAL_TASK_DEFINITIONS.test_prep,
  "quality check": CANONICAL_TASK_DEFINITIONS.rubric,
  "question bank": CANONICAL_TASK_DEFINITIONS.simple_questions,
  "student memory": CANONICAL_TASK_DEFINITIONS.generic,
  "style profile": CANONICAL_TASK_DEFINITIONS.generic,
  "message generation": CANONICAL_TASK_DEFINITIONS.generic,
  "task message": CANONICAL_TASK_DEFINITIONS.generic,
  "alert message": CANONICAL_TASK_DEFINITIONS.generic,
  "reinforcement suggestion": CANONICAL_TASK_DEFINITIONS.generic,
  "teaching resource": CANONICAL_TASK_DEFINITIONS.generic,
  "weekly summary": CANONICAL_TASK_DEFINITIONS.generic,
  "institutional document": CANONICAL_TASK_DEFINITIONS.generic,
};

export function getTaskDefinition(operationType: string) {
  const normalized = (operationType || "").trim().toLowerCase();

  if (!normalized) {
    return { ...TASK_MAPPING["generic"], isExplicit: false };
  }

  // 1. Direct exact match in TASK_MAPPING
  if (Object.prototype.hasOwnProperty.call(TASK_MAPPING, normalized)) {
    return { ...TASK_MAPPING[normalized], isExplicit: true };
  }

  // 2. One-directional substring match: supplied operation contains a known canonical key
  for (const [key, def] of Object.entries(TASK_MAPPING)) {
    if (normalized.includes(key.toLowerCase())) {
      return { ...def, isExplicit: true };
    }
  }

  // 3. Non-live / synthetic unknown fallback
  return { ...TASK_MAPPING["generic"], isExplicit: false };
}

function getStartOfDay() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function getStartOfWeek() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Lunes
  d.setDate(diff);
  return d.toISOString();
}

export function isValidIdempotencyKey(key: unknown): key is string {
  if (typeof key !== "string") return false;
  if (key.length < 8 || key.length > 128) return false;
  return /^[a-zA-Z0-9_-]+$/.test(key);
}

import type { AiUsageExecutionContext } from "@/lib/ai-orchestration/types";
import { runWithQuotaTier } from "@/lib/ai/degraded-tier-context";
export type { AiUsageExecutionContext };

function createTrustedUsageExecutionContext(
  planKey: string | undefined | null,
  reservationId: string,
  isAdminOverride = false
): AiUsageExecutionContext {
  if (planKey === "free") {
    return {
      reservationId,
      planKey: "free",
      isAdminOverride: false,
    } as AiUsageExecutionContext;
  }
  if (planKey === "profea_plus") {
    return {
      reservationId,
      planKey: "profea_plus",
      isAdminOverride: false,
    } as AiUsageExecutionContext;
  }
  if (planKey === "admin" || isAdminOverride) {
    return {
      reservationId,
      planKey: "admin",
      isAdminOverride: true,
    } as AiUsageExecutionContext;
  }
  throw new Error(`[profea-usage] Unknown or invalid plan_key: ${planKey}`);
}

export async function requireAdminAiExecutionContext(
  userId?: string
): Promise<AiUsageExecutionContext> {
  if (!userId) {
    throw new Error("Usuario no autenticado");
  }
  const supabase = createServiceClient();
  const { data: adminRecord, error } = await supabase
    .from("admin_users")
    .select("is_active")
    .eq("auth_user_id", userId)
    .maybeSingle();

  if (error || !adminRecord?.is_active) {
    throw new Error("Acceso denegado: se requieren permisos de administrador.");
  }

  const reservationId = `admin-diag-${crypto.randomUUID()}`;
  return {
    reservationId,
    planKey: "admin",
    isAdminOverride: true,
  } as AiUsageExecutionContext;
}

export type RunWithProfeaUsageResult<T> = {
  result: T;
  credits: {
    engine: "profea_plus_bridge" | "credits" | "legacy";
    reservationId?: string;
    estimatedCredits?: number;
    finalCredits?: number;
    balanceAfter?: number;
    usageMode?: "profea_plus_bridge";
    visibleCredits?: boolean;
    legacyCreditsBypassed?: boolean;
    aiAccess?: "available";
    modelTier?: "current";
  };
};

export async function runWithProfeaUsage<T>(input: {
  userId: string;
  operationType: string;
  legacyEventType: string;
  idempotencyKey?: string;
  mode?: CreditMode;
  metadata?: Record<string, unknown>;
  execute: (ctx: AiUsageExecutionContext) => Promise<T>;
}): Promise<RunWithProfeaUsageResult<T>> {
  const { userId, operationType, legacyEventType, execute } = input;

  if (!userId) {
    throw new Error("Usuario no autenticado");
  }

  const rawKey = input.idempotencyKey;
  if (!rawKey || typeof rawKey !== "string" || !isValidIdempotencyKey(rawKey)) {
    throw new Error("Clave de idempotencia requerida y válida");
  }
  const idempotencyKey = rawKey;
  const supabase = createServiceClient();

  // 1. Clasificar tarea y calcular peso/tier según modo
  const baseTaskDef = getTaskDefinition(operationType);
  const taskDef = { ...baseTaskDef };
  
  if (input.mode) {
    const modeMultiplier = getAiModeWeight(input.mode);
    taskDef.weight = Math.max(1, Math.round(taskDef.weight * modeMultiplier));
    
    const suggestedTier = getSuggestedTier(input.mode);
    if (suggestedTier === "advanced" && !taskDef.isHeavy) {
      taskDef.defaultTier = "advanced";
    }
  }

  // 2. Ejecutar reserva atómica en PostgreSQL (eliminando condición de carrera check-then-insert)
  const reservationId = crypto.randomUUID();
  const reservationMetadata = {
    ...(input.metadata || {}),
    // PROFEA-661: la regla de Profe A+ recalcula el peso en la base y necesita el modo.
    internal_mode_weight: input.mode ? getAiModeWeight(input.mode) : 1,
    internal_status: "reserved",
    internal_idempotency_key: idempotencyKey,
    reserved_at: new Date().toISOString(),
  };

  const { data: reserveData, error: rpcError } = await supabase.rpc(
    "profea_check_and_reserve_ai_usage",
    {
      p_user_id: userId,
      p_idempotency_key: idempotencyKey,
      p_operation: operationType,
      p_task_class: taskDef.taskClass,
      p_requested_tier: taskDef.defaultTier,
      p_task_weight: taskDef.weight,
      p_is_heavy: taskDef.isHeavy,
      p_metadata: reservationMetadata,
      p_reservation_id: reservationId,
    }
  );

  if (rpcError) {
    console.error("[profea-usage] Error in profea_check_and_reserve_ai_usage RPC:", safeErrorInfo(rpcError));
    throw new Error("No fue posible verificar tu cuota de uso disponible. Por favor reintenta en unos instantes.");
  }

  if (!reserveData?.allowed) {
    if (reserveData?.idempotent) {
      if (reserveData?.reason === "ALREADY_CONSUMED") {
        throw new Error("Esta solicitud ya fue procesada anteriormente.");
      } else if (reserveData?.reason === "ALREADY_IN_PROGRESS") {
        throw new Error("Esta solicitud ya se encuentra en procesamiento.");
      } else {
        throw new Error("Esta solicitud no puede ser procesada nuevamente con la misma clave.");
      }
    }

    if (reserveData?.reason === "HEAVY_COOLDOWN_ACTIVE" || (taskDef.isHeavy && reserveData?.reason === "HEAVY_LIMIT_REACHED")) {
      throw new Error("Esta función usa IA avanzada y estará disponible nuevamente en unas horas.");
    }

    throw new Error("Alcanzaste el límite de IA avanzada por ahora. Puedes seguir usando funciones simples con IA estándar.");
  }

  const appliedTier = (reserveData.applied_tier || taskDef.defaultTier) as ModelTier;
  const isDegraded = Boolean(reserveData.is_degraded);

  // Derive trusted usage execution context directly from atomic reservation
  const usageContext = createTrustedUsageExecutionContext(
    reserveData.plan_key,
    reservationId,
    Boolean(reserveData.is_admin_override)
  );

  // 8. EJECUTAR IA (EXACTLY ONCE)
  console.info(`[profea-usage] Ejecutando: ${operationType} | Tier: ${appliedTier} | Degraded: ${isDegraded} | Plan: ${usageContext.planKey}`);
  
  let result: T;
  try {
    result = await runWithQuotaTier(isDegraded || appliedTier === "basic", () => execute(usageContext));
  } catch (error) {
    // Si el proveedor de IA falla (ej. 429), actualizamos la reserva existente a failed/released
    const { error: cleanupError } = await supabase.from("ai_usage_events").update({
      status: "failed",
      task_weight: 0,
      was_blocked: true,
      block_reason: "AI_PROVIDER_ERROR",
      finalized_at: new Date().toISOString(),
      metadata: {
        ...(input.metadata || {}),
        internal_status: "failed",
        internal_idempotency_key: idempotencyKey,
      }
    }).eq("id", reservationId);

    if (cleanupError) {
      console.warn("[profea-usage] Failed to release failed provider reservation:", safeErrorInfo(cleanupError));
    }
    throw error;
  }

  // Check if result is resolved failure (e.g. from runAiOperation { ok: false })
  const isFailedResult = result && typeof result === "object" && "ok" in result && (result as { ok?: boolean }).ok === false;
  if (isFailedResult) {
    // Conservative C06 semantics: keep durable reservation accounted as reserved, do NOT reset task_weight to 0 merely based on ok=false
    await supabase.from("ai_usage_events").update({
      metadata: {
        ...(input.metadata || {}),
        internal_status: "reserved",
        internal_idempotency_key: idempotencyKey,
        resolved_failure: true,
      },
    }).eq("id", reservationId);

    return {
      result,
      credits: {
        engine: "profea_plus_bridge",
        reservationId,
        estimatedCredits: 0,
        finalCredits: 0,
        balanceAfter: 99999,
        usageMode: "profea_plus_bridge",
        visibleCredits: false,
        legacyCreditsBypassed: true,
        aiAccess: "available",
        modelTier: "current",
      },
    };
  }

  // 9. FINALIZACIÓN IDEMPOTENTE TRAS ÉXITO DEL PROVEEDOR (FAIL-CLOSED)
  const { error: finalizeError } = await supabase.from("ai_usage_events").update({
    status: "consumed",
    finalized_at: new Date().toISOString(),
    metadata: {
      ...(input.metadata || {}),
      internal_status: "consumed",
      internal_idempotency_key: idempotencyKey,
    }
  }).eq("id", reservationId);

  if (finalizeError) {
    console.error("[profea-usage] Failed to finalize usage reservation:", safeErrorInfo(finalizeError));
    // Fail-closed: el resultado de la IA NO se libera al cliente si la persistencia falla
    throw new Error("No fue posible confirmar el registro de uso.");
  }

  try {
    await legacyRecordUsageEvent(userId, legacyEventType, 1);
  } catch (err) {
    console.warn("[profea-usage] Failed legacy event record:", safeErrorInfo(err));
  }

  return {
    result,
    credits: {
      engine: "profea_plus_bridge",
      reservationId,
      estimatedCredits: 0,
      finalCredits: 0,
      balanceAfter: 99999,
      usageMode: "profea_plus_bridge",
      visibleCredits: false,
      legacyCreditsBypassed: true,
      aiAccess: "available",
      modelTier: "current",
    },
  };
}
