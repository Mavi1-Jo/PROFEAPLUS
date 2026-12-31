import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { Client } from "pg";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

/**
 * PROFEA-661: cupos de Profe A+ (decisión del Owner, 2026-12-31): 150 usos por semana y 50 por día
 * del modelo principal, 150 por semana del modelo económico, planificación y pruebas cuentan 3 usos.
 * Gratis no cambia.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DATABASE_URL = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

describe("PROFEA-661: cupos por plan", () => {
  let pg: Client;
  let admin: SupabaseClient;

  beforeAll(async () => {
    pg = new Client({ connectionString: DATABASE_URL });
    await pg.connect();
    admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  });

  afterAll(async () => {
    await pg.end();
  });

  async function teacher(plan: "free" | "profea_plus"): Promise<string> {
    const email = `p661-${crypto.randomUUID()}@example.com`;
    const created = await admin.auth.admin.createUser({ email, password: "Password123!", email_confirm: true });
    const id = created.data.user!.id;
    const res = await admin
      .from("user_entitlements")
      .upsert({ user_id: id, plan_key: plan, status: "active" }, { onConflict: "user_id" });
    if (res.error) throw res.error;
    return id;
  }

  /** Usos previos de hoy (o de antes, dentro de la semana) sumando `units` en un nivel. */
  async function used(userId: string, tier: "advanced" | "standard" | "basic", units: number, today = true) {
    const createdAt = today ? "now()" : "date_trunc('week', now())";
    await pg.query(
      `INSERT INTO public.ai_usage_events
         (user_id, idempotency_key, operation, task_class, model_tier, requested_tier, applied_tier, task_weight, status, created_at)
       VALUES ($1, $2, 'seed', 'generic', $3, $3, $3, $4, 'consumed', ${createdAt})`,
      [userId, crypto.randomUUID(), tier, units],
    );
  }

  async function reserve(
    userId: string,
    operation: string,
    opts: { tier?: string; weight?: number; modeWeight?: number } = {},
  ) {
    const { data, error } = await admin.rpc("profea_check_and_reserve_ai_usage", {
      p_user_id: userId,
      p_idempotency_key: crypto.randomUUID(),
      p_operation: operation,
      p_task_class: "generic",
      p_requested_tier: opts.tier ?? "standard",
      p_task_weight: opts.weight ?? 1,
      p_is_heavy: false,
      p_metadata: { internal_mode_weight: opts.modeWeight ?? 1 },
    });
    if (error) throw error;
    return data as { allowed: boolean; applied_tier: string; task_weight: number; is_degraded: boolean; reason?: string };
  }

  test("Profe A+: planificación y pruebas cuentan 3 usos; el resto cuenta 1", async () => {
    const id = await teacher("profea_plus");
    for (const op of [
      "monthly_planning_analyze_document",
      "monthly_planning_generate_week_materials",
      "monthly_planning_adjust_material",
      "test_prep_suggest_blueprint",
      "test_prep_generate_document",
    ]) {
      expect((await reserve(id, op)).task_weight, op).toBe(3);
    }
    expect((await reserve(id, "evaluations", { tier: "advanced", weight: 4 })).task_weight).toBe(1);
    expect((await reserve(id, "reports", { tier: "advanced", weight: 3 })).task_weight).toBe(1);
    expect((await reserve(id, "generate_message_short")).task_weight).toBe(1);
  });

  test("Profe A+: en modo Avanzado cada uso sigue contando el doble", async () => {
    const id = await teacher("profea_plus");
    expect((await reserve(id, "test_prep_generate_document", { weight: 2, modeWeight: 2 })).task_weight).toBe(6);
    expect((await reserve(id, "reports", { tier: "advanced", weight: 6, modeWeight: 2 })).task_weight).toBe(2);
  });

  test("Profe A+: 50 usos por día del modelo principal; después pasa al económico", async () => {
    const id = await teacher("profea_plus");
    await used(id, "advanced", 20);
    await used(id, "standard", 29);
    expect((await reserve(id, "evaluations", { tier: "advanced" })).applied_tier).toBe("advanced");
    const over = await reserve(id, "generate_message_short");
    expect(over).toMatchObject({ allowed: true, applied_tier: "basic", is_degraded: true });
  });

  test("Profe A+: 150 usos por semana del modelo principal, sumando avanzado y estándar", async () => {
    const id = await teacher("profea_plus");
    // Si la prueba corre un lunes, "inicio de semana" es hoy y el tope diario actúa antes: igual cae al económico.
    await used(id, "advanced", 75, false);
    await used(id, "standard", 75, false);
    expect((await reserve(id, "evaluations", { tier: "advanced" })).applied_tier).toBe("basic");
    expect((await reserve(id, "generate_message_short")).applied_tier).toBe("basic");
  });

  test("Profe A+: agotados también los 150 económicos, se bloquea", async () => {
    const id = await teacher("profea_plus");
    await used(id, "standard", 150, false);
    await used(id, "basic", 150, false);
    expect(await reserve(id, "generate_message_short")).toMatchObject({ allowed: false });
  });

  test("Gratis no cambia: la corrección sigue pesando 4 y la planificación 1", async () => {
    const id = await teacher("free");
    expect(await reserve(id, "evaluations", { tier: "advanced", weight: 4 })).toMatchObject({
      allowed: true,
      applied_tier: "standard",
      task_weight: 4,
    });
    expect((await reserve(id, "monthly_planning_generate_week_materials")).task_weight).toBe(1);
  });
});
