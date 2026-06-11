"use server";

import { requireAdmin } from "@/lib/admin-access";
import { createServiceClient } from "@/lib/supabase/service";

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

export async function getAdminUsageDashboardData() {
  await requireAdmin();
  const supabase = createServiceClient();

  try {
    // Basic verification that the tables exist
    const { error: testError } = await supabase.from("ai_usage_events").select("id").limit(1);
    if (testError) {
      throw new Error("Tables not migrated");
    }

    const now = new Date();
    const ago24h = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
    const ago7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const ago30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

    // 1. Resumen general
    const { count: total24h } = await supabase.from("ai_usage_events").select("*", { count: "exact", head: true }).gte("created_at", ago24h);
    const { count: total7d } = await supabase.from("ai_usage_events").select("*", { count: "exact", head: true }).gte("created_at", ago7d);
    const { count: total30d } = await supabase.from("ai_usage_events").select("*", { count: "exact", head: true }).gte("created_at", ago30d);
    
    const { count: blocked7d } = await supabase.from("ai_usage_events").select("*", { count: "exact", head: true }).gte("created_at", ago7d).eq("was_blocked", true);
    const { count: degraded7d } = await supabase.from("ai_usage_events").select("*", { count: "exact", head: true }).gte("created_at", ago7d).eq("was_degraded", true);
    const allowed7d = (total7d || 0) - (blocked7d || 0);

    const { count: activeCooldowns } = await supabase.from("feature_cooldowns").select("*", { count: "exact", head: true }).gt("cooldown_until", now.toISOString());

    // Para usuarios únicos en 7 días, traemos la data y la contamos en memoria para no armar una query compleja de SQL
    const { data: users7d } = await supabase.from("ai_usage_events").select("user_id").gte("created_at", ago7d);
    const uniqueUsersSet = new Set((users7d || []).map((u) => u.user_id));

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

    // 2. Uso por task_class (ultimos 7 dias)
    const { data: events7d } = await supabase.from("ai_usage_events").select("task_class, was_blocked, was_degraded, operation, model_tier").gte("created_at", ago7d);
    
    const taskClassMap = new Map<string, TaskClassUsage>();
    const operationMap = new Map<string, OperationUsage>();
    const tierMap = new Map<string, TierUsage>();

    if (events7d) {
      for (const ev of events7d) {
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

    // 3. Cooldowns activos
    const { data: cooldownsRaw } = await supabase
      .from("feature_cooldowns")
      .select("user_id, feature_key, reason, cooldown_until, created_at")
      .gt("cooldown_until", now.toISOString())
      .order("cooldown_until", { ascending: false })
      .limit(20);

    const activeCooldownsList: ActiveCooldown[] = (cooldownsRaw || []).map(c => ({
      featureKey: c.feature_key,
      reason: c.reason || "",
      cooldownUntil: c.cooldown_until,
      createdAt: c.created_at,
      userId: `user_****${c.user_id.slice(-4)}`
    }));

    // 4. Últimos eventos
    const { data: recentRaw } = await supabase
      .from("ai_usage_events")
      .select("id, operation, task_class, model_tier, requested_tier, applied_tier, task_weight, was_degraded, was_blocked, block_reason, created_at")
      .order("created_at", { ascending: false })
      .limit(20);

    const recentEvents: RecentEvent[] = recentRaw || [];

    return {
      success: true,
      summary,
      taskClassUsage,
      operationUsage,
      tierUsage,
      activeCooldownsList,
      recentEvents
    };

  } catch (error) {
    console.error("[Admin Usage Dashboard Error]", error);
    return {
      success: false,
      error: "El panel de uso todavía no está disponible en este entorno. Verifica que la migración de usage limits esté aplicada."
    };
  }
}
