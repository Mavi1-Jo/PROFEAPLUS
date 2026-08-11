import { createServiceClient } from "@/lib/supabase/service";
import { recordUsageEvent as legacyRecordUsageEvent } from "@/lib/usage";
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
    advanced: { daily: 35, weekly: 140 },
    standard: { daily: 120, weekly: 500 },
    basic: { daily: 250, weekly: 900 },
    heavy: { daily: 8, weekly: 30 },
  },
  admin: {
    advanced: { daily: 999, weekly: 9999 },
    standard: { daily: 999, weekly: 9999 },
    basic: { daily: 999, weekly: 9999 },
    heavy: { daily: 999, weekly: 9999 },
  },
};

const TASK_MAPPING: Record<string, { taskClass: TaskClass; defaultTier: ModelTier; weight: number; isHeavy: boolean }> = {
  "monthly planning": { taskClass: "heavy_planning_monthly", defaultTier: "advanced", weight: 6, isHeavy: true },
  "weekly planning": { taskClass: "heavy_planning_weekly", defaultTier: "advanced", weight: 3, isHeavy: true },
  "test prep document": { taskClass: "test_prep", defaultTier: "advanced", weight: 4, isHeavy: false },
  "evaluations": { taskClass: "evaluation", defaultTier: "advanced", weight: 4, isHeavy: false },
  "reports": { taskClass: "report", defaultTier: "advanced", weight: 3, isHeavy: false },
  "rubric": { taskClass: "rubric", defaultTier: "standard", weight: 2, isHeavy: false },
  "simple questions": { taskClass: "simple_questions", defaultTier: "standard", weight: 1, isHeavy: false },
  "rewrite / improve": { taskClass: "rewrite", defaultTier: "basic", weight: 1, isHeavy: false },
  "generic": { taskClass: "generic", defaultTier: "standard", weight: 1, isHeavy: false },
};

