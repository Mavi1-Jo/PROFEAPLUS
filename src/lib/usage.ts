import { createClient } from "@/lib/supabase/server";
import { getCurrentMonthWindow, getPlanLimits, PlanType } from "./plans";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

export async function getMonthlyUsage(userId: string): Promise<number> {
  const supabase = await createClient();
  const { start, end } = getCurrentMonthWindow();

  const { data, error } = await supabase
    .from("usage_events")
    .select("units")
    .eq("user_id", userId)
    .gte("created_at", start.toISOString())
    .lte("created_at", end.toISOString());

  if (error) {
    console.error("Error fetching usage:", safeErrorInfo(error));
    return 0;
  }

  return (data || []).reduce((sum, row) => sum + (row.units || 1), 0);
}

export async function assertWithinPlanLimit(
  userId: string,
  _eventType: string,
  units = 1
): Promise<boolean> {
  const supabase = await createClient();

  // Get user's current plan
  const { data: profile } = await supabase
    .from("profiles")
    .select("plan")
    .eq("user_id", userId)
    .single();

  const plan = (profile?.plan || "free") as PlanType;
  const { limit } = getPlanLimits(plan);

  // Get current month usage
  const used = await getMonthlyUsage(userId);

  return (used + units) <= limit;
}

// Verifica el límite y lanza si fue superado. Llamar ANTES de invocar la IA.
export async function consumeUsageOrThrow(
  userId: string,
  eventType: string,
  units = 1
): Promise<void> {
  const withinLimit = await assertWithinPlanLimit(userId, eventType, units);
  if (!withinLimit) {
    throw new Error(
      "Has alcanzado el límite de uso de IA de tu plan. Puedes esperar al próximo ciclo o mejorar tu plan."
    );
  }
}

// Registra el consumo real. Llamar solo DESPUÉS de que la generación IA fue exitosa.
export async function recordUsageEvent(
  userId: string,
  eventType: string,
  units = 1,
  meta?: Record<string, unknown>
): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("usage_events")
    .insert({ user_id: userId, event_type: eventType, units, ...(meta ? { meta } : {}) });
  if (error) {
    console.error("[usage] Error registrando evento:", safeErrorInfo(error));
  }
}
