import { execFileSync } from "child_process";
import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";
import { Client } from "pg";
import {
  LEGAL_TERMS_VERSION,
  LEGAL_PRIVACY_VERSION,
  LEGAL_TEACHER_RESPONSIBILITY_VERSION,
} from "@/lib/legal/legal-versions";

export interface SupabaseConfig {
  apiUrl: string;
  anonKey: string;
  serviceRoleKey: string;
  dbUrl: string;
}

export interface UserFixture {
  id: string;
  email: string;
  password: string;
  courseId: string;
  courseName: string;
  studentId: string;
  studentName: string;
  evaluationId: string;
  evaluationTitle: string;
  cookies?: string;
  courseId2?: string;
  courseName2?: string;
  studentId2?: string;
  studentName2?: string;
  evaluationId2?: string;
  evaluationTitle2?: string;
}

export interface C06R3FixtureData {
  config: SupabaseConfig;
  userA: UserFixture;
  userB: UserFixture;
  syntheticMimeType: string;
  syntheticSizeBytes: number;
  syntheticSha256: string;
}

export function getSupabaseConfig(): SupabaseConfig {
  let output = "";
  if (process.platform === "win32") {
    output = execFileSync("cmd.exe", ["/c", "npx", "supabase", "status", "--output", "json"], {
      encoding: "utf8",
      shell: false,
    });
  } else {
    output = execFileSync("npx", ["supabase", "status", "--output", "json"], {
      encoding: "utf8",
      shell: false,
    });
  }

  const jsonStart = output.indexOf("{");
  const jsonEnd = output.lastIndexOf("}");
  if (jsonStart === -1 || jsonEnd === -1) {
    throw new Error("Could not find JSON output in supabase status: " + output);
  }
  const cleanJsonStr = output.substring(jsonStart, jsonEnd + 1);
  const parsed = JSON.parse(cleanJsonStr);

  return {
    apiUrl: parsed.API_URL || "http://127.0.0.1:54321",
    anonKey: parsed.ANON_KEY || parsed.PUBLISHABLE_KEY,
    serviceRoleKey: parsed.SERVICE_ROLE_KEY || parsed.SECRET_KEY,
    dbUrl: parsed.DB_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  };
}