function getTaskDefinition(operationType: string) {
  for (const [key, def] of Object.entries(TASK_MAPPING)) {
    if (operationType.toLowerCase().includes(key.toLowerCase())) {
      return def;
    }
  }
  return TASK_MAPPING["generic"];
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
  mode?: CreditMode;
  metadata?: Record<string, unknown>;
  execute: () => Promise<T>;
}): Promise<RunWithProfeaUsageResult<T>> {
  const { userId, operationType, legacyEventType, execute } = input;

  if (!userId) {
    throw new Error("Usuario no autenticado");
  }

  const supabase = createServiceClient();

  // 1. Resolver entitlement
  const { data: entitlementData, error: entitlementError } = await supabase
    .from("user_entitlements")
    .select("*")
    .eq("user_id", userId)
    .single();

  if (entitlementError && entitlementError.code !== "PGRST116") {
    throw new Error("No fue posible verificar tus permisos de suscripción. Por favor reintenta en unos instantes.");
  }

  let planKey: PlanKey = "free";
  if (entitlementData) {
    if (entitlementData.is_admin_override || entitlementData.plan_key === "admin") {
      planKey = "admin";
    } else if (entitlementData.plan_key === "profea_plus" && entitlementData.status === "active") {
      planKey = "profea_plus";
    }
  }
  const limits = PLAN_LIMITS[planKey];

  // 2. Clasificar tarea
  const baseTaskDef = getTaskDefinition(operationType);
  const taskDef = { ...baseTaskDef };
  
  if (input.mode) {
    const modeMultiplier = getAiModeWeight(input.mode);
    taskDef.weight = Math.max(1, Math.round(taskDef.weight * modeMultiplier));
    
    // Solo permitimos escalar el tier si no era ya heavy y el usuario eligió completo/avanzado
    const suggestedTier = getSuggestedTier(input.mode);
    if (suggestedTier === "advanced" && !taskDef.isHeavy) {
      taskDef.defaultTier = "advanced";
    }
  }

  // 3. Verificar cooldown para tareas pesadas
  if (taskDef.isHeavy) {
    const { data: cooldownData, error: cooldownError } = await supabase
      .from("feature_cooldowns")
      .select("*")
      .eq("user_id", userId)
      .eq("feature_key", taskDef.taskClass)
      .gte("cooldown_until", new Date().toISOString())
      .single();

    if (cooldownError && cooldownError.code !== "PGRST116") {
      throw new Error("No fue posible verificar la disponibilidad de funciones avanzadas. Por favor reintenta en unos instantes.");
    }

    if (cooldownData) {
      throw new Error("Esta función usa IA avanzada y estará disponible nuevamente en unas horas.");
    }
  }

  // 4. Calcular uso reciente
  const startOfDay = getStartOfDay();
  const startOfWeek = getStartOfWeek();

  const { data: eventsData, error: eventsError } = await supabase
    .from("ai_usage_events")
    .select("applied_tier, task_weight, created_at, task_class")
    .eq("user_id", userId)
    .gte("created_at", startOfWeek);

  if (eventsError) {
    throw new Error("No fue posible verificar tu uso disponible en este momento. Por favor reintenta en unos instantes.");
  }

  const usage = {
    advanced: { daily: 0, weekly: 0 },
    standard: { daily: 0, weekly: 0 },
    basic: { daily: 0, weekly: 0 },
    heavy: { daily: 0, weekly: 0 },
  };

  if (eventsData) {
    for (const ev of eventsData) {
      const isToday = ev.created_at >= startOfDay;
      const tier = ev.applied_tier as ModelTier;
      
      if (usage[tier]) {
        usage[tier].weekly += ev.task_weight;
        if (isToday) usage[tier].daily += ev.task_weight;
      }
      
      // Contar tareas pesadas por separado si clasifican como tal
      const evTaskDef = Object.values(TASK_MAPPING).find(t => t.taskClass === ev.task_class);
      if (evTaskDef?.isHeavy) {
        usage.heavy.weekly += ev.task_weight;
        if (isToday) usage.heavy.daily += ev.task_weight;
      }
    }
  }

  // 5. Verificar límites y decidir tier
  let appliedTier = taskDef.defaultTier;
  let isDegraded = false;
  let isBlocked = false;
  let blockReason = "";

  const checkLimit = (tier: ModelTier) => {
    return usage[tier].daily + taskDef.weight <= limits[tier].daily && 
           usage[tier].weekly + taskDef.weight <= limits[tier].weekly;
  };

  const checkHeavyLimit = () => {
    return usage.heavy.daily + taskDef.weight <= limits.heavy.daily &&
           usage.heavy.weekly + taskDef.weight <= limits.heavy.weekly;
  };

  if (taskDef.isHeavy && !checkHeavyLimit()) {
    isBlocked = true;
    blockReason = "HEAVY_LIMIT_REACHED";
  } else if (!checkLimit(taskDef.defaultTier)) {
    // Intentar degradar
    if (taskDef.defaultTier === "advanced" && !taskDef.isHeavy) {
      if (checkLimit("standard")) {
        appliedTier = "standard";
        isDegraded = true;
      } else if (checkLimit("basic")) {
        appliedTier = "basic";
        isDegraded = true;
      } else {
        isBlocked = true;
        blockReason = "ALL_TIERS_EXHAUSTED";
      }
    } else {
      isBlocked = true;
      blockReason = `${taskDef.defaultTier.toUpperCase()}_LIMIT_REACHED`;
    }
  }

  // 6. Activar cooldown si es tarea pesada y agotó el tier
  if (isBlocked && taskDef.isHeavy) {
    const cooldownHours = 4;
    const cooldownUntil = new Date();
    cooldownUntil.setHours(cooldownUntil.getHours() + cooldownHours);

    await supabase.from("feature_cooldowns").upsert({
      user_id: userId,
      feature_key: taskDef.taskClass,
      reason: "heavy_limit_reached",
      cooldown_until: cooldownUntil.toISOString()
    }, { onConflict: "user_id, feature_key" });

    throw new Error("Esta función usa IA avanzada y estará disponible nuevamente en unas horas.");
  }

  if (isBlocked) {
    // Si llegamos aquí y es bloqueado por uso (no pesado)
    const { error: blockInsertError } = await supabase.from("ai_usage_events").insert({
      user_id: userId,
      operation: operationType,
      task_class: taskDef.taskClass,
      model_tier: taskDef.defaultTier,
      requested_tier: taskDef.defaultTier,
      applied_tier: appliedTier,
      task_weight: taskDef.weight,
      was_degraded: isDegraded,
      was_blocked: true,
      block_reason: blockReason,
    });
    if (blockInsertError) console.warn("Failed to log blocked event:", blockInsertError.message);

    throw new Error("Alcanzaste el límite de IA avanzada por ahora. Puedes seguir usando funciones simples con IA estándar.");
  }

  // 7. Ejecutar IA
  console.info(`[profea-usage] Ejecutando: ${operationType} | Tier: ${appliedTier} | Degraded: ${isDegraded}`);
  
  let result: T;
  try {
    result = await execute();
  } catch (error) {
    // Si el proveedor de IA falla (ej. 429), registramos un evento con peso 0 para tener observabilidad sin afectar el saldo
    const errorMessage = error instanceof Error ? error.message : String(error);
    const { error: logError } = await supabase.from("ai_usage_events").insert({
      user_id: userId,
      operation: operationType,
      task_class: taskDef.taskClass,
      model_tier: taskDef.defaultTier,
      requested_tier: taskDef.defaultTier,
      applied_tier: appliedTier,
      task_weight: 0,
      was_degraded: isDegraded,
      was_blocked: true,
      block_reason: "AI_PROVIDER_ERROR: " + errorMessage.substring(0, 100),
    });
    if (logError) console.warn("Failed to log AI provider error event:", logError.message);
    throw error;
  }

  // 8. Registrar evento exitoso (y legacy por compatibilidad dashboard)
  const { error: usageInsertError } = await supabase.from("ai_usage_events").insert({
    user_id: userId,
    operation: operationType,
    task_class: taskDef.taskClass,
    model_tier: taskDef.defaultTier,
    requested_tier: taskDef.defaultTier,
    applied_tier: appliedTier,
    task_weight: taskDef.weight,
    was_degraded: isDegraded,
    was_blocked: false,
  });
  if (usageInsertError) console.warn("Failed to log usage event:", usageInsertError.message);

  try {
    await legacyRecordUsageEvent(userId, legacyEventType, 1);
  } catch (err) {
    console.warn("[profea-usage] Failed legacy event record:", err);
  }

  return {
    result,
    credits: {
      engine: "profea_plus_bridge",
      reservationId: `usage-${Date.now()}`,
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
