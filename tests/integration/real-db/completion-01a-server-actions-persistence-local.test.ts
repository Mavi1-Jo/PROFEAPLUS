import { describe, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import "dotenv/config";
import { randomUUID } from "crypto";
import { createPersistenceRepository } from "../../../src/lib/supabase/repositories/persistence";
import { execSync } from "child_process";
import { Client } from "pg";

// -- Helper: extract a message from an unknown catch value ------------------
function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error
  ) {
    const message = error.message;

    if (typeof message === "string") {
      return message;
    }
  }

  return String(error);
}

async function waitForLocalAuth(apiUrl: string, attempts = 30): Promise<void> {
  if (!apiUrl.includes("127.0.0.1") && !apiUrl.includes("localhost")) {
    throw new Error("Remote Supabase URL rejected");
  }
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(`${apiUrl}/auth/v1/health`);
      if (response.ok) {
        return;
      }
      lastError = new Error(`Auth health returned ${response.status}`);
    } catch (error: unknown) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Local Auth did not become healthy: ${getErrorMessage(lastError)}`);
}

// -- Helper: expect a promise to reject (RLS isolation check) --------------
async function expectError(
  promise: PromiseLike<unknown>,
  failMessage: string,
): Promise<void> {
  try {
    await promise;
    throw new Error(failMessage);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === failMessage) throw err;
    // Expected RLS rejection
  }
}

async function runTest() {
  const statusOut = execSync("npx supabase status --output json", {
    encoding: "utf-8",
    stdio: ["pipe", "pipe", "ignore"],
  });
  let status: Record<string, unknown> = {};
  try {
    status = JSON.parse(statusOut) as Record<string, unknown>;
  } catch (e: unknown) {
    throw new Error(
      "No se pudo obtener el estado local de Supabase: " + getErrorMessage(e),
    );
  }

  const supabaseUrl = status.API_URL as string;
  const supabaseKey = status.SERVICE_ROLE_KEY as string;
  const anonKey = status.ANON_KEY as string;

  if (
    !supabaseUrl.includes("127.0.0.1") &&
    !supabaseUrl.includes("localhost")
  ) {
    throw new Error(
      "El test debe usar Supabase local. Se detectó URL remota.",
    );
  }

  const dbUrl = status.DB_URL as string | undefined;
  const pgConnectionString =
    dbUrl ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

  const pgClient = new Client({ connectionString: pgConnectionString });
  await pgClient.connect();

  await waitForLocalAuth(supabaseUrl);
  console.log('LOCAL_AUTH_READY=True');
  const adminClient = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const testId = randomUUID().split("-")[0];
  let teacherAId = "";
  let teacherBId = "";
  const studentId = randomUUID();
  const courseId = randomUUID();
  const evaluationId = randomUUID();

  const ids = {
    rubricId: "",
    reportId: "",
    gradingId: "",
    memoryId: "",
  };

  try {
    // 1. Crear usuarios sintéticos via signUp (auto-confirm local)
    const { data: signUpA, error: errSignUpA } = await adminClient.auth.signUp(
      {
        email: `teacher_a_${testId}@test.local`,
        password: "password123",
      },
    );
    if (!signUpA.user)
      throw new Error(
        "Fallo al crear teacher A: " + JSON.stringify(errSignUpA),
      );
    teacherAId = signUpA.user.id;

    const { data: signUpB, error: errSignUpB } = await adminClient.auth.signUp(
      {
        email: `teacher_b_${testId}@test.local`,
        password: "password123",
      },
    );
    if (!signUpB.user)
      throw new Error(
        "Fallo al crear teacher B: " + JSON.stringify(errSignUpB),
      );
    teacherBId = signUpB.user.id;

    // 2. Crear fixtures via psql directo (bypassa RLS usando service_role del pgClient)
    await pgClient.query<Record<string, unknown>>(
      `INSERT INTO public.courses (id, user_id, name, level)
       VALUES ($1, $2, 'Course A', '1')`,
      [courseId, teacherAId],
    );

    await pgClient.query<Record<string, unknown>>(
      `INSERT INTO public.students (id, user_id, course_id, first_name, last_name)
       VALUES ($1, $2, $3, 'Student', 'A')`,
      [studentId, teacherAId, courseId],
    );

    await pgClient.query<Record<string, unknown>>(
      `INSERT INTO public.evaluations (id, user_id, course_id, title, max_score)
       VALUES ($1, $2, $3, 'Eval A', 10)`,
      [evaluationId, teacherAId, courseId],
    );

    await pgClient.query<Record<string, unknown>>(
      `INSERT INTO public.evaluation_students (id, user_id, evaluation_id, student_id, course_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [randomUUID(), teacherAId, evaluationId, studentId, courseId],
    );

    // -- CONEXIÓN 1 --------------------------------------------------------
    const { data: authA, error: errA } =
      await adminClient.auth.signInWithPassword({
        email: `teacher_a_${testId}@test.local`,
        password: "password123",
      });

    if (!authA.session)
      throw new Error(
        "Fallo al autenticar teacher A: " + JSON.stringify(errA),
      );

    const clientA1 = createClient(supabaseUrl, anonKey, {
      global: {
        headers: { Authorization: `Bearer ${authA.session.access_token}` },
      },
    });
    const repoA1 = createPersistenceRepository(clientA1);

    // 4. Crear mediante la capa backend
    const rubric = await repoA1.rubrics.create({
      user_id: teacherAId,
      course_id: courseId,
      title: "Rubric A",
      criteria: [{ name: "C1", maxPoints: 10 }],
      total_score: 10,
      status: "draft",
    });
    ids.rubricId = rubric.id;

    const report = await repoA1.reports.create({
      user_id: teacherAId,
      course_id: courseId,
      student_id: studentId,
      report_type: "general",
      title: "Report A",
      status: "draft",
    });
    ids.reportId = report.id;

    const grading = await repoA1.grading.create({
      user_id: teacherAId,
      course_id: courseId,
      student_id: studentId,
      evaluation_id: evaluationId,
      input_type: "text",
      status: "draft",
    });
    ids.gradingId = grading.id;

    const nonTrivialJson = {
      summary: "Persistencia pedagógica",
      strengths: ["lectura", "participación"],
      observations: { period: 2, reviewed: true },
    };
    const memory = await repoA1.memories.create({
      user_id: teacherAId,
      student_id: studentId,
      content_json: nonTrivialJson,
      status: "draft",
    });
    ids.memoryId = memory.id;

    // 5. Actualizar
    await repoA1.rubrics.update(ids.rubricId, { title: "Rubric A Updated" });
    await repoA1.reports.update(ids.reportId, { title: "Report A Updated" });
    await repoA1.grading.update(ids.gradingId, {
      teacher_edited_feedback: "Great job",
    });
    await clientA1
      .from("student_memories")
      .update({ teacher_edited_content: "Mem content" })
      .eq("id", ids.memoryId);

    // 6. Aprobar grading
    await repoA1.grading.approve(ids.gradingId, 9);

    // 7. Aprobar memoria
    await repoA1.memories.approve(ids.memoryId);

    // 8. Cerrar conexión 1
    await clientA1.auth.signOut();

    // -- CONEXIÓN 2 (cliente totalmente nuevo) -----------------------------
    const clientA2 = createClient(supabaseUrl, anonKey, {
      global: {
        headers: { Authorization: `Bearer ${authA.session.access_token}` },
      },
    });
    const repoA2 = createPersistenceRepository(clientA2);

    const checkRubric = await repoA2.rubrics.get(ids.rubricId);
    if (checkRubric.title !== "Rubric A Updated")
      throw new Error("Rúbrica no persistió cambios");

    const checkReport = await repoA2.reports.get(ids.reportId);
    if (checkReport.title !== "Report A Updated")
      throw new Error("Informe no persistió cambios");

    const checkGrading = await repoA2.grading.get(ids.gradingId);
    if (
      checkGrading.status !== "approved" ||
      checkGrading.approved_score !== 9
    )
      throw new Error("Grading no persistió aprobación");

    const { data: gb } = await clientA2
      .from("gradebook_entries")
      .select()
      .eq("evaluation_id", evaluationId)
      .eq("student_id", studentId)
      .single();
    if (!gb) throw new Error("Gradebook entry no existe tras reconexión");

    const { data: memCheck2, error: memCheck2Err } = await clientA2
      .from("student_memories")
      .select()
      .eq("id", ids.memoryId)
      .single();
    if (memCheck2Err) throw memCheck2Err;
    const mc2 = memCheck2 as Record<string, unknown>;
    
    if (JSON.stringify(mc2.content_json) !== JSON.stringify(nonTrivialJson)) {
      throw new Error("Memoria no persistió content_json exactamente");
    }
    
    if (mc2.status !== "approved" || mc2.teacher_edited_content !== "Mem content")
      throw new Error("Memoria no persistió cambios o aprobación");
    if (!mc2.approved_at)
      throw new Error("Memoria no tiene timestamp de aprobación");

    await clientA2.auth.signOut();

    // -- CONEXIÓN 3 (cliente totalmente nuevo) -----------------------------
    const clientA3 = createClient(supabaseUrl, anonKey, {
      global: {
        headers: { Authorization: `Bearer ${authA.session.access_token}` },
      },
    });
    const repoA3 = createPersistenceRepository(clientA3);

    const checkGrading3 = await repoA3.grading.get(ids.gradingId);
    if (checkGrading3.status !== "approved")
      throw new Error("Grading 3 no persistió");

    const { data: memCheck3, error: memCheck3Err } = await clientA3
      .from("student_memories")
      .select()
      .eq("id", ids.memoryId)
      .single();
    if (memCheck3Err) throw memCheck3Err;
    const mc3 = memCheck3 as Record<string, unknown>;
    if (mc3.status !== "approved")
      throw new Error("Memory 3 no persistió");
    if (JSON.stringify(mc3.content_json) !== JSON.stringify(nonTrivialJson))
      throw new Error("Memory 3 no persistió content_json");
    if (!mc3.approved_at)
      throw new Error("Memory 3 no tiene timestamp");

    await clientA3.auth.signOut();

    // -- AISLAMIENTO (DOCENTE B) -------------------------------------------
    const { data: authB, error: errB } =
      await adminClient.auth.signInWithPassword({
        email: `teacher_b_${testId}@test.local`,
        password: "password123",
      });
    if (!authB.session)
      throw new Error(
        "Fallo al autenticar teacher B: " + JSON.stringify(errB),
      );

    const clientB = createClient(supabaseUrl, anonKey, {
      global: {
        headers: { Authorization: `Bearer ${authB.session.access_token}` },
      },
    });
    const repoB = createPersistenceRepository(clientB);

    await expectError(repoB.rubrics.get(ids.rubricId), "Teacher B leyó rúbrica A");
    await expectError(repoB.reports.get(ids.reportId), "Teacher B leyó informe A");
    await expectError(repoB.grading.get(ids.gradingId), "Teacher B leyó grading A");
    await expectError(
      Promise.resolve(
        clientB
          .from("student_memories")
          .select()
          .eq("id", ids.memoryId)
          .single()
          .then((r) => {
            if (r.error) throw r.error;
            return r.data;
          }),
      ),
      "Teacher B leyó memoria A",
    );

    await expectError(
      repoB.rubrics.update(ids.rubricId, { title: "Hacked" }),
      "Teacher B actualizó rúbrica A",
    );
    await expectError(
      repoB.grading.approve(ids.gradingId, 10),
      "Teacher B aprobó grading A",
    );

    // --- RECONNECTION TESTS: TIMESTAMP & IMMUTABILITY ---
    if (!supabaseUrl || !anonKey) throw new Error("Local Supabase API_URL and ANON_KEY are required");
    const clientA_reconnect = createClient(
      supabaseUrl,
      anonKey,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
    await clientA_reconnect.auth.signInWithPassword({
      email: `teacher_a_${testId}@test.local`,
      password: "password123",
    });

    await expectError(
      clientA_reconnect.from("grading_records").update({ approved_at: null }).eq("id", ids.gradingId).then(r => { if (r.error) throw r.error; return r; }),
      "Cleared approved_at on grading"
    );
    type MockGradingRow = { approved_at?: string | null; approved_score?: number | null; };
    let gradCheck = await clientA_reconnect.from("grading_records").select("approved_at").eq("id", ids.gradingId).single() as { data: MockGradingRow | null, error: unknown };
    if (!gradCheck.data?.approved_at) throw new Error("grading approved_at was mutated");

    await expectError(
      clientA_reconnect.from("grading_records").update({ approved_score: 10 }).eq("id", ids.gradingId).then(r => { if (r.error) throw r.error; return r; }),
      "Changed approved_score directly"
    );
    gradCheck = await clientA_reconnect.from("grading_records").select("approved_score").eq("id", ids.gradingId).single() as { data: MockGradingRow | null, error: unknown };
    if (gradCheck.data?.approved_score !== 9) throw new Error("grading approved_score was mutated");

    type MockGradebookRow = { grade_numeric?: number | null; };
    const gbCheck = await clientA_reconnect.from("gradebook_entries").select("*").eq("student_id", studentId).eq("evaluation_id", evaluationId).single() as { data: MockGradebookRow | null, error: unknown };
    if (gbCheck.data?.grade_numeric !== 9) throw new Error("gradebook was mutated");

    console.log("GRADING_TIMESTAMP_IMMUTABILITY_PASS=True");

    await expectError(
      clientA_reconnect.from("student_memories").update({ content_json: { hacked: true } }).eq("id", ids.memoryId).then(r => { if (r.error) throw r.error; return r; }),
      "Changed content_json on approved memory"
    );
    type MockMemoryRow = { content_json?: { hacked?: boolean } | null; approved_at?: string | null; superseded_at?: string | null; archived_at?: string | null; status?: string | null; };
    let memCheck = await clientA_reconnect.from("student_memories").select("content_json").eq("id", ids.memoryId).single() as { data: MockMemoryRow | null, error: unknown };
    if (memCheck.data?.content_json?.hacked) throw new Error("memory content_json was mutated");

    await expectError(
      clientA_reconnect.from("student_memories").update({ approved_at: null }).eq("id", ids.memoryId).then(r => { if (r.error) throw r.error; return r; }),
      "Cleared approved_at on memory"
    );
    memCheck = await clientA_reconnect.from("student_memories").select("approved_at").eq("id", ids.memoryId).single() as { data: MockMemoryRow | null, error: unknown };
    if (!memCheck.data?.approved_at) throw new Error("memory approved_at was mutated");

    const mem2 = await clientA_reconnect.from("student_memories").insert({
      user_id: teacherAId,
      student_id: studentId,
      content_json: {},
      teacher_edited_content: "text",
      status: "draft"
    }).select("id").single();
    const rpcRes = await clientA_reconnect.rpc("approve_student_memory", { p_memory_id: mem2.data!.id });
    if (rpcRes.error) throw new Error("RPC error: " + JSON.stringify(rpcRes.error));
    
    await expectError(
      clientA_reconnect.from("student_memories").update({ superseded_at: null }).eq("id", ids.memoryId).then(r => { if (r.error) throw r.error; return r; }),
      "Changed superseded_at on memory"
    );
    memCheck = await clientA_reconnect.from("student_memories").select("superseded_at").eq("id", ids.memoryId).single() as { data: MockMemoryRow | null, error: unknown };
    if (!memCheck.data?.superseded_at) throw new Error("memory superseded_at was mutated");
    
    console.log("MEMORY_TIMESTAMP_IMMUTABILITY_PASS=True");

    await clientA_reconnect.from("student_memories").update({ status: "archived" }).eq("id", ids.memoryId);

    await expectError(
      clientA_reconnect.from("student_memories").update({ archived_at: null }).eq("id", ids.memoryId).then(r => { if (r.error) throw r.error; return r; }),
      "Changed archived_at on memory"
    );
    memCheck = await clientA_reconnect.from("student_memories").select("archived_at").eq("id", ids.memoryId).single() as { data: MockMemoryRow | null, error: unknown };
    if (!memCheck.data?.archived_at) throw new Error("memory archived_at was mutated");

    await expectError(
      clientA_reconnect.from("student_memories").update({ status: "approved" }).eq("id", ids.memoryId).then(r => { if (r.error) throw r.error; return r; }),
      "Reactivated archived memory"
    );
    memCheck = await clientA_reconnect.from("student_memories").select("status").eq("id", ids.memoryId).single() as { data: MockMemoryRow | null, error: unknown };
    if (memCheck.data?.status !== "archived") throw new Error("memory status was mutated");

    console.log("ARCHIVED_TIMESTAMP_IMMUTABILITY_PASS=True");
    console.log("STATE_REGRESSION_BLOCK_PASS=True");

    console.log("PERSISTENCE_TEST_PASS=True");
  } finally {
    // Limpieza: borrado en orden topológico usando pg directo
    if (teacherAId) {
      await pgClient
        .query<Record<string, unknown>>(
          "DELETE FROM public.student_memories WHERE user_id = $1",
          [teacherAId],
        )
        .catch(() => undefined);
      await pgClient
        .query<Record<string, unknown>>(
          "DELETE FROM public.gradebook_entries WHERE user_id = $1",
          [teacherAId],
        )
        .catch(() => undefined);
      await pgClient
        .query<Record<string, unknown>>(
          "DELETE FROM public.grading_records WHERE user_id = $1",
          [teacherAId],
        )
        .catch(() => undefined);
      await pgClient
        .query<Record<string, unknown>>(
          "DELETE FROM public.pedagogical_reports WHERE user_id = $1",
          [teacherAId],
        )
        .catch(() => undefined);
      await pgClient
        .query<Record<string, unknown>>(
          "DELETE FROM public.teacher_rubrics WHERE user_id = $1",
          [teacherAId],
        )
        .catch(() => undefined);
      await pgClient
        .query<Record<string, unknown>>(
          "DELETE FROM public.evaluation_students WHERE user_id = $1",
          [teacherAId],
        )
        .catch(() => undefined);
      await pgClient
        .query<Record<string, unknown>>(
          "DELETE FROM public.evaluations WHERE user_id = $1",
          [teacherAId],
        )
        .catch(() => undefined);
      await pgClient
        .query<Record<string, unknown>>(
          "DELETE FROM public.students WHERE user_id = $1",
          [teacherAId],
        )
        .catch(() => undefined);
      await pgClient
        .query<Record<string, unknown>>(
          "DELETE FROM public.courses WHERE user_id = $1",
          [teacherAId],
        )
        .catch(() => undefined);
    }
    if (teacherAId)
      await adminClient.auth.admin.deleteUser(teacherAId).catch(() => undefined);
    if (teacherBId)
      await adminClient.auth.admin.deleteUser(teacherBId).catch(() => undefined);

    await pgClient.end().catch(() => undefined);
  }
}

describe("COMPLETION-01A: Server Actions Real PostgreSQL Persistence Lifecycle", () => {
  it("executes full persistence and authorization lifecycle against local PostgreSQL", async () => {
    await runTest();
  });
});
