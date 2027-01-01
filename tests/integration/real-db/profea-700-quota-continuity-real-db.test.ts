import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { Client } from "pg";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

/**
 * PROFEA-700 (COM-01): con el cupo avanzado agotado, las tareas simples siguen con el nivel economico
 * y las pesadas quedan bloqueadas con espera. Contra la funcion real en una base local desechable.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DATABASE_URL = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

describe("PROFEA-700: continuidad al agotar el cupo avanzado", () => {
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

  /** Docente Profe A+ con los 50 usos del dia del modelo principal ya gastados. */
  async function exhaustedTeacher(): Promise<string> {
    const email = `p700-${crypto.randomUUID()}@example.com`;
    const created = await admin.auth.admin.createUser({ email, password: "Password123!", email_confirm: true });
    const id = created.data.user!.id;
    const res = await admin
      .from("user_entitlements")
      .upsert({ user_id: id, plan_key: "profea_plus", status: "active" }, { onConflict: "user_id" });
    if (res.error) throw res.error;
    await pg.query(
      `INSERT INTO public.ai_usage_events
         (user_id, idempotency_key, operation, task_class, model_tier, requested_tier, applied_tier, task_weight, status)
       VALUES ($1, $2, 'seed', 'generic', 'advanced', 'advanced', 'advanced', 50, 'consumed')`,
      [id, crypto.randomUUID()],
    );
    return id;
  }

  async function reserve(userId: string, heavy: boolean) {
    const { data, error } = await admin.rpc("profea_check_and_reserve_ai_usage", {
      p_user_id: userId,
      p_idempotency_key: crypto.randomUUID(),
      p_operation: heavy ? "monthly planning" : "generate_message_short",
      p_task_class: heavy ? "heavy_planning_monthly" : "generic",
      p_requested_tier: heavy ? "advanced" : "standard",
      p_task_weight: 1,
      p_is_heavy: heavy,
      p_metadata: {},
    });
    if (error) throw error;
    return data as { allowed: boolean; applied_tier?: string; is_degraded?: boolean; reason?: string };
  }

  test("la tarea simple sigue con el nivel economico y la pesada queda bloqueada con espera", async () => {
    const id = await exhaustedTeacher();

    expect(await reserve(id, false)).toMatchObject({ allowed: true, applied_tier: "basic", is_degraded: true });
    expect(await reserve(id, true)).toMatchObject({ allowed: false, reason: "ALL_TIERS_EXHAUSTED" });

    const cooldown = await pg.query(
      `SELECT cooldown_until > now() + interval '3 hours' AS waiting
         FROM public.feature_cooldowns WHERE user_id = $1 AND feature_key = 'heavy_planning_monthly'`,
      [id],
    );
    expect(cooldown.rows).toEqual([{ waiting: true }]);

    expect(await reserve(id, true)).toMatchObject({ allowed: false, reason: "HEAVY_COOLDOWN_ACTIVE" });
    // La espera de la pesada no detiene las simples.
    expect(await reserve(id, false)).toMatchObject({ allowed: true, applied_tier: "basic" });
  });
});