export async function provisionC06R3Fixture(): Promise<C06R3FixtureData> {
  const config = getSupabaseConfig();
  const adminClient = createClient(config.apiUrl, config.serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const pgClient = new Client({ connectionString: config.dbUrl });
  await pgClient.connect();

  try {
    await adminClient.storage.createBucket("grading-private-attachments", { public: false }).catch(() => null);
    
    const passwordA = "TeacherPassA220!";
    const passwordB = "TeacherPassB220!";
    const emailA = `teacher.a.220.${Date.now()}@example.test`;
    const emailB = `teacher.b.220.${Date.now()}@example.test`;

    await pgClient.query(`DELETE FROM auth.users WHERE email LIKE 'teacher.%' OR email LIKE '%220%'`).catch(() => null);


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
      throw new Error(`Provisioning failed creating User A: ${errAuthA?.message || "No user returned"}`);
    }

    const { data: authB, error: errAuthB } = await adminClient.auth.admin.createUser({
      email: emailB,
      password: passwordB,
      email_confirm: true,
      user_metadata: legalMeta,
    });
    if (errAuthB || !authB.user) {
      throw new Error(`Provisioning failed creating User B: ${errAuthB?.message || "No user returned"}`);
    }

    const pubClient = createClient(config.apiUrl, config.anonKey);
    const { data: signA, error: errSignA } = await pubClient.auth.signInWithPassword({
      email: emailA,
      password: passwordA,
    });
    if (errSignA || !signA.session) {
      console.error("[FIXTURE_AUTH_ERROR_A]", errSignA);
      throw new Error(`Fixture login test failed for User A: ${errSignA?.message}`);
    }

    const userIdA = authA.user.id;
    const userIdB = authB.user.id;

    async function insertCourse(userId: string, name: string) {
      const res = await pgClient.query(
        `INSERT INTO courses (id, user_id, name, level, created_at)
         VALUES ($1, $2, $3, $4, NOW()) RETURNING id`,
        [crypto.randomUUID(), userId, name, "7° Básico"]
      );
      if (!res.rows[0]) throw new Error(`Failed to insert course: ${name}`);
      return res.rows[0].id as string;
    }

    async function insertStudent(userId: string, courseId: string, firstName: string, lastName: string) {
      const res = await pgClient.query(
        `INSERT INTO students (id, user_id, course_id, first_name, last_name, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW()) RETURNING id`,
        [crypto.randomUUID(), userId, courseId, firstName, lastName]
      );
      if (!res.rows[0]) throw new Error(`Failed to insert student: ${firstName}`);
      return res.rows[0].id as string;
    }

    async function insertEvaluation(userId: string, courseId: string, title: string) {
      const res = await pgClient.query(
        `INSERT INTO evaluations (id, user_id, course_id, title, status, created_at, updated_at)
         VALUES ($1, $2, $3, $4, 'draft', NOW(), NOW()) RETURNING id`,
        [crypto.randomUUID(), userId, courseId, title]
      );
      if (!res.rows[0]) throw new Error(`Failed to insert evaluation: ${title}`);
      return res.rows[0].id as string;
    }

    const courseA1Id = await insertCourse(userIdA, "Curso A1 - 216");
    const courseA2Id = await insertCourse(userIdA, "Curso A2 - 216");
    const studentA1Id = await insertStudent(userIdA, courseA1Id, "EstudianteA1", "Test216");
    const studentA2Id = await insertStudent(userIdA, courseA2Id, "EstudianteA2", "Test216");
    const evalA1Id = await insertEvaluation(userIdA, courseA1Id, "Evaluación A1 - 216");
    const evalA2Id = await insertEvaluation(userIdA, courseA2Id, "Evaluación A2 - 216");

    const courseB1Id = await insertCourse(userIdB, "Curso B1 - 216");
    const courseB2Id = await insertCourse(userIdB, "Curso B2 - 216");
    const studentB1Id = await insertStudent(userIdB, courseB1Id, "EstudianteB1", "Test216");
    const studentB2Id = await insertStudent(userIdB, courseB2Id, "EstudianteB2", "Test216");
    const evalB1Id = await insertEvaluation(userIdB, courseB1Id, "Evaluación B1 - 216");
    const evalB2Id = await insertEvaluation(userIdB, courseB2Id, "Evaluación B2 - 216");

    const userA: UserFixture = {
      id: userIdA,
      email: emailA,
      password: passwordA,
      courseId: courseA1Id,
      courseName: "Curso A1 - 216",
      studentId: studentA1Id,
      studentName: "EstudianteA1 Test216",
      evaluationId: evalA1Id,
      evaluationTitle: "Evaluación A1 - 216",
      courseId2: courseA2Id,
      courseName2: "Curso A2 - 216",
      studentId2: studentA2Id,
      studentName2: "EstudianteA2 Test216",
      evaluationId2: evalA2Id,
      evaluationTitle2: "Evaluación A2 - 216",
    };

    const userB: UserFixture = {
      id: userIdB,
      email: emailB,
      password: passwordB,
      courseId: courseB1Id,
      courseName: "Curso B1 - 216",
      studentId: studentB1Id,
      studentName: "EstudianteB1 Test216",
      evaluationId: evalB1Id,
      evaluationTitle: "Evaluación B1 - 216",
      courseId2: courseB2Id,
      courseName2: "Curso B2 - 216",
      studentId2: studentB2Id,
      studentName2: "EstudianteB2 Test216",
      evaluationId2: evalB2Id,
      evaluationTitle2: "Evaluación B2 - 216",
    };

    const testBuffer = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    const syntheticSha256 = crypto.createHash("sha256").update(testBuffer).digest("hex");

    return {
      config,
      userA,
      userB,
      syntheticMimeType: "image/png",
      syntheticSizeBytes: testBuffer.length,
      syntheticSha256,
    };
  } finally {
    await pgClient.end();
  }
}
