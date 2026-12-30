"use server";

import { requireAdmin } from "@/lib/admin-access";
import { createServiceClient } from "@/lib/supabase/service";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

export type AdminUsageSummary = {
  totalEvents24h: number;
  totalEvents7d: number;
  totalEvents30d: number;
  allowedEvents7d: number;
  blockedEvents7d: number;
  degradedEvents7d: number;
  activeCooldowns: number;
  uniqueUsers7d: number;
};

export type TaskClassUsage = {
  taskClass: string;
  total: number;
  blocked: number;
  degraded: number;
};

export type OperationUsage = {
  operation: string;
  total: number;
  blocked: number;
};

export type TierUsage = {
  modelTier: string;
  total: number;
};

export type ActiveCooldown = {
  featureKey: string;
  reason: string;
  cooldownUntil: string;
  createdAt: string;
  userId: string;
};

export type RecentEvent = {
  id: string;
  operation: string;
  task_class: string;
  model_tier: string;
  requested_tier: string;
  applied_tier: string;
  task_weight: number;
  was_degraded: boolean;
  was_blocked: boolean;
  block_reason: string | null;
  created_at: string;
};

export type AdminUsageFilters = {
  range?: "24h" | "7d" | "30d";
  state?: "all" | "allowed" | "blocked" | "degraded";
  taskClass?: string;
  operation?: string;
};

export type InternalAlert = {
  id: string;
  type: "warning" | "danger" | "info";
  title: string;
  description: string;
};

/** Una consulta fallida no es "sin uso": corta el panel en vez de contar cero. */
function known<T extends { error: unknown }>(result: T): T {
  if (result.error) throw result.error;
  return result;
}

type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

/**
 * PROFEA-481: la base entrega como máximo 1.000 filas por consulta. Se pide por tramos ordenados por
 * `key` hasta que no quede nada; si la última clave no avanza, se detiene.
 */
async function readAll<T>(key: keyof T, page: (after: string | null) => Page<T>): Promise<T[]> {
  const rows: T[] = [];
  let after: string | null = null;
  for (;;) {
    const result: { data: T[] | null; error: unknown } = known(await page(after));
    const data = result.data;
    if (!data?.length) return rows;
    const last: string = String(data[data.length - 1][key] ?? "");
    if (after !== null && last <= after) return rows;
    rows.push(...data);
    after = last;
  }
}

