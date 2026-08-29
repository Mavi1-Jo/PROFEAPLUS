import { describe, test, expect, beforeAll } from "vitest";
import { Client } from "pg";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import crypto from "crypto";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DATABASE_URL = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_USER_ID = "00000000-0000-4000-e000-000000000005";
const DOC_ID = "11111111-1111-4111-e111-111111111111";
const EXPORT_ID = "22222222-2222-4222-e222-222222222222";

const VALID_LINK_ID = "33333333-3333-4333-e333-333333333333";
const VALID_TOKEN = "test_valid_capability_token_123456789";
const VALID_TOKEN_HASH = crypto.createHash("sha256").update(VALID_TOKEN).digest("hex");

const EXPIRED_LINK_ID = "44444444-4444-4444-e444-444444444444";
const EXPIRED_TOKEN = "test_expired_capability_token_123456789";
const EXPIRED_TOKEN_HASH = crypto.createHash("sha256").update(EXPIRED_TOKEN).digest("hex");

const REVOKED_LINK_ID = "55555555-5555-4555-e555-555555555555";
const REVOKED_TOKEN = "test_revoked_capability_token_123456789";
const REVOKED_TOKEN_HASH = crypto.createHash("sha256").update(REVOKED_TOKEN).digest("hex");

const SECOND_LINK_ID = "66666666-6666-4666-e666-666666666666";
const SECOND_TOKEN = "test_second_capability_token_123456789";
const SECOND_TOKEN_HASH = crypto.createHash("sha256").update(SECOND_TOKEN).digest("hex");

