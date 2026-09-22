import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client } from "pg";

const DB_URL =
  process.env.DATABASE_URL ||
  "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

describe("P2-03 Country Pack Registry Real DB & Security Tests", () => {
  let client: Client;
  const testTeacherId = "00000000-0000-0000-0003-0000000000c1";
  const otherTeacherId = "00000000-0000-0000-0003-0000000000c2";

  beforeAll(async () => {
    client = new Client({ connectionString: DB_URL });
    await client.connect();

    // Ensure clean state for test users in auth.users & profiles
    await client.query("DELETE FROM public.profiles WHERE user_id IN ($1, $2);", [testTeacherId, otherTeacherId]);
    await client.query("DELETE FROM auth.users WHERE id IN ($1, $2);", [testTeacherId, otherTeacherId]);

    // Insert test users into auth.users
    await client.query(`
      INSERT INTO auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
      VALUES 
        ($1, 'teacher.p2.pack1@profea.cl', '{"provider":"email"}', '{"role":"teacher"}', 'authenticated', 'authenticated'),
        ($2, 'teacher.p2.pack2@profea.cl', '{"provider":"email"}', '{"role":"teacher"}', 'authenticated', 'authenticated')
      ON CONFLICT (id) DO NOTHING;
    `, [testTeacherId, otherTeacherId]);
  });

  afterAll(async () => {
    try {
      await client.query("DELETE FROM public.profiles WHERE user_id IN ($1, $2);", [testTeacherId, otherTeacherId]);
      await client.query("DELETE FROM auth.users WHERE id IN ($1, $2);", [testTeacherId, otherTeacherId]);
      await client.end();
    } catch {
      // ignore
    }
  });

  it("verifies ai_country_registry contains Chile GA and Pilot regional frameworks", async () => {
    const res = await client.query(`
      SELECT country_code, name, status, default_locale, currency
      FROM public.ai_country_registry
      WHERE country_code IN ('CL', 'MX', 'CO', 'PE', 'AR')
      ORDER BY country_code;
    `);

    expect(res.rows.length).toBe(5);

    const chile = res.rows.find((r) => r.country_code === "CL");
    expect(chile?.status).toBe("ACTIVE");
    expect(chile?.currency).toBe("CLP");

    const pilots = res.rows.filter((r) => r.country_code !== "CL");
    expect(pilots.length).toBe(4);
    pilots.forEach((p) => {
      expect(p.status).toBe("PILOT");
      expect(p.currency).toBeTruthy();
    });
  });

  it("creates teacher profile with default Chile country code", async () => {
    await client.query(`
      INSERT INTO public.profiles (user_id, display_name, country_code, country_source)
      VALUES ($1, 'Profe Test', 'CL', 'unconfirmed')
      ON CONFLICT (user_id) DO UPDATE
      SET country_code = 'CL', country_source = 'unconfirmed', country_confirmed_at = NULL;
    `, [testTeacherId]);

    const res = await client.query(`
      SELECT country_code, country_source, country_confirmed_at
      FROM public.profiles
      WHERE user_id = $1;
    `, [testTeacherId]);

    expect(res.rows[0].country_code).toBe("CL");
    expect(res.rows[0].country_source).toBe("unconfirmed");
    expect(res.rows[0].country_confirmed_at).toBeNull();
  });

  it("updates teacher profile to supported pilot country with user_confirmed source", async () => {
    await client.query(`
      UPDATE public.profiles
      SET 
        country_code = 'MX',
        country_source = 'user_confirmed',
        country_confirmed_at = now()
      WHERE user_id = $1;
    `, [testTeacherId]);

    const res = await client.query(`
      SELECT country_code, country_source, country_confirmed_at
      FROM public.profiles
      WHERE user_id = $1;
    `, [testTeacherId]);

    expect(res.rows[0].country_code).toBe("MX");
    expect(res.rows[0].country_source).toBe("user_confirmed");
    expect(res.rows[0].country_confirmed_at).not.toBeNull();
  });

  it("enforces foreign key constraint rejecting non-registered country codes", async () => {
    let errorCaught = false;
    try {
      await client.query(`
        UPDATE public.profiles
        SET country_code = 'XX'
        WHERE user_id = $1;
      `, [testTeacherId]);
    } catch (err: unknown) {
      errorCaught = true;
      expect((err as { message: string }).message).toMatch(/foreign key|violates foreign key constraint/i);
    }
    expect(errorCaught).toBe(true);
  });

  it("enforces check constraint on country_source", async () => {
    let errorCaught = false;
    try {
      await client.query(`
        UPDATE public.profiles
        SET country_source = 'invalid_arbitrary_source'
        WHERE user_id = $1;
      `, [testTeacherId]);
    } catch (err: unknown) {
      errorCaught = true;
      expect((err as { message: string }).message).toMatch(/check constraint|violates check constraint/i);
    }
    expect(errorCaught).toBe(true);
  });

  it("proves RLS protects profile updates from cross-tenant impersonation", async () => {
    // Attempt updating teacher 1's profile while impersonating teacher 2
    await client.query("BEGIN;");
    await client.query(`SET LOCAL "request.jwt.claim.sub" = '${otherTeacherId}';`);
    await client.query(`SET LOCAL "request.jwt.claim.role" = 'authenticated';`);
    await client.query("SET LOCAL ROLE authenticated;");

    const updateRes = await client.query(`
      UPDATE public.profiles
      SET country_code = 'PE'
      WHERE user_id = $1;
    `, [testTeacherId]);

    // RLS will ensure 0 rows are updated because auth.uid() != user_id
    expect(updateRes.rowCount).toBe(0);

    await client.query("ROLLBACK;");

    // Verify original country_code remains intact as 'MX'
    const checkRes = await client.query(`
      SELECT country_code FROM public.profiles WHERE user_id = $1;
    `, [testTeacherId]);
    expect(checkRes.rows[0].country_code).toBe("MX");
  });
});