export async function getAdminUsageDashboardData(filters?: AdminUsageFilters) {
  await requireAdmin();
  const supabase = createServiceClient();

  try {
    // Basic verification that the tables exist
    const { error: testError } = await supabase.from("ai_usage_events").select("id").limit(1);
    if (testError) {
      throw new Error("Tables not migrated");
    }

    const now = new Date();
    
    // Determine range
    let rangeDays = 7;
    if (filters?.range === "24h") rangeDays = 1;
    if (filters?.range === "30d") rangeDays = 30;
    
    const startDate = new Date(now.getTime() - rangeDays * 24 * 60 * 60 * 1000).toISOString();
    const ago24h = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
    const ago7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const ago30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

    // 1. Resumen general
    const { count: total24h } = known(await supabase.from("ai_usage_events").select("*", { count: "exact", head: true }).gte("created_at", ago24h));
    const { count: total7d } = known(await supabase.from("ai_usage_events").select("*", { count: "exact", head: true }).gte("created_at", ago7d));
    const { count: total30d } = known(await supabase.from("ai_usage_events").select("*", { count: "exact", head: true }).gte("created_at", ago30d));
    
    const { count: blocked7d } = known(await supabase.from("ai_usage_events").select("*", { count: "exact", head: true }).gte("created_at", ago7d).eq("was_blocked", true));
    const { count: degraded7d } = known(await supabase.from("ai_usage_events").select("*", { count: "exact", head: true }).gte("created_at", ago7d).eq("was_degraded", true));
    const allowed7d = (total7d || 0) - (blocked7d || 0);

    const { count: activeCooldowns } = known(await supabase.from("feature_cooldowns").select("*", { count: "exact", head: true }).gt("cooldown_until", now.toISOString()));

    // Para usuarios únicos en 7 días, traemos la data y la contamos en memoria para no armar una query compleja de SQL
    // Al avanzar por user_id se saltan los eventos repetidos del último usuario de cada tramo.
    const users7d = await readAll<{ user_id: string }>("user_id", (after) => {
      const query = supabase.from("ai_usage_events").select("user_id").gte("created_at", ago7d).order("user_id").limit(1000);
      return after === null ? query : query.gt("user_id", after);
    });
    const uniqueUsersSet = new Set(users7d.map((u) => u.user_id));

    const summary: AdminUsageSummary = {
      totalEvents24h: total24h || 0,
      totalEvents7d: total7d || 0,
      totalEvents30d: total30d || 0,
      allowedEvents7d: allowed7d,
      blockedEvents7d: blocked7d || 0,
      degradedEvents7d: degraded7d || 0,
      activeCooldowns: activeCooldowns || 0,
      uniqueUsers7d: uniqueUsersSet.size,
    };

    // 2. Uso por task_class (ultimos 7 dias para resumen estático, o según rango para filtrar)
    type RangeEvent = { id: string; task_class: string | null; was_blocked: boolean | null; was_degraded: boolean | null; operation: string | null; model_tier: string | null; block_reason: string | null };
    const eventsRange = await readAll<RangeEvent>("id", (after) => {
      const query = supabase.from("ai_usage_events").select("task_class, was_blocked, was_degraded, operation, model_tier, task_weight, block_reason, id").gte("created_at", startDate).order("id").limit(1000);
      return after === null ? query : query.gt("id", after);
    });
    
    const taskClassMap = new Map<string, TaskClassUsage>();
    const operationMap = new Map<string, OperationUsage>();
    const tierMap = new Map<string, TierUsage>();
    
    let heavyCount = 0;
    let providerErrorCount = 0;

    {
      for (const ev of eventsRange) {
        if (ev.task_class === "heavy") heavyCount++;
        if (ev.was_blocked && ev.block_reason && (ev.block_reason.toLowerCase().includes("provider") || ev.block_reason.toLowerCase().includes("rate limit"))) {
           providerErrorCount++;
        }

        // Task Class
        const tc = ev.task_class || "unknown";
        if (!taskClassMap.has(tc)) taskClassMap.set(tc, { taskClass: tc, total: 0, blocked: 0, degraded: 0 });
        const tcv = taskClassMap.get(tc)!;
        tcv.total++;
        if (ev.was_blocked) tcv.blocked++;
        if (ev.was_degraded) tcv.degraded++;

        // Operation
        const op = ev.operation || "unknown";
        if (!operationMap.has(op)) operationMap.set(op, { operation: op, total: 0, blocked: 0 });
        const opv = operationMap.get(op)!;
        opv.total++;
        if (ev.was_blocked) opv.blocked++;

        // Model Tier
        const mt = ev.model_tier || "unknown";
        if (!tierMap.has(mt)) tierMap.set(mt, { modelTier: mt, total: 0 });
        tierMap.get(mt)!.total++;
      }
    }

    const taskClassUsage = Array.from(taskClassMap.values()).sort((a, b) => b.total - a.total);
    const operationUsage = Array.from(operationMap.values()).sort((a, b) => b.total - a.total).slice(0, 10);
    const tierUsage = Array.from(tierMap.values()).sort((a, b) => b.total - a.total);

    // Listas únicas para selectores
    const availableTaskClasses = Array.from(taskClassMap.keys()).sort();
    const availableOperations = Array.from(operationMap.keys()).sort();

    // 3. Cooldowns activos
    const { data: cooldownsRaw } = known(await supabase
      .from("feature_cooldowns")
      .select("user_id, feature_key, reason, cooldown_until, created_at")
      .gt("cooldown_until", now.toISOString())
      .order("cooldown_until", { ascending: false })
      .limit(20));

    const activeCooldownsList: ActiveCooldown[] = (cooldownsRaw || []).map(c => ({
      featureKey: c.feature_key,
      reason: c.reason || "",
      cooldownUntil: c.cooldown_until,
      createdAt: c.created_at,
      userId: `user_****${c.user_id.slice(-4)}`
    }));

    // 4. Últimos eventos con filtros
    let query = supabase
      .from("ai_usage_events")
      .select("id, operation, task_class, model_tier, requested_tier, applied_tier, task_weight, was_degraded, was_blocked, block_reason, created_at, user_id")
      .gte("created_at", startDate)
      .order("created_at", { ascending: false })
      .limit(50);
      
    if (filters?.state === "allowed") query = query.eq("was_blocked", false);
    if (filters?.state === "blocked") query = query.eq("was_blocked", true);
    if (filters?.state === "degraded") query = query.eq("was_degraded", true);
    if (filters?.taskClass && filters.taskClass !== "all") query = query.eq("task_class", filters.taskClass);
    if (filters?.operation && filters.operation !== "all") query = query.eq("operation", filters.operation);

    const { data: recentRaw } = known(await query);

    const recentEvents: (RecentEvent & { masked_user: string })[] = (recentRaw || []).map(r => ({
      id: r.id,
      operation: r.operation || "",
      task_class: r.task_class || "",
      model_tier: r.model_tier || "",
      requested_tier: r.requested_tier || "",
      applied_tier: r.applied_tier || "",
      task_weight: r.task_weight || 0,
      was_degraded: r.was_degraded || false,
      was_blocked: r.was_blocked || false,
      block_reason: r.block_reason,
      created_at: r.created_at || "",
      masked_user: `user_****${r.user_id ? r.user_id.slice(-4) : '????'}`
    }));

    // 5. Alertas internas
    const alerts: InternalAlert[] = [];
    const eventsInRangeCount = eventsRange.length;
    
    if (eventsInRangeCount > 0) {
      const blockRate = (eventsRange.filter((ev) => ev.was_blocked).length / eventsInRangeCount) * 100;
      if (blockRate > 25) {
        alerts.push({ id: "high_blocks", type: "danger", title: "Alta tasa de bloqueos", description: `Más del 25% de los eventos están siendo bloqueados (${blockRate.toFixed(1)}%).` });
      }
      
      const degradeRate = (eventsRange.filter((ev) => ev.was_degraded).length / eventsInRangeCount) * 100;
      if (degradeRate > 30) {
        alerts.push({ id: "high_degrades", type: "warning", title: "Alta degradación", description: `Más del 30% de los eventos están siendo degradados a tiers inferiores (${degradeRate.toFixed(1)}%).` });
      }
      
      const heavyRate = (heavyCount / eventsInRangeCount) * 100;
      if (heavyRate > 20) {
        alerts.push({ id: "high_heavy", type: "info", title: "Uso heavy alto", description: `Más del 20% de las operaciones son de clase 'heavy' (${heavyRate.toFixed(1)}%).` });
      }
    }
    
    if (activeCooldownsList.length > 0) {
      alerts.push({ id: "active_cooldowns", type: "warning", title: "Cooldowns activos", description: `Hay ${activeCooldownsList.length} usuarios con límites temporales activos.` });
    }
    
    if (providerErrorCount > (eventsInRangeCount * 0.05)) { // more than 5% provider errors
       alerts.push({ id: "provider_instability", type: "danger", title: "Proveedor inestable", description: `Se han detectado múltiples bloqueos debido a rate limits o errores del proveedor de IA.` });
    }

    return {
      success: true,
      summary,
      taskClassUsage,
      operationUsage,
      tierUsage,
      activeCooldownsList,
      recentEvents,
      availableTaskClasses,
      availableOperations,
      alerts
    };

  } catch (error) {
    console.error("[Admin Usage Dashboard Error]", safeErrorInfo(error));
    return {
      success: false,
      error: "El panel de uso todavía no está disponible en este entorno. Verifica que la migración de usage limits esté aplicada."
    };
  }
}
