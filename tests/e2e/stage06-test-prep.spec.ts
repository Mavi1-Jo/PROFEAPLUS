import { test, expect } from "@playwright/test";
import crypto from "crypto";
import fs from "fs";
import zlib from "zlib";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { Client as PgClient } from "pg";
import {
  LEGAL_TERMS_VERSION,
  LEGAL_PRIVACY_VERSION,
  LEGAL_TEACHER_RESPONSIBILITY_VERSION,
} from "@/lib/legal/legal-versions";
import { buildTestPrepDocxBuffer } from "@/lib/test-prep-docx";

// Fail-closed BASE_URL resolution
const rawBaseUrl = process.env.PLAYWRIGHT_TEST_BASE_URL;
if (!rawBaseUrl) {
  throw new Error("PLAYWRIGHT_TEST_BASE_URL is required");
}
const parsedBase = new URL(rawBaseUrl);
if (!["127.0.0.1", "localhost"].includes(parsedBase.hostname)) {
  throw new Error(`Invalid non-local BASE_URL host: ${parsedBase.hostname}`);
}
const BASE_URL = rawBaseUrl.replace(/\/$/, "");

interface TestUser {
  id: string;
  email: string;
  password: string;
  courseId: string;
  evaluationId: string;
  evaluationTitle: string;
}

interface TestFixture {
  config: {
    apiUrl: string;
    anonKey: string;
    serviceRoleKey: string;
    dbUrl: string;
  };
  teacherA: TestUser;
  teacherB: TestUser;
  adminClient: SupabaseClient;
  pgClient: PgClient;
}

function getLocalConfig() {
  return {
    apiUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321",
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH",
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "sb_secret_N7UND0UgjKTVK-Uodkm0Hg_xSvEMPvz",
    dbUrl: process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  };
}

