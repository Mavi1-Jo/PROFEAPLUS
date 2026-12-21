/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFEA-18 / PROFEA-19: exportación DOCX y PDF, y enlace público para estudiantes sin clave de respuestas. Contra Postgres local real, con datos ficticios.
 */

import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { execFileSync } from "child_process";
import { LEGAL_TERMS_VERSION, LEGAL_PRIVACY_VERSION, LEGAL_TEACHER_RESPONSIBILITY_VERSION } from "@/lib/legal/legal-versions";
import { NextRequest } from "next/server";
import JSZip from "jszip";
import { createTestPrepDocument, exportTestPrepDocumentDocx, exportTestPrepDocumentPdf, createTestPrepShareLink, revokeTestPrepShareLink } from "@/app/actions/test-prep";
import { GET as publicDownload } from "@/app/api/public/test-prep/[token]/route";

function getLocalSupabaseCredentials() {
  let apiUrl = "http://127.0.0.1:54321";
  let serviceRoleKey = "";
  let anonKey = "";

  try {
    const cmd = process.platform === "win32" ? "cmd.exe" : "npx";
    const args = process.platform === "win32" ? ["/c", "npx", "supabase", "status", "--output", "json"] : ["supabase", "status", "--output", "json"];
    const raw = execFileSync(cmd, args, { encoding: "utf8", shell: false });
    const jsonStart = raw.indexOf("{");
    const jsonEnd = raw.lastIndexOf("}");
    if (jsonStart !== -1 && jsonEnd !== -1) {
      const parsed = JSON.parse(raw.substring(jsonStart, jsonEnd + 1));
      apiUrl = parsed.API_URL || apiUrl;
      serviceRoleKey = parsed.SERVICE_ROLE_KEY || parsed.SECRET_KEY || "";
      anonKey = parsed.ANON_KEY || parsed.PUBLISHABLE_KEY || "";
    }
  } catch (e) {
    // Fallback if worker context fails
  }

  // Fail-closed security guard: strictly prohibit remote hosts (*.supabase.co)
  const urlObj = new URL(apiUrl);
  if (urlObj.hostname !== "127.0.0.1" && urlObj.hostname !== "localhost") {
    throw new Error(`REMOTE_SUPABASE_FORBIDDEN: Target URL ${apiUrl} is not local. Certification requires LOCAL_ONLY.`);
  }

  if (!serviceRoleKey || !anonKey) {
    throw new Error("LOCAL_SUPABASE_CREDENTIALS_MISSING: Unable to resolve local Supabase keys via CLI.");
  }

  return { apiUrl, serviceRoleKey, anonKey };
}

let currentSupabaseClient: any;

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => currentSupabaseClient,
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

