import { describe, test, expect, vi, beforeAll, afterAll } from "vitest";
import { Client } from "pg";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": "203.0.113.94" }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: vi.fn() }));

import { createClient as createServerClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { submitArcopRequest } from "@/app/actions/arcop";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DATABASE_URL = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const TEACHER_ID = "00000000-0000-4000-a000-000000000942";
const EMAIL = "teacher_942@example.test";

// PROFEA-942 (SEC-04): con base real, el docente ve la solicitud que envió con su sesión.
describe("PROFEA-942 — solicitud de datos vinculada a la cuenta (base real)", () => {
  let pg: Client;
  let teacher: SupabaseClient;

  beforeAll(async () => {
    pg = new Client({ connectionString: DATABASE_URL });
    await pg.connect();
    const service = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    await service.auth.admin.createUser({ id: TEACHER_ID, email: EMAIL, password: "Password123!", email_confirm: true });
    teacher = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    await teacher.auth.signInWithPassword({ email: EMAIL, password: "Password123!" });
    vi.mocked(createServiceClient).mockReturnValue(service as never);
    vi.mocked(createServerClient).mockResolvedValue(teacher as never);
    vi.stubEnv("ARCOP_HMAC_SECRET", "secreto-de-prueba");
  });

  afterAll(async () => {
    await pg.query("DELETE FROM public.data_subject_requests WHERE requester_email = $1", [EMAIL]);
    await pg.end();
  });

  test("queda con su user_id y la puede leer", async () => {
    const result = await submitArcopRequest({
      requesterEmail: EMAIL,
      requesterName: "Persona Ficticia",
      requesterType: "DOCENTE",
      rightExercised: "ACCESO",
      details: "Solicito acceso a mis datos personales ficticios.",
    });
    expect(result.success).toBe(true);
    const { data } = await teacher.from("data_subject_requests").select("id, user_id");
    expect(data).toEqual([{ id: result.requestId, user_id: TEACHER_ID }]);
  });
});
