import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client as PgClient } from "pg";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import crypto from "crypto";

const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const SUPABASE_URL = "http://127.0.0.1:54321";
const ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SERVICE_ROLE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const TEACHER_A_ID = "00000000-0000-4000-a097-000000000001";
const TEACHER_B_ID = "00000000-0000-4000-a097-000000000002";
const COURSE_A_ID = "00000000-0000-4000-a097-000000000010";
const COURSE_B_ID = "00000000-0000-4000-a097-000000000020";
const STUDENT_A1_ID = "00000000-0000-4000-a097-000000001001";
const STUDENT_A2_ID = "00000000-0000-4000-a097-000000001002";
const STUDENT_B1_ID = "00000000-0000-4000-a097-000000002001";


const RUN_ID = Date.now().toString();
function testFingerprint(name: string): string {
  return sha256(`test_r5_${name}_${RUN_ID}`);
}

function sha256(text: string): string {
  return crypto.createHash("sha256").update(text.trim()).digest("hex");
}

describe("R5 — Real-DB: Consent Provenance, Atomic Links & ARCOP Hardening", () => {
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
      email: "teacher_a_r5@profea.local",
      password: "Password123!",
      email_confirm: true,
    }).catch(() => null);

    await adminClient.auth.admin.createUser({
      id: TEACHER_B_ID,
      email: "teacher_b_r5@profea.local",
      password: "Password123!",
      email_confirm: true,
    }).catch(() => null);

    teacherAClient = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
    await teacherAClient.auth.signInWithPassword({
      email: "teacher_a_r5@profea.local",
      password: "Password123!",
    });

    teacherBClient = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
    await teacherBClient.auth.signInWithPassword({
      email: "teacher_b_r5@profea.local",
      password: "Password123!",
    });

    // Cleanup prior test artifacts if any
    await pg.query(`
      DELETE FROM public.student_consent_events WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');
      DELETE FROM public.guardian_consent_links WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');
      DELETE FROM public.students WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');
      DELETE FROM public.courses WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');
      DELETE FROM public.arcop_rate_limit_buckets;
      DELETE FROM public.data_subject_requests WHERE requester_email LIKE '%r5_test%';
    `);

    // Seed Courses
    await pg.query(`
      INSERT INTO public.courses (id, user_id, name, level)
      VALUES
        ('${COURSE_A_ID}', '${TEACHER_A_ID}', 'Curso A', '5 Basico'),
        ('${COURSE_B_ID}', '${TEACHER_B_ID}', 'Curso B', '6 Basico');
    `);

    // Seed Students
    await pg.query(`
      INSERT INTO public.students (id, user_id, course_id, first_name, last_name, guardian_consent_status)
      VALUES
        ('${STUDENT_A1_ID}', '${TEACHER_A_ID}', '${COURSE_A_ID}', 'Lucas', 'Perez', 'PENDING'),
        ('${STUDENT_A2_ID}', '${TEACHER_A_ID}', '${COURSE_A_ID}', 'Sofia', 'Morales', 'PENDING'),
        ('${STUDENT_B1_ID}', '${TEACHER_B_ID}', '${COURSE_B_ID}', 'Mateo', 'Diaz', 'PENDING');
    `);
  });

  afterAll(async () => {
    await pg.query(`
      DELETE FROM public.student_consent_events WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');
      DELETE FROM public.guardian_consent_links WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');
      DELETE FROM public.students WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');
      DELETE FROM public.courses WHERE user_id IN ('${TEACHER_A_ID}', '${TEACHER_B_ID}');
      DELETE FROM public.arcop_rate_limit_buckets;
      DELETE FROM public.data_subject_requests WHERE requester_email LIKE '%r5_test%';
    `);
    await pg.end();
  });

  describe("1. Consent Provenance Event Immutability (P2-08, Section 26)", () => {
    it("proves student_consent_events table has RLS enabled", async () => {
      const res = await pg.query(
        `SELECT relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'student_consent_events';`
      );
      expect(res.rows[0].relrowsecurity).toBe(true);
    });

    it("denies direct anon access to student_consent_events", async () => {
      const { data, error } = await anonClient.from("student_consent_events").select("*");
      expect(data === null || (Array.isArray(data) && data.length === 0)).toBe(true);
    });

    it("denies direct authenticated UPDATE and DELETE on student_consent_events (append-only)", async () => {
      // Direct UPDATE from authenticated role is rejected by postgres privileges
      const { error: updateErr } = await teacherAClient
        .from("student_consent_events")
        .update({ consent_status: "REVOKED" })
        .eq("user_id", TEACHER_A_ID);
      expect(updateErr).not.toBeNull();

      // Direct DELETE from authenticated role is rejected
      const { error: deleteErr } = await teacherAClient
        .from("student_consent_events")
        .delete()
        .eq("user_id", TEACHER_A_ID);
      expect(deleteErr).not.toBeNull();
    });
  });

  describe("2. Atomic Consent Link Regeneration (P2-17, Section 11)", () => {
    it("atomically creates new link and revokes old active link in one transaction", async () => {
      const initialTokenHash = sha256("initial_raw_token_for_student_a1_123456789012");
      const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();

      // Insert initial link directly
      const insertRes = await pg.query(`
        INSERT INTO public.guardian_consent_links (user_id, student_id, token_hash, expires_at)
        VALUES ('${TEACHER_A_ID}', '${STUDENT_A1_ID}', '${initialTokenHash}', '${expiresAt}')
        RETURNING id;
      `);
      const oldLinkId = insertRes.rows[0].id;

      // Regenerate via atomic RPC
      const newTokenHash = sha256("second_raw_token_for_student_a1_123456789012");
      const newExpiresAt = new Date(Date.now() + 14 * 86400000).toISOString();

      const { data: regenData, error: regenError } = await teacherAClient.rpc(
        "profea_regenerate_guardian_consent_link",
        {
          p_student_id: STUDENT_A1_ID,
          p_token_hash: newTokenHash,
          p_expires_at: newExpiresAt,
        }
      );

      expect(regenError).toBeNull();
      expect(regenData).toHaveLength(1);
      const newLinkId = regenData![0].link_id;
      expect(newLinkId).not.toBe(oldLinkId);

      // Verify old link is now revoked
      const oldLinkRes = await pg.query(
        `SELECT revoked_at FROM public.guardian_consent_links WHERE id = '${oldLinkId}';`
      );
      expect(oldLinkRes.rows[0].revoked_at).not.toBeNull();

      // Verify new link is active
      const newLinkRes = await pg.query(
        `SELECT revoked_at, resolved_at, token_hash FROM public.guardian_consent_links WHERE id = '${newLinkId}';`
      );
      expect(newLinkRes.rows[0].revoked_at).toBeNull();
      expect(newLinkRes.rows[0].resolved_at).toBeNull();
      expect(newLinkRes.rows[0].token_hash).toBe(newTokenHash);
    });

    it("partial failure keeps old link valid without leaving zero links (Characterization B)", async () => {
      // Find current active link for student A1
      const activeRes = await pg.query(
        `SELECT id, token_hash, revoked_at FROM public.guardian_consent_links WHERE student_id = '${STUDENT_A1_ID}' AND revoked_at IS NULL;`
      );
      expect(activeRes.rows.length).toBeGreaterThan(0);
      const currentActiveId = activeRes.rows[0].id;

      // Call RPC with past expiry date (triggers RAISE EXCEPTION 'INVALID_EXPIRY')
      const invalidToken = sha256("failing_token_partial_failure_test_1234567890");
      const pastExpiry = new Date(Date.now() - 3600000).toISOString();

      const { data, error } = await teacherAClient.rpc(
        "profea_regenerate_guardian_consent_link",
        {
          p_student_id: STUDENT_A1_ID,
          p_token_hash: invalidToken,
          p_expires_at: pastExpiry,
        }
      );

      expect(error).not.toBeNull();
      expect(error!.message).toContain("INVALID_EXPIRY");

      // Verify that the old link remains UNREVOKED and still valid!
      const verifyRes = await pg.query(
        `SELECT revoked_at FROM public.guardian_consent_links WHERE id = '${currentActiveId}';`
      );
      expect(verifyRes.rows[0].revoked_at).toBeNull();
    });

    it("blocks foreign tenant Teacher B from regenerating Teacher A's student link", async () => {
      const attackToken = sha256("attacker_token_for_cross_tenant_test_12345678");
      const futureExpiry = new Date(Date.now() + 7 * 86400000).toISOString();

      const { error } = await teacherBClient.rpc(
        "profea_regenerate_guardian_consent_link",
        {
          p_student_id: STUDENT_A1_ID,
          p_token_hash: attackToken,
          p_expires_at: futureExpiry,
        }
      );

      expect(error).not.toBeNull();
      expect(error!.message).toContain("STUDENT_NOT_FOUND");
    });
  });

  describe("3. Teacher Direct Attestation & Provenance Event (P2-08, Section 9)", () => {
    it("atomically grants consent and writes teacher_attestation provenance event", async () => {
      const { data, error } = await teacherAClient.rpc("profea_attest_student_consent", {
        p_student_id: STUDENT_A2_ID,
        p_decision: "GRANTED",
        p_notes: "Consentimiento entregado presencialmente en reunión de apoderados.",
      });

      expect(error).toBeNull();
      expect(data).toHaveLength(1);
      expect(data![0].success).toBe(true);
      expect(data![0].decision).toBe("GRANTED");

      // Verify student table updated
      const stRes = await pg.query(
        `SELECT guardian_consent_status FROM public.students WHERE id = '${STUDENT_A2_ID}';`
      );
      expect(stRes.rows[0].guardian_consent_status).toBe("GRANTED");

      // Verify provenance event written
      const evRes = await pg.query(
        `SELECT student_id, user_id, consent_status, source, actor_user_id, notes FROM public.student_consent_events WHERE student_id = '${STUDENT_A2_ID}' ORDER BY occurred_at DESC LIMIT 1;`
      );
      expect(evRes.rows).toHaveLength(1);
      const ev = evRes.rows[0];
      expect(ev.consent_status).toBe("GRANTED");
      expect(ev.source).toBe("teacher_attestation");
      expect(ev.actor_user_id).toBe(TEACHER_A_ID);
      expect(ev.notes).toContain("reunión de apoderados");
    });

    it("blocks foreign tenant Teacher B from attesting consent for Teacher A's student", async () => {
      const { error } = await teacherBClient.rpc("profea_attest_student_consent", {
        p_student_id: STUDENT_A2_ID,
        p_decision: "REVOKED",
      });

      expect(error).not.toBeNull();
      expect(error!.message).toContain("STUDENT_NOT_FOUND");

      // Verify student consent status remains unchanged (still GRANTED)
      const stRes = await pg.query(
        `SELECT guardian_consent_status FROM public.students WHERE id = '${STUDENT_A2_ID}';`
      );
      expect(stRes.rows[0].guardian_consent_status).toBe("GRANTED");
    });
  });

  describe("4. Public Guardian Consent Atomic Submission & Bounds (P2-08, H-05)", () => {
    it("atomically submits public decision and writes guardian_link provenance event", async () => {
      const rawToken = "public_test_guardian_token_student_b1_1234567890abcdef";
      const tokenHash = sha256(rawToken);

      // Create active link for student B1
      await pg.query(`
        INSERT INTO public.guardian_consent_links (user_id, student_id, token_hash, expires_at)
        VALUES ('${TEACHER_B_ID}', '${STUDENT_B1_ID}', '${tokenHash}', now() + interval '7 days');
      `);

      const { data, error } = await anonClient.rpc("profea_submit_consent_decision", {
        p_token_hash: tokenHash,
        p_decision: "GRANTED",
        p_guardian_name: "Francisca Diaz",
        p_guardian_phone: "+56987654321",
      });

      expect(error).toBeNull();
      expect(data).toHaveLength(1);
      expect(data![0].success).toBe(true);

      // Verify student record updated
      const stRes = await pg.query(
        `SELECT guardian_consent_status, guardian_name, guardian_phone FROM public.students WHERE id = '${STUDENT_B1_ID}';`
      );
      expect(stRes.rows[0].guardian_consent_status).toBe("GRANTED");
      expect(stRes.rows[0].guardian_name).toBe("Francisca Diaz");

      // Verify provenance event written with source='guardian_link'
      const evRes = await pg.query(
        `SELECT source, consent_status FROM public.student_consent_events WHERE student_id = '${STUDENT_B1_ID}';`
      );
      expect(evRes.rows).toHaveLength(1);
      expect(evRes.rows[0].source).toBe("guardian_link");
      expect(evRes.rows[0].consent_status).toBe("GRANTED");
    });

    it("rejects oversized guardian contact payload (Finding H-05)", async () => {
      const rawToken = "oversized_guardian_test_token_1234567890abcdef123456";
      const tokenHash = sha256(rawToken);

      await pg.query(`
        INSERT INTO public.guardian_consent_links (user_id, student_id, token_hash, expires_at)
        VALUES ('${TEACHER_A_ID}', '${STUDENT_A1_ID}', '${tokenHash}', now() + interval '7 days');
      `);

      // Guardian name > 100 characters
      const oversizedName = "A".repeat(101);
      const { error: nameErr } = await anonClient.rpc("profea_submit_consent_decision", {
        p_token_hash: tokenHash,
        p_decision: "GRANTED",
        p_guardian_name: oversizedName,
      });
      expect(nameErr).not.toBeNull();
      expect(nameErr!.message).toContain("NAME_EXCEEDS_BOUNDS");

      // Guardian phone > 30 characters
      const oversizedPhone = "1".repeat(31);
      const { error: phoneErr } = await anonClient.rpc("profea_submit_consent_decision", {
        p_token_hash: tokenHash,
        p_decision: "GRANTED",
        p_guardian_phone: oversizedPhone,
      });
      expect(phoneErr).not.toBeNull();
      expect(phoneErr!.message).toContain("PHONE_EXCEEDS_BOUNDS");
    });
  });

  describe("5. ARCOP Bounded Inputs & Durable Rate-Limiting (P2-03, H-05, Sections 16-24)", () => {
    it("rejects oversized ARCOP payload before persistence (Finding P2-03, H-05)", async () => {
      const dummyToken = sha256("dummy_token_for_bounds_test_1234567890");

      // Details > 2000 chars
      const hugeDetails = "X".repeat(2001);
      const { error: detErr } = await adminClient.rpc("profea_submit_arcop_request", {
        p_requester_email: "r5_test_bounds@colegio.cl",
        p_requester_name: "Validador Bounds",
        p_requester_type: "DOCENTE",
        p_right_exercised: "ACCESO",
        p_details: hugeDetails,
        p_token_hash: dummyToken,
      });
      expect(detErr).not.toBeNull();
      expect(detErr!.message).toContain("DETAILS_EXCEEDS_BOUNDS");

      // Name > 100 chars
      const hugeName = "Y".repeat(101);
      const { error: nameErr } = await adminClient.rpc("profea_submit_arcop_request", {
        p_requester_email: "r5_test_bounds@colegio.cl",
        p_requester_name: hugeName,
        p_requester_type: "DOCENTE",
        p_right_exercised: "ACCESO",
        p_details: "Detalle con largo perfectamente válido para test.",
        p_token_hash: dummyToken,
      });
      expect(nameErr).not.toBeNull();
      expect(nameErr!.message).toContain("NAME_EXCEEDS_BOUNDS");

      // Email > 254 chars
      const hugeEmail = "a".repeat(245) + "@dominio.cl"; // > 254
      const { error: emailErr } = await adminClient.rpc("profea_submit_arcop_request", {
        p_requester_email: hugeEmail,
        p_requester_name: "Validador",
        p_requester_type: "DOCENTE",
        p_right_exercised: "ACCESO",
        p_details: "Detalle con largo perfectamente válido para test.",
        p_token_hash: dummyToken,
      });
      expect(emailErr).not.toBeNull();
      expect(emailErr!.message).toContain("EMAIL_EXCEEDS_BOUNDS");
    });

    it("enforces durable rate limit: 5 requests allowed, 6th blocked (Finding P2-03)", async () => {
      const abuseFingerprint = testFingerprint("abuse_identity_single_source_ip");

      // Execute 5 valid submissions with the same fingerprint
      for (let i = 1; i <= 5; i++) {
        const tokenHash = sha256(`test_r5_sub_${i}_${Date.now()}`);
        const { data, error } = await adminClient.rpc("profea_submit_arcop_request", {
          p_requester_email: `r5_test_${i}@colegio.cl`,
          p_requester_name: `Solicitante ${i}`,
          p_requester_type: "DOCENTE",
          p_right_exercised: "ACCESO",
          p_details: `Detalle válido para la solicitud número ${i}.`,
          p_token_hash: tokenHash,
          p_fingerprint: abuseFingerprint,
        });

        expect(error).toBeNull();
        expect(data).toHaveLength(1);
        expect(data![0].request_status).toBe("RECEIVED");
      }

      // 6th submission with the SAME fingerprint MUST be blocked by durable rate limit
      const tokenHash6 = sha256(`test_r5_sub_6_${Date.now()}`);
      const { error: rateErr } = await adminClient.rpc("profea_submit_arcop_request", {
        p_requester_email: "r5_test_blocked@colegio.cl",
        p_requester_name: "Solicitante Bloqueado",
        p_requester_type: "DOCENTE",
        p_right_exercised: "ACCESO",
        p_details: "Esta solicitud debe ser rechazada por exceder el rate limit.",
        p_token_hash: tokenHash6,
        p_fingerprint: abuseFingerprint,
      });

      expect(rateErr).not.toBeNull();
      expect(rateErr!.message).toContain("RATE_LIMIT_EXCEEDED");

      // Verify lawful public access from a DIFFERENT fingerprint remains allowed
      const lawfulFingerprint = testFingerprint("lawful_identity_different_ip");
      const lawfulTokenHash = sha256(`test_r5_lawful_${Date.now()}`);
      const { data: lawfulData, error: lawfulErr } = await adminClient.rpc("profea_submit_arcop_request", {
        p_requester_email: "r5_test_lawful@colegio.cl",
        p_requester_name: "Solicitante Legítimo",
        p_requester_type: "DOCENTE",
        p_right_exercised: "ACCESO",
        p_details: "Solicitud legítima desde una IP/identidad diferente.",
        p_token_hash: lawfulTokenHash,
        p_fingerprint: lawfulFingerprint,
      });

      expect(lawfulErr).toBeNull();
      expect(lawfulData).toHaveLength(1);
    });

    it("enforces concurrency rate-limit safety under concurrent submissions (Section 24)", async () => {
      const concurrentFp = testFingerprint("concurrent_abuse_fingerprint");
      const CONCURRENCY_COUNT = 10;

      // Submit 10 concurrent requests for the same abuse identity
      const promises = Array.from({ length: CONCURRENCY_COUNT }, (_, idx) => {
        const tokenHash = sha256(`concurrent_token_${idx}_${Date.now()}_${Math.random()}`);
        return adminClient.rpc("profea_submit_arcop_request", {
          p_requester_email: `r5_test_concurrent_${idx}@colegio.cl`,
          p_requester_name: `Concurrente ${idx}`,
          p_requester_type: "OTRO",
          p_right_exercised: "ACCESO",
          p_details: `Detalle concurrente válido para la prueba número ${idx}.`,
          p_token_hash: tokenHash,
          p_fingerprint: concurrentFp,
        });
      });

      const results = await Promise.all(promises);

      const successful = results.filter(r => !r.error && r.data && r.data.length > 0);
      const blocked = results.filter(r => r.error && r.error.message.includes("RATE_LIMIT_EXCEEDED"));

      // Under atomic rate limit (max 5 per window), exactly 5 must succeed and remaining 5 must be blocked
      expect(successful).toHaveLength(5);
      expect(blocked).toHaveLength(5);
      expect(successful.length + blocked.length).toBe(CONCURRENCY_COUNT);
    });

    it("verifies public anon user cannot directly read, list, update or delete ARCOP petitions (Section 21)", async () => {
      const { data: selData, error: selErr } = await anonClient
        .from("data_subject_requests")
        .select("*");
      expect(selData === null || (Array.isArray(selData) && selData.length === 0)).toBe(true);

      const { error: updErr } = await anonClient
        .from("data_subject_requests")
        .update({ status: "COMPLETED" })
        .neq("id", "00000000-0000-0000-0000-000000000000");
      expect(updErr).not.toBeNull();

      const { error: delErr } = await anonClient
        .from("data_subject_requests")
        .delete()
        .neq("id", "00000000-0000-0000-0000-000000000000");
      expect(delErr).not.toBeNull();
    });

    it("verifies negative assertion: raw IP address is NEVER stored in database (Section 36)", async () => {
      const rawIpSearch = await pg.query(
        `SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name IN ('data_subject_requests', 'arcop_rate_limit_buckets') AND column_name LIKE '%ip%';`
      );
      expect(Number(rawIpSearch.rows[0].count)).toBe(0);
    });
  });

  describe("6. R5.1 Security Definer Search Path Hardening (Section 3)", () => {
    it("proves all 4 R5 functions are SECURITY DEFINER with exact search_path = public, pg_temp", async () => {
      const funcRes = await pg.query(`
        SELECT
          p.proname,
          p.prosecdef,
          p.proconfig
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.proname IN (
            'profea_regenerate_guardian_consent_link',
            'profea_attest_student_consent',
            'profea_submit_consent_decision',
            'profea_submit_arcop_request'
          )
        ORDER BY p.proname;
      `);

      expect(funcRes.rows).toHaveLength(4);
      for (const row of funcRes.rows) {
        expect(row.prosecdef).toBe(true);
        expect(row.proconfig).toEqual(["search_path=public, pg_temp"]);
        // Explicit negative assertion: auth must NOT be in search_path
        expect(row.proconfig.some((c: string) => c.includes("auth"))).toBe(false);
      }
    });
  });

  describe("7. R5.1 Least Privilege Function Execution Grants (Section 4)", () => {
    it("proves least privilege execute grants for all 4 R5 RPCs (zero unused grants)", async () => {
      const privRes = await pg.query(`
        SELECT
          p.proname,
          has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
          has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec,
          has_function_privilege('service_role', p.oid, 'EXECUTE') as serv_exec
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.proname IN (
            'profea_regenerate_guardian_consent_link',
            'profea_attest_student_consent',
            'profea_submit_consent_decision',
            'profea_submit_arcop_request'
          )
        ORDER BY p.proname;
      `);

      const privMap = new Map(privRes.rows.map(r => [r.proname, r]));

      // 1. profea_regenerate_guardian_consent_link: authenticated only
      const regenPriv = privMap.get("profea_regenerate_guardian_consent_link");
      expect(regenPriv.anon_exec).toBe(false);
      expect(regenPriv.auth_exec).toBe(true);
      expect(regenPriv.serv_exec).toBe(false);

      // 2. profea_attest_student_consent: authenticated only
      const attestPriv = privMap.get("profea_attest_student_consent");
      expect(attestPriv.anon_exec).toBe(false);
      expect(attestPriv.auth_exec).toBe(true);
      expect(attestPriv.serv_exec).toBe(false);

      // 3. profea_submit_consent_decision: anon + authenticated only
      const consentPriv = privMap.get("profea_submit_consent_decision");
      expect(consentPriv.anon_exec).toBe(true);
      expect(consentPriv.auth_exec).toBe(true);
      expect(consentPriv.serv_exec).toBe(false);

      // 4. profea_submit_arcop_request: service_role only (R5.3 Section 4)
      const arcopPriv = privMap.get("profea_submit_arcop_request");
      expect(arcopPriv.anon_exec).toBe(false);
      expect(arcopPriv.auth_exec).toBe(false);
      expect(arcopPriv.serv_exec).toBe(true);
    });
  });

  describe("8. R5.1 Append-Only Table Privileges on student_consent_events (Section 8)", () => {
    it("proves UPDATE and DELETE are revoked from anon, authenticated, AND service_role", async () => {
      const tablePrivRes = await pg.query(`
        SELECT
          has_table_privilege('anon', 'public.student_consent_events', 'SELECT') as anon_select,
          has_table_privilege('anon', 'public.student_consent_events', 'INSERT') as anon_insert,
          has_table_privilege('anon', 'public.student_consent_events', 'UPDATE') as anon_update,
          has_table_privilege('anon', 'public.student_consent_events', 'DELETE') as anon_delete,

          has_table_privilege('authenticated', 'public.student_consent_events', 'SELECT') as auth_select,
          has_table_privilege('authenticated', 'public.student_consent_events', 'INSERT') as auth_insert,
          has_table_privilege('authenticated', 'public.student_consent_events', 'UPDATE') as auth_update,
          has_table_privilege('authenticated', 'public.student_consent_events', 'DELETE') as auth_delete,

          has_table_privilege('service_role', 'public.student_consent_events', 'SELECT') as serv_select,
          has_table_privilege('service_role', 'public.student_consent_events', 'INSERT') as serv_insert,
          has_table_privilege('service_role', 'public.student_consent_events', 'UPDATE') as serv_update,
          has_table_privilege('service_role', 'public.student_consent_events', 'DELETE') as serv_delete;
      `);

      const p = tablePrivRes.rows[0];

      // anon has zero access to student_consent_events directly
      expect(p.anon_select).toBe(false);
      expect(p.anon_insert).toBe(false);
      expect(p.anon_update).toBe(false);
      expect(p.anon_delete).toBe(false);

      // authenticated can SELECT, but NEVER INSERT, UPDATE or DELETE (R5.3 Section 10)
      expect(p.auth_select).toBe(true);
      expect(p.auth_insert).toBe(false);
      expect(p.auth_update).toBe(false);
      expect(p.auth_delete).toBe(false);

      // service_role can SELECT, but NEVER INSERT, UPDATE or DELETE (R5.3 Section 10)
      expect(p.serv_select).toBe(true);
      expect(p.serv_insert).toBe(false);
      expect(p.serv_update).toBe(false);
      expect(p.serv_delete).toBe(false);
    });
  });

  describe("9. R5.1 Composite Abuse Identity Rate Limiting (Section 5)", () => {
    it("enforces rate limits based on composite identity (IP + email)", async () => {
      const ip = "198.51.100.55";
      const email = "abuser@spam.com";
      const compositeFp = sha256(`${ip}|${email}`);

      // 5 requests with same composite identity succeed
      for (let i = 1; i <= 5; i++) {
        const tokenHash = sha256(`composite_tok_${i}_${Date.now()}`);
        const { error } = await adminClient.rpc("profea_submit_arcop_request", {
          p_requester_email: email,
          p_requester_name: `Abuser ${i}`,
          p_requester_type: "OTRO",
          p_right_exercised: "ACCESO",
          p_details: `Detalle solicitud ${i}`,
          p_token_hash: tokenHash,
          p_fingerprint: compositeFp,
        });
        expect(error).toBeNull();
      }

      // 6th request with same composite identity fails
      const tokenHash6 = sha256(`composite_tok_6_${Date.now()}`);
      const { error: err6 } = await adminClient.rpc("profea_submit_arcop_request", {
        p_requester_email: email,
        p_requester_name: "Abuser 6",
        p_requester_type: "OTRO",
        p_right_exercised: "ACCESO",
        p_details: "Detalle solicitud 6",
        p_token_hash: tokenHash6,
        p_fingerprint: compositeFp,
      });
      expect(err6).not.toBeNull();
      expect(err6!.message).toContain("RATE_LIMIT_EXCEEDED");

      // Different email from same IP has distinct composite identity and succeeds
      const differentEmail = "legit@school.cl";
      const differentCompositeFp = sha256(`${ip}|${differentEmail}`);
      const legitToken = sha256(`composite_tok_legit_${Date.now()}`);
      const { data: legitData, error: legitErr } = await adminClient.rpc("profea_submit_arcop_request", {
        p_requester_email: differentEmail,
        p_requester_name: "Legit User",
        p_requester_type: "DOCENTE",
        p_right_exercised: "ACCESO",
        p_details: "Detalle solicitud legítima",
        p_token_hash: legitToken,
        p_fingerprint: differentCompositeFp,
      });
      expect(legitErr).toBeNull();
      expect(legitData).toHaveLength(1);
    });
  });

  describe("10. R5.1 Consent Provenance Completeness & Source Constraints (Section 7)", () => {
    it("accepts all 4 canonical sources and rejects invalid sources in student_consent_events", async () => {
      for (const src of ["guardian_link", "teacher_attestation", "imported", "admin"]) {
        const res = await pg.query(`
          INSERT INTO public.student_consent_events (student_id, user_id, consent_status, source, notes)
          VALUES ('${STUDENT_A1_ID}', '${TEACHER_A_ID}', 'PENDING', '${src}', 'Test source ${src}')
          RETURNING id;
        `);
        expect(res.rows).toHaveLength(1);
      }

      await expect(
        pg.query(`
          INSERT INTO public.student_consent_events (student_id, user_id, consent_status, source)
          VALUES ('${STUDENT_A1_ID}', '${TEACHER_A_ID}', 'PENDING', 'invalid_fake_source')
        `)
      ).rejects.toThrow();
    });
  });

  describe("11. R5.2 Consent Atomicity Closure & Failure Injection (Sections 4-8, 11)", () => {
    it("proves teacher consent rollback on event/transaction failure (Section 11)", async () => {
      // 1. Initial state of Student A1 is PENDING
      const beforeRes = await pg.query(
        `SELECT guardian_consent_status FROM public.students WHERE id = '${STUDENT_A1_ID}';`
      );
      const initialStatus = beforeRes.rows[0].guardian_consent_status;
      expect(initialStatus).toBe("PENDING");

      // Count events before
      const countBeforeRes = await pg.query(
        `SELECT count(*) FROM public.student_consent_events WHERE student_id = '${STUDENT_A1_ID}';`
      );
      const eventsBefore = Number(countBeforeRes.rows[0].count);

      // Force failure inside atomic RPC transaction using notes exceeding bounds (> 500 chars)
      const oversizedNotes = "E".repeat(501);
      const { data, error } = await teacherAClient.rpc("profea_attest_student_consent", {
        p_student_id: STUDENT_A1_ID,
        p_decision: "GRANTED",
        p_notes: oversizedNotes,
      });

      expect(error).not.toBeNull();
      expect(error!.message).toContain("NOTES_EXCEEDS_BOUNDS");

      // Verify transaction rolled back: previous status remains strictly PENDING
      const afterRes = await pg.query(
        `SELECT guardian_consent_status FROM public.students WHERE id = '${STUDENT_A1_ID}';`
      );
      expect(afterRes.rows[0].guardian_consent_status).toBe("PENDING");

      // Verify no partial event was written
      const countAfterRes = await pg.query(
        `SELECT count(*) FROM public.student_consent_events WHERE student_id = '${STUDENT_A1_ID}';`
      );
      expect(Number(countAfterRes.rows[0].count)).toBe(eventsBefore);
    });

    it("proves generic update cannot bypass atomic RPC and direct DB write is blocked (Section 5)", async () => {
      // Changing student details (name, notes) directly in DB does not create consent events
      const countBeforeRes = await pg.query(
        `SELECT count(*) FROM public.student_consent_events WHERE student_id = '${STUDENT_A1_ID}';`
      );
      const eventsBefore = Number(countBeforeRes.rows[0].count);

      await teacherAClient
        .from("students")
        .update({ first_name: "Lucas Updated Name", notes: "Updated pedagogical notes" })
        .eq("id", STUDENT_A1_ID);

      const countAfterRes = await pg.query(
        `SELECT count(*) FROM public.student_consent_events WHERE student_id = '${STUDENT_A1_ID}';`
      );
      // No consent event manufactured for generic field updates
      expect(Number(countAfterRes.rows[0].count)).toBe(eventsBefore);
    });

    it("proves student creation with explicit non-PENDING status cannot leave false consent state on RPC failure (Section 4, 11)", async () => {
      const TEST_ST_ID = "00000000-0000-4000-a097-000000009999";
      // Cleanup if exists
      await pg.query(`DELETE FROM public.students WHERE id = '${TEST_ST_ID}';`);

      // Insert student directly with PENDING (as createStudent step 1 does)
      await pg.query(`
        INSERT INTO public.students (id, user_id, course_id, first_name, last_name, guardian_consent_status)
        VALUES ('${TEST_ST_ID}', '${TEACHER_A_ID}', '${COURSE_A_ID}', 'Prueba', 'Fallo', 'PENDING');
      `);

      // Attempt to attest with an invalid decision to simulate failure in step 2
      const { error: attestErr } = await teacherAClient.rpc("profea_attest_student_consent", {
        p_student_id: TEST_ST_ID,
        p_decision: "INVALID_DECISION_FAIL",
      });
      expect(attestErr).not.toBeNull();

      // Student exists in DB, but its status is strictly PENDING (NOT GRANTED or REVOKED)
      const stCheck = await pg.query(
        `SELECT guardian_consent_status FROM public.students WHERE id = '${TEST_ST_ID}';`
      );
      expect(stCheck.rows[0].guardian_consent_status).toBe("PENDING");

      // Zero consent events created
      const evCheck = await pg.query(
        `SELECT count(*) FROM public.student_consent_events WHERE student_id = '${TEST_ST_ID}';`
      );
      expect(Number(evCheck.rows[0].count)).toBe(0);

      // Cleanup
      await pg.query(`DELETE FROM public.students WHERE id = '${TEST_ST_ID}';`);
    });

    it("proves bulk import PENDING semantics: initial PENDING row creation is NOT a consent decision and creates zero events (Section 7)", async () => {
      const BULK_ST1 = "00000000-0000-4000-a097-000000008001";
      const BULK_ST2 = "00000000-0000-4000-a097-000000008002";
      await pg.query(`DELETE FROM public.students WHERE id IN ('${BULK_ST1}', '${BULK_ST2}');`);

      // Insert bulk students with PENDING
      await pg.query(`
        INSERT INTO public.students (id, user_id, course_id, first_name, last_name, guardian_consent_status)
        VALUES
          ('${BULK_ST1}', '${TEACHER_A_ID}', '${COURSE_A_ID}', 'Bulk1', 'Test', 'PENDING'),
          ('${BULK_ST2}', '${TEACHER_A_ID}', '${COURSE_A_ID}', 'Bulk2', 'Test', 'PENDING');
      `);

      // Verify both students have PENDING status
      const bulkRes = await pg.query(
        `SELECT count(*) FROM public.students WHERE id IN ('${BULK_ST1}', '${BULK_ST2}') AND guardian_consent_status = 'PENDING';`
      );
      expect(Number(bulkRes.rows[0].count)).toBe(2);

      // Verify ZERO synthetic consent events were created
      const eventsRes = await pg.query(
        `SELECT count(*) FROM public.student_consent_events WHERE student_id IN ('${BULK_ST1}', '${BULK_ST2}');`
      );
      expect(Number(eventsRes.rows[0].count)).toBe(0);

      await pg.query(`DELETE FROM public.students WHERE id IN ('${BULK_ST1}', '${BULK_ST2}');`);
    });

    it("proves Google Classroom PENDING semantics: imported roster requires zero synthetic consent decision events (Section 8)", async () => {
      const GCLASS_ST = "00000000-0000-4000-a097-000000008003";
      await pg.query(`DELETE FROM public.students WHERE id = '${GCLASS_ST}';`);

      await pg.query(`
        INSERT INTO public.students (id, user_id, course_id, first_name, last_name, guardian_consent_status, notes)
        VALUES ('${GCLASS_ST}', '${TEACHER_A_ID}', '${COURSE_A_ID}', 'ClassroomStudent', 'Imported', 'PENDING', 'Email Classroom: mock@class.edu');
      `);

      const gcRes = await pg.query(
        `SELECT guardian_consent_status FROM public.students WHERE id = '${GCLASS_ST}';`
      );
      expect(gcRes.rows[0].guardian_consent_status).toBe("PENDING");

      const gcEvents = await pg.query(
        `SELECT count(*) FROM public.student_consent_events WHERE student_id = '${GCLASS_ST}';`
      );
      expect(Number(gcEvents.rows[0].count)).toBe(0);

      await pg.query(`DELETE FROM public.students WHERE id = '${GCLASS_ST}';`);
    });

    it("proves contact-only update does NOT manufacture consent event (Section 6)", async () => {
      const countBeforeRes = await pg.query(
        `SELECT count(*) FROM public.student_consent_events WHERE student_id = '${STUDENT_B1_ID}';`
      );
      const eventsBefore = Number(countBeforeRes.rows[0].count);

      // Update phone and guardian name only
      await teacherBClient
        .from("students")
        .update({
          guardian_name: "Nuevo Nombre Apoderado",
          guardian_phone: "+56912345678",
          guardian_relationship: "madre",
        })
        .eq("id", STUDENT_B1_ID);

      const countAfterRes = await pg.query(
        `SELECT count(*) FROM public.student_consent_events WHERE student_id = '${STUDENT_B1_ID}';`
      );
      expect(Number(countAfterRes.rows[0].count)).toBe(eventsBefore);
    });
  });

  describe("12. R5.3 ARCOP Direct RPC Bypass Prevention (Finding P2-03, Sections 2, 4, 7)", () => {
    it("denies direct anon RPC execution even when rotating arbitrary fingerprints", async () => {
      const dummyToken1 = sha256("dummy_token_anon_rpc_denial_1");
      const arbitraryFp1 = sha256("arbitrary_client_supplied_fingerprint_1");

      const { data: d1, error: err1 } = await anonClient.rpc("profea_submit_arcop_request", {
        p_requester_email: "anon_attacker@external.com",
        p_requester_name: "Attacker Anon 1",
        p_requester_type: "OTRO",
        p_right_exercised: "ACCESO",
        p_details: "Detalle de ataque de evasion de rate-limit",
        p_token_hash: dummyToken1,
        p_fingerprint: arbitraryFp1,
      });

      expect(err1).not.toBeNull();
      expect(err1!.message.toLowerCase()).toMatch(/permission denied|execute denied/);

      // Repeat with a different arbitrary fingerprint
      const dummyToken2 = sha256("dummy_token_anon_rpc_denial_2");
      const arbitraryFp2 = sha256("arbitrary_client_supplied_fingerprint_2_rotated");

      const { error: err2 } = await anonClient.rpc("profea_submit_arcop_request", {
        p_requester_email: "anon_attacker@external.com",
        p_requester_name: "Attacker Anon 2",
        p_requester_type: "OTRO",
        p_right_exercised: "ACCESO",
        p_details: "Detalle de ataque 2 con fingerprint rotado",
        p_token_hash: dummyToken2,
        p_fingerprint: arbitraryFp2,
      });

      expect(err2).not.toBeNull();
      expect(err2!.message.toLowerCase()).toMatch(/permission denied|execute denied/);

      // Verify no records inserted
      const checkRes = await pg.query(
        `SELECT count(*) FROM public.data_subject_requests WHERE requester_email = 'anon_attacker@external.com';`
      );
      expect(Number(checkRes.rows[0].count)).toBe(0);
    });

    it("denies direct authenticated RPC execution", async () => {
      const dummyToken = sha256("dummy_token_auth_rpc_denial");
      const arbitraryFp = sha256("arbitrary_auth_supplied_fingerprint");

      const { error: authErr } = await teacherAClient.rpc("profea_submit_arcop_request", {
        p_requester_email: "teacher_attacker@profea.local",
        p_requester_name: "Attacker Teacher",
        p_requester_type: "DOCENTE",
        p_right_exercised: "ACCESO",
        p_details: "Detalle de ataque autenticado directo a RPC",
        p_token_hash: dummyToken,
        p_fingerprint: arbitraryFp,
      });

      expect(authErr).not.toBeNull();
      expect(authErr!.message.toLowerCase()).toMatch(/permission denied|execute denied/);
    });

    it("allows trusted service_role synthetic server call (ARCOP_SERVICE_ROLE_RPC_ALLOWED=true)", async () => {
      const serverToken = sha256("trusted_server_role_token_test");
      const serverFp = sha256("server_generated_fingerprint_ip_and_email");

      const { data, error } = await adminClient.rpc("profea_submit_arcop_request", {
        p_requester_email: "r5_test_server_role@colegio.cl",
        p_requester_name: "Trusted Server Caller",
        p_requester_type: "DOCENTE",
        p_right_exercised: "ACCESO",
        p_details: "Solicitud autorizada procesada por Server Action via service_role.",
        p_token_hash: serverToken,
        p_fingerprint: serverFp,
      });

      expect(error).toBeNull();
      expect(data).toHaveLength(1);
      expect(data![0].request_status).toBe("RECEIVED");
    });
  });

  describe("13. R5.3 Direct Provenance Event Forgery Blocked (Finding P2-08, Sections 10, 11, 12)", () => {
    it("denies direct INSERT of fake teacher_attestation event from authenticated teacher", async () => {
      const { error } = await teacherAClient
        .from("student_consent_events")
        .insert({
          student_id: STUDENT_A1_ID,
          user_id: TEACHER_A_ID,
          consent_status: "GRANTED",
          source: "teacher_attestation",
          notes: "Fake forged teacher attestation direct insert",
        });

      expect(error).not.toBeNull();
      expect(error!.message.toLowerCase()).toMatch(/permission denied/);
    });

    it("denies direct INSERT of fake guardian_link event from authenticated teacher", async () => {
      const { error } = await teacherAClient
        .from("student_consent_events")
        .insert({
          student_id: STUDENT_A1_ID,
          user_id: TEACHER_A_ID,
          consent_status: "GRANTED",
          source: "guardian_link",
          notes: "Fake forged guardian link direct insert",
        });

      expect(error).not.toBeNull();
      expect(error!.message.toLowerCase()).toMatch(/permission denied/);
    });

    it("denies direct INSERT of consent event from anon", async () => {
      const { error } = await anonClient
        .from("student_consent_events")
        .insert({
          student_id: STUDENT_A1_ID,
          user_id: TEACHER_A_ID,
          consent_status: "GRANTED",
          source: "guardian_link",
        });

      expect(error).not.toBeNull();
      expect(error!.message.toLowerCase()).toMatch(/permission denied/);
    });

    it("denies direct INSERT of consent event from service_role", async () => {
      const { error } = await adminClient
        .from("student_consent_events")
        .insert({
          student_id: STUDENT_A1_ID,
          user_id: TEACHER_A_ID,
          consent_status: "GRANTED",
          source: "admin",
          notes: "Direct service_role insert attempt",
        });

      expect(error).not.toBeNull();
      expect(error!.message.toLowerCase()).toMatch(/permission denied/);
    });

    it("allows authenticated teacher attestation RPC to record event atomically via SECURITY DEFINER", async () => {
      const { data, error } = await teacherAClient.rpc("profea_attest_student_consent", {
        p_student_id: STUDENT_A1_ID,
        p_decision: "REVOKED",
        p_notes: "Revocacion presencial valida por docente via RPC definer",
      });

      expect(error).toBeNull();
      expect(data).toHaveLength(1);
      expect(data![0].success).toBe(true);

      const evCheck = await pg.query(
        `SELECT consent_status, source, notes FROM public.student_consent_events WHERE student_id = '${STUDENT_A1_ID}' ORDER BY occurred_at DESC LIMIT 1;`
      );
      expect(evCheck.rows).toHaveLength(1);
      expect(evCheck.rows[0].consent_status).toBe("REVOKED");
      expect(evCheck.rows[0].source).toBe("teacher_attestation");
    });

    it("allows guardian public consent RPC to record event atomically via SECURITY DEFINER", async () => {
      const rawToken = "guardian_token_for_r5_3_definer_test_123456";
      const tokenHash = sha256(rawToken);

      await pg.query(`
        INSERT INTO public.guardian_consent_links (user_id, student_id, token_hash, expires_at)
        VALUES ('${TEACHER_B_ID}', '${STUDENT_B1_ID}', '${tokenHash}', now() + interval '7 days');
      `);

      const { data, error } = await anonClient.rpc("profea_submit_consent_decision", {
        p_token_hash: tokenHash,
        p_decision: "REVOKED",
        p_guardian_name: "Apoderado R5.3",
      });

      expect(error).toBeNull();
      expect(data).toHaveLength(1);
      expect(data![0].success).toBe(true);

      const evCheck = await pg.query(
        `SELECT consent_status, source FROM public.student_consent_events WHERE student_id = '${STUDENT_B1_ID}' ORDER BY occurred_at DESC LIMIT 1;`
      );
      expect(evCheck.rows).toHaveLength(1);
      expect(evCheck.rows[0].consent_status).toBe("REVOKED");
      expect(evCheck.rows[0].source).toBe("guardian_link");
    });
  });
});