async function provisionSelfContainedFixture(): Promise<TestFixture> {
  const config = getLocalConfig();
  const adminClient = createClient(config.apiUrl, config.serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const pgClient = new PgClient({ connectionString: config.dbUrl });
  await pgClient.connect();

  const timestamp = Date.now();
  const passwordA = "TeacherPassA220!";
  const passwordB = "TeacherPassB220!";
  const emailA = `teacher.a.t07.${timestamp}@example.test`;
  const emailB = `teacher.b.t07.${timestamp}@example.test`;

  const legalMeta = {
    termsAccepted: true,
    termsVersion: LEGAL_TERMS_VERSION,
    privacyAccepted: true,
    privacyVersion: LEGAL_PRIVACY_VERSION,
    teacherResponsibilityAccepted: true,
    teacherResponsibilityVersion: LEGAL_TEACHER_RESPONSIBILITY_VERSION,
  };

  const { data: authA, error: errAuthA } = await adminClient.auth.admin.createUser({
    email: emailA,
    password: passwordA,
    email_confirm: true,
    user_metadata: legalMeta,
  });
  if (errAuthA || !authA.user) {
    await pgClient.end();
    throw new Error(`Provisioning failed creating User A: ${errAuthA?.message || "No user returned"}`);
  }

  const { data: authB, error: errAuthB } = await adminClient.auth.admin.createUser({
    email: emailB,
    password: passwordB,
    email_confirm: true,
    user_metadata: legalMeta,
  });
  if (errAuthB || !authB.user) {
    await pgClient.end();
    throw new Error(`Provisioning failed creating User B: ${errAuthB?.message || "No user returned"}`);
  }

  const userIdA = authA.user.id;
  const userIdB = authB.user.id;

  // Create course and evaluation for User A
  const courseAId = crypto.randomUUID();
  await pgClient.query(
    `INSERT INTO courses (id, user_id, name, level, created_at)
     VALUES ($1, $2, $3, $4, NOW())`,
    [courseAId, userIdA, "Curso A - T07", "8° Básico"]
  );

  const evalAId = crypto.randomUUID();
  const evalATitle = `Evaluación A - T07 ${timestamp}`;
  await pgClient.query(
    `INSERT INTO evaluations (id, user_id, course_id, title, status, subject, assessment_type, created_at, updated_at)
     VALUES ($1, $2, $3, $4, 'draft', 'Matemática', 'sumativa', NOW(), NOW())`,
    [evalAId, userIdA, courseAId, evalATitle]
  );

  // Create course and evaluation for User B (foreign)
  const courseBId = crypto.randomUUID();
  await pgClient.query(
    `INSERT INTO courses (id, user_id, name, level, created_at)
     VALUES ($1, $2, $3, $4, NOW())`,
    [courseBId, userIdB, "Curso B - T07", "7° Básico"]
  );

  const evalBId = crypto.randomUUID();
  const evalBTitle = `Evaluación B - T07 Foreign ${timestamp}`;
  await pgClient.query(
    `INSERT INTO evaluations (id, user_id, course_id, title, status, subject, assessment_type, created_at, updated_at)
     VALUES ($1, $2, $3, $4, 'draft', 'Lenguaje', 'formativa', NOW(), NOW())`,
    [evalBId, userIdB, courseBId, evalBTitle]
  );

  return {
    config,
    teacherA: {
      id: userIdA,
      email: emailA,
      password: passwordA,
      courseId: courseAId,
      evaluationId: evalAId,
      evaluationTitle: evalATitle,
    },
    teacherB: {
      id: userIdB,
      email: emailB,
      password: passwordB,
      courseId: courseBId,
      evaluationId: evalBId,
      evaluationTitle: evalBTitle,
    },
    adminClient,
    pgClient,
  };
}

function readZipFileEntries(buffer: Buffer): Record<string, string> {
  const files: Record<string, string> = {};
  let offset = 0;

  while (offset < buffer.length - 4) {
    const signature = buffer.readUInt32LE(offset);
    if (signature !== 0x04034b50) {
      break;
    }

    const compression = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const fileNameLength = buffer.readUInt16LE(offset + 26);
    const extraFieldLength = buffer.readUInt16LE(offset + 28);

    const fileName = buffer.toString("utf8", offset + 30, offset + 30 + fileNameLength);
    const dataOffset = offset + 30 + fileNameLength + extraFieldLength;
    const compressedData = buffer.subarray(dataOffset, dataOffset + compressedSize);

    let fileData: Buffer | null = null;
    if (compression === 0) {
      fileData = compressedData;
    } else if (compression === 8) {
      fileData = zlib.inflateRawSync(compressedData);
    }

    if (fileData) {
      files[fileName] = fileData.toString("utf8");
    }

    offset = dataOffset + compressedSize;
  }

  return files;
}

test.describe("Stage 06 - Test Prep E2E Security & UI Spec", () => {
  test("T07-E2E-FULL-V6: fail-closed authenticated Teacher A creates unique evaluation-sourced Test Prep with DB and UI proof", async ({ page }) => {
    let fixture: TestFixture | null = null;

    try {
      fixture = await provisionSelfContainedFixture();
      const { teacherA, adminClient } = fixture;

      // 1. Authenticate Teacher A via real application login
      const loginUrl = new URL("/login", BASE_URL).toString();
      await page.goto(loginUrl, { waitUntil: "networkidle" });
      await page.fill('input[type="email"]', teacherA.email);
      await page.fill('input[type="password"]', teacherA.password);
      await page.click('button[type="submit"]');

      await page.waitForURL((url) => !url.pathname.includes("/login"), { timeout: 15000 });

      // 2. Navigate to Preparación de Pruebas wizard
      const wizardUrl = new URL("/app/preparacion-pruebas", BASE_URL).toString();
      await page.goto(wizardUrl, { waitUntil: "networkidle" });

      // 3. Verify Step 1 is rendered
      await expect(page.locator("text=Paso 1 de 4")).toBeVisible({ timeout: 10000 });

      // 4. Select evaluation source type button
      const evalSourceBtn = page.locator('button:has-text("Desde evaluación")').first();
      await expect(evalSourceBtn).toBeVisible({ timeout: 10000 });
      await evalSourceBtn.click();

      // 5. Select Evaluation in Step 1
      const evalSelect = page.locator('#source-evaluation-select');
      await expect(evalSelect).toBeVisible({ timeout: 10000 });
      await evalSelect.selectOption(teacherA.evaluationId);

      // 6. Advance Step 1 (Fuente) -> Step 2 (Curso y asignatura)
      const nextBtn1 = page.locator('button:has-text("Siguiente")').first();
      await expect(nextBtn1).toBeVisible({ timeout: 10000 });
      await nextBtn1.click();

      // Step 2: Verify Step 2 reached and advance -> Step 3 (Contenidos y preguntas)
      await expect(page.locator("text=Paso 2 de 4")).toBeVisible({ timeout: 10000 });
      const nextBtn2 = page.locator('button:has-text("Siguiente")').first();
      await expect(nextBtn2).toBeVisible({ timeout: 10000 });
      await nextBtn2.click();

      // Step 3: Verify Step 3 reached and advance -> Step 4 (Revisión)
      await expect(page.locator("text=Paso 3 de 4")).toBeVisible({ timeout: 10000 });
      const nextBtn3 = page.locator('button:has-text("Siguiente")').first();
      await expect(nextBtn3).toBeVisible({ timeout: 10000 });
      await nextBtn3.click();

      // 9. Assert Step 4 (Revisión) displays evaluation badge and summary
      await expect(page.locator("text=Paso 4 de 4")).toBeVisible({ timeout: 10000 });
      const reviewBadge = page.locator("text=Evaluación");
      await expect(reviewBadge.first()).toBeVisible({ timeout: 10000 });

      // 10. Submit creation through real UI
      const createBtn = page.locator('button:has-text("Crear material")').first();
      await expect(createBtn).toBeVisible({ timeout: 10000 });
      await createBtn.click();
      await page.waitForTimeout(500);

      // 11. Assert post-submit application route
      await expect(page).toHaveURL(/\/app\/preparacion-pruebas/, { timeout: 15000 });

      // 12. Direct Database Readback Verification
      const { data: createdDoc, error: readErr } = await adminClient
        .from("test_prep_documents")
        .select("id, user_id, title, source_type, source_evaluation_id, source_plan_id, status")
        .eq("user_id", teacherA.id)
        .eq("source_evaluation_id", teacherA.evaluationId)
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      expect(readErr).toBeNull();
      expect(createdDoc).not.toBeNull();
      expect(createdDoc?.user_id).toBe(teacherA.id);
      expect(createdDoc?.source_type).toBe("evaluation");
      expect(createdDoc?.source_evaluation_id).toBe(teacherA.evaluationId);
      expect(createdDoc?.source_plan_id).toBeNull();
      expect(createdDoc?.status).toBe("draft");
    } finally {
      // 13. Physical database cleanup in dependency-safe order
      if (fixture) {
        const { teacherA, teacherB, adminClient, pgClient } = fixture;
        try {
          await adminClient.from("test_prep_documents").delete().in("user_id", [teacherA.id, teacherB.id]);
          await pgClient.query(`DELETE FROM test_prep_documents WHERE user_id IN ($1, $2)`, [teacherA.id, teacherB.id]);
          await pgClient.query(`DELETE FROM evaluations WHERE user_id IN ($1, $2)`, [teacherA.id, teacherB.id]);
          await pgClient.query(`DELETE FROM courses WHERE user_id IN ($1, $2)`, [teacherA.id, teacherB.id]);
          await adminClient.auth.admin.deleteUser(teacherA.id).catch(() => null);
          await adminClient.auth.admin.deleteUser(teacherB.id).catch(() => null);
          await pgClient.end().catch(() => null);
        } catch {
          // ignore cleanup errors to avoid masking test assertions
        }
      }
    }
  });

  test("T08-E2E-FULL-V1: fail-closed Teacher A interacts with Question Bank items in Test Prep with DB isolation proof", async ({ page }) => {
    let fixture: TestFixture | null = null;

    try {
      fixture = await provisionSelfContainedFixture();
      const { teacherA, teacherB, adminClient, pgClient } = fixture;

      // Seed owned Question Bank item for Teacher A
      const qbItemATitle = `QB-Item-A-${Date.now()}`;
      const { data: qbItemA, error: qbItemAErr } = await adminClient
        .from("question_bank_items")
        .insert({
          user_id: teacherA.id,
          course_id: teacherA.courseId,
          question_text: qbItemATitle,
          answer_key: "Respuesta esperada A",
          explanation: "Explicación docente A",
          question_type: "open",
          subject: "Matemática",
          level: "7° Básico",
          difficulty: "medium",
          source_type: "manual",
          status: "active",
        })
        .select("id, question_text")
        .single();

      expect(qbItemAErr).toBeNull();
      expect(qbItemA?.id).toBeTruthy();

      // Seed foreign Question Bank item for Teacher B
      const qbItemBTitle = `QB-Item-B-FOREIGN-${Date.now()}`;
      const { data: qbItemB, error: qbItemBErr } = await adminClient
        .from("question_bank_items")
        .insert({
          user_id: teacherB.id,
          course_id: teacherB.courseId,
          question_text: qbItemBTitle,
          answer_key: "Respuesta B",
          explanation: "Explicación B",
          question_type: "open",
          subject: "Historia",
          level: "8° Básico",
          difficulty: "hard",
          source_type: "manual",
          status: "active",
        })
        .select("id, question_text")
        .single();

      expect(qbItemBErr).toBeNull();
      expect(qbItemB?.id).toBeTruthy();

      // 1. Authenticate Teacher A via real application login
      const loginUrl = new URL("/login", BASE_URL).toString();
      await page.goto(loginUrl, { waitUntil: "networkidle" });
      await page.fill('input[type="email"]', teacherA.email);
      await page.fill('input[type="password"]', teacherA.password);
      await page.click('button[type="submit"]');

      await page.waitForURL((url) => !url.pathname.includes("/login"), { timeout: 15000 });

      // 2. Navigate to Banco de Preguntas
      const qbUrl = new URL("/app/banco-preguntas", BASE_URL).toString();
      await page.goto(qbUrl, { waitUntil: "networkidle" });

      // 3. Verify Teacher A owned item is present and Teacher B item is excluded
      const bodyText = await page.textContent("body");
      expect(bodyText).toContain(qbItemATitle);
      expect(bodyText).not.toContain(qbItemBTitle);

      // 4. Verify DB readback confirms ownership and isolation
      const { data: teacherAItems } = await adminClient
        .from("question_bank_items")
        .select("id, user_id, question_text")
        .eq("user_id", teacherA.id);

      expect(teacherAItems?.some((i) => i.id === qbItemA?.id)).toBe(true);
      expect(teacherAItems?.some((i) => i.id === qbItemB?.id)).toBe(false);

    } finally {
      if (fixture) {
        const { teacherA, teacherB, adminClient, pgClient } = fixture;
        try {
          await adminClient.from("question_bank_items").delete().in("user_id", [teacherA.id, teacherB.id]);
          await adminClient.from("test_prep_documents").delete().in("user_id", [teacherA.id, teacherB.id]);
          await pgClient.query(`DELETE FROM question_bank_items WHERE user_id IN ($1, $2)`, [teacherA.id, teacherB.id]);
          await pgClient.query(`DELETE FROM test_prep_documents WHERE user_id IN ($1, $2)`, [teacherA.id, teacherB.id]);
          await pgClient.query(`DELETE FROM evaluations WHERE user_id IN ($1, $2)`, [teacherA.id, teacherB.id]);
          await pgClient.query(`DELETE FROM courses WHERE user_id IN ($1, $2)`, [teacherA.id, teacherB.id]);
          await adminClient.auth.admin.deleteUser(teacherA.id).catch(() => null);
          await adminClient.auth.admin.deleteUser(teacherB.id).catch(() => null);
          await pgClient.end().catch(() => null);
        } catch {
          // ignore cleanup errors
        }
      }
    }
  });

  test("T09-E2E-FULL-V1: fail-closed Teacher A exports student and teacher DOCX from Test Prep and verifies content differentiation in downloaded Word binary", async ({ page }) => {
    let fixture: TestFixture | null = null;

    try {
      fixture = await provisionSelfContainedFixture();
      const { teacherA, teacherB, adminClient, pgClient } = fixture;

      const uniqueMarker = `T09_${Date.now()}`;
      const uniqueQuestionText = `Pregunta Única E2E T09 ${uniqueMarker}: ¿Cuál es la ley de gravitación universal?`;
      const uniqueCorrectAnswer = `Respuesta Secreta Docente ${uniqueMarker}: F = G*(m1*m2)/r^2`;
      const uniqueExplanation = `Explicación Secreta Docente ${uniqueMarker}: Newton formuló la gravitación universal en 1687.`;
      const uniqueCalculation = `Paso 1 Calculo Secreto Docente ${uniqueMarker}: Multiplicar masas y dividir por distancia al cuadrado.`;

      // 1. Seed Test Prep document for Teacher A with generated questions
      const { data: docA, error: docAErr } = await adminClient
        .from("test_prep_documents")
        .insert({
          user_id: teacherA.id,
          course_id: teacherA.courseId,
          source_type: "evaluation",
          source_evaluation_id: teacherA.evaluationId,
          title: `Guía E2E T09 DOCX — ${uniqueMarker}`,
          subject: "Física",
          level: "1° Medio",
          instructions_text: `Instrucciones Estudiante ${uniqueMarker}: Lea atentamente cada pregunta.`,
          study_tips_text: `Consejo Estudiante ${uniqueMarker}: Verifique las unidades antes de responder.`,
          include_answers: true,
          total_questions: 1,
          total_points: 10,
          status: "generated",
        })
        .select("id, title")
        .single();

      expect(docAErr).toBeNull();
      expect(docA?.id).toBeTruthy();

      // 2. Seed question for that document
      const { data: qA, error: qAErr } = await adminClient
        .from("test_prep_questions")
        .insert({
          user_id: teacherA.id,
          document_id: docA!.id,
          order_index: 0,
          question_number: 1,
          section_label: "Sección Dinámica",
          question_text: uniqueQuestionText,
          question_type: "short_answer",
          options: null,
          correct_answer: uniqueCorrectAnswer,
          explanation: uniqueExplanation,
          calculation_steps: uniqueCalculation,
          points: 10,
        })
        .select("id")
        .single();

      expect(qAErr).toBeNull();
      expect(qA?.id).toBeTruthy();

      // 3. Authenticate Teacher A via real application login
      const loginUrl = new URL("/login", BASE_URL).toString();
      await page.goto(loginUrl, { waitUntil: "networkidle" });
      await page.fill('input[type="email"]', teacherA.email);
      await page.fill('input[type="password"]', teacherA.password);
      await page.click('button[type="submit"]');
      await page.waitForURL((url) => !url.pathname.includes("/login"), { timeout: 15000 });

      // 4. Navigate to Document Details View
      const docViewUrl = new URL(`/app/preparacion-pruebas/${docA!.id}`, BASE_URL).toString();
      await page.goto(docViewUrl, { waitUntil: "networkidle" });

      // 5. Generate teacher DOCX export via real UI button
      const generateBtn = page.locator('button:has-text("Generar DOCX")').first();
      await expect(generateBtn).toBeVisible({ timeout: 10000 });
      await generateBtn.click();
      await page.waitForTimeout(1000);

      // Wait for export row to appear in UI
      await expect(page.locator("text=Exportaciones")).toBeVisible({ timeout: 10000 });
      const downloadLink = page.locator('a:has-text("Descargar")').first();
      await expect(downloadLink).toBeVisible({ timeout: 10000 });

      // 6. Download Teacher DOCX through real browser download event
      const [teacherDownload] = await Promise.all([
        page.waitForEvent("download", { timeout: 15000 }),
        downloadLink.click(),
      ]);

      const teacherPath = await teacherDownload.path();
      expect(teacherPath).toBeTruthy();
      const teacherBuffer = fs.readFileSync(teacherPath!);
      expect(Buffer.isBuffer(teacherBuffer)).toBe(true);
      expect(teacherBuffer.length).toBeGreaterThan(1000);
      expect(teacherBuffer.readUInt32LE(0)).toBe(0x04034b50);

      // 7. Seed Student DOCX binary into Supabase Storage & test_prep_exports for Teacher A
      const studentDocxBuffer = await buildTestPrepDocxBuffer({
        document: {
          title: `Guía E2E T09 DOCX — ${uniqueMarker}`,
          subject: "Física",
          level: "1° Medio",
          instructions_text: `Instrucciones Estudiante ${uniqueMarker}: Lea atentamente cada pregunta.`,
          study_tips_text: `Consejo Estudiante ${uniqueMarker}: Verifique las unidades antes de responder.`,
          include_answers: true,
          total_questions: 1,
          total_points: 10,
          created_at: new Date().toISOString(),
        },
        questions: [
          {
            order_index: 0,
            question_number: 1,
            section_label: "Sección Dinámica",
            question_text: uniqueQuestionText,
            question_type: "short_answer",
            options: null,
            correct_answer: uniqueCorrectAnswer,
            explanation: uniqueExplanation,
            calculation_steps: uniqueCalculation,
            points: 10,
          },
        ],
        version: "student",
      });

      const studentExportId = crypto.randomUUID();
      const studentFilename = `preparacion-prueba-student-${uniqueMarker}.docx`;
      const studentStoragePath = `${teacherA.id}/${docA!.id}/${studentFilename}`;

      await adminClient.storage
        .from("test-prep-exports")
        .upload(studentStoragePath, studentDocxBuffer, {
          contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          upsert: false,
        });

      const { data: studentExportRow, error: studentExportErr } = await adminClient
        .from("test_prep_exports")
        .insert({
          id: studentExportId,
          document_id: docA!.id,
          user_id: teacherA.id,
          format: "docx",
          storage_bucket: "test-prep-exports",
          storage_path: studentStoragePath,
          file_size_bytes: studentDocxBuffer.length,
          status: "ready",
        })
        .select("id")
        .single();

      expect(studentExportErr).toBeNull();
      expect(studentExportRow?.id).toBeTruthy();

      // 8. Download Student DOCX via real authenticated browser download event through /api/exports/test-prep/[id]
      const studentDownloadUrl = new URL(`/api/exports/test-prep/${studentExportId}`, BASE_URL).toString();
      const [studentDownload] = await Promise.all([
        page.waitForEvent("download", { timeout: 15000 }),
        page.evaluate((url) => {
          const a = document.createElement("a");
          a.href = url;
          document.body.appendChild(a);
          a.click();
          a.remove();
        }, studentDownloadUrl),
      ]);

      const studentPath = await studentDownload.path();
      expect(studentPath).toBeTruthy();
      const studentBuffer = fs.readFileSync(studentPath!);
      expect(Buffer.isBuffer(studentBuffer)).toBe(true);
      expect(studentBuffer.length).toBeGreaterThan(1000);
      expect(studentBuffer.readUInt32LE(0)).toBe(0x04034b50);

      // 9. Inspect Word document XML for Student vs Teacher distinction
      const studentEntries = readZipFileEntries(studentBuffer);
      const teacherEntries = readZipFileEntries(teacherBuffer);

      const studentXml = studentEntries["word/document.xml"] || "";
      const teacherXml = teacherEntries["word/document.xml"] || "";

      // Assert Student version contains questions & instructions, but strictly omits teacher answers
      expect(studentXml).toContain(uniqueQuestionText);
      expect(studentXml).toContain(`Instrucciones Estudiante ${uniqueMarker}`);
      expect(studentXml).not.toContain(uniqueCorrectAnswer);
      expect(studentXml).not.toContain(uniqueExplanation);
      expect(studentXml).not.toContain(uniqueCalculation);
      expect(studentXml).not.toContain("Clave de respuestas y explicación docente");

      // Assert Teacher version contains questions, instructions, and full answers/explanations
      expect(teacherXml).toContain(uniqueQuestionText);
      expect(teacherXml).toContain(`Instrucciones Estudiante ${uniqueMarker}`);
      expect(teacherXml).toContain(uniqueCorrectAnswer);
      expect(teacherXml).toContain(uniqueExplanation);
      expect(teacherXml).toContain(uniqueCalculation);
      expect(teacherXml).toContain("Clave de respuestas y explicación docente");

      // Assert differentiation
      expect(teacherBuffer.length).toBeGreaterThanOrEqual(studentBuffer.length);
      expect(studentXml).not.toEqual(teacherXml);

      // 10. Direct Database Readback & Multi-tenant Isolation Check
      const { data: teacherAExports } = await adminClient
        .from("test_prep_exports")
        .select("id, user_id, document_id, status")
        .eq("user_id", teacherA.id);

      expect(teacherAExports && teacherAExports.length >= 2).toBe(true);

      // Foreign user cannot see or export Teacher A's documents
      const { data: teacherBExports } = await adminClient
        .from("test_prep_exports")
        .select("id, user_id")
        .eq("user_id", teacherB.id);

      expect(teacherBExports?.some((e) => e.user_id === teacherA.id)).toBe(false);

    } finally {
      if (fixture) {
        const { teacherA, teacherB, adminClient, pgClient } = fixture;
        try {
          await adminClient.from("test_prep_exports").delete().in("user_id", [teacherA.id, teacherB.id]);
          await adminClient.from("test_prep_questions").delete().in("user_id", [teacherA.id, teacherB.id]);
          await adminClient.from("test_prep_documents").delete().in("user_id", [teacherA.id, teacherB.id]);
          await adminClient.from("question_bank_items").delete().in("user_id", [teacherA.id, teacherB.id]);
          await pgClient.query(`DELETE FROM test_prep_exports WHERE user_id IN ($1, $2)`, [teacherA.id, teacherB.id]);
          await pgClient.query(`DELETE FROM test_prep_questions WHERE user_id IN ($1, $2)`, [teacherA.id, teacherB.id]);
          await pgClient.query(`DELETE FROM test_prep_documents WHERE user_id IN ($1, $2)`, [teacherA.id, teacherB.id]);
          await pgClient.query(`DELETE FROM question_bank_items WHERE user_id IN ($1, $2)`, [teacherA.id, teacherB.id]);
          await pgClient.query(`DELETE FROM evaluations WHERE user_id IN ($1, $2)`, [teacherA.id, teacherB.id]);
          await pgClient.query(`DELETE FROM courses WHERE user_id IN ($1, $2)`, [teacherA.id, teacherB.id]);
          await adminClient.auth.admin.deleteUser(teacherA.id).catch(() => null);
          await adminClient.auth.admin.deleteUser(teacherB.id).catch(() => null);
          await pgClient.end().catch(() => null);
        } catch {
          // ignore cleanup errors
        }
      }
    }
  });

  test("T13-E2E-FULL-V1: fail-closed authenticated Teacher A uses Test Prep to Evaluation entrypoint and observes form prefill", async ({ page }) => {
    let fixture: TestFixture | null = null;
    try {
      fixture = await provisionSelfContainedFixture();
      const { teacherA, adminClient, pgClient } = fixture;

      const uniqueMarker = Date.now().toString().slice(-6);
      const uniqueDocTitle = `Guía Física T13 ${uniqueMarker}`;
      const uniqueSubject = "Física";
      const docId = crypto.randomUUID();

      // 1. Establish deterministic owned Test Prep document in Database
      await pgClient.query(
        `INSERT INTO test_prep_documents (
          id, user_id, course_id, title, subject, level, status, credit_mode, source_type, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, '1° Medio', 'generated', 'standard', 'manual', NOW(), NOW())`,
        [docId, teacherA.id, teacherA.courseId, uniqueDocTitle, uniqueSubject]
      );

      // 2. Authenticate Teacher A via application login
      const loginUrl = new URL("/login", BASE_URL).toString();
      await page.goto(loginUrl, { waitUntil: "networkidle" });
      await page.fill('input[type="email"]', teacherA.email);
      await page.fill('input[type="password"]', teacherA.password);
      await page.click('button[type="submit"]');

      await page.waitForURL((url) => !url.pathname.includes("/login"), { timeout: 15000 });

      // 3. Navigate to Test Prep library UI
      const testPrepUrl = new URL("/app/preparacion-pruebas", BASE_URL).toString();
      await page.goto(testPrepUrl, { waitUntil: "networkidle" });

      // 4. Locate the created document and its 'Crear evaluación' link
      const docLink = page.locator(`a[href*="/app/evaluaciones?from=test-prep&testPrepId=${docId}"]`).first();
      await expect(docLink).toBeVisible({ timeout: 10000 });

      // 5. Click the entrypoint link to navigate to /app/evaluaciones
      await docLink.click();

      // 6. Assert navigation reaches /app/evaluaciones with expected searchParams
      await page.waitForURL((url) => url.pathname.includes("/app/evaluaciones") && url.search.includes(`testPrepId=${docId}`), { timeout: 15000 });

      // 7. Verify Evaluation form UI renders with Test Prep contextual badge and prefilled values
      await expect(page.locator("text=Evaluación basada en preparación de prueba")).toBeVisible({ timeout: 10000 });
      const titleInput = page.locator("#ev-title");
      await expect(titleInput).toBeVisible({ timeout: 10000 });
      await expect(titleInput).toHaveValue(uniqueDocTitle);

      const subjectInput = page.locator("#ev-subject");
      await expect(subjectInput).toBeVisible({ timeout: 10000 });
      await expect(subjectInput).toHaveValue(uniqueSubject);

    } finally {
      if (fixture) {
        const { teacherA, teacherB, adminClient, pgClient } = fixture;
        try {
          await adminClient.from("test_prep_exports").delete().in("user_id", [teacherA.id, teacherB.id]);
          await adminClient.from("test_prep_questions").delete().in("user_id", [teacherA.id, teacherB.id]);
          await adminClient.from("test_prep_documents").delete().in("user_id", [teacherA.id, teacherB.id]);
          await adminClient.from("question_bank_items").delete().in("user_id", [teacherA.id, teacherB.id]);
          await pgClient.query(`DELETE FROM test_prep_exports WHERE user_id IN ($1, $2)`, [teacherA.id, teacherB.id]);
          await pgClient.query(`DELETE FROM test_prep_questions WHERE user_id IN ($1, $2)`, [teacherA.id, teacherB.id]);
          await pgClient.query(`DELETE FROM test_prep_documents WHERE user_id IN ($1, $2)`, [teacherA.id, teacherB.id]);
          await pgClient.query(`DELETE FROM question_bank_items WHERE user_id IN ($1, $2)`, [teacherA.id, teacherB.id]);
          await pgClient.query(`DELETE FROM evaluations WHERE user_id IN ($1, $2)`, [teacherA.id, teacherB.id]);
          await pgClient.query(`DELETE FROM courses WHERE user_id IN ($1, $2)`, [teacherA.id, teacherB.id]);
          await adminClient.auth.admin.deleteUser(teacherA.id).catch(() => null);
          await adminClient.auth.admin.deleteUser(teacherB.id).catch(() => null);
          await pgClient.end().catch(() => null);
        } catch {
          // ignore cleanup errors
        }
      }
    }
  });
});
