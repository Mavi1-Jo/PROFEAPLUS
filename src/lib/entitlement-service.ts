import { createServiceClient } from "@/lib/supabase/service";
import { startOfMonth, endOfMonth } from "date-fns";

export type PlanKey = "free" | "profea_plus" | "admin";

export const FREE_RESOURCE_LIMITS = {
  courses: 1,
  students: 30,
  monthly_plannings: 1,
  weekly_plannings: 2,
  test_preparations: 2,
  evaluations: 2,
  exports: 5,
  active_share_links: 5,
  history_retention_days: 30,
} as const;

export type LimitedResource = keyof typeof FREE_RESOURCE_LIMITS;

export async function getUserPlan(userId: string): Promise<PlanKey> {
  if (!userId) return "free";
  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from("user_entitlements")
    .select("plan_key, status, is_admin_override")
    .eq("user_id", userId)
    .single();

  if (error || !data) return "free";
  if (data.is_admin_override || data.plan_key === "admin") return "admin";
  if (data.plan_key === "profea_plus" && data.status === "active") return "profea_plus";
  return "free";
}

export async function checkResourceLimit(
  userId: string,
  resource: LimitedResource
): Promise<{
  allowed: boolean;
  currentCount: number;
  maxAllowed: number | null;
  message?: string;
}> {
  if (!userId) {
    throw new Error("Usuario no autenticado para verificar límites.");
  }

  const plan = await getUserPlan(userId);
  if (plan === "profea_plus" || plan === "admin") {
    return { allowed: true, currentCount: 0, maxAllowed: null };
  }

  const maxAllowed = FREE_RESOURCE_LIMITS[resource];
  const supabase = createServiceClient();
  let currentCount = 0;

  const now = new Date();
  const monthStart = startOfMonth(now).toISOString();
  const monthEnd = endOfMonth(now).toISOString();
  const nowIso = now.toISOString();

  switch (resource) {
    case "courses": {
      const { count, error } = await supabase
        .from("courses")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);
      if (error) throw new Error("No fue posible verificar el límite de cursos.");
      currentCount = count ?? 0;
      break;
    }
    case "students": {
      const { count, error } = await supabase
        .from("students")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);
      if (error) throw new Error("No fue posible verificar el límite de alumnos.");
      currentCount = count ?? 0;
      break;
    }
    case "monthly_plannings": {
      const { count, error } = await supabase
        .from("monthly_plans")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("created_at", monthStart)
        .lte("created_at", monthEnd);
      if (error) throw new Error("No fue posible verificar el límite de planificaciones mensuales.");
      currentCount = count ?? 0;
      break;
    }
    case "weekly_plannings": {
      const { count, error } = await supabase
        .from("monthly_plan_weeks")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .in("status", ["generated", "in_use", "completed", "generating"])
        .gte("created_at", monthStart)
        .lte("created_at", monthEnd);
      if (error) throw new Error("No fue posible verificar el límite de planificaciones semanales.");
      currentCount = count ?? 0;
      break;
    }
    case "test_preparations": {
      const { count, error } = await supabase
        .from("test_prep_documents")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("created_at", monthStart)
        .lte("created_at", monthEnd);
      if (error) throw new Error("No fue posible verificar el límite de preparaciones de pruebas.");
      currentCount = count ?? 0;
      break;
    }
    case "evaluations": {
      const { count, error } = await supabase
        .from("evaluations")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("created_at", monthStart)
        .lte("created_at", monthEnd);
      if (error) throw new Error("No fue posible verificar el límite de evaluaciones.");
      currentCount = count ?? 0;
      break;
    }
    case "exports": {
      const { count, error } = await supabase
        .from("ai_usage_events")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("operation", "export_document")
        .gte("created_at", monthStart)
        .lte("created_at", monthEnd);
      if (error) throw new Error("No fue posible verificar el límite de exportaciones.");
      currentCount = count ?? 0;
      break;
    }
    case "active_share_links": {
      const { count, error } = await supabase
        .from("test_prep_share_links")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .is("revoked_at", null)
        .or(`expires_at.is.null,expires_at.gt.${nowIso}`);
      if (error) throw new Error("No fue posible verificar el límite de enlaces compartidos.");
      currentCount = count ?? 0;
      break;
    }
    case "history_retention_days": {
      return { allowed: true, currentCount: 0, maxAllowed: 30 };
    }
  }

  const allowed = currentCount < maxAllowed;
  const resourceNames: Record<LimitedResource, string> = {
    courses: "cursos",
    students: "alumnos",
    monthly_plannings: "planificaciones mensuales",
    weekly_plannings: "planificaciones semanales",
    test_preparations: "preparaciones de pruebas",
    evaluations: "evaluaciones",
    exports: "exportaciones",
    active_share_links: "enlaces compartidos activos",
    history_retention_days: "días de historial",
  };

  const message = allowed
    ? undefined
    : `Alcanzaste el límite de ${resourceNames[resource]} del plan Gratis (${currentCount}/${maxAllowed}). Suscríbete a Profe A+ para acceso ilimitado.`;

  return { allowed, currentCount, maxAllowed, message };
}

export async function assertResourceWithinLimit(
  userId: string,
  resource: LimitedResource
): Promise<void> {
  const check = await checkResourceLimit(userId, resource);
  if (!check.allowed) {
    throw new Error(check.message ?? "Límite del plan Gratis alcanzado.");
  }
}
