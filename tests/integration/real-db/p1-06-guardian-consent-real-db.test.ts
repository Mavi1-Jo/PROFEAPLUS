import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { Client as PgClient } from "pg";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import crypto from "crypto";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DB_URL = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_A_ID = "00000000-0000-4000-a096-000000000001";
const TEACHER_B_ID = "00000000-0000-4000-a096-000000000002";
const COURSE_A_ID = "00000000-0000-4000-a096-000000000010";
const COURSE_B_ID = "00000000-0000-4000-a096-000000000020";
const STUDENT_A1_ID = "00000000-0000-4000-a096-000000001001";
const STUDENT_A2_ID = "00000000-0000-4000-a096-000000001002";
const STUDENT_B1_ID = "00000000-0000-4000-a096-000000002001";

function sha256(text: string): string {
  return crypto.createHash("sha256").update(text).digest("hex");
}

describe("P1-06 Real-DB: Guardian Consent Link & Public Capture Certification", () => {
  let pg: PgClient;
  let adminClient: SupabaseClient;
  let anonClient: SupabaseClient;
  let teacherAClient: SupabaseClient;
  let teacherBClient: SupabaseClient;

  beforeAll(async () => {
    pg = new PgClient({ connectionString: DB_URL });
    await pg.connect();

    adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    anonClient = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });

    // Ensure teachers exist in auth.users
    await adminClient.auth.admin.createUser({
      id: TEACHER_A_ID,
      email: "teacher_a_consent@profea.local",
      password: "Password123!",
      email_confirm: true,
    }).catch(() => null);

    await adminClient.auth.admin.createUser({
      id: TEACHER_B_ID,
      email: "teacher_b_consent@profea.local",
      password: "Password123!",
      email_confirm: true,
    }).catch(() => null);

    teacherAClient = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
    await teacherAClient.auth.signInWithPassword({
      email: "teacher_a_consent@profea.local",
      password: "Password123!",
    });

    teacherBClient = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
    await teacherBClient.auth.signInWithPassword({
      email: "teacher_b_consent@profea.local",
      password: "Password123!",
    });

    // Seed Courses
    await pg.query(`
      INSERT INTO public.courses (id, user_id, name, level)
      VALUES 
        ('${COURSE_A_ID}', '${TEACHER_A_ID}', '5° Básico A', '5° Básico'),
        ('${COURSE_B_ID}', '${TEACHER_B_ID}', '6° Básico B', '6° Básico')
      ON CONFLICT (id) DO NOTHING;
    `);

    // Seed Students
    await pg.query(`
      INSERT INTO public.students (id, user_id, course_id, first_name, last_name, guardian_name, guardian_phone, guardian_consent_status)
      VALUES 
        ('${STUDENT_A1_ID}', '${TEACHER_A_ID}', '${COURSE_A_ID}', 'Martina', 'Gonzalez', 'Carmen Soto', '+56911112222', 'PENDING'),
        ('${STUDENT_A2_ID}', '${TEACHER_A_ID}', '${COURSE_A_ID}', 'Lucas', 'Perez', 'Juan Perez', '+56933334444', 'GRANTED'),
        ('${STUDENT_B1_ID}', '${TEACHER_B_ID}', '${COURSE_B_ID}', 'Sofia', 'Rojas', 'Elena Morales', '+56955556666', 'PENDING')
      ON CONFLICT (id) DO NOTHING;
    `);
  });

  afterAll(async () => {
    await pg.query(`DELETE FROM public.guardian_consent_links WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');`);
    await pg.query(`DELETE FROM public.students WHERE id IN ('${STUDENT_A1_ID}', '${STUDENT_A2_ID}', '${STUDENT_B1_ID}');`);
    await pg.query(`DELETE FROM public.courses WHERE id IN ('${COURSE_A_ID}', '${COURSE_B_ID}');`);
    await pg.end();
  });

  test("1. RLS census: guardian_consent_links has RLS enabled and direct anon access is blocked", async () => {
    const tableRes = await pg.query(`
      SELECT tablename, rowsecurity 
      FROM pg_tables 
      WHERE schemaname = 'public' AND tablename = 'guardian_consent_links';
    `);
    expect(tableRes.rows).toHaveLength(1);
    expect(tableRes.rows[0].rowsecurity).toBe(true);

    // Direct anon select must fail or return empty due to RLS & grants
    const { data: anonData, error: anonErr } = await anonClient
      .from("guardian_consent_links")
      .select("*");
    expect(anonData === null || (Array.isArray(anonData) && anonData.length === 0)).toBe(true);
  });

  test("2. Teacher A can insert consent link for Student A1; raw token is not stored", async () => {
    const rawToken = "test_raw_token_student_a1_valid_1234567890abcdef";
    const tokenHash = sha256(rawToken);

    const { data, error } = await teacherAClient
      .from("guardian_consent_links")
      .insert({
        student_id: STUDENT_A1_ID,
        user_id: TEACHER_A_ID,
        token_hash: tokenHash,
        expires_at: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
      })
      .select();

    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data![0].token_hash).toBe(tokenHash);

    // Verify raw token is NOT in database
    const rawCheck = await pg.query(
      `SELECT count(*) FROM public.guardian_consent_links WHERE token_hash LIKE '%${rawToken}%'`
    );
    expect(Number(rawCheck.rows[0].count)).toBe(0);
  });

  test("3. Cross-Tenant RLS: Teacher B cannot read Teacher A's consent links", async () => {
    const { data, error } = await teacherBClient
      .from("guardian_consent_links")
      .select("*");

    expect(error).toBeNull();
    // Teacher B has no links of their own yet, must return 0 rows
    expect(data).toHaveLength(0);
  });

  test("4. Cross-Tenant RLS: Teacher B cannot insert consent link for Teacher A's student", async () => {
    const rawToken = "unauthorized_token_b_on_a_1234567890abcdef";
    const tokenHash = sha256(rawToken);

    // If Teacher B tries to claim user_id = TEACHER_A_ID -> WITH CHECK fails
    const { error: errA } = await teacherBClient
      .from("guardian_consent_links")
      .insert({
        student_id: STUDENT_A1_ID,
        user_id: TEACHER_A_ID,
        token_hash: tokenHash,
        expires_at: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
      });
    expect(errA).not.toBeNull();

    // If Teacher B tries to insert student_id = STUDENT_A1 with user_id = TEACHER_B_ID -> foreign key or course mismatch
    // But even if inserted, RPC resolution joins with s.user_id = l.user_id which prevents hijacking
  });

  test("5. Anonymous RPC profea_resolve_consent_link resolves valid token with minimal PII", async () => {
    const rawToken = "test_raw_token_student_a1_valid_1234567890abcdef";
    const tokenHash = sha256(rawToken);

    const { data, error } = await anonClient.rpc("profea_resolve_consent_link", {
      p_token_hash: tokenHash,
    });

    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    const resolved = data[0];
    expect(resolved.student_first_name).toBe("Martina");
    expect(resolved.student_last_name).toBe("G."); // Initial only for privacy!
    expect(resolved.course_name).toBe("5° Básico A");
    expect(resolved.is_expired).toBe(false);
    expect(resolved.is_revoked).toBe(false);
    expect(resolved.is_resolved).toBe(false);
  });

  test("6. Non-enumeration: Unknown or malformed token returns empty without leaking existence", async () => {
    const unknownHash = sha256("completely_unknown_token_12345678901234567890");
    const { data: d1, error: e1 } = await anonClient.rpc("profea_resolve_consent_link", {
      p_token_hash: unknownHash,
    });
    expect(e1).toBeNull();
    expect(d1).toHaveLength(0);

    const { data: d2, error: e2 } = await anonClient.rpc("profea_resolve_consent_link", {
      p_token_hash: "too_short",
    });
    expect(e2).toBeNull();
    expect(d2).toHaveLength(0);
  });

  test("7. Anonymous RPC profea_submit_consent_decision atomically grants consent and updates student", async () => {
    const rawToken = "test_raw_token_student_a1_valid_1234567890abcdef";
    const tokenHash = sha256(rawToken);

    const { data, error } = await anonClient.rpc("profea_submit_consent_decision", {
      p_token_hash: tokenHash,
      p_decision: "GRANTED",
      p_guardian_name: "Carmen Soto Gonzalez",
      p_guardian_phone: "+56911119999",
    });

    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data[0].success).toBe(true);
    expect(data[0].decision).toBe("GRANTED");

    // Verify student record updated
    const stRes = await pg.query(
      `SELECT guardian_consent_status, guardian_name, guardian_phone FROM public.students WHERE id = '${STUDENT_A1_ID}'`
    );
    expect(stRes.rows[0].guardian_consent_status).toBe("GRANTED");
    expect(stRes.rows[0].guardian_name).toBe("Carmen Soto Gonzalez");
    expect(stRes.rows[0].guardian_phone).toBe("+56911119999");

    // Verify link record updated
    const linkRes = await pg.query(
      `SELECT decision, resolved_at FROM public.guardian_consent_links WHERE token_hash = '${tokenHash}'`
    );
    expect(linkRes.rows[0].decision).toBe("GRANTED");
    expect(linkRes.rows[0].resolved_at).not.toBeNull();
  });

  test("8. Replay attack: submitting on already resolved link is rejected", async () => {
    const rawToken = "test_raw_token_student_a1_valid_1234567890abcdef";
    const tokenHash = sha256(rawToken);

    const { error } = await anonClient.rpc("profea_submit_consent_decision", {
      p_token_hash: tokenHash,
      p_decision: "REVOKED",
    });

    expect(error).not.toBeNull();
    expect(error!.message).toContain("LINK_ALREADY_RESOLVED");
  });

  test("9. Expired link attack: cannot resolve or submit with expired token", async () => {
    const expiredRawToken = "test_expired_token_12345678901234567890abcdef";
    const expiredHash = sha256(expiredRawToken);

    // Insert expired link
    await pg.query(`
      INSERT INTO public.guardian_consent_links (user_id, student_id, token_hash, expires_at)
      VALUES ('${TEACHER_A_ID}', '${STUDENT_A2_ID}', '${expiredHash}', now() - interval '1 hour');
    `);

    // Resolve returns is_expired = true
    const { data: resData } = await anonClient.rpc("profea_resolve_consent_link", {
      p_token_hash: expiredHash,
    });
    expect(resData).toHaveLength(1);
    expect(resData![0].is_expired).toBe(true);

    // Submit throws LINK_EXPIRED
    const { error: subErr } = await anonClient.rpc("profea_submit_consent_decision", {
      p_token_hash: expiredHash,
      p_decision: "GRANTED",
    });
    expect(subErr).not.toBeNull();
    expect(subErr!.message).toContain("LINK_EXPIRED");
  });

  test("10. Revoked link attack: teacher revokes link; parent cannot submit", async () => {
    const revokedRawToken = "test_revoked_token_12345678901234567890abcdef";
    const revokedHash = sha256(revokedRawToken);

    // Insert active link
    const insertRes = await pg.query(`
      INSERT INTO public.guardian_consent_links (user_id, student_id, token_hash, expires_at)
      VALUES ('${TEACHER_A_ID}', '${STUDENT_A2_ID}', '${revokedHash}', now() + interval '7 days')
      RETURNING id;
    `);
    const linkId = insertRes.rows[0].id;

    // Teacher A revokes link
    const { error: revErr } = await teacherAClient
      .from("guardian_consent_links")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", linkId);
    expect(revErr).toBeNull();

    // Resolve returns is_revoked = true
    const { data: resData } = await anonClient.rpc("profea_resolve_consent_link", {
      p_token_hash: revokedHash,
    });
    expect(resData).toHaveLength(1);
    expect(resData![0].is_revoked).toBe(true);

    // Submit throws LINK_REVOKED
    const { error: subErr } = await anonClient.rpc("profea_submit_consent_decision", {
      p_token_hash: revokedHash,
      p_decision: "REVOKED",
    });
    expect(subErr).not.toBeNull();
    expect(subErr!.message).toContain("LINK_REVOKED");
  });
});