describe("PROFEA-18/19 — exportación y enlace público (Postgres y Storage reales, sin IA)", () => {
  let adminClient: any;
  let teacherAId: string;
  let teacherBId: string;
  let clientTeacherA: any;
  let clientTeacherB: any;
  let courseA: string;
  let courseB: string;

  beforeAll(async () => {
    const creds = getLocalSupabaseCredentials();
    process.env.NEXT_PUBLIC_SUPABASE_URL = creds.apiUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = creds.serviceRoleKey;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = creds.anonKey;
    adminClient = createSupabaseJsClient(creds.apiUrl, creds.serviceRoleKey, { auth: { persistSession: false } });
    const ts = Date.now();
    const pw = "TestPassword123!";
    const emailA = `p17_a_${ts}@test.local`;
    const emailB = `p17_b_${ts}@test.local`;
    teacherAId = (await adminClient.auth.admin.createUser({ email: emailA, password: pw, email_confirm: true })).data.user!.id;
    teacherBId = (await adminClient.auth.admin.createUser({ email: emailB, password: pw, email_confirm: true })).data.user!.id;
    const anonA = createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false } });
    const { data: sA } = await anonA.auth.signInWithPassword({ email: emailA, password: pw });
    const anonB = createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false } });
    const { data: sB } = await anonB.auth.signInWithPassword({ email: emailB, password: pw });
    const mk = (token?: string) =>
      createSupabaseJsClient(creds.apiUrl, creds.anonKey, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
    clientTeacherA = mk(sA.session?.access_token);
    clientTeacherB = mk(sB.session?.access_token);
    clientTeacherA.auth.getUser = async () => ({ data: { user: { id: teacherAId } }, error: null });
    clientTeacherB.auth.getUser = async () => ({ data: { user: { id: teacherBId } }, error: null });
  });

  beforeAll(async () => {
    for (const id of [teacherAId, teacherBId]) {
      const { error } = await adminClient.from("canonical_legal_acceptances").insert(
        ([["terms", LEGAL_TERMS_VERSION], ["privacy", LEGAL_PRIVACY_VERSION], ["teacherResponsibility", LEGAL_TEACHER_RESPONSIBILITY_VERSION]] as const)
          .map(([document_type, document_version]) => ({ user_id: id, document_type, document_version, acceptance_source: "signup" })),
      );
      if (error) throw new Error(error.message);
    }
    courseA = (await adminClient.from("courses").insert({ user_id: teacherAId, name: "Curso A ficticio", level: "6° Básico" }).select("id").single()).data.id;
    courseB = (await adminClient.from("courses").insert({ user_id: teacherBId, name: "Curso B ficticio", level: "6° Básico" }).select("id").single()).data.id;
  });

  afterAll(async () => {
    if (teacherAId) await adminClient.auth.admin.deleteUser(teacherAId);
    if (teacherBId) await adminClient.auth.admin.deleteUser(teacherBId);
  });

  const ANSWER = "RESPUESTA-SECRETA-42";
  let documentId: string;
  let teacherExportId: string;

  const fileText = async (buffer: ArrayBuffer) => (await (await JSZip.loadAsync(buffer)).file("word/document.xml")!.async("string"));
  const exportRow = async (id: string) => (await adminClient.from("test_prep_exports").select("*").eq("id", id).single()).data;
  const download = async (id: string) => {
    const row = await exportRow(id);
    const { data } = await adminClient.storage.from(row.storage_bucket).download(row.storage_path);
    return data.arrayBuffer();
  };
  const open = (shareUrl: string) => {
    const token = shareUrl.split("/").pop()!;
    return publicDownload(new NextRequest(`http://localhost/api/public/test-prep/${token}`), { params: Promise.resolve({ token }) });
  };

  beforeAll(async () => {
    currentSupabaseClient = clientTeacherA;
    const created = await createTestPrepDocument({ title: "Prueba ficticia", subject: "Matemáticas", level: "6° Básico" });
    if (!created.ok) throw new Error(created.error);
    documentId = created.data.id;
    const q = await adminClient.from("test_prep_questions").insert({
      document_id: documentId, user_id: teacherAId, order_index: 1, question_number: 1,
      question_text: "Cuánto es 6 por 7", question_type: "short_answer", correct_answer: ANSWER, explanation: "Explicación docente", points: 1,
    });
    if (q.error) throw new Error(q.error.message);
    const u = await adminClient.from("test_prep_documents").update({ status: "generated", include_answers: true }).eq("id", documentId);
    if (u.error) throw new Error(u.error.message);
  });

  it("exporta DOCX docente con clave, DOCX estudiante sin clave y un PDF", async () => {
    currentSupabaseClient = clientTeacherA;
    const teacher = await exportTestPrepDocumentDocx(documentId);
    const student = await exportTestPrepDocumentDocx(documentId, "student");
    const pdf = await exportTestPrepDocumentPdf(documentId, "student");
    if (!teacher.ok || !student.ok || !pdf.ok) throw new Error("export failed");
    teacherExportId = teacher.data.exportId;
    expect(await fileText(await download(teacher.data.exportId))).toContain(ANSWER);
    expect(await fileText(await download(student.data.exportId))).not.toContain(ANSWER);
    expect(new TextDecoder().decode((await download(pdf.data.exportId)).slice(0, 5))).toBe("%PDF-");
  });

  it("el enlace público entrega la versión estudiante, sin la clave", async () => {
    currentSupabaseClient = clientTeacherA;
    await exportTestPrepDocumentDocx(documentId); // la última exportación es la docente
    const link = await createTestPrepShareLink({ documentId });
    if (!link.ok) throw new Error(link.error);
    const res = await open(link.data.shareUrl);
    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    const text = await fileText(await (await fetch(res.headers.get("location")!)).arrayBuffer());
    expect(text).toContain("Cuánto es 6 por 7");
    expect(text).not.toContain(ANSWER);
    expect((await revokeTestPrepShareLink(link.data.linkId)).ok).toBe(true);
    expect((await open(link.data.shareUrl)).status).toBe(404);
  });

  it("rechaza compartir la versión docente y las acciones de otro docente", async () => {
    currentSupabaseClient = clientTeacherA;
    expect((await createTestPrepShareLink({ documentId, exportId: teacherExportId })).ok).toBe(false);
    currentSupabaseClient = clientTeacherB;
    expect((await exportTestPrepDocumentDocx(documentId)).ok).toBe(false);
    expect((await createTestPrepShareLink({ documentId })).ok).toBe(false);
  });
});