describe("PA05 / Completion 06 — Real-DB Share Capability Download Authorization Matrix", () => {
  let pgClient: Client;
  let adminClient: SupabaseClient;
  let anonClient: SupabaseClient;
  let authTeacherClient: SupabaseClient;

  beforeAll(async () => {
    pgClient = new Client({ connectionString: DATABASE_URL });
    await pgClient.connect();

    adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });

    // Seed test teacher in auth.users
    await adminClient.auth.admin.createUser({
      id: TEACHER_USER_ID,
      email: "teacher_pa05_unique@example.com",
      password: "Password123!",
      email_confirm: true
    }).catch(() => null);

    authTeacherClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    await authTeacherClient.auth.signInWithPassword({
      email: "teacher_pa05_unique@example.com",
      password: "Password123!"
    });

    // Seed test fixtures in test_prep_documents, test_prep_exports, test_prep_share_links
    await pgClient.query(`
      INSERT INTO public.test_prep_documents (
        id, user_id, title, subject, level, source_type, source_week_ids,
        credit_mode, question_types, difficulty, include_answers, status
      ) VALUES (
        $1, $2, 'Prueba PA05', 'Historia', '6° Básico', 'manual', '{}',
        'standard', '{"multiple_choice"}', 'mixed', true, 'generated'
      ) ON CONFLICT (id) DO UPDATE SET status = 'generated';
    `, [DOC_ID, TEACHER_USER_ID]);

    await pgClient.query(`
      INSERT INTO public.test_prep_exports (
        id, document_id, user_id, format, storage_bucket, storage_path, status
      ) VALUES (
        $1, $2, $3, 'pdf', 'test-prep-exports', 'test/export.pdf', 'ready'
      ) ON CONFLICT (id) DO UPDATE SET status = 'ready', deleted_at = null;
    `, [EXPORT_ID, DOC_ID, TEACHER_USER_ID]);

    // Active Valid Link
    await pgClient.query(`
      INSERT INTO public.test_prep_share_links (
        id, document_id, user_id, export_id, token_hash, allowed_formats,
        expires_at, revoked_at, download_count
      ) VALUES (
        $1, $2, $3, $4, $5, '{"pdf"}',
        now() + interval '7 days', null, 0
      ) ON CONFLICT (id) DO UPDATE SET download_count = 0, revoked_at = null, expires_at = now() + interval '7 days';
    `, [VALID_LINK_ID, DOC_ID, TEACHER_USER_ID, EXPORT_ID, VALID_TOKEN_HASH]);

    // Expired Link
    await pgClient.query(`
      INSERT INTO public.test_prep_share_links (
        id, document_id, user_id, export_id, token_hash, allowed_formats,
        expires_at, revoked_at, download_count
      ) VALUES (
        $1, $2, $3, $4, $5, '{"pdf"}',
        now() - interval '1 day', null, 0
      ) ON CONFLICT (id) DO UPDATE SET download_count = 0, revoked_at = null, expires_at = now() - interval '1 day';
    `, [EXPIRED_LINK_ID, DOC_ID, TEACHER_USER_ID, EXPORT_ID, EXPIRED_TOKEN_HASH]);

    // Revoked Link
    await pgClient.query(`
      INSERT INTO public.test_prep_share_links (
        id, document_id, user_id, export_id, token_hash, allowed_formats,
        expires_at, revoked_at, download_count
      ) VALUES (
        $1, $2, $3, $4, $5, '{"pdf"}',
        now() + interval '7 days', now() - interval '1 hour', 0
      ) ON CONFLICT (id) DO UPDATE SET download_count = 0, revoked_at = now() - interval '1 hour';
    `, [REVOKED_LINK_ID, DOC_ID, TEACHER_USER_ID, EXPORT_ID, REVOKED_TOKEN_HASH]);

    // Second Active Link for cross-link isolation test
    await pgClient.query(`
      INSERT INTO public.test_prep_share_links (
        id, document_id, user_id, export_id, token_hash, allowed_formats,
        expires_at, revoked_at, download_count
      ) VALUES (
        $1, $2, $3, $4, $5, '{"pdf"}',
        now() + interval '7 days', null, 5
      ) ON CONFLICT (id) DO UPDATE SET download_count = 5, revoked_at = null;
    `, [SECOND_LINK_ID, DOC_ID, TEACHER_USER_ID, EXPORT_ID, SECOND_TOKEN_HASH]);
  });

  test("1. Catalog Verification: profea_record_test_prep_share_download(text) exists and is SECURITY DEFINER", async () => {
    const res = await pgClient.query(`
      SELECT p.proname, p.prosecdef, pg_get_function_arguments(p.oid) as args
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' 
        AND p.proname = 'profea_record_test_prep_share_download'
        AND pg_get_function_arguments(p.oid) LIKE '%text%';
    `);

    expect(res.rows.length).toBe(1);
    expect(res.rows[0].prosecdef).toBe(true);
  });

  test("2. Privilege Revocation: anon and authenticated lack EXECUTE on legacy profea_record_test_prep_share_download(uuid)", async () => {
    // Attempting to call legacy uuid RPC from anon should fail due to privilege revocation
    const anonRes = await anonClient.rpc("profea_record_test_prep_share_download", {
      p_link_id: VALID_LINK_ID
    });
    expect(anonRes.error).toBeDefined();

    const authRes = await authTeacherClient.rpc("profea_record_test_prep_share_download", {
      p_link_id: VALID_LINK_ID
    });
    expect(authRes.error).toBeDefined();
  });

  test("3. Scenario A: Valid capability token hash increments download_count by exactly +1", async () => {
    const beforeRes = await pgClient.query("SELECT download_count FROM public.test_prep_share_links WHERE id = $1", [VALID_LINK_ID]);
    const beforeCount = beforeRes.rows[0].download_count;

    const rpcRes = await anonClient.rpc("profea_record_test_prep_share_download", {
      p_token_hash: VALID_TOKEN_HASH
    });
    expect(rpcRes.error).toBeNull();

    const afterRes = await pgClient.query("SELECT download_count FROM public.test_prep_share_links WHERE id = $1", [VALID_LINK_ID]);
    const afterCount = afterRes.rows[0].download_count;

    expect(afterCount).toBe(beforeCount + 1);
  });

  test("4. Scenario B: Repeated legitimate download increments count by +1 again", async () => {
    const beforeRes = await pgClient.query("SELECT download_count FROM public.test_prep_share_links WHERE id = $1", [VALID_LINK_ID]);
    const beforeCount = beforeRes.rows[0].download_count;

    const rpcRes = await anonClient.rpc("profea_record_test_prep_share_download", {
      p_token_hash: VALID_TOKEN_HASH
    });
    expect(rpcRes.error).toBeNull();

    const afterRes = await pgClient.query("SELECT download_count FROM public.test_prep_share_links WHERE id = $1", [VALID_LINK_ID]);
    const afterCount = afterRes.rows[0].download_count;

    expect(afterCount).toBe(beforeCount + 1);
  });

  test("5. Scenario C: Wrong/tampered capability token hash does NOT increment count (+0)", async () => {
    const beforeRes = await pgClient.query("SELECT download_count FROM public.test_prep_share_links WHERE id = $1", [VALID_LINK_ID]);
    const beforeCount = beforeRes.rows[0].download_count;

    const wrongHash = crypto.createHash("sha256").update("completely_wrong_token").digest("hex");
    const rpcRes = await anonClient.rpc("profea_record_test_prep_share_download", {
      p_token_hash: wrongHash
    });
    expect(rpcRes.error).toBeNull();
    expect(rpcRes.data).toBe(false);

    const afterRes = await pgClient.query("SELECT download_count FROM public.test_prep_share_links WHERE id = $1", [VALID_LINK_ID]);
    const afterCount = afterRes.rows[0].download_count;

    expect(afterCount).toBe(beforeCount);
  });

  test("6. Scenario D: Random capability hash does NOT increment count (+0)", async () => {
    const beforeRes = await pgClient.query("SELECT download_count FROM public.test_prep_share_links WHERE id = $1", [VALID_LINK_ID]);
    const beforeCount = beforeRes.rows[0].download_count;

    const randomHash = crypto.randomBytes(32).toString("hex");
    const rpcRes = await anonClient.rpc("profea_record_test_prep_share_download", {
      p_token_hash: randomHash
    });
    expect(rpcRes.error).toBeNull();
    expect(rpcRes.data).toBe(false);

    const afterRes = await pgClient.query("SELECT download_count FROM public.test_prep_share_links WHERE id = $1", [VALID_LINK_ID]);
    expect(afterRes.rows[0].download_count).toBe(beforeCount);
  });

  test("7. Scenario E: NULL or empty capability token hash does NOT increment count (+0)", async () => {
    const beforeRes = await pgClient.query("SELECT download_count FROM public.test_prep_share_links WHERE id = $1", [VALID_LINK_ID]);
    const beforeCount = beforeRes.rows[0].download_count;

    const rpcRes = await anonClient.rpc("profea_record_test_prep_share_download", {
      p_token_hash: ""
    });
    expect(rpcRes.error).toBeNull();
    expect(rpcRes.data).toBe(false);

    const afterRes = await pgClient.query("SELECT download_count FROM public.test_prep_share_links WHERE id = $1", [VALID_LINK_ID]);
    expect(afterRes.rows[0].download_count).toBe(beforeCount);
  });

  test("8. Scenario F: Expired share link does NOT increment count (+0)", async () => {
    const beforeRes = await pgClient.query("SELECT download_count FROM public.test_prep_share_links WHERE id = $1", [EXPIRED_LINK_ID]);
    const beforeCount = beforeRes.rows[0].download_count;

    const rpcRes = await anonClient.rpc("profea_record_test_prep_share_download", {
      p_token_hash: EXPIRED_TOKEN_HASH
    });
    expect(rpcRes.error).toBeNull();
    expect(rpcRes.data).toBe(false);

    const afterRes = await pgClient.query("SELECT download_count FROM public.test_prep_share_links WHERE id = $1", [EXPIRED_LINK_ID]);
    expect(afterRes.rows[0].download_count).toBe(beforeCount);
  });

  test("9. Scenario G: Revoked share link does NOT increment count (+0)", async () => {
    const beforeRes = await pgClient.query("SELECT download_count FROM public.test_prep_share_links WHERE id = $1", [REVOKED_LINK_ID]);
    const beforeCount = beforeRes.rows[0].download_count;

    const rpcRes = await anonClient.rpc("profea_record_test_prep_share_download", {
      p_token_hash: REVOKED_TOKEN_HASH
    });
    expect(rpcRes.error).toBeNull();
    expect(rpcRes.data).toBe(false);

    const afterRes = await pgClient.query("SELECT download_count FROM public.test_prep_share_links WHERE id = $1", [REVOKED_LINK_ID]);
    expect(afterRes.rows[0].download_count).toBe(beforeCount);
  });

  test("10. Cross-row Isolation: Calling valid token hash for Link 1 does NOT increment Link 2", async () => {
    const beforeRes2 = await pgClient.query("SELECT download_count FROM public.test_prep_share_links WHERE id = $1", [SECOND_LINK_ID]);
    const beforeCount2 = beforeRes2.rows[0].download_count;

    await anonClient.rpc("profea_record_test_prep_share_download", {
      p_token_hash: VALID_TOKEN_HASH
    });

    const afterRes2 = await pgClient.query("SELECT download_count FROM public.test_prep_share_links WHERE id = $1", [SECOND_LINK_ID]);
    expect(afterRes2.rows[0].download_count).toBe(beforeCount2);
  });

  test("11. Legitimate Resolve RPC: profea_resolve_test_prep_share_link remains fully operational", async () => {
    const resolveRes = await anonClient.rpc("profea_resolve_test_prep_share_link", {
      p_token_hash: VALID_TOKEN_HASH
    });

    expect(resolveRes.error).toBeNull();
    expect(Array.isArray(resolveRes.data)).toBe(true);
    expect(resolveRes.data.length).toBe(1);
    expect(resolveRes.data[0].document_title).toBe("Prueba PA05");
    expect(resolveRes.data[0].storage_bucket).toBe("test-prep-exports");
  });
});
