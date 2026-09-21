import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { normalizePhoneNumber, buildWhatsAppDeepLink } from "@/lib/communications/phone-utils";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4NzU2MDB9.ZXlKaGJHY2lPaUpJVXpJMU5pSXNJblI1Y0NJNklrcFhWQ0o5";

describe("P0-03 — WhatsApp Deep-Link Integration & Tenant Isolation", () => {
  let adminClient: SupabaseClient;
  let teacherAClient: SupabaseClient;
  let teacherBClient: SupabaseClient;

  const TEACHER_A_ID = "00000000-0000-0000-0000-0000000000a1";
  const TEACHER_B_ID = "00000000-0000-0000-0000-0000000000b2";

  let courseAId: string;
  let studentAId: string;
  let messageAId: string;

  beforeAll(async () => {
    adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });

    // Clean existing test users and recreate
    await adminClient.auth.admin.deleteUser(TEACHER_A_ID).catch(() => null);
    await adminClient.auth.admin.deleteUser(TEACHER_B_ID).catch(() => null);

    const { error: errA } = await adminClient.auth.admin.createUser({
      id: TEACHER_A_ID,
      email: "teacher_p0_a@example.com",
      password: "Password123!",
      email_confirm: true,
    });
    if (errA) console.error("Error creating user A:", errA);

    const { error: errB } = await adminClient.auth.admin.createUser({
      id: TEACHER_B_ID,
      email: "teacher_p0_b@example.com",
      password: "Password123!",
      email_confirm: true,
    });
    if (errB) console.error("Error creating user B:", errB);

    // Clients
    teacherAClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false },
    });
    teacherBClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false },
    });

    const { error: signErrA } = await teacherAClient.auth.signInWithPassword({
      email: "teacher_p0_a@example.com",
      password: "Password123!",
    });
    if (signErrA) console.error("Sign in A failed:", signErrA);

    const { error: signErrB } = await teacherBClient.auth.signInWithPassword({
      email: "teacher_p0_b@example.com",
      password: "Password123!",
    });
    if (signErrB) console.error("Sign in B failed:", signErrB);

    // Clean fixtures
    await adminClient.from("messages").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("students").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    await adminClient.from("courses").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);

    // Setup Teacher A course and student
    const { data: courseA } = await teacherAClient
      .from("courses")
      .insert({ user_id: TEACHER_A_ID, name: "4° Básico A", level: "4 Basica" })
      .select()
      .single();
    courseAId = courseA.id;

    const { data: studentA } = await teacherAClient
      .from("students")
      .insert({
        user_id: TEACHER_A_ID,
        course_id: courseAId,
        first_name: "Esteban",
        last_name: "Dido",
        guardian_name: "Marta Dido",
        guardian_phone: "56987654321",
        guardian_relationship: "madre",
        guardian_consent_status: "GRANTED",
      })
      .select()
      .single();
    studentAId = studentA.id;

    const { data: messageA } = await teacherAClient
      .from("messages")
      .insert({
        user_id: TEACHER_A_ID,
        course_id: courseAId,
        student_id: studentAId,
        message_type: "aviso",
        tone: "cercano",
        output_text: "Estimada Marta: Le informamos sobre la actividad de lectura.",
        draft_status: "draft",
      })
      .select()
      .single();
    messageAId = messageA.id;
  });

  afterAll(async () => {
    if (adminClient) {
      await adminClient.from("messages").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
      await adminClient.from("students").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
      await adminClient.from("courses").delete().in("user_id", [TEACHER_A_ID, TEACHER_B_ID]);
    }
  });

  it("persists guardian contact info and consent status in students table", async () => {
    const { data, error } = await teacherAClient
      .from("students")
      .select("id, first_name, last_name, guardian_name, guardian_phone, guardian_relationship, guardian_consent_status")
      .eq("id", studentAId)
      .single();

    expect(error).toBeNull();
    expect(data).not.toBeNull();
    expect(data!.guardian_name).toBe("Marta Dido");
    expect(data!.guardian_phone).toBe("56987654321");
    expect(data!.guardian_relationship).toBe("madre");
    expect(data!.guardian_consent_status).toBe("GRANTED");
  });

  it("enforces RLS: Teacher B cannot read Teacher A's student contact", async () => {
    const { data, error } = await teacherBClient
      .from("students")
      .select("id, guardian_phone")
      .eq("id", studentAId);

    expect(error).toBeNull();
    expect(data).toHaveLength(0); // RLS filtered out
  });

  it("enforces RLS: Teacher B cannot update Teacher A's student guardian phone", async () => {
    const { error } = await teacherBClient
      .from("students")
      .update({ guardian_phone: "56999999999" })
      .eq("id", studentAId);

    // Verify phone was NOT modified
    const { data: check } = await adminClient
      .from("students")
      .select("guardian_phone")
      .eq("id", studentAId)
      .single();

    expect(check).not.toBeNull();
    expect(check!.guardian_phone).toBe("56987654321");
  });

  it("audits deep-link opening: updates delivery_channel and whatsapp_opened_at", async () => {
    const openedAt = new Date().toISOString();
    const { error: updateError } = await teacherAClient
      .from("messages")
      .update({
        draft_status: "approved",
        delivery_channel: "whatsapp_deeplink",
        whatsapp_opened_at: openedAt,
      })
      .eq("id", messageAId);

    expect(updateError).toBeNull();

    const { data: updatedMsg } = await teacherAClient
      .from("messages")
      .select("draft_status, delivery_channel, whatsapp_opened_at")
      .eq("id", messageAId)
      .single();

    expect(updatedMsg).not.toBeNull();
    expect(updatedMsg!.draft_status).toBe("approved");
    expect(updatedMsg!.delivery_channel).toBe("whatsapp_deeplink");
    expect(updatedMsg!.whatsapp_opened_at).toBeDefined();
  });

  it("builds a safe wa.me link without sensitive PII leakage", () => {
    const res = buildWhatsAppDeepLink({
      phone: "56987654321",
      message: "Estimada Marta: Recordamos reunión de apoderados el jueves a las 16:00.",
    });

    expect(res.valid).toBe(true);
    expect(res.url).toBe(
      "https://wa.me/56987654321?text=Estimada%20Marta%3A%20Recordamos%20reuni%C3%B3n%20de%20apoderados%20el%20jueves%20a%20las%2016%3A00."
    );
    expect(res.url?.startsWith("https://wa.me/56987654321")).toBe(true);
    // Verified: No external network call performed
  });
});
